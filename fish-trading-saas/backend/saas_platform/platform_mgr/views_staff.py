from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Count, Q
from django.utils import timezone
from datetime import timedelta
from django.contrib.auth import get_user_model

from saas_platform.accounts.permissions import CanManageSupportTeam, IsPlatformOperator
from saas_platform.accounts.models import PlatformStaffInvite, PLATFORM_ROLES, ROLE_HIERARCHY
from saas_platform.accounts.models_audit import AuditLog, get_client_ip
from saas_platform.permissions.registry import LEGACY_PLATFORM_ROLE_MAP, can_assign_platform_role
from saas_platform.support.models import SupportTicket

User = get_user_model()


def _platform_staff_queryset():
    return User.objects.filter(Q(role__in=PLATFORM_ROLES) | Q(is_superuser=True))


class StaffKPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageSupportTeam]

    def get(self, request):
        now = timezone.now()

        # Total Staff metrics
        staff_qs = _platform_staff_queryset()
        total_active = staff_qs.filter(is_active=True, is_suspended=False).count()
        total_inactive = staff_qs.filter(Q(is_active=False) | Q(is_suspended=True)).count()

        # Pending invites
        pending_invites = PlatformStaffInvite.objects.filter(status='pending', expires_at__gt=now).count()
        expired_invites = PlatformStaffInvite.objects.filter(status='pending', expires_at__lte=now).count()

        # Support Health (real ticket stats)
        l1_count = sum(1 for u in staff_qs if u.role == 'platform_support' and 'support_l1' in (u.permission_groups or []))
        l2_count = sum(
            1 for u in staff_qs
            if (u.role == 'platform_support' and 'support_l1' not in (u.permission_groups or []))
            or (u.role == 'platform_operations' and 'support_management' in (u.permission_groups or []))
        )
        assigned_tickets = SupportTicket.objects.filter(assignee__in=staff_qs).exclude(status__in=['resolved', 'closed']).count()
        resolved_tickets = SupportTicket.objects.filter(assignee__in=staff_qs, status__in=['resolved', 'closed']).count()
        total_sla = SupportTicket.objects.filter(sla_breach_at__isnull=False).count()
        breached = SupportTicket.objects.filter(sla_breach_at__isnull=False, sla_breach_at__lt=now).exclude(status__in=['resolved', 'closed']).count()
        sla_pct = round(((total_sla - breached) / total_sla) * 100, 1) if total_sla > 0 else None

        # Access Risk
        failed_logins = staff_qs.filter(failed_login_attempts__gt=0).count()
        no_mfa = staff_qs.filter(two_factor_enabled=False).count()

        return Response({
            "kpis": {
                "total_staff": {
                    "value": total_active,
                    "sub": f"{total_inactive} inactive • {pending_invites} invited",
                    "trend": None,
                },
                "support_health": {
                    "value": f"{sla_pct}%" if sla_pct is not None else "N/A",
                    "sub": f"{l1_count} L1 • {l2_count} L2/Support agents",
                    "trend": None,
                },
                "productivity": {
                    "value": assigned_tickets,
                    "sub": f"Open assigned • {resolved_tickets} resolved",
                    "trend": None,
                },
                "access_risk": {
                    "value": failed_logins + no_mfa,
                    "sub": f"{failed_logins} failed logins • {no_mfa} no MFA",
                    "trend": None,
                },
                "pending_invites": {
                    "value": pending_invites,
                    "sub": f"{expired_invites} expired",
                    "trend": None,
                },
            }
        })


