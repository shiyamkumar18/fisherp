"""
Regression tests verifying fixes for financial calculations, inventory/return sync,
multi-item purchases, analytics queries, payment ledger sync, JWT subscription
enforcement, tenant-scoped supplier IDs, and concurrent overselling guards.
"""
from datetime import timedelta
from decimal import Decimal
import threading

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from business.trading.models import (
    Buyer,
    Fish,
    FishCategory,
    Inventory,
    JournalEntry,
    Payment,
    PurchaseBatch,
    Sale,
    StockMovement,
    Supplier,
)
from business.trading.services.payment_service import PaymentService
from saas_platform.accounts.models import User
from saas_platform.accounts.views.multi_identifier_auth import find_user_by_identifier
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription, SubscriptionTier
from services.analytics import AnalyticsService
from services.purchase import PurchaseService
from services.trading.purchase_service import PurchaseBatchService
from services.trading.sale_service import SaleService

pytestmark = pytest.mark.django_db


def _setup_tenant(slug_prefix="co"):
    import uuid

    uid = uuid.uuid4().hex[:8]
    company = Company.objects.create(name=f"Marine {uid}", slug=f"{slug_prefix}-{uid}", is_active=True)
    user = User.objects.create_user(
        username=f"trader_{uid}",
        email=f"trader_{uid}@example.com",
        password="StrongPassword!123",
        role="tenant_admin",
        company=company,
    )
    company.admin = user
    company.save(update_fields=["admin"])
    return company, user


def _make_subscription(company, *, expired=False):
    tier, _ = SubscriptionTier.objects.get_or_create(
        name="basic",
        defaults={"max_users": 10, "max_storage_gb": 5, "price_monthly": 29, "price_yearly": 290},
    )
    expiry = timezone.now() - timedelta(days=2) if expired else timezone.now() + timedelta(days=30)
    return Subscription.objects.create(
        company=company,
        tenant=company.admin,
        tier=tier,
        status="active",
        start_date=timezone.now() - timedelta(days=10),
        expiry_date=expiry,
    )


def _make_fish(company, user, name="Pomfret"):
    import uuid

    cat, _ = FishCategory.objects.get_or_create(name=f"SeaFish-{uuid.uuid4().hex[:6]}")
    return Fish.objects.create(
        name=name,
        category=cat,
        unit_type="box",
        box_weight_kg=Decimal("10.00"),
        tenant=user,
        company=company,
    )


