from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils import timezone
from datetime import timedelta
from django.db.models import Count, Sum, Q

from saas_platform.accounts.permissions import (
    CanAccessGrowthAnalytics,
    CanAccessOnboardingOrCS,
    IsPlatformOperator,
)
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription, SubscriptionTier
from saas_platform.accounts.models_audit import AuditLog, get_client_ip


def _resolve_company(sub):
    if getattr(sub, 'company_id', None) and sub.company:
        return sub.company
    if getattr(sub, 'tenant_id', None) and getattr(sub.tenant, 'company', None):
        return sub.tenant.company
    return None


def _sub_monthly_value(sub):
    if getattr(sub, 'price', None) and float(sub.price) > 0:
        return float(sub.price)
    if getattr(sub, 'tier', None) and getattr(sub.tier, 'price_monthly', None):
        return float(sub.tier.price_monthly)
    return 0.0


class GrowthKPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessOnboardingOrCS]

    def get(self, request):
        now = timezone.now()
        thirty_days_ago = now - timedelta(days=30)
        prev_thirty_days = thirty_days_ago - timedelta(days=30)

        total_tenants = Company.objects.count()
        new_signups = Company.objects.filter(created_at__gte=thirty_days_ago).count()
        prev_signups = Company.objects.filter(created_at__gte=prev_thirty_days, created_at__lt=thirty_days_ago).count()
        signup_trend = (
            round(((new_signups - prev_signups) / prev_signups) * 100, 1)
            if prev_signups > 0 else None
        )

        active_subs = Subscription.objects.filter(status='active').select_related('tier')
        active_paying = sum(1 for s in active_subs if _sub_monthly_value(s) > 0)
        total_mrr = sum(_sub_monthly_value(s) for s in active_subs)

        churn_risk = Subscription.objects.filter(
            status__in=['payment_failed', 'grace_period']
        ).count()
        expiring_soon = Subscription.objects.filter(
            status='active',
            expiry_date__gte=now,
            expiry_date__lte=now + timedelta(days=7),
        ).count()

        return Response({
            "kpis": {
                "total_tenants": {
                    "value": total_tenants,
                    "trend": signup_trend,
                    "sub": f"{new_signups} new this month",
                },
                "new_signups": {
                    "value": new_signups,
                    "trend": signup_trend,
                    "sub": f"{prev_signups} in prior 30d",
                },
                "active_paying": {
                    "value": active_paying,
                    "trend": None,
                    "sub": f"of {active_subs.count()} active subscriptions",
                },
                "churn_risk": {
                    "value": churn_risk,
                    "trend": None,
                    "sub": f"{expiring_soon} expiring within 7d",
                },
                "mrr": {
                    "value": round(total_mrr, 2),
                    "trend": None,
                    "sub": f"{active_paying} paid plans active",
                },
            }
        })


class GrowthFunnelView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessGrowthAnalytics]

    def get(self, request):
        total_signups = Company.objects.count()
        activated = Subscription.objects.filter(status__in=['active', 'trial']).values('company').distinct().count()
        paid_subs = [s for s in Subscription.objects.filter(status='active').select_related('tier') if _sub_monthly_value(s) > 0]
        paid = len({s.company_id for s in paid_subs if s.company_id})

        funnel = [
            {"stage": "Registered", "value": total_signups, "conversion": "100%" if total_signups else "0%", "color": "#8b5cf6"},
            {
                "stage": "Provisioned",
                "value": activated,
                "conversion": f"{(activated / total_signups * 100):.1f}%" if total_signups else "0%",
                "color": "#10b981",
            },
            {
                "stage": "Paid",
                "value": paid,
                "conversion": f"{(paid / activated * 100):.1f}%" if activated else "0%",
                "color": "#f59e0b",
            },
        ]

        now = timezone.now()
        trend = []
        for i in range(5, -1, -1):
            month_end = now - timedelta(days=30 * i)
            month_subs = Subscription.objects.filter(
                status='active',
                created_at__lte=month_end,
            ).select_related('tier')
            month_mrr = sum(_sub_monthly_value(s) for s in month_subs)
            trend.append({
                "month": month_end.strftime("%b"),
                "mrr": round(month_mrr, 2),
            })

        return Response({
            "funnel": funnel,
            "mrr_trend": trend,
        })


class TenantLifecycleKanbanView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessOnboardingOrCS]

    def get(self, request):
        kanban = {
            "lead": [],
            "onboarding": [],
            "active": [],
            "at_risk": [],
            "churned": [],
        }

        subs = Subscription.objects.select_related('company', 'tenant', 'tenant__company', 'tier').all()
        for sub in subs:
            company = _resolve_company(sub)
            if not company:
                continue

            card = {
                "id": company.id,
                "name": company.name,
                "plan": sub.tier.name if sub.tier else "None",
                "mrr": _sub_monthly_value(sub),
                "signup_date": company.created_at.strftime("%b %d, %Y") if company.created_at else "",
            }

            if sub.status == 'active':
                kanban["active"].append(card)
            elif sub.status in ['grace_period', 'payment_failed']:
                kanban["at_risk"].append(card)
            elif sub.status in ['churned', 'cancelled', 'expired', 'suspended']:
                kanban["churned"].append(card)
            elif sub.status == 'trial':
                kanban["onboarding"].append(card)
            else:
                kanban["lead"].append(card)

        return Response({"board": kanban})


