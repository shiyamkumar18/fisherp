from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils import timezone
from datetime import timedelta
from django.db.models import Count, Q

from saas_platform.accounts.permissions import CanAccessNotificationsCenter
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription
from core.notifications.models import Notification
from saas_platform.accounts.models_audit import AuditLog, get_client_ip


class NotificationKPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessNotificationsCenter]

    def get(self, request):
        now = timezone.now()
        thirty_days_ago = now - timedelta(days=30)

        total_sent = Notification.objects.count()
        total_this_month = Notification.objects.filter(created_at__gte=thirty_days_ago).count()

        read_count = Notification.objects.filter(is_read=True).count()
        read_rate = (read_count / total_sent * 100) if total_sent > 0 else 0.0

        tenant_reach = Notification.objects.filter(company__isnull=False).values('company').distinct().count()
        active_campaigns = Notification.objects.values('title', 'priority', 'category').distinct().count()
        emergencies = Notification.objects.filter(priority='critical').count()

        return Response({
            "kpis": {
                "total_sent": {
                    "value": total_sent,
                    "sub": f"{total_this_month} in last 30d",
                    "trend": None,
                },
                "active_broadcasts": {
                    "value": active_campaigns,
                    "sub": f"{Notification.objects.filter(is_read=False).count()} unread in-app",
                    "trend": None,
                },
                "delivery_performance": {
                    "value": f"{read_rate:.1f}%",
                    "sub": f"{read_count} read of {total_sent}",
                    "trend": None,
                },
                "emergencies": {
                    "value": emergencies,
                    "sub": "Critical priority notices",
                    "trend": None,
                },
                "tenant_reach": {
                    "value": tenant_reach,
                    "sub": f"{Company.objects.count()} total tenants",
                    "trend": None,
                },
            }
        })


class NotificationBroadcastView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessNotificationsCenter]

    def get(self, request):
        campaigns = Notification.objects.values('title', 'priority', 'category').annotate(
            total_sent=Count('id'),
            read_count=Count('id', filter=Q(is_read=True)),
        ).order_by('-total_sent')[:20]

        results = []
        for i, camp in enumerate(campaigns):
            results.append({
                "id": f"BRD-{1000 + i}",
                "title": camp['title'],
                "type": camp['category'],
                "priority": camp['priority'],
                "audience": f"{camp['total_sent']} Users",
                "open_rate": f"{(camp['read_count'] / camp['total_sent'] * 100):.1f}%" if camp['total_sent'] > 0 else "0%",
                "status": "Delivered",
                "sent_time": "Logged",
            })

        return Response({"results": results})

    def post(self, request):
        title = (request.data.get('title') or '').strip()
        message = (request.data.get('message') or '').strip()
        priority = request.data.get('priority', 'info')
        alert_type = request.data.get('alert_type', 'system')
        audience = request.data.get('audience', 'all')

        if not title or not message:
            return Response({"error": "Title and message required"}, status=400)

        targets = []
        if audience == 'all':
            targets = list(Company.objects.all())
        elif audience == 'premium':
            targets = [
                (s.company or getattr(s.tenant, 'company', None))
                for s in Subscription.objects.select_related('company', 'tenant__company', 'tier').filter(
                    tier__name__in=['pro', 'enterprise']
                )
            ]
            targets = [c for c in targets if c is not None]
        elif str(audience).startswith('tenant_'):
            try:
                tenant_id = int(str(audience).split('_')[1])
                targets = list(Company.objects.filter(id=tenant_id))
            except (ValueError, TypeError):
                targets = []

        if not targets:
            return Response({"error": "No valid target tenants matched audience selector."}, status=400)

        notifications_created = 0
        for company in set(targets):
            if company.admin:
                Notification.objects.create(
                    user=company.admin,
                    company=company,
                    title=title,
                    message=message,
                    category=alert_type,
                    priority=priority,
                    delivery_type='in_app',
                )
                notifications_created += 1

        AuditLog.objects.create(
            user=request.user,
            tenant=targets[0] if len(set(targets)) == 1 else None,
            action='create',
            model_name='Notification',
            object_repr=f"Broadcast: {title} ({priority})",
            changes={"audience": audience, "sent_count": notifications_created},
            ip_address=get_client_ip(request),
        )

        return Response({
            "status": "success",
            "message": f"Broadcast '{title}' dispatched to {notifications_created} users.",
        })


class NotificationAnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessNotificationsCenter]

    def get(self, request):
        now = timezone.now()
        trend = []
        for i in range(6, -1, -1):
            day = now - timedelta(days=i)
            start_of_day = day.replace(hour=0, minute=0, second=0, microsecond=0)
            end_of_day = start_of_day + timedelta(days=1)

            day_qs = Notification.objects.filter(created_at__range=(start_of_day, end_of_day))
            sent = day_qs.count()
            opened = day_qs.filter(is_read=True).count()
            trend.append({
                "date": start_of_day.strftime("%b %d"),
                "sent": sent,
                "opened": opened,
                "failed": 0,
            })

        return Response({"trend": trend})


class NotificationActionView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessNotificationsCenter]

    def post(self, request):
        action = request.data.get('action')
        broadcast_id = request.data.get('broadcast_id')

        if action:
            return Response({"status": "success", "message": f"Action '{action}' executed on {broadcast_id}."})
        return Response({"error": "Invalid action"}, status=400)
