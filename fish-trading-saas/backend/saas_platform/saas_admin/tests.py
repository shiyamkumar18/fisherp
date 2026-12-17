from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework import status
from django.contrib.auth import get_user_model

from saas_platform.companies.models import Company

User = get_user_model()

class SaaSAdminTestCase(TestCase):
    def setUp(self):
        # Create a platform operator
        self.operator = User.objects.create_user(
            username="operator",
            email="operator@fisherp.com",
            password="testpassword",
            role="platform_operator"
        )
        
        # Create a regular tenant user
        self.company = Company.objects.create(name="Test Company", slug="test-company")
        self.tenant_user = User.objects.create_user(
            username="tenantuser",
            email="tenant@example.com",
            password="testpassword",
            company=self.company,
            role="tenant_admin"
        )
        
        self.client = APIClient()

class TestTenantManagementViews(SaaSAdminTestCase):
    def test_tenant_list_view_unauthenticated(self):
        url = reverse('tenant-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        
    def test_tenant_list_view_unauthorized(self):
        self.client.force_authenticate(user=self.tenant_user)
        url = reverse('tenant-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        
    def test_tenant_list_view_authorized(self):
        self.client.force_authenticate(user=self.operator)
        url = reverse('tenant-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        data = response.json()
        items = data.get('tenants', [])
        self.assertTrue(any(t['name'] == 'Test Company' for t in items))

    def test_tenant_detail_view(self):
        self.client.force_authenticate(user=self.operator)
        url = reverse('tenant-detail', kwargs={'tenant_id': self.company.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['name'], "Test Company")

class TestDashboardView(SaaSAdminTestCase):
    def test_dashboard_view_authorized(self):
        self.client.force_authenticate(user=self.operator)
        url = reverse('platform-dashboard')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertIn('total_tenants', data)
        self.assertIn('trial_tenants', data)
        self.assertIn('sla_compliance_pct', data)
        self.assertIn('failed_logins_24h', data)

    def test_staff_and_search_and_force_logout_authorization(self):
        # Support user blocked from operator-only force-logout & staff ops, allowed on global search
        support_user = User.objects.create_user(
            username="support_ro",
            email="support@fisherp.com",
            password="testpassword",
            role="platform_support",
        )
        self.client.force_authenticate(user=support_user)
        assert self.client.get("/api/platform/enterprise/search/?q=Test").status_code == status.HTTP_200_OK
        assert self.client.post(f"/api/platform/tenants/{self.company.id}/force-logout/", {"reason": "audit"}).status_code == status.HTTP_403_FORBIDDEN
        assert self.client.get("/api/platform/staff/kpis/").status_code == status.HTTP_403_FORBIDDEN

        # Tenant admin blocked from all platform routes
        self.client.force_authenticate(user=self.tenant_user)
        assert self.client.get("/api/platform/staff/directory/").status_code == status.HTTP_403_FORBIDDEN
        assert self.client.get("/api/platform/diagnostics/health/").status_code == status.HTTP_403_FORBIDDEN

        # Platform operator gets 200 OK on fixed staff KPI, directory, hierarchy, diagnostics health, and force-logout
        self.client.force_authenticate(user=self.operator)
        assert self.client.get("/api/platform/staff/kpis/").status_code == status.HTTP_200_OK
        assert self.client.get("/api/platform/staff/directory/").status_code == status.HTTP_200_OK
        assert self.client.get("/api/platform/staff/hierarchy/").status_code == status.HTTP_200_OK
        diag = self.client.get("/api/platform/diagnostics/health/")
        assert diag.status_code == status.HTTP_200_OK
        assert "services_health" in diag.json()

        logout_resp = self.client.post(
            f"/api/platform/tenants/{self.company.id}/force-logout/",
            {"reason": "Security audit reset"},
            format="json",
        )
        assert logout_resp.status_code == status.HTTP_200_OK
        assert "sessions_terminated" in logout_resp.json()
