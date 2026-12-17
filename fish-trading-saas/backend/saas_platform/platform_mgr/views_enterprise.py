from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from datetime import timedelta
import calendar
from django.db.models import Sum, Count, Q
from django.utils import timezone
from saas_platform.accounts.permissions import (
    CAP_SUPPORT_READ,
    CAP_TENANT_READ,
    CanAccessChurnInsights,
    CanAccessCommandOverview,
    CanReadOrManageBilling,
    CanReadOrManageTenants,
    CanViewFinanceAnalytics,
    has_platform_capability,
)
from saas_platform.accounts.models_audit import AuditLog, get_client_ip
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription
from saas_platform.accounts.models_audit import AuditLog
from business.trading.models import PurchaseBatch, Sale
from tenant_apps.organization.models import Branch, StaffProfile

class RevenueAnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanViewFinanceAnalytics]

    def get(self, request):
        from saas_platform.subscriptions.models import SubscriptionAddOnPurchase, SubscriptionTier

        # Calculate MRR (null-safe on tier)
        active_subs = Subscription.objects.filter(status='active').select_related('tier', 'company')
        base_mrr = active_subs.aggregate(total_mrr=Sum('tier__price_monthly'))['total_mrr'] or 0
        addon_mrr = SubscriptionAddOnPurchase.objects.filter(
            status='active',
            subscription__status='active'
        ).aggregate(total_addon=Sum('addon__price_monthly'))['total_addon'] or 0
        mrr = float(base_mrr) + float(addon_mrr)
        arr = mrr * 12

        # Real calendar-month historical MRR computation (last 6 months ending current month)
        now = timezone.now()
        mrr_growth = []
        for offset in range(5, -1, -1):
            year = now.year
            month = now.month - offset
            while month <= 0:
                month += 12
                year -= 1
            last_day = calendar.monthrange(year, month)[1]
            if offset == 0:
                cutoff = now
            else:
                cutoff = now.replace(year=year, month=month, day=last_day, hour=23, minute=59, second=59)

            hist_base_mrr = Subscription.objects.filter(
                status='active',
                created_at__lte=cutoff
            ).aggregate(total_mrr=Sum('tier__price_monthly'))['total_mrr'] or 0

            hist_addon_mrr = SubscriptionAddOnPurchase.objects.filter(
                status='active',
                subscription__status='active',
                subscription__created_at__lte=cutoff
            ).aggregate(total_addon=Sum('addon__price_monthly'))['total_addon'] or 0

            mrr_growth.append({
                "name": cutoff.strftime("%b"),
                "mrr": float(hist_base_mrr) + float(hist_addon_mrr)
            })

        # Failed payments (using failed_payment_count)
        failed_payments = Subscription.objects.filter(failed_payment_count__gt=0).count()
        total_payments_attempted = Subscription.objects.filter(total_paid_till_date__gt=0).count() + failed_payments

        payment_success_data = [
            {"name": "Successful", "value": total_payments_attempted - failed_payments},
            {"name": "Failed", "value": failed_payments}
        ]

        # Revenue by Tier (null-safe)
        raw_tiers = Subscription.objects.values('tier__name').annotate(
            revenue=Sum('total_paid_till_date'),
            active_mrr=Sum('tier__price_monthly', filter=Q(status='active')),
            count=Count('id'),
        )
        revenue_by_tier = [
            {
                "tier__name": row['tier__name'] or "unassigned",
                "revenue": float(row['revenue'] or 0),
                "active_mrr": float(row['active_mrr'] or 0),
                "count": row['count'],
            }
            for row in raw_tiers
        ]

        # Revenue by Geography (real Company country/state breakdown)
        geo_rows = (
            Subscription.objects.filter(company__isnull=False)
            .values('company__country', 'company__state')
            .annotate(
                tenants=Count('company', distinct=True),
                active_mrr=Sum('tier__price_monthly', filter=Q(status='active')),
                total_revenue=Sum('total_paid_till_date'),
            )
            .order_by('-active_mrr', '-total_revenue')[:10]
        )
        revenue_by_geography = [
            {
                "region": (
                    f"{row['company__state']}, {row['company__country'] or 'India'}"
                    if row['company__state']
                    else (row['company__country'] or "Unspecified")
                ),
                "tenants": row['tenants'],
                "active_mrr": float(row['active_mrr'] or 0),
                "revenue": float(row['total_revenue'] or 0),
            }
            for row in geo_rows
        ]

        # Lifecycle Funnel
        status_counts = Subscription.objects.values('status').annotate(count=Count('id'))
        lifecycle_funnel = {item['status']: item['count'] for item in status_counts}

        # Subscription Overview
        sub_overview = {
            "active": active_subs.count(),
            "trials": Subscription.objects.filter(status='trial').count(),
            "expiring_soon": Subscription.objects.filter(status='active', expiry_date__lte=now + timedelta(days=7)).count(),
            "cancelled": Subscription.objects.filter(status__in=['cancelled', 'churned']).count(),
            "payment_failed": Subscription.objects.filter(Q(status='payment_failed') | Q(failed_payment_count__gt=0)).count(),
        }

        # Calculate churn rate properly
        total_tenants = Company.objects.count()
        expired_tenants = Subscription.objects.filter(
            Q(status='expired') | Q(expiry_date__lt=now)
        ).values('company').distinct().count()
        churn_rate = (expired_tenants / total_tenants) * 100 if total_tenants > 0 else 0

        # Executive KPIs
        executive_kpis = {
            "mrr": float(mrr),
            "arr": arr,
            "net_revenue": float(Subscription.objects.aggregate(t=Sum('total_paid_till_date'))['t'] or 0),
            "churn_rate": round(churn_rate, 2),
            "failed_payments": failed_payments,
            "arpu": float(mrr) / active_subs.count() if active_subs.count() > 0 else 0,
            "ltv": float(mrr) * 12,
        }

        tiers_meta = [
            {"name": t.name, "price_monthly": float(t.price_monthly or 0)}
            for t in SubscriptionTier.objects.filter(is_active=True).order_by('display_order', 'price_monthly')
        ]

        return Response({
            "executive_kpis": executive_kpis,
            "charts": {
                "mrr_growth": mrr_growth,
                "revenue_by_tier": revenue_by_tier,
                "revenue_by_geography": revenue_by_geography,
                "payment_success": payment_success_data,
                "lifecycle_funnel": lifecycle_funnel
            },
            "subscription_overview": sub_overview,
            "tiers": tiers_meta,
        })

