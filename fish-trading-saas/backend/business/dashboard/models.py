from django.db import models
from django.db.models import Sum, Count, F, Q, Min, Avg, Case, When, Value, DecimalField, IntegerField
from django.db.models.functions import Coalesce, TruncDay, TruncWeek, TruncMonth
from django.utils import timezone
from datetime import date, timedelta
from decimal import Decimal

from business.trading.models.purchase_batch import PurchaseBatch
from business.trading.models.sale import Sale
from business.trading.models.fish import Fish
from business.trading.models.inventory import Inventory
from business.trading.models.buyer import Buyer
from business.trading.models.supplier import Supplier
from business.trading.models.payment import Payment
from saas_platform.subscriptions.models import Subscription, SubscriptionTier
from saas_platform.accounts.models import User


def _user_company(user):
    return getattr(user, "company", None)


class DashboardManager:
    """
    Manager class for dashboard analytics and summaries.
    Provides aggregated data for today, monthly, and yearly views.
    Supports tenant isolation - filters data by current user.
    
    Implements complete dashboard for Fisherp (Fish Trading SaaS):
    - Financial Overview (KPIs)
    - Sales Analytics
    - Inventory Overview
    - Payment & Cash Flow
    - Risk Alerts
    - Operational Dashboard
    - Admin/Superuser Dashboard
    """
    
    @staticmethod
    def _get_tenant_filter(user, model=None):
        """Get tenant and optional branch filter based on user - returns Q object."""
        if not user or not getattr(user, 'is_authenticated', False):
            return Q(pk__isnull=True)
        if getattr(user, '_impersonating', False) and getattr(user, 'company', None):
            return Q(company=user.company)
        if user.is_superuser:
            return Q()
        if getattr(user, 'is_platform_user', False):
            return Q(pk__isnull=True)
        if user.company_id:
            q = Q(company=user.company)
            if model is not None and any(f.name == 'branch' for f in model._meta.get_fields()):
                from saas_platform.permissions.registry import get_user_branch_ids, is_user_branch_scoped
                if is_user_branch_scoped(user):
                    branch_ids = get_user_branch_ids(user)
                    if branch_ids:
                        q &= Q(branch_id__in=branch_ids) | Q(branch__isnull=True)
                    else:
                        q &= Q(branch__isnull=True)
            return q
        return Q(tenant=user)

    @staticmethod
    def _active_sales(user=None):
        tf = DashboardManager._get_tenant_filter(user, Sale) if user else Q()
        return Sale.objects.filter(tf, is_deleted=False, is_returned=False).exclude(status='cancelled')

    @staticmethod
    def _active_purchases(user=None):
        tf = DashboardManager._get_tenant_filter(user, PurchaseBatch) if user else Q()
        return PurchaseBatch.objects.filter(tf, is_deleted=False)

    @staticmethod
    def _active_inventory(user=None):
        tf = DashboardManager._get_tenant_filter(user, Inventory) if user else Q()
        return Inventory.objects.filter(tf, is_deleted=False)

    @staticmethod
    def _active_payments(user=None):
        tf = DashboardManager._get_tenant_filter(user, Payment) if user else Q()
        return Payment.objects.filter(tf, is_deleted=False).exclude(status__in=['cancelled', 'reversed'])
    
    @staticmethod
    def _build_filters(filters_dict):
        """
        Build Q object from filter dictionary.
        Supports: date_from, date_to, fish_type, buyer, supplier, batch_id, payment_status
        """
        from datetime import datetime
        
        q = Q()
        
        # Date range filters
        if filters_dict.get('date_from'):
            try:
                if isinstance(filters_dict['date_from'], str):
                    date_from = datetime.strptime(filters_dict['date_from'], '%Y-%m-%d').date()
                else:
                    date_from = filters_dict['date_from']
                q &= Q(date__gte=date_from)
            except (ValueError, TypeError):
                pass
        
        if filters_dict.get('date_to'):
            try:
                if isinstance(filters_dict['date_to'], str):
                    date_to = datetime.strptime(filters_dict['date_to'], '%Y-%m-%d').date()
                else:
                    date_to = filters_dict['date_to']
                q &= Q(date__lte=date_to)
            except (ValueError, TypeError):
                pass
        
        # Fish type filter
        if filters_dict.get('fish_type'):
            q &= Q(batch__fish__id=filters_dict['fish_type'])
        
        # Buyer filter
        if filters_dict.get('buyer'):
            q &= Q(buyer__id=filters_dict['buyer'])
        
        # Supplier filter
        if filters_dict.get('supplier'):
            q &= Q(batch__supplier__id=filters_dict['supplier'])
        
        # Batch filter (critical for purchase batch dashboard)
        if filters_dict.get('batch_id'):
            q &= Q(batch__id=filters_dict['batch_id'])
        
        # Payment status filter
        if filters_dict.get('payment_status'):
            q &= Q(payment_status=filters_dict['payment_status'])
        
        return q
    
    # ============================================================
    # PHASE 1: MVP DASHBOARD - ENHANCED FINANCIAL KPIS
    # ============================================================
    
    @staticmethod
    def get_financial_overview(user=None):
        """
        Get complete financial overview - all KPI cards.
        Uses live indexed tenant queries excluding soft-deleted, returned, and cancelled records.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        today = timezone.now().date()

        sale_agg = DashboardManager._active_sales(user).aggregate(
            today_sales=Coalesce(Sum('total_revenue', filter=Q(date=today)), Decimal('0.00')),
            today_profit=Coalesce(Sum('profit', filter=Q(date=today)), Decimal('0.00')),
            outstanding_receivables=Coalesce(
                Sum('pending_amount', filter=Q(pending_amount__gt=0)),
                Decimal('0.00'),
            ),
        )
        today_sales_amount = sale_agg['today_sales']
        today_profit = sale_agg['today_profit']
        outstanding_receivables = sale_agg['outstanding_receivables']

        purchase_agg = DashboardManager._active_purchases(user).aggregate(
            today_purchases=Coalesce(Sum('total_expense', filter=Q(date=today)), Decimal('0.00')),
            outstanding_payables=Coalesce(
                Sum('pending_amount', filter=Q(pending_amount__gt=0)),
                Decimal('0.00'),
            ),
        )
        today_purchase_amount = purchase_agg['today_purchases']
        outstanding_payables = purchase_agg['outstanding_payables']

        # Net Cash Position (payments received - payments made) in 1 conditional aggregate query
        cash_agg = DashboardManager._active_payments(user).filter(
            payment_type__in=['sale', 'credit', 'purchase', 'advance'],
            date=today,
        ).aggregate(
            received=Coalesce(
                Sum('amount', filter=Q(payment_type__in=['sale', 'credit'])),
                Decimal('0.00'),
            ),
            made=Coalesce(
                Sum('amount', filter=Q(payment_type__in=['purchase', 'advance'])),
                Decimal('0.00'),
            ),
        )
        net_cash_position = cash_agg['received'] - cash_agg['made']

        # Live Inventory Value
        inventory_value = (
            DashboardManager._active_inventory(user).filter(
                remaining_packages__gt=0,
                purchase_batch__isnull=False,
            ).aggregate(
                total=Coalesce(
                    Sum(F('remaining_packages') * F('purchase_batch__cost_per_package')),
                    Decimal('0.00'),
                )
            )['total']
        )

        # Active Buyers & Suppliers Count
        active_buyers_count = Buyer.objects.filter(tenant_filter, is_active=True, is_deleted=False).count()
        active_suppliers_count = Supplier.objects.filter(tenant_filter, is_active=True, is_deleted=False).count()

        return {
            'today_sales': today_sales_amount,
            'today_purchases': today_purchase_amount,
            'today_profit': today_profit,
            'outstanding_receivables': outstanding_receivables,
            'outstanding_payables': outstanding_payables,
            'net_cash_position': net_cash_position,
            'inventory_value': inventory_value,
            'active_buyers_count': active_buyers_count,
            'active_suppliers_count': active_suppliers_count,
            'date': today,
        }
    
    # ============================================================
    # SALES ANALYTICS
    # ============================================================
    
    @staticmethod
    def get_sales_trend(user=None, days=7, filters=None):
        """Get live sales trend for last N days with optional filters"""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)

        additional_filters = DashboardManager._build_filters(filters or {})
        sales_qs = (
            Sale.objects.filter(
                tenant_filter,
                date__gte=start_date,
                date__lte=end_date,
                is_deleted=False,
                is_returned=False,
            )
            .exclude(status='cancelled')
        )
        if additional_filters:
            sales_qs = sales_qs.filter(additional_filters)

        rows = (
            sales_qs
            .values('date')
            .annotate(
                revenue=Sum('total_revenue'),
                profit=Sum('profit'),
                count=Count('id'),
            )
            .order_by('date')
        )

        # Build a dict for O(1) lookup, then fill gaps with zeros
        row_map = {r['date']: r for r in rows}
        daily_sales = []
        current_date = start_date
        while current_date <= end_date:
            r = row_map.get(current_date)
            daily_sales.append({
                'date': current_date,
                'revenue': (r['revenue'] or Decimal('0.00')) if r else Decimal('0.00'),
                'profit': (r['profit'] or Decimal('0.00')) if r else Decimal('0.00'),
                'count': (r['count'] or 0) if r else 0,
            })
            current_date += timedelta(days=1)

        return daily_sales
    
    @staticmethod
    def get_monthly_revenue_comparison(user=None, months=6):
        """Compare revenue across last N months"""
        company = _user_company(user) if user else None
        
        current_date = timezone.now()
        start_date = current_date - timedelta(days=30 * months)
        
        # Use single aggregate with TruncMonth on the DailySalesSummary rollup
        monthly_sales = (
            DailySalesSummary.objects.filter(
                company=company,
                date__gte=start_date,
            )
            .annotate(month=TruncMonth('date'))
            .values('month')
            .annotate(
                revenue=Sum('total_revenue'),
                profit=Sum('total_profit'),
                count=Sum('sales_count'),
            )
            .order_by('-month')
        )
        
        monthly_data = []
        for r in monthly_sales:
            # Add early cutoff if we retrieved more than required months
            if len(monthly_data) >= months:
                break
                
            m_date = r['month'].date() if not isinstance(r['month'], date) else r['month']
            monthly_data.append({
                'year': m_date.year,
                'month': m_date.month,
                'month_name': m_date.strftime('%b'),
                'revenue': r['revenue'] or Decimal('0.00'),
                'profit': r['profit'] or Decimal('0.00'),
                'count': r['count'] or 0,
            })
            
        # Ensure it's in chronological order and padded if necessary
        monthly_data.reverse()
        return monthly_data
    
    @staticmethod
    def get_profit_margin_trend(user=None, days=30):
        """Get profit margin trend for last N days"""
        company = _user_company(user) if user else None
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)
        
        # Single query on rollup table
        rows = (
            DailySalesSummary.objects.filter(company=company, date__gte=start_date, date__lte=end_date)
            .values('date')
            .annotate(revenue=Sum('total_revenue'), profit=Sum('total_profit'))
            .order_by('date')
        )

        row_map = {r['date']: r for r in rows}
        daily_margins = []
        current_date = start_date
        while current_date <= end_date:
            r = row_map.get(current_date)
            revenue = (r['revenue'] or Decimal('0.00')) if r else Decimal('0.00')
            profit = (r['profit'] or Decimal('0.00')) if r else Decimal('0.00')
            margin_percent = (profit / revenue * 100) if revenue > 0 else Decimal('0.00')
            daily_margins.append({
                'date': current_date,
                'margin_percent': margin_percent,
                'revenue': revenue,
                'profit': profit,
            })
            current_date += timedelta(days=1)

        return daily_margins
    
    @staticmethod
    def get_top_buyers(user=None, limit=5):
        """Get top N buyers by revenue"""
        buyers = DashboardManager._active_sales(user).values(
            'buyer__id', 'buyer__name'
        ).annotate(
            total_revenue=Sum('total_revenue'),
            total_profit=Sum('profit'),
            order_count=Count('id'),
            pending_amount=Sum('pending_amount')
        ).order_by('-total_revenue')[:limit]

        return list(buyers)

    @staticmethod
    def get_top_fish_by_sales(user=None, limit=5):
        """Get top N fish by sales volume"""
        fish_sales = DashboardManager._active_sales(user).values(
            'batch__fish__id', 'batch__fish__name'
        ).annotate(
            total_revenue=Sum('total_revenue'),
            total_profit=Sum('profit'),
            packages_sold=Sum('number_of_packages_sold'),
            weight_sold=Sum(F('selling_weight_per_package') * F('number_of_packages_sold')),
            order_count=Count('id')
        ).order_by('-total_revenue')[:limit]

        return list(fish_sales)

    @staticmethod
    def get_sales_by_payment_method(user=None):
        """Get sales breakdown by actual payment mode in a single GROUP BY query."""
        rows = (
            DashboardManager._active_payments(user)
            .filter(payment_type__in=['sale', 'credit'])
            .values('payment_mode')
            .annotate(total=Sum('amount'), count=Count('id'))
        )
        by_mode = {row['payment_mode']: row for row in rows}

        return [
            {
                'payment_mode': mode,
                'label': label,
                'total': (by_mode[mode]['total'] or Decimal('0.00')) if mode in by_mode else Decimal('0.00'),
                'count': (by_mode[mode]['count'] or 0) if mode in by_mode else 0,
            }
            for mode, label in Payment.PAYMENT_MODE_CHOICES
        ]
    
    # ============================================================
    # CHART SYSTEM — NEW MVP ENDPOINTS
    # ============================================================

    @staticmethod
    def get_profit_loss_receivable(user=None, days=30, period='day'):
        """
        Profit / Loss / Receivable per time bucket.
        period: 'day', 'week', or 'month'
        Returns [{label, profit, loss, receivable}]
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)

        trunc_map = {
            'day': TruncDay('date'),
            'week': TruncWeek('date'),
            'month': TruncMonth('date'),
        }
        trunc_fn = trunc_map.get(period, TruncDay('date'))

        buckets = (
            DashboardManager._active_sales(user)
            .filter(date__gte=start_date, date__lte=end_date)
            .annotate(bucket=trunc_fn)
            .values('bucket')
            .annotate(
                total_profit=Sum(Case(
                    When(profit__gt=0, then=F('profit')),
                    default=Value(Decimal('0.00')),
                    output_field=DecimalField(),
                )),
                total_loss=Sum(Case(
                    When(profit__lt=0, then=F('profit')),
                    default=Value(Decimal('0.00')),
                    output_field=DecimalField(),
                )),
                total_receivable=Sum(Case(
                    When(payment_status__in=['pending', 'partial', 'overdue'],
                         then=F('pending_amount')),
                    default=Value(Decimal('0.00')),
                    output_field=DecimalField(),
                )),
            )
            .order_by('bucket')
        )

        result = []
        for row in buckets:
            label = row['bucket'].strftime('%Y-%m-%d') if row['bucket'] else ''
            result.append({
                'label': label,
                'profit': row['total_profit'] or Decimal('0.00'),
                'loss': abs(row['total_loss'] or Decimal('0.00')),
                'receivable': row['total_receivable'] or Decimal('0.00'),
            })
        return result

    @staticmethod
    def get_sold_vs_remaining(user=None):
        """
        Per-fish sold vs remaining packages (active inventory only).
        Returns [{product, sold, remaining}]
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()

        data = (
            Inventory.objects.filter(
                tenant_filter,
                remaining_packages__gte=0,
            )
            .exclude(status='expired')
            .values('fish__name')
            .annotate(
                sold=Sum(F('initial_packages') - F('remaining_packages')),
                remaining=Sum('remaining_packages'),
            )
            .order_by('-sold')
        )

        return [
            {
                'product': row['fish__name'] or 'Unknown',
                'sold': row['sold'] or 0,
                'remaining': row['remaining'] or 0,
            }
            for row in data
        ]

    @staticmethod
    def get_fish_demand_trend(user=None, days=14, limit=5):
        """
        Per-fish daily sales quantity over the last N days.
        Returns [{date, product, sold_qty}]
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)

        # Find top N fish by total packages sold in the period
        top_fish = (
            Sale.objects.filter(tenant_filter, date__gte=start_date, date__lte=end_date)
            .values('batch__fish__name')
            .annotate(total=Sum('number_of_packages_sold'))
            .order_by('-total')[:limit]
        )
        top_fish_names = [f['batch__fish__name'] for f in top_fish if f['batch__fish__name']]

        if not top_fish_names:
            return []

        # Get daily breakdown for those fish
        rows = (
            Sale.objects.filter(
                tenant_filter,
                date__gte=start_date,
                date__lte=end_date,
                batch__fish__name__in=top_fish_names,
            )
            .values('date', 'batch__fish__name')
            .annotate(sold_qty=Sum('number_of_packages_sold'))
            .order_by('date', 'batch__fish__name')
        )

        return [
            {
                'date': row['date'],
                'product': row['batch__fish__name'],
                'sold_qty': row['sold_qty'] or 0,
            }
            for row in rows
        ]

    @staticmethod
    def get_fish_sales_trend(user=None, days=14, limit=5):
        """
        Tier 1: Core Production Chart - Fish Sales Trend
        Per-fish daily sales quantity (kg), revenue, and average price over the last N days.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)

        # Find top N fish by revenue in the period to focus the chart
        top_fish = (
            Sale.objects.filter(tenant_filter, date__gte=start_date, date__lte=end_date)
            .values('batch__fish__name')
            .annotate(total_revenue=Sum('final_amount'))
            .order_by('-total_revenue')[:limit]
        )
        top_fish_names = [f['batch__fish__name'] for f in top_fish if f['batch__fish__name']]

        if not top_fish_names:
            return []

        # Get daily breakdown for those fish
        # Calculate kg_sold = number_of_packages_sold * selling_weight_per_package
        rows = (
            Sale.objects.filter(
                tenant_filter,
                date__gte=start_date,
                date__lte=end_date,
                batch__fish__name__in=top_fish_names,
            )
            .values('date', 'batch__fish__name')
            .annotate(
                kg_sold=Sum(F('number_of_packages_sold') * F('selling_weight_per_package')),
                revenue=Sum('final_amount'),
                avg_price=Avg('selling_price_per_kg')
            )
            .order_by('date', 'batch__fish__name')
        )

        return [
            {
                'date': row['date'],
                'product': row['batch__fish__name'],
                'kg_sold': float(row['kg_sold'] or 0),
                'revenue': float(row['revenue'] or 0),
                'avg_price': float(row['avg_price'] or 0),
            }
            for row in rows
        ]

    @staticmethod
    def get_outstanding_collections(user=None, limit=10):
        """
        Tier 1: Core Production Chart - Outstanding Collections Trend
        Group pending_amount from Sales by overdue buckets (0-30, 31-60, 61-90, 90+) and buyer.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        today = timezone.now().date()
        
        d30 = today - timedelta(days=30)
        d60 = today - timedelta(days=60)
        d90 = today - timedelta(days=90)

        # Sales with pending amount > 0 (excluding deleted/returned/cancelled)
        qs = DashboardManager._active_sales(user).filter(pending_amount__gt=0)
        
        # We will use Coalesce to fallback to date if due_date is null, but for simplicity we can just use date.
        # Actually due_date is best if available.
        # To avoid complex Coalesce in Django 3/4 if not imported, we can just use date for ageing, which is standard in simple ERPs.
        
        data = qs.values('buyer__name').annotate(
            bucket_0_30=Sum(
                Case(When(date__gte=d30, then=F('pending_amount')), default=Value(0), output_field=DecimalField())
            ),
            bucket_31_60=Sum(
                Case(When(date__lt=d30, date__gte=d60, then=F('pending_amount')), default=Value(0), output_field=DecimalField())
            ),
            bucket_61_90=Sum(
                Case(When(date__lt=d60, date__gte=d90, then=F('pending_amount')), default=Value(0), output_field=DecimalField())
            ),
            bucket_90_plus=Sum(
                Case(When(date__lt=d90, then=F('pending_amount')), default=Value(0), output_field=DecimalField())
            ),
            total_pending=Sum('pending_amount')
        ).order_by('-total_pending')[:limit]

        return [
            {
                'buyer_name': row['buyer__name'] or 'Walk-in',
                '0_30_days': float(row['bucket_0_30'] or 0),
                '31_60_days': float(row['bucket_31_60'] or 0),
                '61_90_days': float(row['bucket_61_90'] or 0),
                '90_plus_days': float(row['bucket_90_plus'] or 0),
                'total_pending': float(row['total_pending'] or 0)
            }
            for row in data
        ]

    @staticmethod
    def get_inventory_health(user=None):
        """
        Tier 1: Core Production Chart - Inventory Health
        Group inventory by status (Healthy, Low, Expiring, Critical) in 1 query.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        today = timezone.now().date()
        expiry_threshold = today + timedelta(days=3)

        q_expiring = Q(expiry_date__lte=expiry_threshold, remaining_packages__gt=0)
        q_healthy = Q(status='in_stock', remaining_packages__gt=0) & ~Q(expiry_date__lte=expiry_threshold)
        q_low = Q(status='low_stock', remaining_packages__gt=0) & ~Q(expiry_date__lte=expiry_threshold)
        q_critical = Q(status='out_of_stock')

        value_expr = F('remaining_weight_kg') * F('purchase_batch__price_per_kg')
        agg = Inventory.objects.filter(tenant_filter).aggregate(
            healthy_count=Count('id', filter=q_healthy),
            healthy_kg=Sum('remaining_weight_kg', filter=q_healthy),
            healthy_value=Sum(value_expr, filter=q_healthy, output_field=DecimalField()),
            low_count=Count('id', filter=q_low),
            low_kg=Sum('remaining_weight_kg', filter=q_low),
            low_value=Sum(value_expr, filter=q_low, output_field=DecimalField()),
            expiring_count=Count('id', filter=q_expiring),
            expiring_kg=Sum('remaining_weight_kg', filter=q_expiring),
            expiring_value=Sum(value_expr, filter=q_expiring, output_field=DecimalField()),
            critical_count=Count('id', filter=q_critical),
            critical_kg=Sum('remaining_weight_kg', filter=q_critical),
            critical_value=Sum(value_expr, filter=q_critical, output_field=DecimalField()),
        )

        return [
            {
                'status': 'Healthy',
                'count': agg['healthy_count'] or 0,
                'kg': float(agg['healthy_kg'] or 0),
                'value': float(agg['healthy_value'] or 0),
            },
            {
                'status': 'Low Stock',
                'count': agg['low_count'] or 0,
                'kg': float(agg['low_kg'] or 0),
                'value': float(agg['low_value'] or 0),
            },
            {
                'status': 'Expiring Soon',
                'count': agg['expiring_count'] or 0,
                'kg': float(agg['expiring_kg'] or 0),
                'value': float(agg['expiring_value'] or 0),
            },
            {
                'status': 'Critical',
                'count': agg['critical_count'] or 0,
                'kg': float(agg['critical_kg'] or 0),
                'value': float(agg['critical_value'] or 0),
            },
        ]

    @staticmethod
    def get_daily_purchase_vs_sales(user=None, days=14):
        """
        Tier 1: Core Production Chart - Daily Purchase vs Sales
        Aggregates purchase kg vs sales kg for the last N days.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days-1)

        # 1. Purchase Aggregation
        purchase_qs = DashboardManager._active_purchases(user).filter(
            date__range=[start_date, end_date],
        ).values('date').annotate(
            purchase_kg=Sum('total_weight')
        )
        purchase_map = {row['date']: float(row['purchase_kg'] or 0) for row in purchase_qs}

        # 2. Sales Aggregation
        sales_qs = DashboardManager._active_sales(user).filter(
            date__range=[start_date, end_date]
        ).values('date').annotate(
            sales_kg=Sum(F('number_of_packages_sold') * F('selling_weight_per_package'), output_field=DecimalField())
        )
        sales_map = {row['date']: float(row['sales_kg'] or 0) for row in sales_qs}

        # Combine
        data = []
        for i in range(days):
            d = start_date + timedelta(days=i)
            data.append({
                'date': d.isoformat(),
                'purchase_kg': purchase_map.get(d, 0.0),
                'sales_kg': sales_map.get(d, 0.0)
            })

        return data

    @staticmethod
    def get_payment_collection_trend(user=None, days=14):
        """
        Tier 1: Core Production Chart - Payment Collection Trend
        Aggregates sale payments collected over the last N days.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days-1)
        
        from business.trading.models.payment import Payment

        qs = Payment.objects.filter(
            tenant_filter,
            payment_type='sale',
            date__range=[start_date, end_date],
            is_deleted=False,
            is_cleared=True,
            approval_status='approved'
        ).values('date').annotate(
            collected=Sum('amount')
        )
        
        payment_map = {row['date']: float(row['collected'] or 0) for row in qs}
        
        data = []
        for i in range(days):
            d = start_date + timedelta(days=i)
            data.append({
                'date': d.isoformat(),
                'collected': payment_map.get(d, 0.0)
            })

        return data

    @staticmethod
    def get_market_price_trend(user=None, days=14):
        """
        Tier 1: Core Production Chart - Market Price Trend
        Aggregates average market price per day.
        """
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days-1)
        
        from business.trading.models.market_price import MarketFishPrice
        
        # In Django, date field extraction from DateTimeField for grouping
        from django.db.models.functions import TruncDate
        
        qs = MarketFishPrice.objects.filter(
            tenant_filter | Q(is_global=True),
            recorded_at__date__range=[start_date, end_date]
        ).annotate(
            date=TruncDate('recorded_at')
        ).values('date').annotate(
            avg_price=Avg('price_per_kg')
        )
        
        price_map = {row['date']: float(row['avg_price'] or 0) for row in qs if row['date']}
        
        data = []
        for i in range(days):
            d = start_date + timedelta(days=i)
            data.append({
                'date': d.isoformat(),
                'avg_price': price_map.get(d, 0.0)
            })

        return data

    # ============================================================
    # INVENTORY OVERVIEW
    # ============================================================
    
    @staticmethod
    def get_inventory_overview(user=None):
        """Get complete inventory overview with consolidated stock aggregates."""
        active_inv = DashboardManager._active_inventory(user)

        stock_agg = active_inv.aggregate(
            total_packages=Coalesce(Sum('remaining_packages'), 0),
            total_weight=Coalesce(Sum('remaining_weight_kg'), Decimal('0.00')),
            inventory_value=Coalesce(
                Sum(
                    F('remaining_packages') * F('purchase_batch__cost_per_package'),
                    filter=Q(remaining_packages__gt=0, purchase_batch__isnull=False),
                ),
                Decimal('0.00'),
            ),
        )
        total_packages = stock_agg['total_packages']
        total_weight = stock_agg['total_weight']
        inventory_value = stock_agg['inventory_value']

        # Low stock items
        low_stock_items = active_inv.filter(
            status='low_stock'
        ).values('fish__name', 'remaining_packages', 'reorder_level')

        # Expiring batches (next 3 days)
        today = timezone.now().date()
        expiry_threshold = today + timedelta(days=3)

        expiring_batches = active_inv.filter(
            expiry_date__isnull=False,
            expiry_date__lte=expiry_threshold,
            expiry_date__gte=today,
            remaining_packages__gt=0
        ).values(
            'fish__name',
            'purchase_batch__batch_number',
            'expiry_date',
            'remaining_packages'
        ).order_by('expiry_date')

        # Dead stock (no movement in 7 days)
        seven_days_ago = timezone.now() - timedelta(days=7)
        dead_stock = active_inv.filter(
            remaining_packages__gt=0,
            last_moved_at__lt=seven_days_ago
        ).values('fish__name', 'remaining_packages', 'last_moved_at')

        return {
            'total_packages': total_packages,
            'total_weight_kg': total_weight,
            'inventory_value': inventory_value,
            'low_stock_items': list(low_stock_items),
            'expiring_batches': list(expiring_batches),
            'dead_stock': list(dead_stock),
        }
    
    @staticmethod
    def get_inventory_by_category(user=None):
        """Get inventory breakdown by fish category — single query"""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()

        rows = (
            DashboardManager._active_inventory(user).filter(remaining_packages__gt=0)
            .values('fish__category__id', 'fish__category__name')
            .annotate(
                total_packages=Sum('remaining_packages'),
                total_weight=Sum('remaining_weight_kg'),
                item_count=Count('id'),
            )
            .order_by('fish__category__name')
        )

        return [
            {
                'category_id': r['fish__category__id'],
                'category_name': r['fish__category__name'] or 'Uncategorized',
                'total_packages': r['total_packages'] or 0,
                'total_weight': r['total_weight'] or Decimal('0.00'),
                'item_count': r['item_count'] or 0,
            }
            for r in rows
        ]
    
    @staticmethod
    def get_batch_profit_margin(user=None):
        """Get profit margin by batch"""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        
        active_sale_filter = Q(sales__is_deleted=False, sales__is_returned=False) & ~Q(sales__status='cancelled')
        batches = DashboardManager._active_purchases(user).filter(
            status__in=['partial', 'paid']
        ).values(
            'batch_number',
            'fish__name',
            'total_expense',
            'date'
        ).annotate(
            revenue=Sum('sales__total_revenue', filter=active_sale_filter),
            profit=Sum('sales__profit', filter=active_sale_filter),
            packages_sold=Sum('sales__number_of_packages_sold', filter=active_sale_filter)
        ).order_by('-date')[:20]
        
        result = []
        for batch in batches:
            expense = batch['total_expense'] or Decimal('0.00')
            revenue = batch['revenue'] or Decimal('0.00')
            profit = batch['profit'] or Decimal('0.00')
            margin = (profit / revenue * 100) if revenue > 0 else Decimal('0.00')
            
            result.append({
                'batch_number': batch['batch_number'],
                'fish_name': batch['fish__name'],
                'expense': expense,
                'revenue': revenue,
                'profit': profit,
                'margin_percent': margin,
                'packages_sold': batch['packages_sold'] or 0,
                'date': batch['date'],
            })
        
        return result
    
    # ============================================================
    # PAYMENT & CASH FLOW
    # ============================================================
    
    @staticmethod
    def get_payment_cashflow(user=None, days=30):
        """Get cash flow data for last N days in a single grouped query."""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        end_date = timezone.now().date()
        start_date = end_date - timedelta(days=days - 1)

        rows = (
            DashboardManager._active_payments(user)
            .filter(
                date__range=[start_date, end_date],
                payment_type__in=['sale', 'credit', 'purchase', 'advance'],
            )
            .values('date')
            .annotate(
                payments_in=Coalesce(
                    Sum('amount', filter=Q(payment_type__in=['sale', 'credit'])),
                    Decimal('0.00'),
                ),
                payments_out=Coalesce(
                    Sum('amount', filter=Q(payment_type__in=['purchase', 'advance'])),
                    Decimal('0.00'),
                ),
            )
            .order_by('date')
        )
        by_date = {row['date']: row for row in rows}

        daily_flow = []
        current_date = start_date
        while current_date <= end_date:
            row = by_date.get(current_date)
            payments_in = row['payments_in'] if row else Decimal('0.00')
            payments_out = row['payments_out'] if row else Decimal('0.00')
            daily_flow.append({
                'date': current_date,
                'payments_in': payments_in,
                'payments_out': payments_out,
                'net_flow': payments_in - payments_out,
            })
            current_date += timedelta(days=1)

        return daily_flow

    @staticmethod
    def get_payment_summary(user=None):
        """Get payment summary with consolidated Sale aggregates."""
        today = timezone.now().date()

        payments_received_today = DashboardManager._active_payments(user).filter(
            payment_type__in=['sale', 'credit'],
            date=today
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0.00')

        sale_agg = DashboardManager._active_sales(user).filter(
            payment_status__in=['pending', 'partial', 'overdue']
        ).aggregate(
            pending_sales=Coalesce(Sum('pending_amount'), Decimal('0.00')),
            overdue_total=Coalesce(
                Sum('pending_amount', filter=Q(payment_status='overdue')),
                Decimal('0.00'),
            ),
            overdue_count=Count('id', filter=Q(payment_status='overdue')),
        )

        supplier_dues = DashboardManager._active_purchases(user).filter(
            pending_amount__gt=0
        ).aggregate(
            total=Sum('pending_amount'),
            count=Count('id')
        )

        return {
            'payments_received_today': payments_received_today,
            'pending_sales_amount': sale_agg['pending_sales'],
            'overdue_amount': sale_agg['overdue_total'],
            'overdue_count': sale_agg['overdue_count'],
            'supplier_dues_amount': supplier_dues['total'] or Decimal('0.00'),
            'supplier_dues_count': supplier_dues['count'] or 0,
        }
    
    @staticmethod
    def get_credit_customers(user=None, limit=10):
        """Get credit customers with pending payments"""
        customers = DashboardManager._active_sales(user).filter(
            pending_amount__gt=0
        ).values(
            'buyer__id',
            'buyer__name',
            'buyer__phone',
            'buyer__credit_limit'
        ).annotate(
            total_pending=Sum('pending_amount'),
            order_count=Count('id'),
            oldest_pending_date=Min('date')
        ).order_by('-total_pending')[:limit]
        
        result = []
        for customer in customers:
            credit_limit = customer['buyer__credit_limit'] or Decimal('0.00')
            pending = customer['total_pending'] or Decimal('0.00')
            
            result.append({
                'buyer_id': customer['buyer__id'],
                'buyer_name': customer['buyer__name'],
                'buyer_phone': customer['buyer__phone'],
                'credit_limit': credit_limit,
                'credit_used': pending,
                'credit_available': credit_limit - pending if credit_limit > 0 else Decimal('0.00'),
                'order_count': customer['order_count'],
                'oldest_pending_date': customer['oldest_pending_date'],
            })
        
        return result
    
    # ============================================================
    # OPERATIONAL DASHBOARD
    # ============================================================
    
    @staticmethod
    def get_operational_dashboard(user=None):
        """Get daily operational data with consolidated queries."""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        today = timezone.now().date()

        sale_counts = DashboardManager._active_sales(user).aggregate(
            orders_to_deliver=Count('id', filter=Q(delivery_status__in=['pending', 'shipped'])),
            sales_waiting_payment=Count('id', filter=Q(payment_status__in=['pending', 'partial', 'overdue'])),
            delivered_today=Count('id', filter=Q(delivery_status='delivered', date=today)),
            delivered_total=Count('id', filter=Q(delivery_status='delivered')),
            non_cancelled_total=Count('id', filter=~Q(delivery_status='cancelled')),
        )

        active_purchases = DashboardManager._active_purchases(user)
        purchase_counts = active_purchases.aggregate(
            pending_purchases=Count('id', filter=Q(status__in=['pending', 'partial'])),
            today_purchases_count=Count('id', filter=Q(date=today)),
        )
        pending_purchases = purchase_counts['pending_purchases']
        today_purchases_count = purchase_counts['today_purchases_count']

        # Open purchase batches (unsold inventory)
        open_batches = active_purchases.annotate(
            remaining=F('number_of_packages') - Coalesce(
                Sum('sales__number_of_packages_sold', filter=Q(sales__is_deleted=False, sales__is_returned=False) & ~Q(sales__status='cancelled')),
                Value(0),
            )
        ).filter(remaining__gt=0).count()

        active_inv = DashboardManager._active_inventory(user)
        low_stock_items = active_inv.filter(
            Q(status__in=['low_stock', 'out_of_stock']) | Q(remaining_packages__lte=F('reorder_level')),
        ).count()

        expiring_soon_items = active_inv.filter(
            remaining_packages__gt=0,
            expiry_date__lte=today + timedelta(days=3),
        ).count()

        non_cancelled = sale_counts['non_cancelled_total'] or 0
        delivered_total = sale_counts['delivered_total'] or 0
        on_time_rate = round((delivered_total / non_cancelled) * 100, 1) if non_cancelled > 0 else 100.0

        # Recently added buyers & suppliers (last 7 days)
        week_ago_dt = timezone.now() - timedelta(days=7)
        recent_buyers = Buyer.objects.filter(
            tenant_filter,
            is_deleted=False,
            created_at__gte=week_ago_dt
        ).count()

        recent_suppliers = Supplier.objects.filter(
            tenant_filter,
            is_deleted=False,
            created_at__gte=week_ago_dt
        ).count()

        return {
            'orders_to_deliver': sale_counts['orders_to_deliver'],
            'pending_purchases': pending_purchases,
            'today_purchases_count': today_purchases_count,
            'open_purchase_batches': open_batches,
            'sales_waiting_payment': sale_counts['sales_waiting_payment'],
            'delivered_today': sale_counts['delivered_today'],
            'on_time_delivery_rate': on_time_rate,
            'low_stock_items': low_stock_items,
            'expiring_soon_items': expiring_soon_items,
            'recent_buyers': recent_buyers,
            'recent_suppliers': recent_suppliers,
        }

    # ============================================================
    # RISK ALERTS
    # ============================================================

    @staticmethod
    def get_risk_alerts(user=None):
        """Get all risk alerts for the tenant without redundant or N+1 queries."""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        today = timezone.now().date()
        alerts = []

        # 1. Expired inventory (single evaluation)
        expired_items = list(
            Inventory.objects.filter(
                tenant_filter,
                expiry_date__lt=today,
                remaining_packages__gt=0,
            ).values('fish__name', 'remaining_packages', 'expiry_date')
        )
        if expired_items:
            alerts.append({
                'type': 'expired_inventory',
                'severity': 'high',
                'title': 'Expired Inventory',
                'message': f'{len(expired_items)} items have expired',
                'items': expired_items,
            })

        # 2. Negative profit sales (single evaluation)
        negative_profit_items = list(
            Sale.objects.filter(
                tenant_filter,
                profit__lt=0,
            ).values(
                'invoice_number',
                'buyer__name',
                'profit',
                'date',
            ).order_by('date')[:10]
        )
        if negative_profit_items:
            alerts.append({
                'type': 'negative_profit',
                'severity': 'high',
                'title': 'Negative Profit Sales',
                'message': f'{len(negative_profit_items)} sales have negative profit',
                'items': negative_profit_items,
            })

        # 3. Expiring soon inventory (next 3 days, single evaluation)
        expiry_threshold = today + timedelta(days=3)
        expiring_items = list(
            Inventory.objects.filter(
                tenant_filter,
                expiry_date__isnull=False,
                expiry_date__gte=today,
                expiry_date__lte=expiry_threshold,
                remaining_packages__gt=0,
            ).values('fish__name', 'expiry_date', 'remaining_packages')
        )
        if expiring_items:
            alerts.append({
                'type': 'expiring_soon',
                'severity': 'medium',
                'title': 'Expiring Soon',
                'message': f'{len(expiring_items)} batches expiring in 3 days',
                'items': expiring_items,
            })

        # 4. Buyer credit limit exceeded (1 annotated query instead of N+1 loop)
        buyers_over_limit = list(
            Buyer.objects.filter(tenant_filter, credit_limit__gt=0)
            .annotate(
                pending_amount=Coalesce(
                    Sum(
                        'sales__pending_amount',
                        filter=Q(
                            sales__is_deleted=False,
                            sales__payment_status__in=['pending', 'partial'],
                        ),
                    ),
                    Decimal('0.00'),
                )
            )
            .filter(pending_amount__gt=F('credit_limit'))
            .values('credit_limit', 'pending_amount', buyer_name=F('name'))
        )
        if buyers_over_limit:
            alerts.append({
                'type': 'credit_limit_exceeded',
                'severity': 'high',
                'title': 'Credit Limit Exceeded',
                'message': f'{len(buyers_over_limit)} buyers exceeded credit limit',
                'items': buyers_over_limit,
            })

        # 5. Supplier unpaid > 30 days (single evaluation)
        thirty_days_ago = today - timedelta(days=30)
        overdue_supplier_items = list(
            PurchaseBatch.objects.filter(
                tenant_filter,
                pending_amount__gt=0,
                date__lt=thirty_days_ago,
            ).values(
                'supplier__name',
                'pending_amount',
                'date',
            ).order_by('-pending_amount')[:10]
        )
        if overdue_supplier_items:
            alerts.append({
                'type': 'supplier_overdue',
                'severity': 'medium',
                'title': 'Supplier Payments Overdue',
                'message': f'{len(overdue_supplier_items)} payments overdue > 30 days',
                'items': overdue_supplier_items,
            })

        # 6. Low stock alerts (single evaluation)
        low_stock_items = list(
            Inventory.objects.filter(
                tenant_filter,
                status='low_stock',
            ).values('fish__name', 'remaining_packages', 'reorder_level')
        )
        if low_stock_items:
            alerts.append({
                'type': 'low_stock',
                'severity': 'medium',
                'title': 'Low Stock Alert',
                'message': f'{len(low_stock_items)} items are low on stock',
                'items': low_stock_items,
            })

        # 7. Overdue sales payments (single evaluation)
        overdue_sale_items = list(
            Sale.objects.filter(
                tenant_filter,
                payment_status='overdue',
            ).values(
                'buyer__name',
                'pending_amount',
                'due_date',
            ).order_by('-pending_amount')[:10]
        )
        if overdue_sale_items:
            alerts.append({
                'type': 'overdue_payments',
                'severity': 'high',
                'title': 'Overdue Payments',
                'message': f'{len(overdue_sale_items)} payments are overdue',
                'items': overdue_sale_items,
            })

        return alerts
    
    # ============================================================
    # ADMIN / SUPERUSER DASHBOARD
    # ============================================================
    
    @staticmethod
    def get_admin_dashboard(superuser):
        """Get platform-wide admin dashboard (superuser only)"""
        if not superuser.is_superuser:
            return {'error': 'Access denied. Admin only.'}
        
        today = timezone.now().date()
        month_start = today.replace(day=1)
        
        # Total tenants (users with tenant relationship)
        total_tenants = User.objects.filter(is_superuser=False).count()
        
        # Active subscriptions
        active_subscriptions = Subscription.objects.filter(
            status='active',
            expiry_date__gte=today
        ).count()
        
        # Subscriptions by tier
        tier_stats = Subscription.objects.filter(
            status='active'
        ).values('tier__name').annotate(
            active_count=Count('id', filter=Q(expiry_date__gte=today)),
            total_revenue=Sum('total_paid_till_date')
        )
        
        tier_breakdown = []
        for stat in tier_stats:
            tier_breakdown.append({
                'tier_name': stat['tier__name'] or 'Unknown',
                'active_count': stat['active_count'],
                'total_revenue': stat['total_revenue'] or Decimal('0.00'),
            })
        
        # New registrations this month
        new_registrations = User.objects.filter(
            is_superuser=False,
            date_joined__gte=month_start
        ).count()
        
        # Expired subscriptions
        expired_subscriptions = Subscription.objects.filter(
            expiry_date__lt=today,
            status='active'
        ).count()
        
        # Expiring soon (within 7 days)
        expiry_warning = today + timedelta(days=7)
        expiring_soon = Subscription.objects.filter(
            status='active',
            expiry_date__gte=today,
            expiry_date__lte=expiry_warning
        ).values(
            'tenant__username',
            'tier__name',
            'expiry_date'
        )
        
        # Storage usage (simplified - based on uploads)
        # This would need actual storage tracking in production
        storage_data = []
        subscriptions = Subscription.objects.filter(
            status='active'
        ).select_related('tenant')[:10]
        
        for sub in subscriptions:
            storage_data.append({
                'tenant': sub.tenant.username if sub.tenant else 'Unknown',
                'storage_used_mb': sub.storage_used_mb or Decimal('0.00'),
                'storage_limit_gb': sub.tier.max_storage_gb,
            })
        
        return {
            'total_tenants': total_tenants,
            'active_subscriptions': active_subscriptions,
            'tier_breakdown': tier_breakdown,
            'new_registrations_this_month': new_registrations,
            'expired_subscriptions': expired_subscriptions,
            'expiring_soon': list(expiring_soon),
            'storage_usage': storage_data,
            'date': today,
        }
    
    # ============================================================
    # LEGACY METHODS (For backward compatibility)
    # ============================================================
    
    @staticmethod
    def get_today_summary(user=None):
        """Get summary for today in 2 consolidated aggregate queries."""
        today = timezone.now().date()

        purchase_agg = DashboardManager._active_purchases(user).filter(date=today).aggregate(
            total_purchase_amount=Coalesce(Sum('total_expense'), Decimal('0.00')),
            total_packages_bought=Coalesce(Sum('number_of_packages'), 0),
            pending_purchase_amount=Coalesce(Sum('pending_amount'), Decimal('0.00')),
            purchase_count=Count('id'),
        )

        sale_agg = DashboardManager._active_sales(user).filter(date=today).aggregate(
            total_sales_amount=Coalesce(Sum('total_revenue'), Decimal('0.00')),
            total_packages_sold=Coalesce(Sum('number_of_packages_sold'), 0),
            total_profit=Coalesce(Sum('profit'), Decimal('0.00')),
            pending_sales_amount=Coalesce(Sum('pending_amount'), Decimal('0.00')),
            sale_count=Count('id'),
        )

        return {
            'date': today,
            'total_purchase_amount': purchase_agg['total_purchase_amount'],
            'total_packages_bought': purchase_agg['total_packages_bought'],
            'total_sales_amount': sale_agg['total_sales_amount'],
            'total_packages_sold': sale_agg['total_packages_sold'],
            'total_profit': sale_agg['total_profit'],
            'pending_purchase_amount': purchase_agg['pending_purchase_amount'],
            'pending_sales_amount': sale_agg['pending_sales_amount'],
            'purchase_count': purchase_agg['purchase_count'],
            'sale_count': sale_agg['sale_count'],
        }

    @staticmethod
    def get_monthly_summary(year=None, month=None, user=None):
        """Get summary for a specific month in 2 consolidated aggregate queries."""
        if year is None:
            year = timezone.now().year
        if month is None:
            month = timezone.now().month

        purchase_agg = DashboardManager._active_purchases(user).filter(
            date__year=year, date__month=month
        ).aggregate(
            total_purchase=Coalesce(Sum('total_expense'), Decimal('0.00')),
            purchase_count=Count('id'),
        )

        sale_agg = DashboardManager._active_sales(user).filter(
            date__year=year, date__month=month
        ).aggregate(
            total_sales=Coalesce(Sum('total_revenue'), Decimal('0.00')),
            total_profit=Coalesce(Sum('profit'), Decimal('0.00')),
            sale_count=Count('id'),
        )

        return {
            'year': year,
            'month': month,
            'total_purchase_amount': purchase_agg['total_purchase'],
            'total_sales_amount': sale_agg['total_sales'],
            'total_profit': sale_agg['total_profit'],
            'purchase_count': purchase_agg['purchase_count'],
            'sale_count': sale_agg['sale_count'],
        }

    @staticmethod
    def get_yearly_summary(year=None, user=None):
        """Get summary for a specific year using 2 grouped DB queries instead of 41."""
        if year is None:
            year = timezone.now().year

        purchase_rows = (
            DashboardManager._active_purchases(user)
            .filter(date__year=year)
            .annotate(month_dt=TruncMonth('date'))
            .values('month_dt')
            .annotate(
                total=Coalesce(Sum('total_expense'), Decimal('0.00')),
                count=Count('id'),
            )
        )
        sale_rows = (
            DashboardManager._active_sales(user)
            .filter(date__year=year)
            .annotate(month_dt=TruncMonth('date'))
            .values('month_dt')
            .annotate(
                total_sales=Coalesce(Sum('total_revenue'), Decimal('0.00')),
                total_profit=Coalesce(Sum('profit'), Decimal('0.00')),
                count=Count('id'),
            )
        )

        p_by_month = {r['month_dt'].month: r for r in purchase_rows if r['month_dt']}
        s_by_month = {r['month_dt'].month: r for r in sale_rows if r['month_dt']}

        total_purchase = Decimal('0.00')
        total_sales = Decimal('0.00')
        total_profit = Decimal('0.00')
        purchase_count = 0
        sale_count = 0
        monthly_data = []

        for m in range(1, 13):
            p_row = p_by_month.get(m)
            s_row = s_by_month.get(m)
            m_purchase = p_row['total'] if p_row else Decimal('0.00')
            m_sales = s_row['total_sales'] if s_row else Decimal('0.00')
            m_profit = s_row['total_profit'] if s_row else Decimal('0.00')
            total_purchase += m_purchase
            total_sales += m_sales
            total_profit += m_profit
            purchase_count += p_row['count'] if p_row else 0
            sale_count += s_row['count'] if s_row else 0
            monthly_data.append({
                'month': m,
                'purchase_amount': m_purchase,
                'sales_amount': m_sales,
                'profit': m_profit,
            })

        return {
            'year': year,
            'total_purchase_amount': total_purchase,
            'total_sales_amount': total_sales,
            'total_profit': total_profit,
            'purchase_count': purchase_count,
            'sale_count': sale_count,
            'monthly_breakdown': monthly_data,
        }

    @staticmethod
    def get_profit_by_purchase_type(user=None):
        """Get profit breakdown by purchase type (single GROUP BY query)."""
        rows = (
            DashboardManager._active_sales(user)
            .values('batch__purchase_type')
            .annotate(
                total_revenue=Coalesce(Sum('total_revenue'), Decimal('0.00')),
                total_cost=Coalesce(Sum('total_cost'), Decimal('0.00')),
                profit=Coalesce(Sum('profit'), Decimal('0.00')),
                sale_count=Count('id'),
            )
        )
        by_type = {r['batch__purchase_type']: r for r in rows}
        return [
            {
                'purchase_type': ptype,
                'label': label,
                'total_revenue': by_type[ptype]['total_revenue'] if ptype in by_type else Decimal('0.00'),
                'total_cost': by_type[ptype]['total_cost'] if ptype in by_type else Decimal('0.00'),
                'profit': by_type[ptype]['profit'] if ptype in by_type else Decimal('0.00'),
                'sale_count': by_type[ptype]['sale_count'] if ptype in by_type else 0,
            }
            for ptype, label in PurchaseBatch.PURCHASE_TYPE_CHOICES
        ]

    @staticmethod
    def get_profit_by_place(user=None):
        """Get profit breakdown by place of buying (single GROUP BY query)."""
        rows = (
            DashboardManager._active_sales(user)
            .exclude(batch__place_of_buying__isnull=True)
            .exclude(batch__place_of_buying='')
            .values('batch__place_of_buying')
            .annotate(
                total_revenue=Coalesce(Sum('total_revenue'), Decimal('0.00')),
                profit=Coalesce(Sum('profit'), Decimal('0.00')),
                sale_count=Count('id'),
            )
            .order_by('-profit')
        )
        return [
            {
                'place': r['batch__place_of_buying'],
                'total_revenue': r['total_revenue'],
                'profit': r['profit'],
                'sale_count': r['sale_count'],
            }
            for r in rows
        ]

    @staticmethod
    def get_profit_by_fisherman(user=None):
        """Get profit breakdown by fisherman/supplier (single GROUP BY query)."""
        rows = (
            DashboardManager._active_sales(user)
            .exclude(batch__supplier__isnull=True)
            .values('batch__supplier__id', 'batch__supplier__name')
            .annotate(
                total_revenue=Coalesce(Sum('total_revenue'), Decimal('0.00')),
                profit=Coalesce(Sum('profit'), Decimal('0.00')),
                sale_count=Count('id'),
            )
            .order_by('-profit')
        )
        return [
            {
                'fisherman_name': r['batch__supplier__name'],
                'total_revenue': r['total_revenue'],
                'profit': r['profit'],
                'sale_count': r['sale_count'],
            }
            for r in rows
        ]

    @staticmethod
    def get_profit_by_fish_type(user=None):
        """Get profit breakdown by fish type (2 queries total, tenant-isolated)."""
        tenant_filter = DashboardManager._get_tenant_filter(user) if user else Q()
        fish_names = list(
            Fish.objects.filter(tenant_filter, is_deleted=False).values_list('id', 'name')
        )
        sales_rows = (
            DashboardManager._active_sales(user)
            .filter(batch__fish__isnull=False)
            .values('batch__fish_id')
            .annotate(
                total_revenue=Coalesce(Sum('total_revenue'), Decimal('0.00')),
                profit=Coalesce(Sum('profit'), Decimal('0.00')),
                sale_count=Count('id'),
            )
        )
        by_fish = {r['batch__fish_id']: r for r in sales_rows}
        result = []
        for fid, fname in fish_names:
            row = by_fish.get(fid)
            result.append({
                'fish_name': fname,
                'total_revenue': row['total_revenue'] if row else Decimal('0.00'),
                'profit': row['profit'] if row else Decimal('0.00'),
                'sale_count': row['sale_count'] if row else 0,
            })
        result.sort(key=lambda x: x['profit'], reverse=True)
        return result

    @staticmethod
    def get_pending_payments(user=None):
        """Get all pending payments summary."""
        purchase_pending = DashboardManager._active_purchases(user).filter(
            pending_amount__gt=0
        ).aggregate(total=Sum('pending_amount'))['total'] or Decimal('0.00')

        sales_pending = DashboardManager._active_sales(user).filter(
            pending_amount__gt=0
        ).aggregate(total=Sum('pending_amount'))['total'] or Decimal('0.00')

        return {
            'pending_to_fishermen': purchase_pending,
            'pending_from_buyers': sales_pending,
            'net_pending': sales_pending - purchase_pending,
        }

# ============================================================
# ROLLUP MODELS FOR SCALABLE ANALYTICS
# ============================================================

class DailySalesSummary(models.Model):
    """Aggregated daily sales metrics to prevent scanning the entire Sale table."""
    company = models.ForeignKey('companies.Company', on_delete=models.CASCADE, related_name='daily_sales')
    date = models.DateField()
    
    sales_count = models.IntegerField(default=0)
    total_revenue = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    total_cost = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    total_profit = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    pending_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    avg_margin_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    
    total_packages_sold = models.IntegerField(default=0)
    total_weight_sold = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)

    class Meta:
        unique_together = ('company', 'date')
        indexes = [
            models.Index(fields=['company', 'date']),
        ]

    def __str__(self):
        return f"{self.company.name} - Sales {self.date}"

class DailyPurchaseSummary(models.Model):
    """Aggregated daily purchase metrics."""
    company = models.ForeignKey('companies.Company', on_delete=models.CASCADE, related_name='daily_purchases')
    date = models.DateField()
    
    purchase_count = models.IntegerField(default=0)
    total_weight = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    total_cost = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    pending_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)

    class Meta:
        unique_together = ('company', 'date')
        indexes = [
            models.Index(fields=['company', 'date']),
        ]

    def __str__(self):
        return f"{self.company.name} - Purchases {self.date}"

class DailyInventorySummary(models.Model):
    """Daily snapshot of inventory health."""
    company = models.ForeignKey('companies.Company', on_delete=models.CASCADE, related_name='daily_inventory')
    date = models.DateField()
    
    stock_value = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)
    low_stock_count = models.IntegerField(default=0)
    spoilage_loss = models.DecimalField(max_digits=15, decimal_places=2, default=0.00)

    class Meta:
        unique_together = ('company', 'date')
        indexes = [
            models.Index(fields=['company', 'date']),
        ]

    def __str__(self):
        return f"{self.company.name} - Inventory {self.date}"
