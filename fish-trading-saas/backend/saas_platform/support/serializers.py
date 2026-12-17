from rest_framework import serializers
from django.utils import timezone
from .models import SupportTicket, TicketMessage, TicketAttachment
from saas_platform.accounts.models_audit import AuditLog


class TicketMessageSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source='author.username', read_only=True)
    author_role = serializers.CharField(source='author.role', read_only=True)

    class Meta:
        model = TicketMessage
        fields = ['id', 'content', 'author', 'author_name', 'author_role', 'is_internal', 'created_at']
        read_only_fields = ['author', 'created_at']


class TicketAttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source='uploaded_by.username', read_only=True)
    filename = serializers.SerializerMethodField()
    file_url = serializers.SerializerMethodField()

    def get_filename(self, obj):
        name = getattr(obj.file, 'name', '') or ''
        return name.split('/')[-1] if name else f"attachment-{obj.id}"

    def get_file_url(self, obj):
        try:
            return obj.file.url
        except Exception:
            return None

    class Meta:
        model = TicketAttachment
        fields = ['id', 'filename', 'file_url', 'uploaded_by', 'uploaded_by_name', 'uploaded_at', 'message']
        read_only_fields = ['uploaded_by', 'uploaded_at']


def compute_ticket_sla_state(ticket, now=None):
    """Return structured SLA status ('within_sla' | 'approaching_sla' | 'breached' | 'resolved' | 'none')."""
    if now is None:
        now = timezone.now()

    if ticket.status in ('resolved', 'closed'):
        resolved_ref = ticket.resolved_at or ticket.closed_at or ticket.updated_at or now
        if ticket.sla_resolution_at and resolved_ref > ticket.sla_resolution_at:
            return 'breached'
        return 'resolved'

    if ticket.sla_breach_at:
        return 'breached'

    if not ticket.sla_resolution_at:
        return 'none'

    if now > ticket.sla_resolution_at:
        return 'breached'

    total_window = (ticket.sla_resolution_at - ticket.created_at).total_seconds() if ticket.created_at else 0
    remaining = (ticket.sla_resolution_at - now).total_seconds()
    if total_window > 0:
        elapsed_ratio = (total_window - remaining) / total_window
        if elapsed_ratio >= 0.75 or remaining <= 7200:
            return 'approaching_sla'
    elif remaining <= 7200:
        return 'approaching_sla'

    return 'within_sla'


class SupportTicketSerializer(serializers.ModelSerializer):
    tenant_name = serializers.CharField(source='tenant.name', read_only=True)
    creator_name = serializers.CharField(source='creator.username', read_only=True)
    assignee_name = serializers.CharField(source='assignee.username', read_only=True)
    assignee_role = serializers.CharField(source='assignee.role', read_only=True)
    messages = TicketMessageSerializer(many=True, read_only=True)
    attachments = TicketAttachmentSerializer(many=True, read_only=True)
    unread_message_count = serializers.SerializerMethodField()
    sla_status = serializers.SerializerMethodField()
    activity_logs = serializers.SerializerMethodField()

    def get_unread_message_count(self, obj):
        return obj.messages.count()

    def get_sla_status(self, obj):
        return compute_ticket_sla_state(obj)

    def get_activity_logs(self, obj):
        if not self.context.get('include_activity_logs'):
            return []
        logs = (
            AuditLog.objects.filter(model_name='SupportTicket', object_id=obj.id)
            .select_related('user')
            .order_by('-timestamp')[:25]
        )
        return [
            {
                'id': log.id,
                'action': log.action,
                'actor': log.user.username if log.user else 'System',
                'summary': log.object_repr,
                'changes': log.changes or {},
                'timestamp': log.timestamp,
            }
            for log in logs
        ]

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'ticket_number', 'tenant', 'tenant_name', 'creator', 'creator_name',
            'assignee', 'assignee_name', 'assignee_role', 'department', 'severity', 'category', 'sub_category',
            'issue_type', 'tags',
            'subject', 'description', 'priority', 'status',
            'sla_response_at', 'sla_resolution_at', 'first_response_at', 'closed_at',
            'is_escalated', 'escalation_level', 'affected_module', 'tenant_environment',
            'branch', 'linked_subscription',
            'sla_breach_at', 'sla_status', 'created_at', 'updated_at', 'resolved_at',
            'messages', 'attachments', 'activity_logs', 'unread_message_count'
        ]
        read_only_fields = [
            'ticket_number', 'tenant', 'creator', 'sla_response_at', 'sla_resolution_at',
            'first_response_at', 'closed_at', 'created_at', 'updated_at', 'resolved_at'
        ]