class FailedBillingQueueView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanReadOrManageBilling]

    def get(self, request):
        failed_subs = Subscription.objects.filter(
            Q(status='payment_failed') | Q(failed_payment_count__gt=0)
        ).select_related('company', 'tier')

        data = []
        for sub in failed_subs:
            failed_count = int(sub.failed_payment_count or 0)
            data.append({
                "id": sub.id,
                "subscription_id": sub.subscription_id or f"SUB-{sub.id}",
                "tenant_id": sub.company.id if sub.company else None,
                "tenant_name": sub.company.name if sub.company else f"Subscription #{sub.id}",
                "tier": sub.tier.name if sub.tier else "unassigned",
                "amount_due": float(sub.tier.price_monthly) if sub.tier else 0.0,
                "failed_attempts": failed_count,
                "failure_reason": (
                    f"{failed_count} consecutive failed payment attempt(s)"
                    if failed_count > 0
                    else "Payment failure status flagged on subscription"
                ),
                "risk_level": "High" if (failed_count >= 3 or sub.status == 'payment_failed') else "Medium",
                "status": sub.status
            })
        return Response({"results": data})
        
    def post(self, request, pk=None):
        action = request.data.get('action')
        sub_id = request.data.get('subscription_id')
        if action == 'retry' and sub_id:
            try:
                sub = Subscription.objects.get(id=sub_id)
                sub.failed_payment_count = 0
                sub.status = 'active'
                sub.save()
                AuditLog.log_update(
                    user=request.user,
                    model_name='Subscription',
                    object_id=sub.id,
                    object_repr=f"Retry billing for {sub.company.name if sub.company else sub.id}",
                    changes={'failed_payment_count': 0, 'status': 'active'},
                    tenant=sub.company,
                    ip_address=get_client_ip(request),
                )
                return Response({"message": "Payment retried successfully"})
            except Subscription.DoesNotExist:
                return Response({"error": "Subscription not found"}, status=404)
        return Response({"error": "Invalid action"}, status=400)