class TestFinancialAndStockFixes:
    def test_sale_cogs_includes_purchase_overheads(self):
        company, user = _setup_tenant()
        fish = _make_fish(company, user)
        buyer = Buyer.objects.create(name="Harbor Buyer", tenant=user, company=company)
        batch = PurchaseBatch.objects.create(
            purchase_type="package",
            fish=fish,
            number_of_packages=10,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            labour_cost=Decimal("1000.00"),
            ice_cost=Decimal("500.00"),
            transport_cost=Decimal("1000.00"),
            commission_cost=Decimal("500.00"),
            other_cost=Decimal("0.00"),
            amount_paid=Decimal("0.00"),
            tenant=user,
            company=company,
        )
        # Landed cost = (10000 + 3000) / 100kg = 130.00/kg
        assert batch.actual_cost_per_kg == Decimal("130.00")

        sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=user,
            company=company,
            sale_type="wholesale",
            number_of_packages_sold=10,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("120.00"),
            amount_received=Decimal("0.00"),
        )
        assert sale.total_revenue == Decimal("12000.00")
        assert sale.total_cost == Decimal("13000.00")
        assert sale.profit == Decimal("-1000.00")

    def test_multi_item_purchase_allocates_payment_once_and_updates_supplier(self):
        company, user = _setup_tenant()
        fish1 = _make_fish(company, user, name="Vanjaram")
        fish2 = _make_fish(company, user, name="Sardine")
        supplier = Supplier.objects.create(name="Coast Supplier", tenant=user, company=company)

        result = PurchaseService.create_purchase(
            user=user,
            company=company,
            supplier_id=supplier.id,
            items=[
                {"product_id": fish1.id, "qty": 10, "cost_price": 100},  # 1000
                {"product_id": fish2.id, "qty": 10, "cost_price": 100},  # 1000
            ],
            payment_method="upi",
            amount_paid=500,
        )

        assert result.total_amount == Decimal("2000")
        assert result.amount_paid == Decimal("500")
        assert result.pending_amount == Decimal("1500")

        batches = list(PurchaseBatch.objects.filter(company=company).order_by("id"))
        assert len(batches) == 2
        assert batches[0].amount_paid == Decimal("500.00")
        assert batches[0].pending_amount == Decimal("500.00")
        assert batches[1].amount_paid == Decimal("0.00")
        assert batches[1].pending_amount == Decimal("1000.00")

        payments = Payment.objects.filter(company=company, payment_type="purchase")
        assert payments.count() == 1
        assert payments.first().amount == Decimal("500.00")

        supplier.refresh_from_db()
        assert supplier.total_purchases == Decimal("2000.00")
        assert supplier.total_paid == Decimal("500.00")
        assert supplier.outstanding_amount == Decimal("1500.00")

    def test_process_return_restores_batch_inventory_and_blocks_double_return(self):
        company, user = _setup_tenant()
        fish = _make_fish(company, user)
        buyer = Buyer.objects.create(name="Return Buyer", tenant=user, company=company)
        batch = PurchaseBatchService(user).create_purchase_batch(
            {
                "purchase_type": "package",
                "fish": fish,
                "number_of_packages": 5,
                "package_weight": Decimal("20.00"),
                "price_per_kg": Decimal("100.00"),
                "company": company,
                "tenant": user,
                "created_by": user,
            }
        )
        inv = Inventory.objects.get(purchase_batch=batch)
        assert inv.remaining_packages == 5

        sale = SaleService(user).create_sale(
            {
                "batch": batch,
                "buyer": buyer,
                "company": company,
                "tenant": user,
                "sale_type": "retail",
                "number_of_packages_sold": 3,
                "selling_weight_per_package": Decimal("20.00"),
                "selling_price_per_kg": Decimal("150.00"),
                "amount_received": Decimal("9000.00"),
            }
        )
        inv.refresh_from_db()
        assert inv.remaining_packages == 2
        assert batch.get_remaining_packages() == 2

        SaleService(user).process_return(
            sale,
            timezone.localdate(),
            "Quality issue",
            refund_amount=Decimal("4500.00"),
        )
        inv.refresh_from_db()
        assert inv.remaining_packages == 5
        assert batch.get_remaining_packages() == 5
        assert StockMovement.objects.filter(purchase_batch=batch, movement_type="return").count() == 1
        assert Payment.objects.filter(sale=sale, payment_type="refund").count() == 1

        with pytest.raises(ValidationError):
            SaleService(user).process_return(sale, timezone.localdate(), "Duplicate", refund_amount=0)

    def test_update_purchase_batch_packages_syncs_inventory(self):
        company, user = _setup_tenant()
        fish = _make_fish(company, user)
        svc = PurchaseBatchService(user)
        batch = svc.create_purchase_batch(
            {
                "purchase_type": "package",
                "fish": fish,
                "number_of_packages": 4,
                "package_weight": Decimal("10.00"),
                "price_per_kg": Decimal("100.00"),
                "company": company,
                "tenant": user,
                "created_by": user,
            }
        )
        svc.update_purchase_batch(batch, {"number_of_packages": 6})
        inv = Inventory.objects.get(purchase_batch=batch)
        assert inv.remaining_packages == 6
        assert inv.remaining_weight_kg == Decimal("60.00")
        assert StockMovement.objects.filter(purchase_batch=batch, movement_type="correction").exists()

    def test_analytics_service_queries_and_costs_do_not_crash_or_double_count(self):
        company, user = _setup_tenant()
        fish = _make_fish(company, user, name="Seer")
        buyer = Buyer.objects.create(name="Analytics Buyer", tenant=user, company=company)
        batch = PurchaseBatchService(user).create_purchase_batch(
            {
                "purchase_type": "package",
                "fish": fish,
                "number_of_packages": 10,
                "package_weight": Decimal("10.00"),
                "price_per_kg": Decimal("100.00"),
                "transport_cost": Decimal("1000.00"),
                "company": company,
                "tenant": user,
                "created_by": user,
            }
        )
        SaleService(user).create_sale(
            {
                "batch": batch,
                "buyer": buyer,
                "company": company,
                "tenant": user,
                "sale_type": "wholesale",
                "number_of_packages_sold": 5,
                "selling_weight_per_package": Decimal("10.00"),
                "selling_price_per_kg": Decimal("150.00"),
                "amount_received": Decimal("2500.00"),
            }
        )
        Payment.objects.create(
            payment_type="sale",
            payment_mode="upi",
            amount=Decimal("2500.00"),
            status="paid",
            company=company,
            tenant=user,
        )

        analytics = AnalyticsService(company, user)
        sold_remaining = analytics.get_sold_vs_remaining()
        assert sold_remaining == [{"product": "Seer", "sold_qty": 50.0, "remaining_qty": 50.0}]

        loss = analytics.get_loss_analysis()
        assert len(loss) == 1
        # Total batch expense = 10000 + 1000 = 11000 (not 21000); revenue = 7500 -> loss = 3500
        assert loss[0]["loss_amount"] == pytest.approx(3500.0)

        pay_breakdown = analytics.get_payment_analysis()
        assert pay_breakdown["cash"] == 0.0
        assert pay_breakdown["upi"] == pytest.approx(2500.0)
        assert pay_breakdown["credit"] == pytest.approx(5000.0)

        assert isinstance(analytics.get_demand_trend(), list)
        assert analytics.get_demand_trend()[0]["sold_qty"] == pytest.approx(50.0)
        assert isinstance(analytics.get_profit_trend(period="weekly"), list)
        assert isinstance(analytics.get_dashboard_summary(), dict)

    def test_payment_service_mark_paid_and_reverse_sync_sale_batch_supplier_and_journal(self):
        company, user = _setup_tenant()
        fish = _make_fish(company, user)
        supplier = Supplier.objects.create(
            name="Pay Sup",
            total_purchases=Decimal("5000.00"),
            outstanding_amount=Decimal("5000.00"),
            tenant=user,
            company=company,
        )
        batch = PurchaseBatch.objects.create(
            purchase_type="package",
            supplier=supplier,
            fish=fish,
            number_of_packages=5,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            amount_paid=Decimal("0.00"),
            tenant=user,
            company=company,
        )
        buyer = Buyer.objects.create(name="Pay Buyer", tenant=user, company=company)
        sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=user,
            company=company,
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("150.00"),
            amount_received=Decimal("0.00"),
        )

        sale_payment = Payment.objects.create(
            payment_type="sale",
            payment_mode="bank_transfer",
            sale=sale,
            buyer=buyer,
            amount=Decimal("1000.00"),
            status="draft",
            tenant=user,
            company=company,
        )
        PaymentService.mark_as_paid(sale_payment, user)
        sale.refresh_from_db()
        assert sale.amount_received == Decimal("1000.00")
        assert sale.pending_amount == Decimal("2000.00")
        assert JournalEntry.objects.get(payment=sale_payment).account_credit == "Accounts Receivable"

        PaymentService.reverse_payment(sale_payment, user, "Cheque bounced")
        sale.refresh_from_db()
        assert sale.amount_received == Decimal("0.00")
        assert sale.pending_amount == Decimal("3000.00")

        sup_payment = Payment.objects.create(
            payment_type="purchase",
            payment_mode="cash",
            purchase_batch=batch,
            supplier=supplier,
            amount=Decimal("2000.00"),
            status="draft",
            tenant=user,
            company=company,
        )
        PaymentService.mark_as_paid(sup_payment, user)
        batch.refresh_from_db()
        supplier.refresh_from_db()
        assert batch.amount_paid == Decimal("2000.00")
        assert supplier.total_paid == Decimal("2000.00")
        assert supplier.outstanding_amount == Decimal("3000.00")


