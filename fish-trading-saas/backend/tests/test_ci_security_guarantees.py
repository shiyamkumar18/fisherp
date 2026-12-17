"""
Security, multi-tenant header spoofing, and financial calculation regression tests
enforced in CI on PostgreSQL.
"""
from decimal import Decimal
import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from business.dashboard.models import DashboardManager
from business.trading.models import Sale
from tests.conftest_fixtures import make_active_subscription
from tests.factories import (
    BuyerFactory,
    FishFactory,
    PurchaseBatchFactory,
    SupplierFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def _jwt_client(user, extra_headers=None):
    client = APIClient()
    token = str(RefreshToken.for_user(user).access_token)
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
    if extra_headers:
        headers.update(extra_headers)
    client.credentials(**headers)
    return client


class TestTenantHeaderSpoofingBlocked:
    """Client-supplied tenant/impersonation headers must never override authenticated tenant context."""

    def test_forged_tenant_headers_cannot_read_other_company_records(self):
        tenant_a = UserFactory(role="tenant_admin")
        tenant_b = UserFactory(role="tenant_admin")
        make_active_subscription(tenant_a.company)
        make_active_subscription(tenant_b.company)

        buyer_a = BuyerFactory(tenant=tenant_a)
        buyer_b = BuyerFactory(tenant=tenant_b)
        batch_b = PurchaseBatchFactory(tenant=tenant_b)

        spoofed_tenant_headers = {
            "HTTP_X_TENANT_ID": str(tenant_b.company_id),
            "HTTP_X_COMPANY_ID": str(tenant_b.company_id),
        }
        client = _jwt_client(tenant_a, spoofed_tenant_headers)

        buyers_resp = client.get("/api/buyers/")
        assert buyers_resp.status_code == status.HTTP_200_OK
        buyer_rows = (
            buyers_resp.data.get("results", buyers_resp.data)
            if isinstance(buyers_resp.data, dict)
            else buyers_resp.data
        )
        buyer_ids = {row["id"] for row in buyer_rows}
        assert buyer_a.id in buyer_ids
        assert buyer_b.id not in buyer_ids

        detail_resp = client.get(f"/api/buyers/{buyer_b.id}/")
        assert detail_resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        batch_resp = client.get(f"/api/purchase-batches/{batch_b.id}/")
        assert batch_resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        # Forged impersonation headers without a verified server-side session are rejected outright.
        forged_imp_client = _jwt_client(
            tenant_a,
            {
                "HTTP_X_IMPERSONATE_TENANT": str(tenant_b.company_id),
                "HTTP_X_IMPERSONATION_ID": "999999",
            },
        )
        imp_resp = forged_imp_client.get("/api/buyers/")
        assert imp_resp.status_code == status.HTTP_403_FORBIDDEN

    def test_forged_tenant_headers_cannot_mutate_or_delete_other_company_records(self):
        tenant_a = UserFactory(role="tenant_admin")
        tenant_b = UserFactory(role="tenant_admin")
        make_active_subscription(tenant_a.company)
        make_active_subscription(tenant_b.company)

        buyer_b = BuyerFactory(name="Protected Buyer B", tenant=tenant_b)
        spoofed_headers = {
            "HTTP_X_TENANT_ID": str(tenant_b.company_id),
            "HTTP_X_COMPANY_ID": str(tenant_b.company_id),
        }
        client = _jwt_client(tenant_a, spoofed_headers)

        patch_resp = client.patch(
            f"/api/buyers/{buyer_b.id}/",
            {"name": "Tampered"},
            format="json",
        )
        assert patch_resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        del_resp = client.delete(f"/api/buyers/{buyer_b.id}/")
        assert del_resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        buyer_b.refresh_from_db()
        assert buyer_b.name == "Protected Buyer B"

    def test_platform_operator_with_forged_headers_still_blocked_without_session_impersonation(self):
        operator = UserFactory(role="platform_operator")
        tenant_b = UserFactory(role="tenant_admin")
        buyer_b = BuyerFactory(tenant=tenant_b)

        spoofed_headers = {
            "HTTP_X_TENANT_ID": str(tenant_b.company_id),
            "HTTP_X_COMPANY_ID": str(tenant_b.company_id),
            "HTTP_X_IMPERSONATE_TENANT": str(tenant_b.company_id),
        }
        client = _jwt_client(operator, spoofed_headers)
        resp = client.get("/api/buyers/")
        if resp.status_code == status.HTTP_200_OK:
            rows = resp.data.get("results", resp.data) if isinstance(resp.data, dict) else resp.data
            assert buyer_b.id not in {row["id"] for row in rows}
        else:
            assert resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_401_UNAUTHORIZED)


