
from decimal import Decimal
from datetime import timedelta
import hashlib
import json
from django.utils import timezone
from django.db.models import Count, Sum, F, Q
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from .models import DashboardManager
from .signals import get_dashboard_cache_version
from business.trading.models import Sale, Inventory, Fish, Buyer, Supplier, PurchaseBatch
from saas_platform.accounts.permissions import (
    IsPlatformOperator, CanViewFinancials, IsTenantUser, HasAnyRole
)
from django.core.cache import cache


def _safe_int_param(request, name, default, min_val=1, max_val=365):
    """Parse bounded integer query parameter without raising 500 on invalid input."""
    raw = request.query_params.get(name, default)
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return default
    return max(min_val, min(value, max_val))


def _dashboard_cache_key(user, endpoint, params=None, role_scope="default"):
    company_id = getattr(user, "company_id", None)
    if getattr(user, "_impersonating", False) and company_id:
        tenant_scope = f"c{company_id}"
    elif getattr(user, "is_superuser", False):
        tenant_scope = "super"
    elif company_id:
        from saas_platform.permissions.registry import get_user_branch_ids, is_user_branch_scoped
        if is_user_branch_scoped(user):
            branch_tag = "-".join(str(b) for b in sorted(get_user_branch_ids(user))) or "none"
            tenant_scope = f"c{company_id}:b{branch_tag}"
        else:
            tenant_scope = f"c{company_id}"
    else:
        tenant_scope = f"u{user.id}"
    ver = get_dashboard_cache_version(company_id)
    if params:
        encoded = json.dumps(params, sort_keys=True, default=str)
        param_hash = hashlib.md5(encoded.encode("utf-8"), usedforsecurity=False).hexdigest()[:12]
    else:
        param_hash = "base"
    return f"dash:{tenant_scope}:v{ver}:{endpoint}:{role_scope}:{param_hash}"


def _cached_dashboard_data(user, endpoint, builder_fn, params=None, role_scope="default", ttl=60):
    key = _dashboard_cache_key(user, endpoint, params=params, role_scope=role_scope)
    cached = cache.get(key)
    if cached is not None:
        return cached
    data = builder_fn()
    cache.set(key, data, ttl)
    return data


# Simple API for /dashboard/ (SaaS frontend quick stats)
class DashboardView(APIView):
    permission_classes = [IsAuthenticated, IsTenantUser]

    def get(self, request):
        user = request.user
        company = getattr(user, 'company', None)
        if not company:
            return Response({"error": "No company assigned to user."}, status=400)

        def _build():
            sale_stats = Sale.objects.filter(
                company=company,
                is_deleted=False,
                is_returned=False,
            ).exclude(status='cancelled').aggregate(
                total_orders=Count('id'),
                revenue=Sum('total_revenue'),
            )
            suppliers = Supplier.objects.filter(company=company, is_deleted=False).count()
            return {
                "total_orders": sale_stats['total_orders'] or 0,
                "revenue": sale_stats['revenue'] or Decimal('0.00'),
                "suppliers": suppliers,
            }

        return Response(_cached_dashboard_data(user, "quick_stats", _build))


def _tenant_scope_kwargs(user, model=None):
    if getattr(user, '_impersonating', False) and getattr(user, 'company', None):
        return {'company': user.company}
    if user.is_superuser:
        return {}
    if getattr(user, 'is_platform_user', False):
        return {'pk__isnull': True}
    if user.company_id:
        return {'company': user.company}
    return {'tenant': user}


class RoleRestrictedAPIView(APIView):
    """APIView helper for role-flag based access checks."""
    role_flags = ()

    def get_permissions(self):
        return [permissions.IsAuthenticated(), HasAnyRole(*self.role_flags)]


