from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.response import Response
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from .models import SupportTicket, TicketMessage, TicketAttachment
from .serializers import (
    SupportTicketSerializer,
    TicketAttachmentSerializer,
    compute_ticket_sla_state,
)
from saas_platform.accounts.models_audit import AuditLog, get_client_ip
from saas_platform.accounts.permissions import (
    CAP_SUPPORT_MANAGE,
    CAP_SUPPORT_READ,
    CAP_SUPPORT_WRITE,
    CanUseImpersonation,
    CanWorkSupportTickets,
    has_platform_capability,
    platform_capability_permission,
)
from saas_platform.permissions.registry import resolve_platform_role_and_groups

CanManageSupportQueue = platform_capability_permission(CAP_SUPPORT_MANAGE, CAP_SUPPORT_MANAGE)

ALLOWED_ATTACHMENT_EXTENSIONS = {
    '.png', '.jpg', '.jpeg', '.pdf', '.csv', '.zip', '.json', '.txt', '.log', '.mp4', '.mp3',
}
MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
AGENT_SHIFT_CAPACITY = 10


def _compute_ticket_sla(priority, now):
    if priority == 'critical':
        return now + timezone.timedelta(minutes=30), now + timezone.timedelta(hours=4)
    if priority == 'high':
        return now + timezone.timedelta(hours=2), now + timezone.timedelta(hours=12)
    if priority == 'medium':
        return now + timezone.timedelta(hours=12), now + timezone.timedelta(hours=48)
    return now + timezone.timedelta(hours=24), now + timezone.timedelta(days=5)


def _build_ticket_tenant_environment(request, user):
    request_data = request.data
    return {
        'role': user.role,
        'is_tenant_user': getattr(user, 'is_tenant_user', False),
        'environment': request_data.get('environment', 'Production'),
        'impacted_users': request_data.get('impacted_users', 'Unknown'),
        'browser_info': request.META.get('HTTP_USER_AGENT', 'Unknown'),
        'source': request_data.get('source', 'Web Portal'),
        'channel': request_data.get('channel', 'Support UI'),
        'bug_reproducible': request_data.get('bug_reproducible', False),
        'production_impact': request_data.get('production_impact', False),
        'financial_impact': request_data.get('financial_impact', False),
        'voice_failure': request_data.get('voice_failure', False),
        'branch_impact': request_data.get('branch_impact', False),
        'order_impact': request_data.get('order_impact', False),
        'inventory_impact': request_data.get('inventory_impact', False),
        'payment_impact': request_data.get('payment_impact', False),
    }


def _resolve_auto_assignee_id(user, category):
    if not getattr(user, 'is_tenant_user', False):
        return None
    if category == 'billing':
        User = get_user_model()
        auto_agent = User.objects.filter(
            role__in=['platform_billing', 'platform_finance'],
            is_active=True,
            is_suspended=False,
        ).first()
        return auto_agent.id if auto_agent else None
    if category == 'technical':
        auto_agent = next(
            (a for a in _get_active_support_agents() if 'L2' in _resolve_support_tier_label(a)),
            None,
        )
        return auto_agent.id if auto_agent else None
    return None


def _resolve_support_tier_label(user_obj):
    canonical_role, groups = resolve_platform_role_and_groups(user_obj)
    raw_role = getattr(user_obj, 'role', '') or ''
    if canonical_role == 'platform_superadmin':
        return 'SUPERADMIN'
    if 'support_management' in groups or raw_role == 'platform_support_manager':
        return 'SUPPORT MGR'
    if 'support_l2' in groups or 'support_l2_legacy' in groups or raw_role == 'platform_support_l2':
        return 'SUPPORT L2'
    if 'support_l1' in groups or raw_role == 'platform_support_l1':
        return 'SUPPORT L1'
    return 'SUPPORT'