class StaffDirectoryView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageSupportTeam]

    def get(self, request):
        staff = list(_platform_staff_queryset())
        staff.sort(key=lambda u: (-u.role_level, u.username))

        open_counts = dict(
            SupportTicket.objects.filter(assignee__in=staff)
            .exclude(status__in=['resolved', 'closed'])
            .values_list('assignee_id')
            .annotate(c=Count('id'))
        )

        role_labels = dict(User._meta.get_field('role').choices)
        results = []
        for user in staff:
            sec_score = 100 - (user.failed_login_attempts * 10) - (0 if user.two_factor_enabled else 20)
            results.append({
                "id": user.id,
                "name": f"{user.first_name} {user.last_name}".strip() or user.username,
                "email": user.email,
                "role": role_labels.get(user.role, user.role),
                "role_key": user.role,
                "permission_groups": user.permission_groups or [],
                "legacy_role": user.legacy_role,
                "department": user.department or "Operations",
                "status": "Suspended" if user.is_suspended else ("Active" if user.is_active else "Inactive"),
                "mfa_enabled": user.two_factor_enabled,
                "last_active": user.last_login.strftime("%b %d, %Y %H:%M") if user.last_login else "Never",
                "open_tickets": open_counts.get(user.id, 0),
                "security_score": max(0, sec_score),
            })

        return Response({"results": results})


class StaffHierarchyView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageSupportTeam]

    def get(self, request):
        staff = list(_platform_staff_queryset())
        staff.sort(key=lambda u: (-u.role_level, u.username))

        hierarchy = {
            "Leadership": [],
            "Management": [],
            "Engineering & Finance": [],
            "Support Operations": []
        }

        role_labels = dict(User._meta.get_field('role').choices)
        for user in staff:
            name = f"{user.first_name} {user.last_name}".strip() or user.username
            role_display = role_labels.get(user.role, user.role)
            node = {
                "id": user.id,
                "name": name,
                "role": role_display,
                "permission_groups": user.permission_groups or [],
            }

            if user.role == 'platform_superadmin' or user.is_superuser:
                hierarchy["Leadership"].append(node)
            elif user.role == 'platform_operations':
                hierarchy["Management"].append(node)
            elif user.role in ('platform_devops', 'platform_finance'):
                hierarchy["Engineering & Finance"].append(node)
            else:
                hierarchy["Support Operations"].append(node)

        return Response({"hierarchy": hierarchy})


class StaffInviteView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsPlatformOperator]

    def get(self, request):
        invites = PlatformStaffInvite.objects.all().order_by('-created_at')[:50]
        results = []
        role_labels = dict(User._meta.get_field('role').choices)
        for inv in invites:
            inv_status = inv.status
            if inv_status == 'pending' and inv.is_expired():
                inv_status = 'expired'

            results.append({
                "id": inv.id,
                "email": inv.email,
                "role": role_labels.get(inv.role, inv.role),
                "role_key": inv.role,
                "permission_groups": inv.permission_groups or [],
                "department": inv.department,
                "status": inv_status,
                "created_at": inv.created_at.strftime("%b %d, %Y")
            })
        return Response({"results": results})

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        raw_role = (request.data.get('role') or '').strip()
        permission_groups = request.data.get('permission_groups')
        department = (request.data.get('department') or 'Operations').strip()

        if not email or not raw_role:
            return Response({"error": "Email and role are required."}, status=400)

        canonical_role, mapped_groups = LEGACY_PLATFORM_ROLE_MAP.get(raw_role, (raw_role, ()))
        if permission_groups is None:
            permission_groups = list(mapped_groups)

        allowed, err = can_assign_platform_role(request.user, canonical_role, target_groups=permission_groups)
        if not allowed:
            return Response({"error": err}, status=400)

        if User.objects.filter(email__iexact=email).exists():
            return Response({"error": "A user with this email already exists."}, status=400)

        PlatformStaffInvite.objects.filter(email__iexact=email, status='pending').delete()
        invite = PlatformStaffInvite.objects.create(
            email=email,
            role=canonical_role,
            permission_groups=permission_groups or [],
            department=department,
            invited_by=request.user,
            expires_at=timezone.now() + timedelta(days=7),
        )
        AuditLog.log_create(
            user=request.user,
            model_name='PlatformStaffInvite',
            object_id=invite.id,
            object_repr=f"{email} ({canonical_role})",
            ip_address=get_client_ip(request),
        )
        return Response({
            "status": "success",
            "message": f"Invited {email} as {canonical_role}",
            "invite_id": invite.id,
            "role": canonical_role,
            "permission_groups": invite.permission_groups,
        })

    def delete(self, request):
        invite_id = request.data.get('invite_id') or request.query_params.get('invite_id')
        invite = PlatformStaffInvite.objects.filter(id=invite_id).first()
        if not invite:
            return Response({"error": "Invite not found"}, status=404)
        invite.status = 'revoked'
        invite.save(update_fields=['status', 'updated_at'])
        AuditLog.log_update(
            user=request.user,
            model_name='PlatformStaffInvite',
            object_id=invite.id,
            object_repr=invite.email,
            changes={'status': 'revoked'},
            ip_address=get_client_ip(request),
        )
        return Response({"status": "success", "message": f"Revoked invitation for {invite.email}."})


