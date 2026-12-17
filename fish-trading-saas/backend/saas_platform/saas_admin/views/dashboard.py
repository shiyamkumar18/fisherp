"""
Platform Manager Views
======================

Comprehensive platform-level management for SaaS operations.
Provides tenant management, subscription control, impersonation,
support tools, and audit logging.

Security:
- All views require platform_operator role
- Impersonation requires reason (logged)
- All actions are audit logged
- No business data visible without impersonation
"""

from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Count, Sum, Q, Max
from django.db.models.functions import ExtractHour, ExtractWeekDay
from django.utils import timezone
from django.contrib.auth import get_user_model
from django.core.paginator import Paginator
from django.core.exceptions import ValidationError, ObjectDoesNotExist
from decimal import Decimal
from datetime import timedelta
import secrets
import string

from saas_platform.accounts.permissions import (
    CAP_FINANCE_READ,
    CAP_BILLING_READ,
    CanAccessCommandOverview,
    has_platform_capability,
)
from saas_platform.accounts.models import PLATFORM_ROLES
from saas_platform.accounts.models_audit import AuditLog, ImpersonationLog, get_client_ip
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription, SubscriptionTier
from saas_platform.support.models import SupportTicket

User = get_user_model()


class PlatformDashboardView(APIView):
    """
    Global platform analytics dashboard.
    
    Shows SaaS KPIs without exposing tenant business data.
    
    ✅ Shows:
    - Total tenants, active tenants, expired tenants
    - MRR (Monthly Recurring Revenue)
    - Annual revenue projection
    - New signups this month
    - Churn rate
    - Average users per tenant
    - Total API calls, storage usage
    
    ❌ Does NOT show:
    - Tenant profit data
    - Tenant customer list
    - Tenant supplier data
    """
    permission_classes = [permissions.IsAuthenticated, CanAccessCommandOverview]
    
    def get(self, request):
        now = timezone.now()
        thirty_days_ago = now - timedelta(days=30)
        
        # ===== TENANT STATS =====
        total_tenants = Company.objects.count()
        
        # Get active subscriptions (distinct by company)
        active_subscriptions = Subscription.objects.filter(
            status='active',
            expiry_date__gte=now
        )
        active_tenants = active_subscriptions.values('company').distinct().count()
        
        expired_tenants = Subscription.objects.filter(
            Q(status='expired') |  # noqa: W504
            Q(expiry_date__lt=now)
        ).values('company').distinct().count()
        
        suspended_tenants = Subscription.objects.filter(status='suspended').values('company').distinct().count()
        
        # ===== REVENUE STATS =====
        # Single conditional aggregation instead of iterating monthly & yearly querysets
        rev_agg = active_subscriptions.aggregate(
            monthly_mrr=Sum('tier__price_monthly', filter=Q(billing_cycle='monthly')),
            yearly_arr=Sum('tier__price_yearly', filter=Q(billing_cycle='yearly')),
        )
        monthly_mrr = rev_agg['monthly_mrr'] or Decimal('0.00')
        yearly_arr = rev_agg['yearly_arr'] or Decimal('0.00')
        mrr = float(monthly_mrr + (yearly_arr / Decimal('12')))
        yearly_projection = float((monthly_mrr * Decimal('12')) + yearly_arr)
        
        # ===== GROWTH STATS =====
        # New signups this month
        new_signups_this_month = Company.objects.filter(
            created_at__gte=thirty_days_ago
        ).count()
        
        # New signups last month (for churn calculation)
        last_month_start = thirty_days_ago - timedelta(days=30)
        new_signups_last_month = Company.objects.filter(
            created_at__gte=last_month_start,
            created_at__lt=thirty_days_ago
        ).count()
        
        # Churn rate calculation
        if total_tenants > 0:
            churn_rate = (expired_tenants / total_tenants) * 100
        else:
            churn_rate = 0
        
        # ===== USAGE STATS =====
        # Total users across all tenants
        total_users = User.objects.filter(
            role__in=['tenant_admin', 'accountant', 'trader', 'store', 'sales_staff', 'store_accounts']
        ).count()
        
        # Average users per tenant
        if total_tenants > 0:
            avg_users_per_tenant = round(total_users / total_tenants, 1)
        else:
            avg_users_per_tenant = 0
        
        # Total storage used
        total_storage_mb = active_subscriptions.aggregate(
            total=Sum('storage_used_mb')
        )['total'] or 0
        
        # Total API calls this month
        total_api_calls = active_subscriptions.aggregate(
            total=Sum('api_calls_this_month')
        )['total'] or 0
        
        # Support Incidents & SLA Metrics (single conditional aggregation query)
        open_statuses = ['new', 'open', 'in_progress', 'waiting_customer', 'escalated', 'escalated_l2', 'escalated_l3']
        resolved_statuses = ['resolved', 'closed']
        ticket_agg = SupportTicket.objects.aggregate(
            active_incidents=Count('id', filter=Q(status__in=open_statuses)),
            resolved_tickets=Count('id', filter=Q(status__in=resolved_statuses)),
            breached_tickets=Count(
                'id',
                filter=Q(sla_breach_at__isnull=False, sla_breach_at__lt=now) & ~Q(status__in=resolved_statuses),
            ),
            total_sla_tracked=Count('id', filter=Q(sla_breach_at__isnull=False)),
        )
        active_incidents = ticket_agg['active_incidents'] or 0
        resolved_tickets = ticket_agg['resolved_tickets'] or 0
        breached_tickets = ticket_agg['breached_tickets'] or 0
        total_sla_tracked = ticket_agg['total_sla_tracked'] or 0
        sla_compliance_pct = (
            round(((total_sla_tracked - breached_tickets) / total_sla_tracked) * 100, 1)
            if total_sla_tracked > 0
            else None
        )

        # Trial & Billing Metrics
        trial_tenants = Subscription.objects.filter(status='trial').values('company').distinct().count()
        failed_payments = Subscription.objects.filter(
            Q(status='payment_failed') | Q(failed_payment_count__gt=0)
        ).count()
        expiring_soon = Subscription.objects.filter(
            status='active',
            expiry_date__gte=now,
            expiry_date__lte=now + timedelta(days=7),
        ).count()

        # Tenant Growth Rate (computed only if previous month baseline > 0)
        tenant_growth_rate = (
            round(((new_signups_this_month - new_signups_last_month) / new_signups_last_month) * 100, 1)
            if new_signups_last_month > 0
            else None
        )

        # Security Summary (24h failed logins, active impersonations, platform admins)
        from saas_platform.accounts.models_audit import LoginAttempt
        one_day_ago = now - timedelta(days=1)
        failed_logins_24h = LoginAttempt.objects.filter(
            status='failed',
            attempted_at__gte=one_day_ago,
        ).count()
        active_impersonations = ImpersonationLog.objects.filter(is_active=True).count()
        active_platform_admins = User.objects.filter(
            is_active=True,
            is_suspended=False,
            role__in=PLATFORM_ROLES,
        ).count()
        
        # ===== SUBSCRIPTION TIERS BREAKDOWN =====
        # Distinct companies per tier to avoid inflating stats
        tier_breakdown_query = Subscription.objects.filter(
            status='active',
            expiry_date__gte=now,
            tier__is_active=True,
        ).values('tier__name', 'tier__price_monthly').annotate(count=Count('company', distinct=True)).order_by('tier__name')
        
        tier_breakdown = [
            {
                'tier': row['tier__name'],
                'count': row['count'],
                'price_monthly': str(row['tier__price_monthly']),
            }
            for row in tier_breakdown_query
        ]
        
        # ===== ACTIVITY RECENT =====
        recent_signups = Company.objects.prefetch_related('subscriptions').order_by('-created_at')[:5]
        recent_signup_list = []
        for company in recent_signups:
            prefetched_subs = sorted(
                company.subscriptions.all(),
                key=lambda s: s.created_at or now,
                reverse=True,
            )
            subscription = prefetched_subs[0] if prefetched_subs else None
            sub_status = subscription.status if subscription else 'none'
            expiry = subscription.expiry_date if subscription else None
            
            recent_signup_list.append({
                'id': getattr(company, 'id', None),
                'name': company.name,
                'slug': company.slug,
                'created_at': company.created_at.isoformat() if company.created_at else None,
                'subscription_status': sub_status,
                'expiry_date': expiry.isoformat() if expiry else None,
            })
        # ===== RECENT TICKETS =====
        recent_tickets_qs = SupportTicket.objects.select_related('tenant', 'assignee').order_by('-created_at')[:5]
        recent_tickets = []
        for t in recent_tickets_qs:
            time_remaining = "Breached"
            if t.sla_breach_at:
                if t.sla_breach_at > now:
                    delta = t.sla_breach_at - now
                    hours = int(delta.total_seconds() / 3600)
                    time_remaining = f"{hours}h"
            else:
                time_remaining = "N/A"
                
            recent_tickets.append({
                'id': f"TCK-{t.id}",
                'tenant': t.tenant.name,
                'agent': t.assignee.username if t.assignee else 'Unassigned',
                'priority': t.priority.capitalize(),
                'status': t.status.capitalize(),
                'timeRemaining': time_remaining,
            })
            
        can_see_financials = has_platform_capability(request.user, (CAP_FINANCE_READ, CAP_BILLING_READ))
        return Response({
            # Tenant Stats
            'total_tenants': total_tenants,
            'active_tenants': active_tenants,
            'trial_tenants': trial_tenants,
            'expired_tenants': expired_tenants,
            'suspended_tenants': suspended_tenants,
            
            # Revenue Stats (redacted to None for roles without finance/billing visibility)
            'mrr': round(mrr, 2) if can_see_financials else None,
            'yearly_projection': round(yearly_projection, 2) if can_see_financials else None,
            'failed_payments': failed_payments if can_see_financials else None,
            'expiring_soon': expiring_soon,
            
            # Growth Stats
            'new_signups_this_month': new_signups_this_month,
            'new_signups_last_month': new_signups_last_month,
            'tenant_growth_rate': tenant_growth_rate,
            'churn_rate': round(churn_rate, 2),
            
            # Usage Stats
            'total_users': total_users,
            'avg_users_per_tenant': avg_users_per_tenant,
            'total_storage_mb': float(total_storage_mb),
            'total_api_calls': total_api_calls,
            
            # Support Stats
            'active_incidents': active_incidents,
            'resolved_tickets': resolved_tickets,
            'breached_tickets': breached_tickets,
            'sla_compliance_pct': sla_compliance_pct,
            'recent_tickets': recent_tickets,

            # Security Stats
            'failed_logins_24h': failed_logins_24h,
            'active_impersonations': active_impersonations,
            'active_platform_admins': active_platform_admins,
            'refreshed_at': now.isoformat(),
            
            # Breakdown
            'tier_breakdown': tier_breakdown,
            'recent_signups': recent_signup_list,
        })