class ActionableTenantTableView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessOnboardingOrCS]

    def get(self, request):
        subs = Subscription.objects.select_related('company', 'tenant', 'tenant__company', 'tier').order_by('-created_at')
        seen_companies = set()
        results = []
        for sub in subs:
            company = _resolve_company(sub)
            if not company or company.id in seen_companies:
                continue
            seen_companies.add(company.id)

            risk = "Healthy"
            if sub.status in ['payment_failed', 'grace_period', 'suspended']:
                risk = "Critical"
            elif sub.status == 'trial' and sub.trial_end and sub.trial_end < (timezone.now() + timedelta(days=3)):
                risk = "Warning"

            last_log = AuditLog.objects.filter(tenant=company).order_by('-timestamp').values_list('timestamp', flat=True).first()
            results.append({
                "id": company.id,
                "name": company.name,
                "plan": sub.tier.name if sub.tier else "None",
                "mrr": _sub_monthly_value(sub),
                "status": sub.status,
                "risk_level": risk,
                "users": company.users.count(),
                "last_active": last_log.isoformat() if last_log else None,
            })

        return Response({"results": results})

    def post(self, request):
        action = request.data.get('action')
        tenant_id = request.data.get('tenant_id')

        if not tenant_id:
            return Response({"error": "tenant_id required"}, status=400)

        company = Company.objects.filter(id=tenant_id).first()
        if not company:
            return Response({"error": "Tenant not found"}, status=404)

        if action == 'suspend':
            if not IsPlatformOperator().has_permission(request, self):
                return Response({"error": "Only Platform Operators can suspend tenants."}, status=403)
            sub = Subscription.objects.filter(Q(company=company) | Q(tenant__company=company), status='active').first()
            if sub:
                sub.status = 'suspended'
                sub.save(update_fields=['status'])
                AuditLog.log_update(
                    user=request.user,
                    model_name='Subscription',
                    object_id=sub.id,
                    object_repr=f"Suspended {company.name}",
                    changes={'status': 'suspended', 'source': 'growth_table'},
                    tenant=company,
                    ip_address=get_client_ip(request),
                )
                return Response({"status": "success", "message": f"Tenant {company.name} suspended."})
            return Response({"error": "Active subscription not found"}, status=404)

        if action == 'notify':
            from core.notifications.models import Notification
            if company.admin:
                Notification.objects.create(
                    user=company.admin,
                    company=company,
                    title="Workspace Follow-up",
                    message=request.data.get("message") or "Our customer success & onboarding team checked in on your workspace setup.",
                    category="system",
                    priority="info",
                    delivery_type="in_app",
                )
            AuditLog.log_create(
                user=request.user,
                model_name='Notification',
                object_repr=f"Onboarding/CS outreach to {company.name}",
                tenant=company,
                ip_address=get_client_ip(request),
            )
            return Response({"status": "success", "message": f"Notification dispatched to {company.name}."})

        return Response({"error": "Invalid action"}, status=400)


class PlanPerformanceView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessGrowthAnalytics]

    def get(self, request):
        tiers = SubscriptionTier.objects.all().order_by('display_order')
        results = []

        for tier in tiers:
            active_qs = Subscription.objects.filter(tier=tier, status='active')
            count = active_qs.count()
            total_tier_subs = Subscription.objects.filter(tier=tier).count()
            churned_tier_subs = Subscription.objects.filter(tier=tier, status__in=['churned', 'cancelled', 'expired']).count()
            churn_pct = round((churned_tier_subs / total_tier_subs) * 100, 1) if total_tier_subs > 0 else 0.0
            results.append({
                "plan": tier.name.capitalize(),
                "tenants": count,
                "mrr": float(tier.price_monthly or 0) * count,
                "growth": None,
                "churn": churn_pct,
            })

        return Response({"results": results})


class GrowthActionCenterView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessOnboardingOrCS]

    def get(self, request):
        failed_count = Subscription.objects.filter(status='payment_failed').count()
        trial_expiring = Subscription.objects.filter(
            status='trial',
            trial_end__lte=timezone.now() + timedelta(days=3),
        ).count()

        actions = []
        if failed_count > 0:
            actions.append({
                "title": f"{failed_count} tenants have failed payments",
                "action": "Review billing queue",
                "priority": "High",
            })
        if trial_expiring > 0:
            actions.append({
                "title": f"{trial_expiring} trial workspaces expiring within 3 days",
                "action": "Send onboarding check-in",
                "priority": "Medium",
            })

        if not actions:
            actions.append({
                "title": "All active tenant subscriptions are healthy",
                "action": "Monitor workspace activity",
                "priority": "Low",
            })

        return Response({"actions": actions})
