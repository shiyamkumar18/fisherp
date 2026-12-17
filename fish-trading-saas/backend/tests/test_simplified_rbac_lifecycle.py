"""
Comprehensive integration and unit tests for FisherP's simplified 3-layer RBAC system:
- 5 Core Platform Roles + Composable Permission Groups
- 8 Core Tenant Roles + Composable Permission Groups
- Layer C Branch & Organization Scoping
- Custom OrganizationRole Lifecycle (Create, Duplicate, Toggle, Safe Reassign Delete, Anti-Escalation)
- Production Tenant User Lifecycle (Invites, Acceptance, Suspension, Session/JWT Revocation, Owner Transfer)
- Reversible Legacy-to-Canonical Migration Integrity
"""
import importlib
from datetime import timedelta
from decimal import Decimal

import pytest
from django.apps import apps
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from saas_platform.accounts.utils import get_tokens_for_user

from business.trading.models import Inventory, Payment, PurchaseBatch, Sale
from saas_platform.accounts.models import PlatformStaffInvite, TenantStaffInvite
from saas_platform.accounts.models_audit import AuditLog
from saas_platform.permissions.registry import (
    CANONICAL_ACTIONS,
    CANONICAL_MODULES,
    PLATFORM_PERMISSION_GROUPS,
    STANDARD_PLATFORM_ROLES,
    STANDARD_TENANT_ROLES,
    TENANT_PERMISSION_GROUPS,
    build_migration_preview_row,
    can_assign_platform_role,
    can_assign_tenant_role,
    get_platform_capabilities,
    get_tenant_module_matrix,
)
from tenant_apps.organization.models import Branch, OrganizationDepartment, OrganizationRole, StaffProfile
from tests.conftest_fixtures import make_active_subscription
from tests.factories import (
    BuyerFactory,
    CompanyFactory,
    FishFactory,
    SubscriptionFactory,
    SubscriptionTierFactory,
    SupplierFactory,
    UserFactory,
)

User = get_user_model()
pytestmark = pytest.mark.django_db


