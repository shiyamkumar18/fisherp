import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from business.trading.models import Supplier
from saas_platform.accounts.models import LEGACY_PLATFORM_ROLES, PLATFORM_ROLES
from saas_platform.accounts.models_audit import AuditLog
from saas_platform.support.models import SupportTicket
from tests.factories import CompanyFactory, SubscriptionFactory, SubscriptionTierFactory, UserFactory

User = get_user_model()
pytestmark = pytest.mark.django_db


def _auth_jwt_client(user):
    refresh = RefreshToken.for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    return client, str(refresh)


def test_all_11_platform_roles_authenticate_and_refresh_cleanly():
    raw_password = "StrongPlatformPassword!2026"
    client = APIClient()

    for role in sorted(PLATFORM_ROLES | LEGACY_PLATFORM_ROLES):
        u = User.objects.create_user(
            username=f"test_{role}",
            email=f"test_{role}@demo.fisherp.invalid",
            password=raw_password,
            role=role,
            is_superuser=(role in {"platform_operator", "platform_superadmin"}),
        )
        login_resp = client.post(
            "/api/auth/login/",
            {"email": u.email, "password": raw_password},
            format="json",
        )
        assert login_resp.status_code == status.HTTP_200_OK, role
        body = login_resp.json()
        assert body["role"] in PLATFORM_ROLES
        assert body["is_platform_user"] is True
        assert isinstance(body["platform_capabilities"], list)
        assert len(body["platform_capabilities"]) > 0

        refresh_resp = client.post(
            "/api/auth/token/refresh/",
            {"refresh": body["refresh"]},
            format="json",
        )
        assert refresh_resp.status_code == status.HTTP_200_OK, role

        prof_client = APIClient()
        prof_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh_resp.json()['access']}")
        prof_resp = prof_client.get("/api/auth/profile/")
        assert prof_resp.status_code == status.HTTP_200_OK
        assert prof_resp.json()["role"] in PLATFORM_ROLES


def test_suspended_platform_user_is_blocked_at_login_jwt_and_refresh():
    raw_password = "StrongPlatformPassword!2026"
    u = User.objects.create_user(
        username="suspended_ops",
        email="suspended_ops@demo.fisherp.invalid",
        password=raw_password,
        role="platform_devops",
    )
    jwt_client, refresh_str = _auth_jwt_client(u)
    assert jwt_client.get("/api/platform/diagnostics/health/").status_code == status.HTTP_200_OK

    u.is_suspended = True
    u.save(update_fields=["is_suspended"])

    assert jwt_client.get("/api/platform/diagnostics/health/").status_code == status.HTTP_401_UNAUTHORIZED
    assert jwt_client.post("/api/auth/token/refresh/", {"refresh": refresh_str}, format="json").status_code == status.HTTP_401_UNAUTHORIZED
    assert APIClient().post("/api/auth/login/", {"email": u.email, "password": raw_password}, format="json").status_code == status.HTTP_403_FORBIDDEN