def _get_active_support_agents():
    User = get_user_model()
    candidates = User.objects.filter(
        is_active=True,
        is_suspended=False,
        is_platform_user=True,
    ).order_by('id')
    agents = []
    for u in candidates:
        canonical_role, groups = resolve_platform_role_and_groups(u)
        raw_role = getattr(u, 'role', '') or ''
        is_support_member = (
            raw_role.startswith('platform_support')
            or bool(set(groups) & {'support_l1', 'support_l2', 'support_l2_legacy', 'support_management'})
            or canonical_role == 'platform_support'
        )
        if is_support_member and has_platform_capability(u, CAP_SUPPORT_READ):
            agents.append(u)
    return agents


class SupportTicketViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing support tickets.
    Tenants can only see/create their own tickets.
    Platform staff require explicit support capability.
    """
    serializer_class = SupportTicketSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['include_activity_logs'] = (self.action == 'retrieve')
        return ctx

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            from saas_platform.accounts.permissions.tenant import IsTenantUser

            class SupportTicketAccessPermission(permissions.BasePermission):
                def has_permission(self, request, view):
                    if not request.user or not request.user.is_authenticated:
                        return False
                    if getattr(request.user, 'is_platform_user', False) and not getattr(request.user, '_impersonating', False):
                        return CanWorkSupportTickets().has_permission(request, view)
                    return IsTenantUser().has_permission(request, view)

            return [permissions.IsAuthenticated(), SupportTicketAccessPermission()]
        if self.action in ['create', 'update', 'partial_update']:
            class SupportTicketWritePermission(permissions.BasePermission):
                def has_permission(self, request, view):
                    if not request.user or not request.user.is_authenticated:
                        return False
                    if getattr(request.user, 'is_platform_user', False) and not getattr(request.user, '_impersonating', False):
                        return CanWorkSupportTickets().has_permission(request, view)
                    return self.action == 'create' and IsTenantUser().has_permission(request, view)

            return [permissions.IsAuthenticated(), SupportTicketWritePermission()]
        if self.action == 'destroy':
            return [permissions.IsAuthenticated(), CanManageSupportQueue()]
        return super().get_permissions()

    def get_queryset(self):
        user = self.request.user
        qs = SupportTicket.objects.none()

        if getattr(user, 'is_platform_user', False) and not getattr(user, '_impersonating', False):
            if not has_platform_capability(user, CAP_SUPPORT_READ):
                return SupportTicket.objects.none()
            qs = SupportTicket.objects.select_related('tenant', 'creator', 'assignee').prefetch_related(
                'messages__author',
                'attachments__uploaded_by',
            ).all()
        elif getattr(user, 'is_tenant_user', False) or getattr(user, '_impersonating', False):
            tenant_company = getattr(user, 'company', None)
            if not tenant_company:
                return SupportTicket.objects.none()
            qs = SupportTicket.objects.filter(tenant=tenant_company).select_related(
                'tenant', 'creator', 'assignee'
            ).prefetch_related('messages__author', 'attachments__uploaded_by')

        # Filters
        status_filter = (self.request.query_params.get('status') or '').strip()
        priority = (self.request.query_params.get('priority') or '').strip()
        category = (self.request.query_params.get('category') or '').strip()
        is_escalated = (self.request.query_params.get('is_escalated') or '').strip().lower()
        assignee_filter = (self.request.query_params.get('assignee') or '').strip()
        sla_breached = (self.request.query_params.get('sla_breached') or '').strip().lower()
        search = (self.request.query_params.get('search') or '').strip()

        if status_filter:
            if status_filter == 'escalated':
                qs = qs.filter(Q(is_escalated=True) | Q(status__startswith='escalated_'))
            elif ',' in status_filter:
                parts = [p.strip() for p in status_filter.split(',') if p.strip()]
                if parts:
                    qs = qs.filter(status__in=parts)
            else:
                qs = qs.filter(status=status_filter)
        if priority:
            qs = qs.filter(priority=priority)
        if category:
            qs = qs.filter(category=category)
        if is_escalated == 'true':
            qs = qs.filter(Q(is_escalated=True) | Q(status__startswith='escalated_'))
        if assignee_filter:
            if assignee_filter == 'unassigned':
                qs = qs.filter(assignee__isnull=True)
            elif assignee_filter == 'me':
                qs = qs.filter(assignee=user)
            elif assignee_filter.isdigit():
                qs = qs.filter(assignee_id=int(assignee_filter))
        if sla_breached == 'true':
            now = timezone.now()
            qs = qs.exclude(status__in=['resolved', 'closed']).filter(
                Q(sla_breach_at__isnull=False) | Q(sla_resolution_at__lt=now)
            )

        if search:
            search_q = (
                Q(subject__icontains=search)
                | Q(ticket_number__icontains=search)
                | Q(tenant__name__icontains=search)
                | Q(creator__email__icontains=search)
                | Q(creator__username__icontains=search)
                | Q(assignee__username__icontains=search)
                | Q(assignee__first_name__icontains=search)
                | Q(assignee__last_name__icontains=search)
            )
            cleaned_num = search.upper().replace('TKT-', '').strip()
            if cleaned_num.isdigit():
                search_q |= Q(id=int(cleaned_num))
            qs = qs.filter(search_q)

        return qs

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def war_room_metrics(self, request):
        if not has_platform_capability(request.user, CAP_SUPPORT_READ):
            return Response({'error': 'Unauthorized'}, status=403)

        qs = SupportTicket.objects.select_related('tenant', 'assignee').all()
        now = timezone.now()

        open_qs = qs.exclude(status__in=['resolved', 'closed'])
        open_tickets_list = list(open_qs)
        open_count = len(open_tickets_list)

        breached_count = 0
        approaching_count = 0
        with_sla_open = 0
        unassigned_count = 0

        for t in open_tickets_list:
            if t.assignee_id is None:
                unassigned_count += 1
            state = compute_ticket_sla_state(t, now=now)
            if t.sla_resolution_at or t.sla_breach_at:
                with_sla_open += 1
            if state == 'breached':
                breached_count += 1
            elif state == 'approaching_sla':
                approaching_count += 1

        sla_compliance_pct = (
            round(((with_sla_open - breached_count) / with_sla_open) * 100, 1)
            if with_sla_open > 0 else None
        )

        agents = _get_active_support_agents()
        agent_data = []
        available_agents = 0
        busy_agents = 0

        for a in agents:
            assigned_open = [t for t in open_tickets_list if t.assignee_id == a.id]
            count = len(assigned_open)
            agent_breached = sum(1 for t in assigned_open if compute_ticket_sla_state(t, now=now) == 'breached')
            agent_escalated = sum(1 for t in assigned_open if t.is_escalated or str(t.status).startswith('escalated_'))
            workload = min(100, int(round((count / AGENT_SHIFT_CAPACITY) * 100)))
            availability = 'at_capacity' if count >= AGENT_SHIFT_CAPACITY else 'available'
            if availability == 'available':
                available_agents += 1
            if count > 0:
                busy_agents += 1

            agent_sla = round(((count - agent_breached) / count) * 100, 1) if count > 0 else None
            full_name = f"{a.first_name} {a.last_name}".strip()
            agent_data.append({
                'id': a.id,
                'name': a.username,
                'full_name': full_name or a.username,
                'role': _resolve_support_tier_label(a),
                'status': 'online',
                'availability': availability,
                'on_shift': True,
                'workload': workload,
                'activeTickets': count,
                'escalatedTickets': agent_escalated,
                'breachedTickets': agent_breached,
                'slaScore': agent_sla,
            })

        responded = qs.filter(first_response_at__isnull=False).values_list('created_at', 'first_response_at')
        avg_resp_mins = (
            round(sum((fr - ca).total_seconds() / 60.0 for ca, fr in responded) / len(responded), 1)
            if responded else None
        )
        resolved = qs.filter(resolved_at__isnull=False).values_list('created_at', 'resolved_at')
        avg_res_hrs = (
            round(sum((ra - ca).total_seconds() / 3600.0 for ca, ra in resolved) / len(resolved), 1)
            if resolved else None
        )

        queue_distribution = {
            'new': qs.filter(status='new').count(),
            'assigned': qs.filter(status='assigned').count(),
            'in_progress': qs.filter(status='in_progress').count(),
            'waiting_for_customer': qs.filter(status='waiting_for_customer').count(),
            'waiting_internal': qs.filter(status='waiting_internal').count(),
            'escalated': open_qs.filter(Q(is_escalated=True) | Q(status__startswith='escalated_')).count(),
            'resolved': qs.filter(status='resolved').count(),
            'closed': qs.filter(status='closed').count(),
        }

        metrics = {
            'total_tickets': qs.count(),
            'open_tickets': open_count,
            'breached_tickets': breached_count,
            'approaching_sla_tickets': approaching_count,
            'unassigned_tickets': unassigned_count,
            'sla_compliance_pct': sla_compliance_pct,
            'escalated_tickets': queue_distribution['escalated'],
            'critical_tickets': open_qs.filter(priority='critical').count(),
            'resolved_tickets': queue_distribution['resolved'],
            'active_agents': len(agent_data),
            'available_agents': available_agents,
            'busy_agents': busy_agents,
            'agents': agent_data,
            'queue_distribution': queue_distribution,
            'avg_response_time_mins': avg_resp_mins,
            'avg_resolution_time_hrs': avg_res_hrs,
            'csat_score': None,
        }
        return Response(metrics)

    def perform_create(self, serializer):
        user = self.request.user
        priority = serializer.validated_data.get('priority', 'medium')
        sla_response, sla_resolution = _compute_ticket_sla(priority, timezone.now())

        request_data = self.request.data
        tenant_environment = _build_ticket_tenant_environment(self.request, user)

        assigned_to_id = request_data.get('assignee_id')
        severity = serializer.validated_data.get('severity', 'medium')
        category = serializer.validated_data.get('category', 'technical')

        is_escalated = False
        escalation_level = 0
        ticket_status = 'new'

        if not assigned_to_id:
            assigned_to_id = _resolve_auto_assignee_id(user, category)

        if priority == 'critical' or severity == 'critical':
            is_escalated = True
            escalation_level = 3
            ticket_status = 'escalated_l3'

        save_draft = request_data.get('save_draft', False)

        save_kwargs = {
            'creator': user,
            'sla_response_at': sla_response,
            'sla_resolution_at': sla_resolution,
            'tenant_environment': tenant_environment,
        }

        if getattr(user, 'is_tenant_user', False) or getattr(user, '_impersonating', False):
            save_kwargs['tenant'] = user.company
        elif getattr(user, 'is_platform_user', False):
            raw_tenant = request_data.get('tenant') or request_data.get('tenant_id')
            if raw_tenant:
                from saas_platform.companies.models import Company
                try:
                    save_kwargs['tenant'] = Company.objects.get(pk=int(raw_tenant))
                except (ValueError, TypeError, Company.DoesNotExist):
                    raise DRFValidationError({'tenant': 'Selected tenant workspace does not exist.'})
            elif not serializer.validated_data.get('tenant'):
                raise DRFValidationError({'tenant': 'Please select a target tenant workspace for the ticket.'})

        if assigned_to_id and getattr(user, 'is_platform_user', False):
            if str(assigned_to_id) == 'self':
                save_kwargs['assignee_id'] = user.id
            else:
                save_kwargs['assignee_id'] = int(assigned_to_id)
            if ticket_status == 'new':
                ticket_status = 'assigned'

        if save_draft:
            tags = list(serializer.validated_data.get('tags', []))
            if 'draft' not in tags:
                tags.append('draft')
            save_kwargs['tags'] = tags
            ticket_status = 'new'

        save_kwargs['status'] = ticket_status
        save_kwargs['is_escalated'] = is_escalated
        save_kwargs['escalation_level'] = escalation_level

        instance = serializer.save(**save_kwargs)
        AuditLog.log_create(
            user=user,
            model_name='SupportTicket',
            object_id=instance.id,
            object_repr=f"Created ticket {instance.ticket_number}: {instance.subject[:120]}",
            tenant=instance.tenant,
            ip_address=get_client_ip(self.request),
        )

    def perform_update(self, serializer):
        instance = self.get_object()
        old_values = {
            'status': instance.status,
            'priority': instance.priority,
            'severity': instance.severity,
            'assignee_id': instance.assignee_id,
            'assignee_name': instance.assignee.username if instance.assignee else None,
            'subject': instance.subject,
            'category': instance.category,
        }

        next_status = serializer.validated_data.get('status', instance.status)
        if next_status == 'closed' and instance.status not in ('resolved', 'closed'):
            raise DRFValidationError({'status': 'Ticket must be resolved before closing.'})

        extra = {}
        now = timezone.now()
        if next_status == 'resolved' and instance.status != 'resolved':
            extra['resolved_at'] = now
        elif next_status == 'closed' and instance.status != 'closed':
            extra['closed_at'] = now
        if next_status.startswith('escalated_'):
            extra['is_escalated'] = True
            lvl = 1 if next_status == 'escalated_l1' else 2 if next_status == 'escalated_l2' else 3
            extra['escalation_level'] = max(instance.escalation_level or 0, lvl)

        updated = serializer.save(**extra)

        changes = {}
        if old_values['status'] != updated.status:
            changes['status'] = {'from': old_values['status'], 'to': updated.status}
        if old_values['priority'] != updated.priority:
            changes['priority'] = {'from': old_values['priority'], 'to': updated.priority}
        if old_values['severity'] != updated.severity:
            changes['severity'] = {'from': old_values['severity'], 'to': updated.severity}
        if old_values['assignee_id'] != updated.assignee_id:
            new_assignee = updated.assignee.username if updated.assignee else None
            changes['assignee'] = {'from': old_values['assignee_name'], 'to': new_assignee}
        if old_values['subject'] != updated.subject:
            changes['subject'] = {'from': old_values['subject'], 'to': updated.subject}
        if old_values['category'] != updated.category:
            changes['category'] = {'from': old_values['category'], 'to': updated.category}

        if changes:
            summary_parts = [f"{k}: {v['from']} -> {v['to']}" for k, v in changes.items()]
            TicketMessage.objects.create(
                ticket=updated,
                author=self.request.user,
                content=f"Updated ticket ({', '.join(summary_parts)}).",
                is_internal=True,
            )
            AuditLog.log_update(
                user=self.request.user,
                model_name='SupportTicket',
                object_id=updated.id,
                object_repr=f"Updated {updated.ticket_number or f'TKT-{updated.id}'}: {', '.join(summary_parts)}",
                changes=changes,
                tenant=updated.tenant,
                ip_address=get_client_ip(self.request),
            )

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def add_message(self, request, pk=None):
        ticket = self.get_object()
        content = (request.data.get('content') or '').strip()
        is_internal = bool(request.data.get('is_internal', False))

        if not content:
            return Response({'error': 'Content is required'}, status=status.HTTP_400_BAD_REQUEST)

        # Only platform staff with support write capability can add internal notes or reply as staff
        is_platform = getattr(request.user, 'is_platform_user', False) and not getattr(request.user, '_impersonating', False)
        if is_internal and not has_platform_capability(request.user, CAP_SUPPORT_WRITE):
            return Response({'error': 'Only authorized support staff can add internal notes.'}, status=status.HTTP_403_FORBIDDEN)
        if is_platform and not is_internal and not has_platform_capability(request.user, CAP_SUPPORT_WRITE):
            return Response({'error': 'Support write permission required.'}, status=status.HTTP_403_FORBIDDEN)

        # Stamp first_response_at if this is the first public platform reply
        if is_platform and not is_internal and not ticket.first_response_at:
            ticket.first_response_at = timezone.now()
            ticket.save(update_fields=['first_response_at'])

        message = TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=content,
            is_internal=is_internal,
        )

        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"{'Internal note' if is_internal else 'Reply'} added on {ticket.ticket_number or f'TKT-{ticket.id}'}",
            changes={'message': {'is_internal': is_internal, 'message_id': message.id}},
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )

        return Response({
            'id': message.id,
            'content': message.content,
            'is_internal': message.is_internal,
            'author': message.author.username,
            'author_name': message.author.username,
            'created_at': message.created_at,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def upload_attachment(self, request, pk=None):
        ticket = self.get_object()
        is_platform = getattr(request.user, 'is_platform_user', False) and not getattr(request.user, '_impersonating', False)
        if is_platform and not has_platform_capability(request.user, CAP_SUPPORT_WRITE):
            return Response({'error': 'Support write permission required.'}, status=status.HTTP_403_FORBIDDEN)

        uploaded = request.FILES.get('file')
        if not uploaded:
            return Response({'error': 'A file upload is required.'}, status=status.HTTP_400_BAD_REQUEST)

        import os
        ext = os.path.splitext(uploaded.name or '')[1].lower()
        if ext not in ALLOWED_ATTACHMENT_EXTENSIONS:
            return Response({'error': f'Unsupported file extension: {ext or "unknown"}'}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > MAX_ATTACHMENT_BYTES:
            return Response({'error': 'Attachment exceeds 25 MB maximum size.'}, status=status.HTTP_400_BAD_REQUEST)

        attachment = TicketAttachment.objects.create(
            ticket=ticket,
            file=uploaded,
            uploaded_by=request.user,
        )
        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"Uploaded attachment {uploaded.name} on {ticket.ticket_number or f'TKT-{ticket.id}'}",
            changes={'attachment_id': attachment.id, 'filename': uploaded.name},
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )
        return Response(TicketAttachmentSerializer(attachment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], permission_classes=[CanWorkSupportTickets])
    def assign(self, request, pk=None):
        ticket = self.get_object()
        assignee_id = request.data.get('assignee_id')

        if not assignee_id:
            return Response({'error': 'assignee_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        User = get_user_model()
        try:
            assignee = User.objects.get(
                pk=int(assignee_id),
                is_active=True,
                is_suspended=False,
                is_platform_user=True,
            )
        except (ValueError, TypeError, User.DoesNotExist):
            return Response({'error': 'Selected support agent was not found or is inactive.'}, status=status.HTTP_400_BAD_REQUEST)

        if not has_platform_capability(assignee, CAP_SUPPORT_READ):
            return Response({'error': 'Selected user does not hold platform support permissions.'}, status=status.HTTP_400_BAD_REQUEST)

        old_assignee = ticket.assignee.username if ticket.assignee else 'Unassigned'
        old_status = ticket.status
        ticket.assignee = assignee
        if ticket.status in ['new', 'open']:
            ticket.status = 'assigned'
        ticket.save()

        TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=f"Ticket assigned from {old_assignee} to {assignee.username} by {request.user.username}.",
            is_internal=True,
        )
        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"Assigned {ticket.ticket_number or f'TKT-{ticket.id}'} to {assignee.username}",
            changes={
                'assignee': {'from': old_assignee, 'to': assignee.username},
                'status': {'from': old_status, 'to': ticket.status},
            },
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )

        return Response({'message': 'Ticket assigned successfully.', 'assignee_id': assignee.id, 'assignee_name': assignee.username})

    @action(detail=True, methods=['post'], permission_classes=[CanWorkSupportTickets])
    def escalate(self, request, pk=None):
        ticket = self.get_object()
        reason = (request.data.get('reason') or '').strip()
        priority = request.data.get('priority', ticket.priority)
        impact = request.data.get('impact', ticket.severity)

        if not reason:
            return Response({'error': 'A reason is required to escalate.'}, status=status.HTTP_400_BAD_REQUEST)

        old_level = ticket.escalation_level or 0
        old_status = ticket.status
        old_priority = ticket.priority

        ticket.is_escalated = True
        ticket.escalation_level = min(3, old_level + 1)

        if ticket.escalation_level == 1:
            ticket.status = 'escalated_l1'
        elif ticket.escalation_level == 2:
            ticket.status = 'escalated_l2'
        else:
            ticket.status = 'escalated_l3'

        ticket.priority = priority
        ticket.severity = impact
        ticket.save()

        TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=f"ESCALATED to Level {ticket.escalation_level}. Priority: {priority}, Impact: {impact}. Reason: {reason}",
            is_internal=True,
        )
        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"Escalated {ticket.ticket_number or f'TKT-{ticket.id}'} to L{ticket.escalation_level}",
            changes={
                'escalation_level': {'from': old_level, 'to': ticket.escalation_level},
                'status': {'from': old_status, 'to': ticket.status},
                'priority': {'from': old_priority, 'to': ticket.priority},
                'reason': reason,
            },
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )

        return Response({'message': 'Ticket escalated successfully.', 'escalation_level': ticket.escalation_level, 'status': ticket.status})

    @action(detail=True, methods=['post'], permission_classes=[CanWorkSupportTickets])
    def resolve(self, request, pk=None):
        ticket = self.get_object()
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'error': 'A resolution note is required to resolve a ticket.'}, status=status.HTTP_400_BAD_REQUEST)

        old_status = ticket.status
        ticket.status = 'resolved'
        ticket.resolved_at = timezone.now()
        ticket.save()

        TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=f"RESOLVED: {reason}",
            is_internal=False,
        )
        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"Resolved {ticket.ticket_number or f'TKT-{ticket.id}'}",
            changes={'status': {'from': old_status, 'to': 'resolved'}, 'resolution_note': reason[:250]},
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )
        return Response({'message': 'Ticket resolved.'})

    @action(detail=True, methods=['post'], permission_classes=[CanWorkSupportTickets])
    def close(self, request, pk=None):
        ticket = self.get_object()
        if ticket.status != 'resolved':
            return Response({'error': 'Ticket must be resolved before closing.'}, status=status.HTTP_400_BAD_REQUEST)

        ticket.status = 'closed'
        ticket.closed_at = timezone.now()
        ticket.save()

        TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content="Ticket permanently CLOSED.",
            is_internal=True,
        )
        AuditLog.log_update(
            user=request.user,
            model_name='SupportTicket',
            object_id=ticket.id,
            object_repr=f"Closed {ticket.ticket_number or f'TKT-{ticket.id}'}",
            changes={'status': {'from': 'resolved', 'to': 'closed'}},
            tenant=ticket.tenant,
            ip_address=get_client_ip(request),
        )
        return Response({'message': 'Ticket closed.'})

    @action(detail=False, methods=['post'], permission_classes=[CanManageSupportQueue])
    def rebalance_queue(self, request):
        """
        Preview or apply workload-balanced assignment across active support agents.
        Restricted to Support Managers and Platform Superadmin (CAP_SUPPORT_MANAGE).
        """
        preview = bool(request.data.get('preview', True))
        reason = (request.data.get('reason') or '').strip()
        if not preview and len(reason) < 5:
            return Response(
                {'error': 'An audit justification of at least 5 characters is required to rebalance the queue.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        agents = _get_active_support_agents()
        if not agents:
            return Response({'error': 'No active support agents available for assignment.'}, status=status.HTTP_400_BAD_REQUEST)

        open_tickets = list(
            SupportTicket.objects.exclude(status__in=['resolved', 'closed'])
            .select_related('assignee', 'tenant')
            .order_by('-is_escalated', 'sla_resolution_at', 'created_at')
        )

        # Build mutable workload counts per agent
        counts = {a.id: 0 for a in agents}
        agent_by_id = {a.id: a for a in agents}
        for t in open_tickets:
            if t.assignee_id in counts:
                counts[t.assignee_id] += 1

        proposed_moves = []
        target_avg = len(open_tickets) / len(agents) if agents else 0

        # Step 1: assign unassigned tickets to least-loaded eligible agent
        for t in open_tickets:
            if t.assignee_id is None:
                best_id = min(counts, key=lambda aid: counts[aid])
                if counts[best_id] < AGENT_SHIFT_CAPACITY or len(agents) == 1:
                    counts[best_id] += 1
                    proposed_moves.append({
                        'ticket_id': t.id,
                        'ticket_number': t.ticket_number or f"TKT-{t.id}",
                        'subject': t.subject,
                        'tenant_name': t.tenant.name if t.tenant else 'Platform',
                        'priority': t.priority,
                        'from_assignee': None,
                        'from_assignee_name': 'Unassigned',
                        'to_assignee': best_id,
                        'to_assignee_name': agent_by_id[best_id].username,
                        'new_status': 'assigned' if t.status == 'new' else t.status,
                    })

        # Step 2: shed excess from heavily loaded agents (> ceil(target_avg) + 1) to under-loaded agents
        max_allowed = max(1, int(-(-target_avg // 1)) + 1)
        move_ticket_ids = {m['ticket_id'] for m in proposed_moves}
        for t in open_tickets:
            if t.id in move_ticket_ids or t.assignee_id not in counts:
                continue
            if counts[t.assignee_id] > max_allowed:
                least_id = min(counts, key=lambda aid: counts[aid])
                if counts[least_id] + 1 < counts[t.assignee_id]:
                    counts[t.assignee_id] -= 1
                    counts[least_id] += 1
                    proposed_moves.append({
                        'ticket_id': t.id,
                        'ticket_number': t.ticket_number or f"TKT-{t.id}",
                        'subject': t.subject,
                        'tenant_name': t.tenant.name if t.tenant else 'Platform',
                        'priority': t.priority,
                        'from_assignee': t.assignee_id,
                        'from_assignee_name': t.assignee.username if t.assignee else 'Unassigned',
                        'to_assignee': least_id,
                        'to_assignee_name': agent_by_id[least_id].username,
                        'new_status': 'assigned' if t.status == 'new' else t.status,
                    })

        if preview:
            return Response({
                'preview': True,
                'proposed_count': len(proposed_moves),
                'proposed_moves': proposed_moves,
                'projected_loads': [
                    {'id': a.id, 'name': a.username, 'role': _resolve_support_tier_label(a), 'projected_tickets': counts[a.id]}
                    for a in agents
                ],
            })

        if not proposed_moves:
            return Response({'preview': False, 'reassigned_count': 0, 'message': 'Queue is already balanced.'})

        with transaction.atomic():
            tickets_map = {
                t.id: t
                for t in SupportTicket.objects.select_for_update().filter(id__in=[m['ticket_id'] for m in proposed_moves])
            }
            for move in proposed_moves:
                t = tickets_map.get(move['ticket_id'])
                if not t:
                    continue
                old_status = t.status
                t.assignee_id = move['to_assignee']
                t.status = move['new_status']
                t.save(update_fields=['assignee', 'status', 'updated_at'])
                TicketMessage.objects.create(
                    ticket=t,
                    author=request.user,
                    content=f"Queue rebalance: moved from {move['from_assignee_name']} to {move['to_assignee_name']}. Reason: {reason}",
                    is_internal=True,
                )
                AuditLog.log_update(
                    user=request.user,
                    model_name='SupportTicket',
                    object_id=t.id,
                    object_repr=f"Rebalanced {t.ticket_number or f'TKT-{t.id}'} to {move['to_assignee_name']}",
                    changes={
                        'assignee': {'from': move['from_assignee_name'], 'to': move['to_assignee_name']},
                        'status': {'from': old_status, 'to': t.status},
                        'rebalance_reason': reason,
                    },
                    tenant=t.tenant,
                    ip_address=get_client_ip(request),
                )

        return Response({
            'preview': False,
            'reassigned_count': len(proposed_moves),
            'message': f"Rebalanced {len(proposed_moves)} ticket(s) across active support staff.",
        })

    @action(detail=True, methods=['post'], permission_classes=[CanUseImpersonation])
    def impersonate(self, request, pk=None):
        """Impersonation flow triggered from a support ticket by an L2/Manager."""
        ticket = self.get_object()
        reason = request.data.get('reason')

        if not reason:
            return Response({'error': 'A justification reason is required to start impersonation.'}, status=status.HTTP_400_BAD_REQUEST)

        from saas_platform.accounts.permissions import start_impersonation

        try:
            log = start_impersonation(
                request,
                ticket.tenant,
                f"Ticket {ticket.id}: {reason.strip()}",
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        ticket.linked_impersonation = log
        ticket.save(update_fields=['linked_impersonation'])

        TicketMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=f"IMPERSONATION SESSION STARTED. Reason: {reason}",
            is_internal=True,
        )

        return Response({'message': 'Impersonation approved and logged. You are now acting as the tenant.', 'impersonation_id': log.id})