class TestSecurityTenancyAndAuthFixes:
    def test_jwt_requests_cannot_bypass_expired_subscription_enforcement(self):
        company, user = _setup_tenant()
        _make_subscription(company, expired=True)
        token = str(RefreshToken.for_user(user).access_token)

        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        resp = client.post("/api/buyers/", {"name": "Blocked JWT Buyer"}, format="json")
        assert resp.status_code == status.HTTP_403_FORBIDDEN
        assert resp.json()["code"] == "SUBSCRIPTION_EXPIRED"

        # Active subscription allows the exact same JWT write
        sub = Subscription.objects.get(company=company)
        sub.status = "active"
        sub.expiry_date = timezone.now() + timedelta(days=30)
        sub.save()

        ok_resp = client.post("/api/buyers/", {"name": "Allowed JWT Buyer"}, format="json")
        assert ok_resp.status_code == status.HTTP_201_CREATED

    def test_supplier_id_number_is_unique_per_company_not_globally(self):
        co_a, user_a = _setup_tenant("coa")
        co_b, user_b = _setup_tenant("cob")

        sup_a = Supplier.objects.create(name="Sup A", id_number="LIC-1001", tenant=user_a, company=co_a)
        sup_b = Supplier.objects.create(name="Sup B", id_number="LIC-1001", tenant=user_b, company=co_b)
        assert sup_a.pk != sup_b.pk

        with pytest.raises(IntegrityError):
            with transaction.atomic():
                Supplier.objects.create(name="Sup A Dup", id_number="LIC-1001", tenant=user_a, company=co_a)

        # Multiple blank ID numbers within the same company must not collide
        Supplier.objects.create(name="Blank 1", id_number="", tenant=user_a, company=co_a)
        Supplier.objects.create(name="Blank 2", id_number="", tenant=user_a, company=co_a)

    def test_multi_identifier_lookup_falls_back_to_username(self):
        _, user = _setup_tenant()
        assert find_user_by_identifier(user.username) == user