class StaffActionView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsPlatformOperator]

    def post(self, request):
        action = request.data.get('action')
        user_id = request.data.get('user_id')

        if not action or not user_id:
            return Response({"error": "Action and user_id required"}, status=400)

        try:
            target_user = _platform_staff_queryset().get(id=user_id)
        except User.DoesNotExist:
            return Response({"error": "Platform user not found"}, status=404)

        if str(target_user.id) == str(request.user.id):
            return Response({"error": "Cannot execute staff action on your own active session."}, status=403)

        if target_user.is_superuser and not request.user.is_superuser:
            return Response({"error": "Cannot modify superuser"}, status=403)

        if action == 'suspend':
            target_user.is_suspended = not target_user.is_suspended
            target_user.save(update_fields=['is_suspended'])
            if target_user.is_suspended:
                target_user.revoke_sessions()
            state = "suspended" if target_user.is_suspended else "unsuspended"
            AuditLog.log_update(
                user=request.user,
                model_name='User',
                object_id=target_user.id,
                object_repr=f"Staff {state}: {target_user.username}",
                changes={'is_suspended': target_user.is_suspended},
                ip_address=get_client_ip(request),
            )
            return Response({"status": "success", "message": f"User {target_user.username} has been {state}."})

        elif action == 'force_logout':
            target_user.revoke_sessions()
            AuditLog.log_update(
                user=request.user,
                model_name='User',
                object_id=target_user.id,
                object_repr=f"Staff force logout: {target_user.username}",
                changes={'action': 'force_logout'},
                ip_address=get_client_ip(request),
            )
            return Response({"status": "success", "message": f"Force logged out {target_user.username} from all devices."})

        elif action == 'update_access':
            raw_role = (request.data.get('role') or target_user.role).strip()
            canonical_role, mapped_groups = LEGACY_PLATFORM_ROLE_MAP.get(raw_role, (raw_role, ()))
            permission_groups = request.data.get('permission_groups')
            if permission_groups is None:
                permission_groups = list(mapped_groups) if raw_role in LEGACY_PLATFORM_ROLE_MAP else list(target_user.permission_groups or [])

            allowed, err = can_assign_platform_role(request.user, canonical_role, target_groups=permission_groups)
            if not allowed:
                return Response({"error": err}, status=400)

            prev_role = target_user.role
            prev_groups = list(target_user.permission_groups or [])
            target_user.role = canonical_role
            target_user.permission_groups = list(permission_groups or [])
            target_user.save()
            target_user.revoke_sessions()
            AuditLog.log_update(
                user=request.user,
                model_name='User',
                object_id=target_user.id,
                object_repr=f"Updated platform access: {target_user.username}",
                changes={
                    'role': {'from': prev_role, 'to': canonical_role},
                    'permission_groups': {'from': prev_groups, 'to': target_user.permission_groups},
                },
                ip_address=get_client_ip(request),
            )
            return Response({
                "status": "success",
                "message": f"Updated access for {target_user.username} ({canonical_role}). Active sessions revoked.",
            })

        return Response({"error": f"Unsupported action '{action}'"}, status=400)