def _api(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def _jwt_client(user):
    tokens = get_tokens_for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


def _large_subscription(company):
    tier = SubscriptionTierFactory(max_users=50, max_products=500)
    return SubscriptionFactory(
        company=company,
        tier=tier,
        status="active",
        expiry_date=timezone.now() + timedelta(days=365),
    )


class TestCentralizedRbacRegistry:
    def test_standard_roles_and_modules_present(self):
        assert set(STANDARD_PLATFORM_ROLES.keys()) == {
            "platform_superadmin",
            "platform_operations",
            "platform_support",
            "platform_finance",
            "platform_devops",
        }
        assert set(STANDARD_TENANT_ROLES.keys()) == {
            "owner",
            "organization_admin",
            "finance_manager",
            "accountant",
            "operations_manager",
            "branch_manager",
            "staff",
            "viewer",
        }
        assert len(CANONICAL_MODULES) == 16
        assert set(CANONICAL_ACTIONS) == {"view", "create", "edit", "delete", "approve", "export", "manage"}
        assert "billing" in PLATFORM_PERMISSION_GROUPS
        assert "support_management" in PLATFORM_PERMISSION_GROUPS
        assert "purchase_management" in TENANT_PERMISSION_GROUPS
        assert "supervision" in TENANT_PERMISSION_GROUPS

    def test_legacy_supervisor_maps_to_staff_with_supervision_without_privilege_expansion(self):
        company = CompanyFactory()
        sup = UserFactory(role="supervisor", company=company)
        User.objects.filter(id=sup.id).update(role="supervisor", permission_groups=[])
        sup.refresh_from_db()
        preview = build_migration_preview_row(sup)
        assert preview["new_role"] == "staff"
        assert "supervision" in preview["permission_groups"]
        assert preview["status"] == "clean"

        # Apply canonical representation directly and confirm sales/purchases edit preserved, billing/settings denied
        sup.role = "staff"
        sup.permission_groups = ["supervision"]
        sup.save()
        matrix = get_tenant_module_matrix(sup)
        assert matrix["sales"]["edit"] is True
        assert matrix["purchases"]["edit"] is True
        assert matrix["finance"]["approve"] is False
        assert matrix["settings"]["manage"] is False

    def test_anti_escalation_guards(self):
        company = CompanyFactory()
        org_admin = UserFactory(role="organization_admin", company=company)
        branch_mgr = UserFactory(role="branch_manager", company=company)
        ops_admin = UserFactory(role="platform_operations", is_platform_user=True)
        fin_admin = UserFactory(role="platform_finance", is_platform_user=True)

        ok, _ = can_assign_tenant_role(org_admin, "owner")
        assert not ok
        ok, _ = can_assign_tenant_role(org_admin, "finance_manager")
        assert ok
        ok, _ = can_assign_tenant_role(branch_mgr, "staff")
        assert not ok

        ok, _ = can_assign_platform_role(ops_admin, "platform_superadmin")
        assert not ok
        ok, _ = can_assign_platform_role(ops_admin, "platform_support", ["support_l1"])
        assert not ok
        super_admin = UserFactory(role="platform_superadmin", is_platform_user=True)
        ok, _ = can_assign_platform_role(super_admin, "platform_support", ["support_l1"])
        assert ok
        ok, _ = can_assign_platform_role(fin_admin, "platform_devops")
        assert not ok


class TestPlatformCoreRolesAndPermissionGroups:
    def test_platform_roles_capability_enforcement_on_api(self):
        tenant = CompanyFactory(name="Harbor Catch Co")
        superadmin = UserFactory(role="platform_superadmin", is_platform_user=True)
        ops = UserFactory(role="platform_operations", is_platform_user=True, permission_groups=["support_management"])
        support_l1 = UserFactory(role="platform_support", is_platform_user=True, permission_groups=["support_l1"])
        finance = UserFactory(role="platform_finance", is_platform_user=True, permission_groups=["finance_reporting"])
        billing = UserFactory(role="platform_finance", is_platform_user=True, permission_groups=["billing"])
        devops = UserFactory(role="platform_devops", is_platform_user=True, permission_groups=["devops_ops"])

        assert "impersonate" in get_platform_capabilities(superadmin)
        assert "impersonate" not in get_platform_capabilities(billing)
        assert "devops_read" in get_platform_capabilities(devops)

        # Finance cannot access DevOps diagnostics
        assert _api(finance).get("/api/platform/enterprise/revenue/").status_code == status.HTTP_200_OK
        assert _api(finance).get("/api/platform/diagnostics/health/").status_code == status.HTTP_403_FORBIDDEN

        # Billing can view subscriptions, cannot trigger devops diagnostics
        assert _api(billing).get("/api/platform/subscriptions/").status_code == status.HTTP_200_OK
        assert _api(billing).get("/api/platform/diagnostics/health/").status_code == status.HTTP_403_FORBIDDEN

        # DevOps can read diagnostics, denied finance revenue & staff invite
        assert _api(devops).get("/api/platform/diagnostics/health/").status_code == status.HTTP_200_OK
        assert _api(devops).get("/api/platform/enterprise/revenue/").status_code == status.HTTP_403_FORBIDDEN
        assert _api(devops).post("/api/platform/staff/invites/", {"email": "x@demo.fisherp.invalid", "role": "platform_support"}).status_code == status.HTTP_403_FORBIDDEN

        # Support L1 can view support tickets, cannot view revenue or diagnostics
        assert _api(support_l1).get("/api/support/tickets/").status_code == status.HTTP_200_OK
        assert _api(support_l1).get("/api/platform/enterprise/revenue/").status_code == status.HTTP_403_FORBIDDEN
        assert _api(support_l1).get("/api/platform/diagnostics/health/").status_code == status.HTTP_403_FORBIDDEN

        # Operations with support_management can view staff directory, cannot invite superadmin
        assert _api(ops).get("/api/platform/staff/directory/").status_code == status.HTTP_200_OK
        resp = _api(ops).post(
            "/api/platform/staff/invites/",
            {"email": "newsuper@demo.fisherp.invalid", "role": "platform_superadmin"},
            format="json",
        )
        assert resp.status_code == status.HTTP_403_FORBIDDEN

        # Superadmin can invite platform_finance + billing and cannot cross into tenant data unimpersonated
        invite_resp = _api(superadmin).post(
            "/api/platform/staff/invites/",
            {"email": "fin_lead@demo.fisherp.invalid", "role": "platform_finance", "permission_groups": ["billing"]},
            format="json",
        )
        assert invite_resp.status_code in (status.HTTP_200_OK, status.HTTP_201_CREATED)
        invite = PlatformStaffInvite.objects.get(email="fin_lead@demo.fisherp.invalid")
        assert invite.role == "platform_finance"
        assert invite.permission_groups == ["billing"]

        # Platform identity separation: superadmin without impersonation has no tenant inventory/roles
        assert _api(superadmin).get("/api/organization/roles/").status_code in (
            status.HTTP_200_OK,
            status.HTTP_403_FORBIDDEN,
        )
        if _api(superadmin).get("/api/organization/roles/").status_code == 200:
            assert _api(superadmin).get("/api/organization/roles/").data in ([], {"results": [], "count": 0, "next": None, "previous": None}) or len(_api(superadmin).get("/api/organization/roles/").data) == 0 or not _api(superadmin).get("/api/organization/roles/").data.get("results", True)
        assert tenant.id is not None


class TestTenantRolesAndBranchScoping:
    def _setup_two_branch_company(self):
        company = CompanyFactory(name="Ocean Wharf Traders")
        _large_subscription(company)
        owner = UserFactory(role="owner", company=company, scope_type="organization")
        company.admin = owner
        company.save(update_fields=["admin"])

        b1 = Branch.objects.create(company=company, name="Chennai Pier", code="MAA-1")
        b2 = Branch.objects.create(company=company, name="Kochi Harbor", code="COK-1")

        bm1 = UserFactory(role="branch_manager", company=company, scope_type="branch")
        bm1.assigned_branches.add(b1)

        viewer = UserFactory(role="viewer", company=company, scope_type="organization")
        accountant = UserFactory(role="accountant", company=company, scope_type="organization")
        purch_staff = UserFactory(
            role="staff",
            permission_groups=["purchase_management"],
            company=company,
            scope_type="branch",
        )
        purch_staff.assigned_branches.add(b1)

        fish = FishFactory(tenant=owner, company=company)
        supplier = SupplierFactory(tenant=owner, company=company)
        buyer = BuyerFactory(tenant=owner, company=company)

        batch_b1 = PurchaseBatch.objects.create(
            fish=fish,
            supplier=supplier,
            branch=b1,
            purchase_type="direct",
            number_of_packages=10,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("100.00"),
            tenant=owner,
            company=company,
        )
        batch_b2 = PurchaseBatch.objects.create(
            fish=fish,
            supplier=supplier,
            branch=b2,
            purchase_type="direct",
            number_of_packages=10,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("110.00"),
            tenant=owner,
            company=company,
        )
        batch_legacy = PurchaseBatch.objects.create(
            fish=fish,
            supplier=supplier,
            branch=None,
            purchase_type="direct",
            number_of_packages=5,
            package_weight=Decimal("10.00"),
            price_per_kg=Decimal("95.00"),
            tenant=owner,
            company=company,
        )
        sale_b2 = Sale.objects.create(
            buyer=buyer,
            batch=batch_b2,
            branch=b2,
            sale_type="retail",
            number_of_packages_sold=1,
            selling_weight_per_package=Decimal("10.00"),
            selling_price_per_kg=Decimal("140.00"),
            tenant=owner,
            company=company,
        )
        pay_b2 = Payment.objects.create(
            payment_type="sale",
            payment_mode="cash",
            buyer=buyer,
            sale=sale_b2,
            branch=b2,
            amount=Decimal("100.00"),
            status="draft",
            tenant=owner,
            company=company,
        )
        return {
            "company": company,
            "owner": owner,
            "b1": b1,
            "b2": b2,
            "bm1": bm1,
            "viewer": viewer,
            "accountant": accountant,
            "purch_staff": purch_staff,
            "fish": fish,
            "supplier": supplier,
            "buyer": buyer,
            "batch_b1": batch_b1,
            "batch_b2": batch_b2,
            "batch_legacy": batch_legacy,
            "sale_b2": sale_b2,
            "pay_b2": pay_b2,
        }

    def test_branch_manager_sees_assigned_and_legacy_only_and_cannot_cross_branch(self):
        ctx = self._setup_two_branch_company()
        client = _api(ctx["bm1"])

        # List visibility: Branch 1 + legacy (branch=None) visible; Branch 2 hidden
        batch_resp = client.get("/api/purchase-batches/")
        assert batch_resp.status_code == status.HTTP_200_OK
        rows = batch_resp.data.get("results", batch_resp.data)
        ids = {row["id"] for row in rows}
        assert ctx["batch_b1"].id in ids
        assert ctx["batch_legacy"].id in ids
        assert ctx["batch_b2"].id not in ids

        # Detail isolation across branches -> 404
        assert client.get(f"/api/purchase-batches/{ctx['batch_b2'].id}/").status_code == status.HTTP_404_NOT_FOUND
        assert client.get(f"/api/sales/{ctx['sale_b2'].id}/").status_code == status.HTTP_404_NOT_FOUND
        assert client.get(f"/api/payments/{ctx['pay_b2'].id}/").status_code == status.HTTP_404_NOT_FOUND

        # Attempting to create batch in unassigned Branch 2 -> 403/400
        denied_batch = client.post(
            "/api/purchase-batches/",
            {
                "fish": ctx["fish"].id,
                "supplier": ctx["supplier"].id,
                "branch": ctx["b2"].id,
                "purchase_type": "direct",
                "number_of_packages": 5,
                "package_weight": "10.00",
                "price_per_kg": "120.00",
            },
            format="json",
        )
        assert denied_batch.status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_403_FORBIDDEN)

        # Creating sale against Branch 1 batch inherits Branch 1 automatically
        ok_sale = client.post(
            "/api/sales/",
            {
                "buyer": ctx["buyer"].id,
                "batch": ctx["batch_b1"].id,
                "sale_type": "retail",
                "number_of_packages_sold": 1,
                "selling_weight_per_package": "10.00",
                "selling_price_per_kg": "150.00",
            },
            format="json",
        )
        assert ok_sale.status_code == status.HTTP_201_CREATED
        assert ok_sale.data["branch"] == ctx["b1"].id

    def test_viewer_read_only_and_staff_purchase_group_restrictions(self):
        ctx = self._setup_two_branch_company()
        viewer_client = _api(ctx["viewer"])
        assert viewer_client.get("/api/purchase-batches/").status_code == status.HTTP_200_OK
        assert viewer_client.get("/api/sales/").status_code == status.HTTP_200_OK
        assert viewer_client.post(
            "/api/sales/",
            {
                "buyer": ctx["buyer"].id,
                "batch": ctx["batch_b1"].id,
                "sale_type": "retail",
                "number_of_packages_sold": 1,
                "selling_weight_per_package": "10.00",
                "selling_price_per_kg": "150.00",
            },
            format="json",
        ).status_code == status.HTTP_403_FORBIDDEN

        # Purchase staff can create purchase batch in b1, denied creating Sale or Payment
        staff_client = _api(ctx["purch_staff"])
        assert staff_client.post(
            "/api/purchase-batches/",
            {
                "fish": ctx["fish"].id,
                "supplier": ctx["supplier"].id,
                "branch": ctx["b1"].id,
                "purchase_type": "direct",
                "number_of_packages": 3,
                "package_weight": "10.00",
                "price_per_kg": "105.00",
            },
            format="json",
        ).status_code == status.HTTP_201_CREATED
        assert staff_client.post(
            "/api/payments/",
            {
                "payment_type": "sale",
                "payment_mode": "cash",
                "buyer": ctx["buyer"].id,
                "amount": "500.00",
                "status": "draft",
            },
            format="json",
        ).status_code == status.HTTP_403_FORBIDDEN

        # Accountant can view payments/dashboard, denied creating PurchaseBatch
        acc_client = _api(ctx["accountant"])
        assert acc_client.get("/api/payments/").status_code == status.HTTP_200_OK
        assert acc_client.post(
            "/api/purchase-batches/",
            {
                "fish": ctx["fish"].id,
                "supplier": ctx["supplier"].id,
                "branch": ctx["b1"].id,
                "purchase_type": "direct",
                "number_of_packages": 2,
                "package_weight": "10.00",
                "price_per_kg": "100.00",
            },
            format="json",
        ).status_code == status.HTTP_403_FORBIDDEN


