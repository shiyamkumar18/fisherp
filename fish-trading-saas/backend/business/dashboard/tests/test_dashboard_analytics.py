import pytest
from decimal import Decimal
from datetime import timedelta
from django.utils import timezone
from business.trading.models import Sale, PurchaseBatch, Fish, FishCategory, Buyer, Supplier
from saas_platform.companies.models import Company
from business.dashboard.models import DailySalesSummary, DailyPurchaseSummary, DashboardManager
from business.dashboard.tasks import _generate_sales_summary, _generate_purchase_summary
from saas_platform.accounts.models import User

@pytest.mark.django_db
class TestDashboardAnalytics:
    @pytest.fixture
    def setup_data(self):
        self.company = Company.objects.create(name="Test Company")
        self.user = User.objects.create_user(
            username="dashboard_analytics",
            email="dashboard-analytics@example.com",
            password="testpass123",
            company=self.company,
        )
        category = FishCategory.objects.create(name="Dashboard Fish", category_type="saltwater")
        self.fish = Fish.objects.create(name="Vanjaram", category=category, company=self.company)
        self.buyer = Buyer.objects.create(name="Test Buyer", company=self.company)
        self.supplier = Supplier.objects.create(name="Test Supplier", company=self.company)
        self.today = timezone.now().date()

        # Create a purchase
        self.purchase = PurchaseBatch.objects.create(
            purchase_type="direct",
            company=self.company,
            supplier=self.supplier,
            fish=self.fish,
            date=self.today,
            number_of_packages=10,
            package_weight=10.0,
            price_per_kg=Decimal('100.00'),
            labour_cost=Decimal('50.00')
        )

        # Create a sale
        self.sale1 = Sale.objects.create(
            company=self.company,
            buyer=self.buyer,
            batch=self.purchase,
            date=self.today,
            number_of_packages_sold=5,
            selling_weight_per_package=10.0,
            selling_price_per_kg=Decimal('150.00')
        )

        self.sale2 = Sale.objects.create(
            company=self.company,
            buyer=self.buyer,
            batch=self.purchase,
            date=self.today,
            number_of_packages_sold=2,
            selling_weight_per_package=10.0,
            selling_price_per_kg=Decimal('160.00')
        )

    def test_daily_sales_rollup_accuracy(self, setup_data):
        # Generate summary
        _generate_sales_summary(self.company, self.today)
        
        # Verify
        summary = DailySalesSummary.objects.get(company=self.company, date=self.today)
        assert summary.sales_count == 2
        
        expected_revenue = self.sale1.total_revenue + self.sale2.total_revenue
        assert summary.total_revenue == expected_revenue
        
        expected_profit = self.sale1.profit + self.sale2.profit
        assert summary.total_profit == expected_profit

    def test_dashboard_manager_trend(self, setup_data):
        _generate_sales_summary(self.company, self.today)
        trend = DashboardManager.get_sales_trend(user=self.user, days=7)
        
        today_data = next((item for item in trend if item['date'] == self.today), None)
        assert today_data is not None
        assert today_data['count'] == 2
        
        expected_revenue = self.sale1.total_revenue + self.sale2.total_revenue
        assert today_data['revenue'] == expected_revenue

    def test_dashboard_manager_trend_applies_buyer_filter(self, setup_data):
        other_buyer = Buyer.objects.create(name="Other Buyer", company=self.company)
        Sale.objects.create(
            company=self.company,
            buyer=other_buyer,
            batch=self.purchase,
            date=self.today,
            number_of_packages_sold=1,
            selling_weight_per_package=10.0,
            selling_price_per_kg=Decimal('200.00'),
        )

        unfiltered = DashboardManager.get_sales_trend(user=self.user, days=7)
        filtered = DashboardManager.get_sales_trend(
            user=self.user,
            days=7,
            filters={'buyer': str(self.buyer.id)},
        )

        unfiltered_today = next(item for item in unfiltered if item['date'] == self.today)
        filtered_today = next(item for item in filtered if item['date'] == self.today)
        assert unfiltered_today['count'] == 3
        assert filtered_today['count'] == 2
        assert filtered_today['revenue'] == self.sale1.total_revenue + self.sale2.total_revenue
