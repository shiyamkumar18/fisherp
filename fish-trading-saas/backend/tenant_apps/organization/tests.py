import pytest
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from tests.factories import CompanyFactory, UserFactory
from tenant_apps.organization.models import (
    ApprovalRecord,
    ApprovalWorkflow,
    Branch,
    OrganizationDepartment,
    StaffProfile,
)


@pytest.mark.django_db
class OrganizationAndSettingsAPITests(TestCase):
    def setUp(self):
        self.company_a = CompanyFactory(name="Alpha Marine")
        self.company_b = CompanyFactory(name="Beta Fisheries")
        self.admin_a = UserFactory(role="tenant_admin", company=self.company_a, username="admin_a")
        self.trader_a = UserFactory(role="trader", company=self.company_a, username="trader_a")
        self.admin_b = UserFactory(role="tenant_admin", company=self.company_b, username="admin_b")

    def test_non_admin_cannot_mutate_organization_or_company_settings(self):
        client = APIClient()
        client.force_authenticate(user=self.trader_a)

        assert client.post("/api/organization/branches/", {"name": "Wharf 2"}).status_code == status.HTTP_403_FORBIDDEN
        assert client.post("/api/organization/departments/", {"name": "Cold Ops"}).status_code == status.HTTP_403_FORBIDDEN
        assert client.post("/api/organization/roles/", {"name": "Custom", "permissions": {}}, format="json").status_code == status.HTTP_403_FORBIDDEN
        assert client.post("/api/organization/approval-workflows/", {"module": "sales", "action": "create", "required_roles": []}, format="json").status_code == status.HTTP_403_FORBIDDEN
        assert client.put("/api/companies/details/", {"name": "Hacked"}, format="json").status_code == status.HTTP_403_FORBIDDEN

    def test_company_details_get_and_update_preserves_settings(self):
        client = APIClient()
        client.force_authenticate(user=self.admin_a)

        resp = client.put(
            "/api/companies/details/",
            {
                "name": "Alpha Marine Exports",
                "website": "https://alphamarine.example.com",
                "business_registration_number": "CIN-9988",
                "settings": {"sales": {"require_approval": True, "default_credit_days": 14}},
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
        assert resp.data["company"]["name"] == "Alpha Marine Exports"
        assert resp.data["company"]["website"] == "https://alphamarine.example.com"
        assert resp.data["company"]["business_registration_number"] == "CIN-9988"
        assert resp.data["company"]["settings"]["sales"]["require_approval"] is True

    def test_tenant_isolation_and_delete_protection_for_org_entities(self):
        client_a = APIClient()
        client_a.force_authenticate(user=self.admin_a)
        client_b = APIClient()
        client_b.force_authenticate(user=self.admin_b)

        dept = OrganizationDepartment.objects.create(company=self.company_a, name="Auction Floor")
        branch = Branch.objects.create(company=self.company_a, name="Kasimedu Jetty", code="KSM-1")
        StaffProfile.objects.create(company=self.company_a, user=self.trader_a, branch=branch, department=dept)

        # Tenant B cannot read Tenant A's department or branch
        assert len(client_b.get("/api/organization/departments/").data["results"]) == 0
        assert len(client_b.get("/api/organization/branches/").data["results"]) == 0

        # Cannot delete referenced department or branch
        assert client_a.delete(f"/api/organization/departments/{dept.id}/").status_code == status.HTTP_400_BAD_REQUEST
        assert client_a.delete(f"/api/organization/branches/{branch.id}/").status_code == status.HTTP_400_BAD_REQUEST

        # Cannot delete approval workflow while pending records exist
        wf = ApprovalWorkflow.objects.create(
            company=self.company_a,
            module="purchase",
            action="create",
            threshold_amount=50000,
            required_roles=["tenant_admin"],
        )
        ApprovalRecord.objects.create(
            company=self.company_a,
            workflow=wf,
            requester=self.trader_a,
            content_type="business.PurchaseBatch",
            object_id="101",
            status="pending",
        )
        assert client_a.delete(f"/api/organization/approval-workflows/{wf.id}/").status_code == status.HTTP_400_BAD_REQUEST