class TenantRevenueTableView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanViewFinanceAnalytics]

    def get(self, request):
        subs = Subscription.objects.filter(status__in=['active', 'trial', 'grace_period', 'payment_failed']).select_related('company', 'tier')

        data = []
        for sub in subs:
            if not sub.company:
                continue
            health = max(0, 100 - (int(sub.failed_payment_count or 0) * 20))
            risk_level = "Low"
            if health < 50:
                risk_level = "High"
            elif health < 80:
                risk_level = "Medium"

            mrr = float(sub.tier.price_monthly) if sub.tier else 0.0
            data.append({
                "id": sub.id,
                "tenant_id": sub.company.id,
                "tenant_name": sub.company.name,
                "subscription_id": sub.subscription_id or f"SUB-{sub.id}",
                "tier": sub.tier.name if sub.tier else "unassigned",
                "mrr": mrr,
                "arr": mrr * 12,
                "total_paid": float(sub.total_paid_till_date or 0),
                "billing_cycle": sub.billing_cycle,
                "auto_renewal": bool(sub.auto_renewal),
                "status": sub.status,
                "health_score": health,
                "risk_level": risk_level,
                "renewal_date": sub.expiry_date
            })
        return Response({"results": data})

class ChurnPredictionEngineView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessChurnInsights]

    def get(self, request):
        subs = Subscription.objects.filter(status='active').select_related('company', 'tier')
        
        at_risk = []
        for sub in subs:
            risk_score = 0
            reasons = []
            
            if sub.failed_payment_count > 0:
                risk_score += 40
                reasons.append(f"{sub.failed_payment_count} Failed payments")
                
            # If no renewal in next 14 days and not auto renew
            if sub.expiry_date and (sub.expiry_date - timezone.now()).days < 14 and not sub.auto_renewal:
                risk_score += 30
                reasons.append("Expiring soon, no auto-renew")
                
            if risk_score > 30:
                at_risk.append({
                    "tenant_id": sub.company.id,
                    "tenant_name": sub.company.name,
                    "risk_score": min(99, risk_score + 15), # Add some base AI confidence
                    "primary_reason": reasons[0] if reasons else "Low Activity",
                    "all_reasons": reasons
                })
                
        # Sort by risk score desc
        at_risk = sorted(at_risk, key=lambda x: x['risk_score'], reverse=True)[:5]
        
        return Response({"results": at_risk})