class TestFinancialPrecisionAndPartialPayment:
    """Verify exact Decimal arithmetic and partial-payment reconciliation on Sale and PurchaseBatch."""

    def test_partial_payment_and_decimal_precision_on_sale(self):
        tenant = UserFactory(role="tenant_admin")
        fish = FishFactory(tenant=tenant)
        buyer = BuyerFactory(tenant=tenant)
        batch = PurchaseBatchFactory(
            tenant=tenant,
            fish=fish,
            number_of_packages=4,
            package_weight=Decimal("12.50"),
            price_per_kg=Decimal("240.00"),
            labour_cost=Decimal("100.00"),
            ice_cost=Decimal("50.00"),
            transport_cost=Decimal("50.00"),
            commission_cost=Decimal("0.00"),
            other_cost=Decimal("0.00"),
            amount_paid=Decimal("5000.00"),
        )
        # total_weight = 50.00 kg; fish_cost = 12000.00; total_expense = 12200.00; cost/kg = 244.00
        assert batch.total_weight == Decimal("50.00")
        assert batch.total_expense == Decimal("12200.00")
        assert batch.actual_cost_per_kg == Decimal("244.00")
        assert batch.pending_amount == Decimal("7200.00")

        sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=tenant,
            company=tenant.company,
            sale_type="wholesale",
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("12.50"),
            selling_price_per_kg=Decimal("310.00"),
            amount_received=Decimal("3000.00"),
        )
        # total_revenue = 25 * 310 = 7750.00; partial payment 3000.00
        assert sale.total_revenue == Decimal("7750.00")
        assert sale.payment_status == "partial"
        assert sale.pending_amount == sale.final_amount - Decimal("3000.00")
        assert sale.profit == Decimal("7750.00") - (Decimal("25.00") * Decimal("244.00"))