class TestCustomRolesAndTenantLifecycle:
    def test_custom_role_crud_duplicate_toggle_reassign_delete_and_anti_escalation(self):
        company = CompanyFactory(name="Bay Traders")
        _large_subscription(company)
        owner = UserFactory(role="owner", company=company)
        company.admin = owner
        company.save(update_fields=["admin"])
        org_admin = UserFactory(role="organization_admin", company=company)
        branch = Branch.objects.create(company=company, name="Harbor 1", code="H1")

        # Anti-escalation: organization_admin cannot create a role with owner/platform/escalation matrix if disallowed
        create_resp = _api(owner).post(
            "/api/organization/roles/",
            {
                "name": "Auction Desk Lead",
                "description": "Manages auction batches and sales",
                "base_role_mapping": "operations_manager",
                "scope_type": "branch",
                "assigned_branches": [branch.id],
                "permissions": {
                    "sales": {"view": True, "create": True, "edit": True},
                    "purchases": {"view": True, "create": True},
                },
            },
            format="json",
        )
        assert create_resp.status_code == status.HTTP_201_CREATED
        role_id = create_resp.data["id"]

        # Organization admin cannot assign settings.manage or roles exceeding own authority
        esc_resp = _api(org_admin).post(
            "/api/organization/roles/",
            {
                "name": "Shadow Super",
                "base_role_mapping": "owner",
                "permissions": {"platform_admin": {"manage": True}},
            },
            format="json",
        )
        assert esc_resp.status_code == status.HTTP_403_FORBIDDEN

        # Duplicate role
        dup_resp = _api(owner).post(f"/api/organization/roles/{role_id}/duplicate/", {}, format="json")
        assert dup_resp.status_code == status.HTTP_201_CREATED
        dup_id = dup_resp.data["id"]
        assert "Copy" in dup_resp.data["name"]

        # Assign staff member to original role -> delete without reassignment blocked
        staff_user = UserFactory(role="staff", company=company)
        org_role = OrganizationRole.objects.get(id=role_id)
        StaffProfile.objects.create(company=company, user=staff_user, organization_role=org_role, status="active")

        del_blocked = _api(owner).delete(f"/api/organization/roles/{role_id}/")
        assert del_blocked.status_code == status.HTTP_400_BAD_REQUEST

        # Delete with reassign_to_role_id succeeds and moves StaffProfile
        del_ok = _api(owner).delete(f"/api/organization/roles/{role_id}/?reassign_to_role_id={dup_id}")
        assert del_ok.status_code in (status.HTTP_200_OK, status.HTTP_204_NO_CONTENT)
        assert StaffProfile.objects.get(user=staff_user).organization_role_id == dup_id

        # Toggle active status
        tog_resp = _api(owner).post(f"/api/organization/roles/{dup_id}/toggle_active/", {}, format="json")
        assert tog_resp.status_code == status.HTTP_200_OK
        assert tog_resp.data["is_active"] is False

    def test_tenant_invite_acceptance_session_revocation_and_owner_transfer(self):
        company = CompanyFactory(name="Coral Seafoods")
        _large_subscription(company)
        owner = UserFactory(role="owner", company=company)
        company.admin = owner
        company.save(update_fields=["admin"])
        branch = Branch.objects.create(company=company, name="Tuticorin", code="TCN-1")

        # Inviting owner directly is rejected
        owner_inv = _api(owner).post(
            "/api/auth/tenant-invites/",
            {"email": "badowner@test.com", "role": "owner"},
            format="json",
        )
        assert owner_inv.status_code == status.HTTP_400_BAD_REQUEST

        # Valid invite to branch_manager scoped to branch
        inv_resp = _api(owner).post(
            "/api/auth/tenant-invites/",
            {
                "email": "branchlead@test.com",
                "first_name": "Meera",
                "last_name": "Devi",
                "role": "branch_manager",
                "permission_groups": ["trading_and_sales"],
                "scope_type": "branch",
                "assigned_branch_ids": [branch.id],
                "expires_days": 7,
            },
            format="json",
        )
        assert inv_resp.status_code == status.HTTP_201_CREATED
        invite = TenantStaffInvite.objects.get(email="branchlead@test.com")

        # Weak password rejected
        weak_resp = APIClient().post(
            "/api/auth/tenant-invites/accept/",
            {"token": invite.token, "password": "123", "confirm_password": "123"},
            format="json",
        )
        assert weak_resp.status_code == status.HTTP_400_BAD_REQUEST

        # Strong password activation succeeds
        accept_resp = APIClient().post(
            "/api/auth/tenant-invites/accept/",
            {
                "token": invite.token,
                "password": "StrongFishery#2026!",
                "confirm_password": "StrongFishery#2026!",
                "first_name": "Meera",
                "last_name": "Devi",
            },
            format="json",
        )
        assert accept_resp.status_code == status.HTTP_201_CREATED
        new_user = User.objects.get(email="branchlead@test.com")
        assert new_user.role == "branch_manager"
        assert new_user.scope_type == "branch"
        assert list(new_user.assigned_branches.values_list("id", flat=True)) == [branch.id]
        assert AuditLog.objects.filter(object_id=str(new_user.id), tenant=company).exists()

        # JWT authentication works, then session revocation immediately invalidates existing JWT
        jwt_cli = _jwt_client(new_user)
        assert jwt_cli.get("/api/auth/profile/").status_code == status.HTTP_200_OK

        rev_resp = _api(owner).post("/api/auth/tenant-users/revoke-sessions/", {"user_id": new_user.id}, format="json")
        assert rev_resp.status_code == status.HTTP_200_OK
        assert jwt_cli.get("/api/auth/profile/").status_code == status.HTTP_401_UNAUTHORIZED

        # Cannot deactivate or demote last owner directly
        demote_last = _api(owner).put(
            "/api/auth/tenant-users/",
            {"user_id": owner.id, "role": "staff"},
            format="json",
        )
        assert demote_last.status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_403_FORBIDDEN)

        # Safe ownership transfer moves company.admin & role -> organization_admin + revokes old tokens
        old_owner_jwt = _jwt_client(owner)
        xfer = _api(owner).post(
            "/api/auth/transfer-ownership/",
            {"target_user_id": new_user.id},
            format="json",
        )
        assert xfer.status_code == status.HTTP_200_OK
        owner.refresh_from_db()
        new_user.refresh_from_db()
        company.refresh_from_db()
        assert company.admin_id == new_user.id
        assert new_user.role == "owner"
        assert owner.role == "organization_admin"
        assert old_owner_jwt.get("/api/auth/profile/").status_code == status.HTTP_401_UNAUTHORIZED

    def test_cross_tenant_isolation_for_roles_and_invites(self):
        comp_a = CompanyFactory()
        comp_b = CompanyFactory()
        owner_a = UserFactory(role="owner", company=comp_a)
        owner_b = UserFactory(role="owner", company=comp_b)
        role_a = OrganizationRole.objects.create(
            company=comp_a,
            name="Private Role A",
            base_role_mapping="staff",
            permissions={"sales": {"view": True}},
        )

        # Owner B cannot view or mutate Owner A's custom role
        assert _api(owner_b).get(f"/api/organization/roles/{role_a.id}/").status_code == status.HTTP_404_NOT_FOUND
        assert _api(owner_b).patch(f"/api/organization/roles/{role_a.id}/", {"name": "Hacked"}, format="json").status_code == status.HTTP_404_NOT_FOUND

        # Permission registry endpoint responds cleanly
        reg_resp = _api(owner_a).get("/api/permissions/registry/")
        assert reg_resp.status_code == status.HTTP_200_OK
        assert "platform_roles" in reg_resp.data
        assert "tenant_roles" in reg_resp.data