@pytest.mark.django_db(transaction=True)
def test_concurrent_sales_cannot_oversell_remaining_packages():
    company, user = _setup_tenant("conc")
    fish = _make_fish(company, user)
    buyer = Buyer.objects.create(name="Concurrent Buyer", tenant=user, company=company)
    batch = PurchaseBatchService(user).create_purchase_batch(
        {
            "purchase_type": "package",
            "fish": fish,
            "number_of_packages": 5,
            "package_weight": Decimal("10.00"),
            "price_per_kg": Decimal("100.00"),
            "company": company,
            "tenant": user,
            "created_by": user,
        }
    )

    successes = []
    failures = []
    barrier = threading.Barrier(2)

    def attempt_sale():
        try:
            barrier.wait(timeout=5)
            sale = SaleService(user).create_sale(
                {
                    "batch": batch,
                    "buyer": buyer,
                    "company": company,
                    "tenant": user,
                    "sale_type": "retail",
                    "number_of_packages_sold": 4,
                    "selling_weight_per_package": Decimal("10.00"),
                    "selling_price_per_kg": Decimal("150.00"),
                }
            )
            successes.append(sale.pk)
        except Exception as exc:
            failures.append(str(exc))
        finally:
            connection.close()

    t1 = threading.Thread(target=attempt_sale)
    t2 = threading.Thread(target=attempt_sale)
    t1.start()
    t2.start()
    t1.join()
    t2.join()

    assert len(successes) == 1
    assert len(failures) == 1
    inv = Inventory.objects.get(purchase_batch=batch)
    assert inv.remaining_packages == 1
    assert batch.get_remaining_packages() == 1