def test_platform_role_capability_matrix_and_default_deny():
    company = CompanyFactory()
    tier = SubscriptionTierFactory(name="pro", price_monthly=199, price_yearly=1990)
    sub = SubscriptionFactory(company=company, tier=tier, status="payment_failed", failed_payment_count=2)
    ticket_creator = UserFactory(role="tenant_admin", company=company)
    ticket = SupportTicket.objects.create(
        tenant=company,
        creator=ticket_creator,
        subject="Cold chain alert assistance",
        description="Sensor ping check",
        priority="high",
    )

    users = {
        role: UserFactory(role=role, is_superuser=(role in {"platform_operator", "platform_superadmin"}))
        for role in (PLATFORM_ROLES | LEGACY_PLATFORM_ROLES)
    }

    # 1. DevOps: Infra health & service actions allowed; Finance/Billing/Support/Impersonation denied
    c = APIClient()
    c.force_authenticate(users["platform_devops"])
    assert c.get("/api/platform/diagnostics/health/").status_code == 200
    assert c.post("/api/platform/diagnostics/services/", {"action": "run_health_check", "service": "Redis"}, format="json").status_code == 200
    assert c.get("/api/platform/enterprise/revenue/").status_code == 403
    assert c.get("/api/platform/subscriptions/").status_code == 403
    assert c.get("/api/support/tickets/").status_code == 403
    assert c.post(f"/api/platform/impersonate/{company.id}/start/", {"reason": "Unauthorized probe test"}).status_code == 403

    # 2. Finance: Revenue ledger allowed; Diagnostics, billing mutation, impersonation denied
    c.force_authenticate(users["platform_finance"])
    assert c.get("/api/platform/enterprise/revenue/").status_code == 200
    assert c.get("/api/platform/billing-history/").status_code == 200
    assert c.get("/api/platform/diagnostics/health/").status_code == 403
    assert c.post("/api/platform/enterprise/billing/failed/", {"action": "retry", "subscription_id": sub.id}, format="json").status_code == 403
    assert c.post(f"/api/platform/impersonate/{company.id}/start/", {"reason": "Unauthorized finance probe"}).status_code == 403

    # 3. Billing: Failed billing queue + audited retry + billing ticket work allowed; Diagnostics/Staff/Impersonation denied
    c.force_authenticate(users["platform_billing"])
    assert c.get("/api/platform/enterprise/billing/failed/").status_code == 200
    assert c.post("/api/platform/enterprise/billing/failed/", {"action": "retry", "subscription_id": sub.id}, format="json").status_code == 200
    assert AuditLog.objects.filter(user=users["platform_billing"], model_name="Subscription").exists()
    assert c.get("/api/platform/diagnostics/health/").status_code == 403
    assert c.get("/api/platform/staff/kpis/").status_code == 403
    assert c.post(f"/api/platform/impersonate/{company.id}/start/", {"reason": "Unauthorized billing probe"}).status_code == 403

    # 4. Support Manager: War room, ticket assignment, read-only staff KPIs allowed; Staff invite & revenue denied
    c.force_authenticate(users["platform_support_manager"])
    assert c.get("/api/support/tickets/war_room_metrics/").status_code == 200
    assert c.get("/api/platform/staff/kpis/").status_code == 200
    assert c.post(f"/api/support/tickets/{ticket.id}/assign/", {"assignee_id": users["platform_support_l2"].id}, format="json").status_code == 200
    assert c.post("/api/platform/staff/invites/", {"email": "new@demo.fisherp.invalid", "role": "platform_support_l1"}, format="json").status_code == 403
    assert c.get("/api/platform/enterprise/revenue/").status_code == 403

    # 5. Customer Success & Onboarding & Sales Manager
    c.force_authenticate(users["platform_customer_success"])
    assert c.get("/api/platform/growth/kpis/").status_code == 200
    assert c.get("/api/platform/enterprise/churn/prediction/").status_code == 200
    assert c.post("/api/platform/growth/tenants/", {"action": "suspend", "tenant_id": company.id}, format="json").status_code == 403

    c.force_authenticate(users["platform_sales_manager"])
    assert c.get("/api/platform/growth/funnel/").status_code == 200
    assert c.get("/api/platform/growth/plans/").status_code == 200
    assert c.get("/api/platform/diagnostics/health/").status_code == 403

    c.force_authenticate(users["platform_onboarding"])
    assert c.get("/api/platform/growth/kanban/").status_code == 200
    assert c.post("/api/platform/growth/tenants/", {"action": "notify", "tenant_id": company.id}, format="json").status_code == 200
    assert c.post(f"/api/platform/tenants/{company.id}/suspend/", {"action": "suspend", "reason": "No"}).status_code == 403

    # 6. Support L2 vs Support L1
    c.force_authenticate(users["platform_support_l2"])
    assert c.get("/api/platform/diagnostics/health/").status_code == 200
    assert c.post("/api/platform/diagnostics/services/", {"action": "restart", "service": "Redis"}, format="json").status_code == 403
    assert c.post(f"/api/support/tickets/{ticket.id}/escalate/", {"reason": "Deep DB lock trace needed"}, format="json").status_code == 200

    c.force_authenticate(users["platform_support_l1"])
    assert c.get("/api/support/tickets/").status_code == 200
    assert c.get("/api/platform/diagnostics/health/").status_code == 403
    assert c.post(f"/api/platform/impersonate/{company.id}/start/", {"reason": "L1 attempted impersonation"}).status_code == 403
    assert c.post(f"/api/support/tickets/{ticket.id}/impersonate/", {"reason": "L1 ticket impersonation attempt"}, format="json").status_code == 403


def test_direct_business_data_blocked_across_all_11_platform_roles_and_tenant_isolation_preserved():
    company = CompanyFactory()
    tenant_admin = UserFactory(role="tenant_admin", company=company)
    company.admin = tenant_admin
    company.save(update_fields=["admin"])
    Supplier.objects.create(name="Harbor Supplier", phone="9988776655", company=company, tenant=tenant_admin)

    for role in PLATFORM_ROLES:
        u = UserFactory(role=role, is_superuser=(role == "platform_operator"))
        c = APIClient()
        c.force_authenticate(u)
        assert c.get("/api/trading/suppliers/").status_code == status.HTTP_403_FORBIDDEN, role
        assert c.get("/api/trading/sales/").status_code == status.HTTP_403_FORBIDDEN, role

    # Tenant user keeps business access and cannot touch platform endpoints
    tc = APIClient()
    tc.force_authenticate(tenant_admin)
    assert tc.get("/api/trading/suppliers/").status_code == status.HTTP_200_OK
    assert tc.get("/api/platform/dashboard/").status_code == status.HTTP_403_FORBIDDEN