class FinancialOverviewView(APIView):
    """
    Get complete financial overview - all KPI cards
    Used for Main Dashboard (Owner View)
    
    Permissions:
    - TenantAdmin: Full financial overview
    - PlatformMaintainer: Can view tenant financials
    - SalesStaff/StoreAccounts: Not allowed
    """
    permission_classes = [permissions.IsAuthenticated, IsTenantUser]
    
    def get(self, request):
        user = request.user
        from saas_platform.accounts.permissions import is_impersonating
        if getattr(user, 'is_platform_user', False) and not is_impersonating(request):
            return Response(
                {'error': 'Platform users cannot access tenant business dashboards directly.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Trader sees a sales-focused company view.
        if user.is_sales_staff:
            data = _cached_dashboard_data(
                user, "financial_overview", lambda: DashboardManager.get_today_summary(user), role_scope="trader"
            )
            return Response({
                'role': 'trader',
                'today_sales': data.get('total_sales_amount', 0),
                'sale_count': data.get('sale_count', 0),
                'pending_sales_amount': data.get('pending_sales_amount', 0),
                'message': 'Sales-focused dashboard view'
            })

        # Store sees a purchase and stock-focused company view.
        if user.is_store_accounts:
            def _build_store():
                summary = DashboardManager.get_today_summary(user)
                inventory = DashboardManager.get_inventory_overview(user)
                return {
                    'role': 'store',
                    'today_purchases': summary.get('total_purchase_amount', 0),
                    'purchase_count': summary.get('purchase_count', 0),
                    'total_packages': inventory.get('total_packages', 0),
                    'low_stock_items': inventory.get('low_stock_items', []),
                    'message': 'Inventory-focused dashboard view'
                }

            return Response(
                _cached_dashboard_data(user, "financial_overview", _build_store, role_scope="store")
            )

        if user.is_tenant_admin or user.is_accountant:
            data = _cached_dashboard_data(
                user, "financial_overview", lambda: DashboardManager.get_financial_overview(user), role_scope="finance"
            )
            return Response(data)

        if user.is_operations_manager or user.is_branch_manager:
            def _build_ops():
                summary = DashboardManager.get_today_summary(user)
                inv = DashboardManager.get_inventory_overview(user)
                return {
                    'role': 'operations',
                    'today_sales': summary.get('total_sales_amount', 0),
                    'today_purchases': summary.get('total_purchase_amount', 0),
                    'sale_count': summary.get('sale_count', 0),
                    'purchase_count': summary.get('purchase_count', 0),
                    'total_packages': inv.get('total_packages', 0),
                    'low_stock_items': inv.get('low_stock_items', []),
                    'message': 'Operations dashboard view',
                }

            return Response(
                _cached_dashboard_data(user, "financial_overview", _build_ops, role_scope="operations")
            )

        return Response(
            {'error': 'Access denied'},
            status=status.HTTP_403_FORBIDDEN
        )


class SalesTrendView(RoleRestrictedAPIView):
    """Get sales trend for last N days with optional filters"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff')
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 7, min_val=1, max_val=90)
        
        # Extract filter parameters
        filters = {
            'date_from': request.query_params.get('date_from'),
            'date_to': request.query_params.get('date_to'),
            'fish_type': request.query_params.get('fish_type'),
            'buyer': request.query_params.get('buyer'),
            'supplier': request.query_params.get('supplier'),
            'batch_id': request.query_params.get('batch_id'),
            'payment_status': request.query_params.get('payment_status'),
        }
        
        data = DashboardManager.get_sales_trend(request.user, days, filters)
        return Response(data)


class FishSalesTrendView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Fish Sales Trend"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 14, min_val=1, max_val=90)
        limit = _safe_int_param(request, 'limit', 5, min_val=1, max_val=10)
        data = _cached_dashboard_data(
            request.user,
            "fish_sales_trend",
            lambda: DashboardManager.get_fish_sales_trend(request.user, days, limit),
            params={"days": days, "limit": limit},
        )
        return Response(data)


class OutstandingCollectionsTrendView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Outstanding Collections"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff')
    
    def get(self, request):
        limit = _safe_int_param(request, 'limit', 10, min_val=1, max_val=20)
        data = _cached_dashboard_data(
            request.user,
            "outstanding_collections",
            lambda: DashboardManager.get_outstanding_collections(request.user, limit),
            params={"limit": limit},
        )
        return Response(data)


class InventoryHealthView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Inventory Health"""
    role_flags = ('is_tenant_admin', 'is_store_accounts', 'is_sales_staff')
    
    def get(self, request):
        data = _cached_dashboard_data(
            request.user,
            "inventory_health",
            lambda: DashboardManager.get_inventory_health(request.user),
        )
        return Response(data)


class DailyPurchaseVsSalesView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Daily Purchase vs Sales"""
    role_flags = ('is_tenant_admin', 'is_store_accounts', 'is_sales_staff')
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 14, min_val=1, max_val=30)
        data = _cached_dashboard_data(
            request.user,
            "daily_purchase_vs_sales",
            lambda: DashboardManager.get_daily_purchase_vs_sales(request.user, days),
            params={"days": days},
        )
        return Response(data)


class PaymentCollectionTrendView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Payment Collection Trend"""
    role_flags = ('is_tenant_admin', 'is_accountant')
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 30, min_val=1, max_val=90)
        data = _cached_dashboard_data(
            request.user,
            "payment_collection_trend",
            lambda: DashboardManager.get_payment_collection_trend(request.user, days),
            params={"days": days},
        )
        return Response(data)


class MarketPriceTrendView(RoleRestrictedAPIView):
    """Tier 1: Core Production Chart - Market Price Trend"""
    role_flags = ('is_tenant_admin', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 14, min_val=1, max_val=30)
        data = _cached_dashboard_data(
            request.user,
            "market_price_trend",
            lambda: DashboardManager.get_market_price_trend(request.user, days),
            params={"days": days},
        )
        return Response(data)


class MonthlyRevenueComparisonView(APIView):
    """Compare revenue across last N months"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        months = _safe_int_param(request, 'months', 6, min_val=1, max_val=12)
        data = DashboardManager.get_monthly_revenue_comparison(request.user, months)
        return Response(data)


class ProfitMarginTrendView(APIView):
    """Get profit margin trend for last N days"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 30, min_val=1, max_val=365)
        data = DashboardManager.get_profit_margin_trend(request.user, days)
        return Response(data)


class TopBuyersView(RoleRestrictedAPIView):
    """Get top N buyers by revenue"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff')
    
    def get(self, request):
        limit = _safe_int_param(request, 'limit', 5, min_val=1, max_val=100)
        data = DashboardManager.get_top_buyers(request.user, limit)
        return Response(data)


class TopFishView(RoleRestrictedAPIView):
    """Get top N fish by sales volume"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff')
    
    def get(self, request):
        limit = _safe_int_param(request, 'limit', 5, min_val=1, max_val=100)
        data = _cached_dashboard_data(
            request.user,
            "top_fish",
            lambda: DashboardManager.get_top_fish_by_sales(request.user, limit),
            params={"limit": limit},
        )
        return Response(data)


class SalesByPaymentMethodView(APIView):
    """Get sales breakdown by payment method"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_sales_by_payment_method(request.user)
        return Response(data)


# ============================================================
# CHART SYSTEM — NEW MVP VIEWS
# ============================================================

class ProfitLossReceivableView(APIView):
    """Profit / Loss / Receivable per time bucket (day/week/month)"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]

    def get(self, request):
        days = _safe_int_param(request, 'days', 30, min_val=1, max_val=365)
        period = request.query_params.get('period', 'day')
        if period not in ('day', 'week', 'month'):
            period = 'day'
        data = DashboardManager.get_profit_loss_receivable(request.user, days, period)
        return Response(data)


class SoldVsRemainingView(APIView):
    """Per-fish sold vs remaining packages"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]

    def get(self, request):
        data = DashboardManager.get_sold_vs_remaining(request.user)
        return Response(data)


class FishDemandTrendView(APIView):
    """Per-fish daily sales trend over the last N days"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]

    def get(self, request):
        days = _safe_int_param(request, 'days', 14, min_val=1, max_val=90)
        limit = _safe_int_param(request, 'limit', 5, min_val=1, max_val=10)
        data = DashboardManager.get_fish_demand_trend(request.user, days, limit)
        return Response(data)


class InventoryOverviewView(RoleRestrictedAPIView):
    """Get complete inventory overview"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        data = DashboardManager.get_inventory_overview(request.user)
        return Response(data)


class InventoryByCategoryView(RoleRestrictedAPIView):
    """Get inventory breakdown by fish category"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        data = DashboardManager.get_inventory_by_category(request.user)
        return Response(data)


class BatchProfitMarginView(APIView):
    """Get profit margin by batch"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_batch_profit_margin(request.user)
        return Response(data)


class PaymentCashflowView(APIView):
    """Get cash flow data for last N days"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        days = _safe_int_param(request, 'days', 30, min_val=1, max_val=365)
        data = _cached_dashboard_data(
            request.user,
            "payment_cashflow",
            lambda: DashboardManager.get_payment_cashflow(request.user, days),
            params={"days": days},
        )
        return Response(data)


class PaymentSummaryView(APIView):
    """Get payment summary"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = _cached_dashboard_data(
            request.user,
            "payment_summary",
            lambda: DashboardManager.get_payment_summary(request.user),
        )
        return Response(data)


class CreditCustomersView(APIView):
    """Get credit customers with pending payments"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        limit = _safe_int_param(request, 'limit', 10, min_val=1, max_val=100)
        data = _cached_dashboard_data(
            request.user,
            "credit_customers",
            lambda: DashboardManager.get_credit_customers(request.user, limit),
            params={"limit": limit},
        )
        return Response(data)


class OperationalDashboardView(APIView):
    """Get daily operational data"""
    permission_classes = [permissions.IsAuthenticated, IsTenantUser, CanViewFinancials]
    
    def get(self, request):
        data = _cached_dashboard_data(
            request.user,
            "operational",
            lambda: DashboardManager.get_operational_dashboard(request.user),
        )
        return Response(data)


class RiskAlertsView(APIView):
    """Get all risk alerts for the tenant"""
    permission_classes = [permissions.IsAuthenticated, IsTenantUser, CanViewFinancials]
    
    def get(self, request):
        data = _cached_dashboard_data(
            request.user,
            "risk_alerts",
            lambda: DashboardManager.get_risk_alerts(request.user),
        )
        return Response(data)


class AdminDashboardView(APIView):
    """Get platform-wide admin dashboard (platform operator only)
    
    Permissions:
    - Platform Operator only
    """
    permission_classes = [permissions.IsAuthenticated, IsPlatformOperator]
    
    def get(self, request):
        # Platform operators can access this
        if not request.user.is_platform_operator:
            return Response(
                {'error': 'Access denied. Platform operator only.'},
                status=status.HTTP_403_FORBIDDEN
            )
        data = DashboardManager.get_admin_dashboard(request.user)
        return Response(data)


# Legacy Views (for backward compatibility)
class TodaySummaryView(APIView):
    """Get today's summary - total purchase, sales, profit"""
    permission_classes = [permissions.IsAuthenticated, IsTenantUser, CanViewFinancials]
    
    def get(self, request):
        summary = DashboardManager.get_today_summary(request.user)
        return Response(summary)


class MonthlySummaryView(RoleRestrictedAPIView):
    """Get monthly summary for a specific year/month"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        year = request.query_params.get('year', timezone.now().year)
        month = request.query_params.get('month', timezone.now().month)
        
        try:
            year = int(year)
            month = int(month)
        except (ValueError, TypeError):
            return Response(
                {'error': 'Invalid year or month'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        summary = DashboardManager.get_monthly_summary(year, month, request.user)
        return Response(summary)


class YearlySummaryView(RoleRestrictedAPIView):
    """Get yearly summary with monthly breakdown"""
    role_flags = ('is_tenant_admin', 'is_accountant', 'is_sales_staff', 'is_store_accounts')
    
    def get(self, request):
        year = request.query_params.get('year', timezone.now().year)
        
        try:
            year = int(year)
        except (ValueError, TypeError):
            return Response(
                {'error': 'Invalid year'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        summary = DashboardManager.get_yearly_summary(year, request.user)
        return Response(summary)


class ProfitByPurchaseTypeView(APIView):
    """Get profit breakdown by purchase type (boat, auction, bucket)"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_profit_by_purchase_type(request.user)
        return Response(data)


class ProfitByPlaceView(APIView):
    """Get profit breakdown by place of buying"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_profit_by_place(request.user)
        return Response(data)


class ProfitByFishermanView(APIView):
    """Get profit breakdown by fisherman"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_profit_by_fisherman(request.user)
        return Response(data)


class ProfitByFishTypeView(APIView):
    """Get profit breakdown by fish type"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_profit_by_fish_type(request.user)
        return Response(data)


class PendingPaymentsView(APIView):
    """Get pending payments summary"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        data = DashboardManager.get_pending_payments(request.user)
        return Response(data)


class DashboardOverviewView(APIView):
    """Get complete dashboard overview - combines all key metrics"""
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        user = request.user
        today = DashboardManager.get_today_summary(user)
        pending = DashboardManager.get_pending_payments(user)
        
        # Get current month and year summaries
        current_month = DashboardManager.get_monthly_summary(None, None, user)
        current_year = DashboardManager.get_yearly_summary(None, user)
        
        # Get top performers
        top_fish = DashboardManager.get_profit_by_fish_type(user)[:5]
        top_fishermen = DashboardManager.get_profit_by_fisherman(user)[:5]
        top_places = DashboardManager.get_profit_by_place(user)[:5]
        
        return Response({
            'today': today,
            'current_month': current_month,
            'current_year': {
                'year': current_year['year'],
                'total_purchase_amount': current_year['total_purchase_amount'],
                'total_sales_amount': current_year['total_sales_amount'],
                'total_profit': current_year['total_profit'],
                'purchase_count': current_year['purchase_count'],
                'sale_count': current_year['sale_count'],
            },
            'pending_payments': pending,
            'top_performers': {
                'fish_types': top_fish,
                'fishermen': top_fishermen,
                'places': top_places,
            }
        })


# ============================================================
# NEW DASHBOARD APIs - Role-based Visual Dashboard
# ============================================================

class TenantAdminDashboardView(APIView):
    """
    Get consolidated dashboard data for Tenant Admin.
    Returns all 5 visual components as specified:
    - Pie Chart: Sales by Fish Type
    - Donut Chart: Payment Status
    - Line Graph: Sales Trend (last 7 days)
    - Bar Graph: Purchase vs Sales
    - KPI Cards: Today Sales, Today Profit, Receivables, Inventory Value
    """
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        user = request.user
        scope = _tenant_scope_kwargs(user)
        company_id = user.company_id if hasattr(user, 'company_id') else 'none'
        
        # Build versioned cache key based on tenant and filters
        cache_key = _dashboard_cache_key(
            user,
            "tenant_admin_visual",
            params=request.META.get('QUERY_STRING') or None,
        )

        cached_data = cache.get(cache_key)
        if cached_data:
            return Response(cached_data)

        # Extract filter parameters
        filters = {
            'date_from': request.query_params.get('date_from'),
            'date_to': request.query_params.get('date_to'),
            'fish_type': request.query_params.get('fish_type'),
            'buyer': request.query_params.get('buyer'),
            'supplier': request.query_params.get('supplier'),
            'batch_id': request.query_params.get('batch_id'),
            'payment_status': request.query_params.get('payment_status'),
        }

        # Remove None values
        filters = {k: v for k, v in filters.items() if v is not None}

        # Get all required data
        today = timezone.now().date()

        # Live KPI Cards (fast indexed tenant aggregates)
        overview = DashboardManager.get_financial_overview(user)
        today_sales_amount = overview['today_sales']
        today_profit = overview['today_profit']
        receivables = overview['outstanding_receivables']
        inventory_value = overview['inventory_value']
        
        # Pie Chart: Sales by Fish Type
        top_fish = DashboardManager.get_top_fish_by_sales(user, 10)
        
        # Donut Chart: Payment Status
        payment_status = DashboardManager.get_sales_by_payment_method(user)
        
        # Line Graph: Sales Trend (last 7 days)
        sales_trend = DashboardManager.get_sales_trend(user, 7, filters)
        
        # Bar Graph: Purchase vs Sales (last 6 months)
        monthly_data = DashboardManager.get_monthly_revenue_comparison(user, 6)
        
        # Risk Alerts: Expiring Batches
        expiry_threshold = today + timedelta(days=3)
        expiring_batches = Inventory.objects.filter(
            **scope,
            expiry_date__isnull=False,
            expiry_date__lte=expiry_threshold,
            expiry_date__gte=today,
            remaining_packages__gt=0
        ).values('fish__name', 'purchase_batch__batch_number', 'expiry_date', 'remaining_packages')[:5]
        
        expiring_list = list(expiring_batches)
        response_data = {
            'role': 'tenant_admin',
            'kpi': {
                'today_sales': today_sales_amount,
                'today_profit': today_profit,
                'receivables': receivables,
                'inventory_value': inventory_value,
            },
            'pie_chart': {
                'title': 'Sales by Fish Type',
                'data': top_fish,
            },
            'donut_chart': {
                'title': 'Payment Status',
                'data': payment_status,
            },
            'line_chart': {
                'title': 'Sales Trend (Last 7 Days)',
                'data': sales_trend,
            },
            'bar_chart': {
                'title': 'Purchase vs Sales (Monthly)',
                'data': monthly_data,
            },
            'alerts': {
                'expiring_batches': expiring_list,
                'expiring_count': len(expiring_list),
            },
            'applied_filters': filters,
        }
        
        # Cache for 5 minutes
        cache.set(cache_key, response_data, 300)
        return Response(response_data)


class BatchSpecificDashboardView(APIView):
    """
    Get dashboard data filtered by a specific purchase batch.
    Returns:
    - Sales from that batch
    - Profit from that batch
    - Remaining stock
    - Expiry status
    """
    permission_classes = [permissions.IsAuthenticated, CanViewFinancials]
    
    def get(self, request):
        batch_id = request.query_params.get('batch_id')
        
        if not batch_id:
            return Response(
                {'error': 'batch_id is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        try:
            batch_id = int(batch_id)
        except (ValueError, TypeError):
            return Response(
                {'error': 'Invalid batch_id'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        from business.trading.models import PurchaseBatch
        
        # Get batch (with tenant check)
        user = request.user
        scope = _tenant_scope_kwargs(user)
        try:
            batch = PurchaseBatch.objects.get(id=batch_id, **scope)
        except PurchaseBatch.DoesNotExist:
            return Response(
                {'error': 'Batch not found or access denied'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Sales from this batch
        sales = Sale.objects.filter(batch=batch)
        total_revenue = sales.aggregate(total=Sum('total_revenue'))['total'] or Decimal('0.00')
        total_profit = sales.aggregate(total=Sum('profit'))['total'] or Decimal('0.00')
        total_packages_sold = sales.aggregate(total=Sum('number_of_packages_sold'))['total'] or 0
        sale_count = sales.count()
        
        # Remaining stock
        remaining_packages = batch.get_remaining_packages()
        
        # Expiry status
        today = timezone.now().date()
        expiry_status = 'active'
        days_until_expiry = None
        
        expiry_date = batch.estimated_expiry_date
        if expiry_date:
            if expiry_date < today:
                expiry_status = 'expired'
            elif expiry_date <= today + timedelta(days=3):
                expiry_status = 'expiring_soon'
                days_until_expiry = (expiry_date - today).days
        
        return Response({
            'batch': {
                'id': batch.id,
                'batch_number': batch.batch_number,
                'fish_name': batch.fish.name if batch.fish else None,
                'purchase_date': batch.date,
                'expiry_date': expiry_date,
            },
            'sales': {
                'total_revenue': total_revenue,
                'total_profit': total_profit,
                'packages_sold': total_packages_sold,
                'sale_count': sale_count,
            },
            'stock': {
                'remaining_packages': remaining_packages,
                'total_packages': batch.number_of_packages,
                'sold_percentage': ((batch.number_of_packages - remaining_packages) / batch.number_of_packages * 100) if batch.number_of_packages > 0 else 0,
            },
            'expiry': {
                'status': expiry_status,
                'days_until_expiry': days_until_expiry,
            },
        })


class FilterOptionsView(APIView):
    """
    Get available filter options for the dashboard.
    Returns lists of fish types, buyers, suppliers, and batches.
    """
    permission_classes = [permissions.IsAuthenticated, IsTenantUser]
    
    def get(self, request):
        user = request.user
        scope = _tenant_scope_kwargs(user)
        
        # Fish types
        fish_types = Fish.objects.filter(is_active=True, **scope).values('id', 'name')[:50]
        
        # Buyers
        buyers = Buyer.objects.filter(is_active=True, **scope).values('id', 'name')[:50]
        
        # Suppliers
        suppliers = Supplier.objects.filter(is_active=True, **scope).values('id', 'name')[:50]
        
        # Purchase Batches (open ones)
        batches = PurchaseBatch.objects.filter(**scope).values(
            'id', 'batch_number', 'fish__name', 'date', 'number_of_packages'
        ).order_by('-date')[:50]
        
        return Response({
            'fish_types': list(fish_types),
            'buyers': list(buyers),
            'suppliers': list(suppliers),
            'batches': list(batches),
        })


class DashboardWorkspaceBundleView(APIView):
    """
    Combined critical overview endpoint for the tenant dashboard.
    Replaces 5 parallel HTTP calls on initial load while honoring role & tenant boundaries.
    """
    permission_classes = [permissions.IsAuthenticated, IsTenantUser]

    def get(self, request):
        user = request.user
        from saas_platform.accounts.permissions import is_impersonating
        if getattr(user, 'is_platform_user', False) and not is_impersonating(request):
            return Response(
                {'error': 'Platform users cannot access tenant business dashboards directly.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        role_scope = (
            "finance"
            if (user.is_tenant_admin or user.is_accountant)
            else ("trader" if user.is_sales_staff else ("store" if user.is_store_accounts else "other"))
        )

        def _build_bundle():
            if user.is_sales_staff:
                summary = DashboardManager.get_today_summary(user)
                financial = {
                    'role': 'trader',
                    'today_sales': summary.get('total_sales_amount', 0),
                    'sale_count': summary.get('sale_count', 0),
                    'pending_sales_amount': summary.get('pending_sales_amount', 0),
                }
            elif user.is_store_accounts:
                summary = DashboardManager.get_today_summary(user)
                inv = DashboardManager.get_inventory_overview(user)
                financial = {
                    'role': 'store',
                    'today_purchases': summary.get('total_purchase_amount', 0),
                    'purchase_count': summary.get('purchase_count', 0),
                    'total_packages': inv.get('total_packages', 0),
                    'low_stock_items': inv.get('low_stock_items', []),
                }
            elif user.is_tenant_admin or user.is_accountant:
                financial = DashboardManager.get_financial_overview(user)
            else:
                financial = {}

            can_fin = bool(user.is_tenant_admin or user.is_accountant)
            operational = DashboardManager.get_operational_dashboard(user) if can_fin else {}
            risk_alerts = DashboardManager.get_risk_alerts(user) if can_fin else []
            top_fish = (
                DashboardManager.get_top_fish_by_sales(user, 5)
                if (can_fin or user.is_sales_staff)
                else []
            )

            recent_sales = []
            if can_fin or user.is_sales_staff or user.is_operations_manager or user.is_branch_manager:
                from business.trading.serializers import SaleSerializer

                sales_qs = (
                    DashboardManager._active_sales(user)
                    .select_related('batch', 'batch__fish', 'buyer', 'tenant', 'company')
                    .order_by('-date', '-created_at')[:10]
                )
                recent_sales = SaleSerializer(sales_qs, many=True, context={'request': request}).data

            return {
                'financial': financial,
                'operational': operational,
                'top_fish': top_fish,
                'recent_sales': recent_sales,
                'risk_alerts': risk_alerts,
            }

        data = _cached_dashboard_data(
            user, "workspace_bundle", _build_bundle, role_scope=role_scope
        )
        return Response(data)


class DashboardChartsBundleView(APIView):
    """
    Combined secondary analytics charts endpoint for the tenant dashboard.
    Replaces 6 separate chart HTTP calls while honoring per-chart role permissions.
    """
    permission_classes = [permissions.IsAuthenticated, IsTenantUser]

    def get(self, request):
        user = request.user
        from saas_platform.accounts.permissions import is_impersonating
        if getattr(user, 'is_platform_user', False) and not is_impersonating(request):
            return Response(
                {'error': 'Platform users cannot access tenant business dashboards directly.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            days = max(1, min(int(request.query_params.get('days', 14)), 90))
        except (TypeError, ValueError):
            days = 14

        role_scope = (
            "finance"
            if (user.is_tenant_admin or user.is_accountant)
            else ("trader" if user.is_sales_staff else ("store" if user.is_store_accounts else "other"))
        )

        def _build_charts():
            is_admin = bool(user.is_tenant_admin)
            is_acct = bool(user.is_accountant)
            is_sales = bool(user.is_sales_staff)
            is_store = bool(user.is_store_accounts)

            chart_days = min(days, 30)
            return {
                'fish_sales_trend': (
                    DashboardManager.get_fish_sales_trend(user, days, 5)
                    if (is_admin or is_acct or is_sales or is_store)
                    else []
                ),
                'outstanding_collections': (
                    DashboardManager.get_outstanding_collections(user, 10)
                    if (is_admin or is_acct or is_sales)
                    else []
                ),
                'inventory_health': (
                    DashboardManager.get_inventory_health(user)
                    if (is_admin or is_store or is_sales)
                    else []
                ),
                'daily_purchase_vs_sales': (
                    DashboardManager.get_daily_purchase_vs_sales(user, chart_days)
                    if (is_admin or is_store or is_sales)
                    else []
                ),
                'payment_collection_trend': (
                    DashboardManager.get_payment_collection_trend(user, 30)
                    if (is_admin or is_acct)
                    else []
                ),
                'market_price_trend': (
                    DashboardManager.get_market_price_trend(user, chart_days)
                    if (is_admin or is_sales or is_store)
                    else []
                ),
            }

        data = _cached_dashboard_data(
            user,
            "charts_bundle",
            _build_charts,
            params={"days": days},
            role_scope=role_scope,
        )
        return Response(data)