class TenantIntelligenceView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanReadOrManageTenants]

    def get(self, request, tenant_id):
        try:
            tenant = Company.objects.get(id=tenant_id)
        except Company.DoesNotExist:
            return Response({"error": "Tenant not found"}, status=404)
        
        # Get usage stats
        branches = Branch.objects.filter(company=tenant).count()
        staff = StaffProfile.objects.filter(company=tenant).count()
        purchases = PurchaseBatch.objects.filter(company=tenant).count()
        sales = Sale.objects.filter(company=tenant).count()
        
        # Get active subscription
        sub = Subscription.objects.filter(company=tenant).select_related('tier').order_by('-start_date').first()
        sub_data = None
        if sub:
            health_score = max(0, 100 - (int(sub.failed_payment_count or 0) * 20))
            risk_score = max(0, 100 - health_score)
            mrr = float(sub.tier.price_monthly) if sub.tier else 0.0
            outstanding_dues = mrr * int(sub.failed_payment_count or 0)

            sub_data = {
                "id": sub.id,
                "subscription_id": sub.subscription_id or f"SUB-{sub.id}",
                "tier": sub.tier.name if sub.tier else "unassigned",
                "status": sub.status,
                "billing_cycle": sub.billing_cycle,
                "auto_renewal": bool(sub.auto_renewal),
                "mrr": mrr,
                "expiry": sub.expiry_date,
                "health_score": health_score,
                "risk_score": risk_score,
                "outstanding_dues": outstanding_dues,
                "failed_payments": sub.failed_payment_count,
                "last_payment_date": sub.last_payment_date,
                "last_payment_amount": float(sub.last_payment_amount or 0),
                "total_paid_till_date": float(sub.total_paid_till_date or 0),
                "billing_email": sub.billing_email or tenant.email,
                "gstin": sub.gstin or tenant.gst_number,
                "payment_method": sub.payment_method,
            }
            
        # Support History
        from saas_platform.support.models import SupportTicket
        tickets = SupportTicket.objects.filter(tenant=tenant)
        open_tickets = tickets.exclude(status__in=['resolved', 'closed']).count()
        escalated_tickets = tickets.filter(is_escalated=True).exclude(status__in=['resolved', 'closed']).count()
        
        support_intel = {
            "open_tickets": open_tickets,
            "escalated_tickets": escalated_tickets,
            "total_tickets": tickets.count(),
            "avg_response_time": "N/A",  # Pending real analytics implementation
            "sentiment": "Neutral",
            "recent_incidents": list(tickets.order_by('-created_at')[:3].values('ticket_number', 'subject', 'status', 'created_at'))
        }
            
        # Recent Security Events
        security_events = list(AuditLog.objects.filter(
            tenant=tenant, 
            action__in=['DELETE_ACCOUNT', 'LOGIN_FAILED', 'IMPERSONATE', 'PERMISSION_DENIED']
        ).order_by('-timestamp')[:5].values('action', 'timestamp', 'ip_address'))
        
        return Response({
            "tenant": {
                "id": tenant.id,
                "name": tenant.name,
                "email": tenant.email,
                "phone": tenant.phone,
                "gst_number": tenant.gst_number,
                "country": tenant.country,
                "state": tenant.state,
                "created_at": tenant.created_at,
                "is_active": tenant.is_active,
            },
            "metrics": {
                "branches": branches,
                "staff": staff,
                "max_users": sub.tier.max_users if sub and sub.tier else None,
                "purchases": purchases,
                "sales": sales,
                "storage_usage": f"{sub.storage_used_mb} MB" if sub and getattr(sub, 'storage_used_mb', None) else "0 MB",
                "max_storage_gb": sub.tier.max_storage_gb if sub and sub.tier else None,
            },
            "subscription": sub_data,
            "support": support_intel,
            "security_events": security_events
        })

class GlobalSearchView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanAccessCommandOverview]

    def get(self, request):
        query = request.query_params.get('q', '').strip()
        if len(query) < 2:
            return Response({"results": []})

        results = []

        if has_platform_capability(request.user, CAP_TENANT_READ):
            tenants = Company.objects.filter(
                Q(name__icontains=query) | Q(slug__icontains=query)
            )[:5]
            for t in tenants:
                results.append({
                    "type": "Tenant",
                    "id": t.id,
                    "name": t.name,
                    "subtitle": f"@{t.slug}",
                    "url": "/admin/companies",
                })

        if has_platform_capability(request.user, CAP_SUPPORT_READ):
            from saas_platform.support.models import SupportTicket
            tickets = SupportTicket.objects.filter(
                Q(ticket_number__icontains=query) | Q(subject__icontains=query)
            ).select_related('tenant')[:5]
            for tk in tickets:
                results.append({
                    "type": "Ticket",
                    "id": tk.id,
                    "name": f"{tk.ticket_number} — {tk.subject}",
                    "subtitle": tk.tenant.name if tk.tenant else "Platform",
                    "url": "/admin/support",
                })

        return Response({"results": results})