class TestReversibleMigrationFunction:
    def test_0016_forward_and_reverse_preserve_user_ids_passwords_and_2fa(self):
        mig = importlib.import_module("saas_platform.accounts.migrations.0016_migrate_roles_to_simplified_rbac")
        company = CompanyFactory()
        u1 = UserFactory(role="tenant_admin", company=company, two_factor_enabled=True)
        u2 = UserFactory(role="purchase_manager", company=company)
        u3 = UserFactory(role="platform_support_manager", is_platform_user=True)
        pw1 = u1.password
        id1 = u1.id

        # Bypass model save normalization to simulate pre-0016 legacy DB values cleanly
        User.objects.filter(id=u1.id).update(role="tenant_admin", legacy_role="", permission_groups=[])
        User.objects.filter(id=u2.id).update(role="purchase_manager", legacy_role="", permission_groups=[])
        User.objects.filter(id=u3.id).update(role="platform_support_manager", legacy_role="", permission_groups=[])

        mig.migrate_roles_forward(apps, None)
        u1.refresh_from_db()
        u2.refresh_from_db()
        u3.refresh_from_db()
        assert u1.id == id1
        assert u1.password == pw1
        assert u1.two_factor_enabled is True
        assert u1.role == "owner"
        assert u1.legacy_role == "tenant_admin"
        assert u2.role == "staff"
        assert u2.permission_groups == ["purchase_management"]
        assert u3.role == "platform_operations"
        assert u3.permission_groups == ["support_management"]

        # Verify reverse rolls back cleanly to original legacy roles
        mig.migrate_roles_reverse(apps, None)
        u1.refresh_from_db()
        u2.refresh_from_db()
        u3.refresh_from_db()
        assert u1.role == "tenant_admin"
        assert u2.role == "purchase_manager"
        assert u3.role == "platform_support_manager"