class TestDashboardIsolationSoftDeletesAndQueryEfficiency:
    """Regression coverage for impersonation leakage, voided/cancelled exclusions, and N+1 elimination."""

    def test_cancelled_returned_and_deleted_sales_excluded_from_financials_and_api(self):
        tenant = UserFactory(role="tenant_admin")
        make_active_subscription(tenant.company)
        fish = FishFactory(tenant=tenant)
        buyer = BuyerFactory(tenant=tenant)
        batch = PurchaseBatchFactory(
            tenant=tenant,
            fish=fish,
            number_of_packages=20,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            labour_cost=Decimal("0.00"),
            ice_cost=Decimal("0.00"),
            transport_cost=Decimal("0.00"),
            commission_cost=Decimal("0.00"),
            other_cost=Decimal("0.00"),
        )
        active_sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=tenant,
            company=tenant.company,
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("150.00"),
        )
        cancelled_sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=tenant,
            company=tenant.company,
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("150.00"),
            status="cancelled",
        )
        returned_sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=tenant,
            company=tenant.company,
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("150.00"),
            is_returned=True,
        )
        deleted_sale = Sale.objects.create(
            batch=batch,
            buyer=buyer,
            tenant=tenant,
            company=tenant.company,
            number_of_packages_sold=2,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("150.00"),
            is_deleted=True,
        )

        overview = DashboardManager.get_financial_overview(tenant)
        assert overview["today_sales"] == Decimal("3000.00")
        assert overview["today_profit"] == Decimal("1000.00")
        assert overview["outstanding_receivables"] == Decimal("3000.00")

        client = _jwt_client(tenant)
        resp = client.get("/api/sales/")
        assert resp.status_code == status.HTTP_200_OK
        rows = resp.data.get("results", resp.data) if isinstance(resp.data, dict) else resp.data
        returned_ids = {row["id"] for row in rows}
        assert deleted_sale.id not in returned_ids
        assert returned_ids == {active_sale.id, cancelled_sale.id, returned_sale.id}

    def test_impersonating_superuser_scoped_strictly_to_target_tenant(self):
        co_a_user = UserFactory(role="tenant_admin")
        co_b_user = UserFactory(role="tenant_admin")
        buyer_a = BuyerFactory(tenant=co_a_user)
        buyer_b = BuyerFactory(tenant=co_b_user)
        batch_a = PurchaseBatchFactory(
            tenant=co_a_user,
            number_of_packages=5,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            labour_cost=Decimal("0.00"),
            ice_cost=Decimal("0.00"),
            transport_cost=Decimal("0.00"),
            commission_cost=Decimal("0.00"),
            other_cost=Decimal("0.00"),
        )
        batch_b = PurchaseBatchFactory(
            tenant=co_b_user,
            number_of_packages=5,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            labour_cost=Decimal("0.00"),
            ice_cost=Decimal("0.00"),
            transport_cost=Decimal("0.00"),
            commission_cost=Decimal("0.00"),
            other_cost=Decimal("0.00"),
        )
        Sale.objects.create(
            batch=batch_a,
            buyer=buyer_a,
            tenant=co_a_user,
            company=co_a_user.company,
            number_of_packages_sold=1,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("120.00"),
        )
        Sale.objects.create(
            batch=batch_b,
            buyer=buyer_b,
            tenant=co_b_user,
            company=co_b_user.company,
            number_of_packages_sold=1,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("500.00"),
        )

        superuser = UserFactory(role="platform_superadmin", is_superuser=True)
        superuser._impersonating = True
        superuser.company = co_a_user.company

        overview = DashboardManager.get_financial_overview(superuser)
        assert overview["today_sales"] == Decimal("1200.00")

    def test_grouped_dashboard_methods_avoid_n_plus_one_queries(self):
        tenant = UserFactory(role="tenant_admin")
        make_active_subscription(tenant.company)
        for idx in range(4):
            fish = FishFactory(name=f"Species-{idx}", tenant=tenant)
            sup = SupplierFactory(name=f"Fisher-{idx}", tenant=tenant)
            buyer = BuyerFactory(tenant=tenant)
            batch = PurchaseBatchFactory(
                tenant=tenant,
                fish=fish,
                supplier=sup,
                place_of_buying=f"Harbor-{idx}",
                number_of_packages=5,
                package_weight=Decimal("10.00"),
                price_per_kg=Decimal("100.00"),
            )
            Sale.objects.create(
                batch=batch,
                buyer=buyer,
                tenant=tenant,
                company=tenant.company,
                number_of_packages_sold=1,
                selling_weight_per_package=Decimal("10.00"),
                selling_price_per_kg=Decimal("140.00"),
            )

        for fn in (
            lambda: DashboardManager.get_profit_by_purchase_type(tenant),
            lambda: DashboardManager.get_profit_by_place(tenant),
            lambda: DashboardManager.get_profit_by_fisherman(tenant),
            lambda: DashboardManager.get_profit_by_fish_type(tenant),
            lambda: DashboardManager.get_today_summary(tenant),
            lambda: DashboardManager.get_yearly_summary(user=tenant),
        ):
            with CaptureQueriesContext(connection) as ctx:
                fn()
            assert len(ctx) <= 3

    def test_invalid_dashboard_query_params_do_not_500(self):
        tenant = UserFactory(role="tenant_admin")
        make_active_subscription(tenant.company)
        client = _jwt_client(tenant)

        resp = client.get("/api/dashboard/sales-trend/?days=notanumber")
        assert resp.status_code == status.HTTP_200_OK

        resp2 = client.get("/api/dashboard/top-buyers/?limit=-5")
        assert resp2.status_code == status.HTTP_200_OK
