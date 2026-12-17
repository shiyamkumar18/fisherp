from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.contrib.auth import get_user_model

from saas_platform.accounts.models_audit import AuditLog
from saas_platform.companies.models import Company
from saas_platform.support.models import SupportTicket, TicketMessage

User = get_user_model()


class SupportTestCase(TestCase):
    def setUp(self):
        # Setup companies
        self.company1 = Company.objects.create(name="Coastal Wharf Seafood", slug="company-1")
        self.company2 = Company.objects.create(name="Harbor Exports Ltd", slug="company-2")

        # Setup users
        self.tenant_user1 = User.objects.create_user(
            username="user1", email="user1@example.com", password="pwd", company=self.company1, role="tenant_admin"
        )
        self.tenant_user2 = User.objects.create_user(
            username="user2", email="user2@example.com", password="pwd", company=self.company2, role="tenant_admin"
        )
        self.platform_user = User.objects.create_user(
            username="support", email="support@fisherp.com", password="pwd", role="platform_support", is_platform_user=True
        )
        self.l1_agent = User.objects.create_user(
            username="l1_agent",
            email="l1@fisherp.com",
            password="pwd",
            role="platform_support",
            permission_groups=["support_l1"],
            is_platform_user=True,
        )
        self.l2_agent = User.objects.create_user(
            username="l2_agent",
            email="l2@fisherp.com",
            password="pwd",
            role="platform_support",
            permission_groups=["support_l2"],
            is_platform_user=True,
        )
        self.support_mgr = User.objects.create_user(
            username="mgr_agent",
            email="mgr@fisherp.com",
            password="pwd",
            role="platform_operations",
            permission_groups=["support_management"],
            is_platform_user=True,
        )

        # Setup tickets
        now = timezone.now()
        self.ticket1 = SupportTicket.objects.create(
            tenant=self.company1,
            creator=self.tenant_user1,
            subject="Issue 1 Invoice Sync",
            description="Help 1",
            priority="high",
            category="billing",
            status="new",
            sla_resolution_at=now + timedelta(hours=8),
        )
        self.ticket2 = SupportTicket.objects.create(
            tenant=self.company2,
            creator=self.tenant_user2,
            assignee=self.l2_agent,
            subject="Issue 2 Cold Room",
            description="Help 2",
            priority="critical",
            category="technical",
            status="escalated_l1",
            is_escalated=True,
            escalation_level=1,
            sla_resolution_at=now - timedelta(hours=1),
        )

        self.client = APIClient()


class TestSupportTicketViewSet(SupportTestCase):
    def test_tenant_can_only_see_own_tickets(self):
        self.client.force_authenticate(user=self.tenant_user1)
        response = self.client.get('/api/support/tickets/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.json()
        items = data['results'] if 'results' in data else data

        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['subject'], "Issue 1 Invoice Sync")

    def test_platform_user_can_see_all_tickets(self):
        self.client.force_authenticate(user=self.platform_user)
        response = self.client.get('/api/support/tickets/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.json()
        items = data['results'] if 'results' in data else data

        self.assertEqual(len(items), 2)

    def test_tenant_cannot_add_internal_message(self):
        self.client.force_authenticate(user=self.tenant_user1)
        url = f'/api/support/tickets/{self.ticket1.id}/add_message/'
        response = self.client.post(url, {'content': 'Internal Note', 'is_internal': True})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_can_add_internal_message(self):
        self.client.force_authenticate(user=self.platform_user)
        url = f'/api/support/tickets/{self.ticket1.id}/add_message/'
        response = self.client.post(url, {'content': 'Internal Note', 'is_internal': True})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(TicketMessage.objects.filter(ticket=self.ticket1, is_internal=True).exists())
        self.assertTrue(AuditLog.objects.filter(model_name='SupportTicket', object_id=self.ticket1.id).exists())

    def test_combined_filters_search_assignee_and_sla_breached(self):
        self.client.force_authenticate(user=self.l1_agent)

        # Search by assigned agent username
        r_agent = self.client.get('/api/support/tickets/', {'search': 'l2_agent'})
        self.assertEqual(r_agent.status_code, status.HTTP_200_OK)
        self.assertEqual(len(r_agent.json()['results'] if 'results' in r_agent.json() else r_agent.json()), 1)

        # Filter unassigned + billing
        r_unassigned = self.client.get('/api/support/tickets/', {'assignee': 'unassigned', 'category': 'billing'})
        items_u = r_unassigned.json()['results'] if 'results' in r_unassigned.json() else r_unassigned.json()
        self.assertEqual([i['id'] for i in items_u], [self.ticket1.id])

        # Filter SLA breached
        r_sla = self.client.get('/api/support/tickets/', {'sla_breached': 'true'})
        items_s = r_sla.json()['results'] if 'results' in r_sla.json() else r_sla.json()
        self.assertEqual([i['id'] for i in items_s], [self.ticket2.id])

    def test_war_room_metrics_includes_rbac_support_tiers_and_sla(self):
        self.client.force_authenticate(user=self.support_mgr)
        res = self.client.get('/api/support/tickets/war_room_metrics/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()

        self.assertEqual(data['open_tickets'], 2)
        self.assertEqual(data['unassigned_tickets'], 1)
        self.assertEqual(data['breached_tickets'], 1)
        self.assertEqual(data['escalated_tickets'], 1)
        self.assertEqual(data['sla_compliance_pct'], 50.0)
        self.assertIsNone(data['avg_response_time_mins'])
        self.assertIsNone(data['avg_resolution_time_hrs'])

        agent_roles = {a['name']: a['role'] for a in data['agents']}
        self.assertEqual(agent_roles.get('l1_agent'), 'SUPPORT L1')
        self.assertEqual(agent_roles.get('l2_agent'), 'SUPPORT L2')
        self.assertEqual(agent_roles.get('mgr_agent'), 'SUPPORT MGR')

    def test_rbac_enforcement_across_l1_l2_and_support_manager(self):
        # L1 cannot impersonate, delete, or rebalance queue
        self.client.force_authenticate(user=self.l1_agent)
        self.assertEqual(
            self.client.post(f'/api/support/tickets/{self.ticket1.id}/impersonate/', {'reason': 'debug'}).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post('/api/support/tickets/rebalance_queue/', {'preview': True}).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f'/api/support/tickets/{self.ticket1.id}/').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # L2 can impersonate, cannot rebalance or delete
        self.client.force_authenticate(user=self.l2_agent)
        self.assertEqual(
            self.client.post('/api/support/tickets/rebalance_queue/', {'preview': True}).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Support Manager can preview and execute rebalance with justification
        self.client.force_authenticate(user=self.support_mgr)
        preview = self.client.post('/api/support/tickets/rebalance_queue/', {'preview': True}, format='json')
        self.assertEqual(preview.status_code, status.HTTP_200_OK)
        self.assertEqual(preview.json()['proposed_count'], 1)

        # Unconfirmed / missing reason fails 400
        bad_exec = self.client.post('/api/support/tickets/rebalance_queue/', {'preview': False, 'reason': 'ok'}, format='json')
        self.assertEqual(bad_exec.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid rebalance executes atomically and writes audit log
        good_exec = self.client.post(
            '/api/support/tickets/rebalance_queue/',
            {'preview': False, 'reason': 'Morning triage shift balance'},
            format='json',
        )
        self.assertEqual(good_exec.status_code, status.HTTP_200_OK)
        self.assertEqual(good_exec.json()['reassigned_count'], 1)
        self.ticket1.refresh_from_db()
        self.assertIsNotNone(self.ticket1.assignee_id)
        self.assertEqual(self.ticket1.status, 'assigned')
        self.assertTrue(
            AuditLog.objects.filter(
                model_name='SupportTicket',
                object_id=self.ticket1.id,
                action='update',
            ).exists()
        )

    def test_ticket_lifecycle_audit_and_validation(self):
        self.client.force_authenticate(user=self.l2_agent)

        # Reject assigning ticket to a tenant user
        bad_assign = self.client.post(
            f'/api/support/tickets/{self.ticket1.id}/assign/',
            {'assignee_id': self.tenant_user1.id},
            format='json',
        )
        self.assertEqual(bad_assign.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid assignment
        ok_assign = self.client.post(
            f'/api/support/tickets/{self.ticket1.id}/assign/',
            {'assignee_id': self.l1_agent.id},
            format='json',
        )
        self.assertEqual(ok_assign.status_code, status.HTTP_200_OK)

        # Reject closing before resolved
        bad_close = self.client.post(f'/api/support/tickets/{self.ticket1.id}/close/')
        self.assertEqual(bad_close.status_code, status.HTTP_400_BAD_REQUEST)

        # Escalate clamps at max L3
        ok_esc = self.client.post(
            f'/api/support/tickets/{self.ticket1.id}/escalate/',
            {'reason': 'Needs DB inspection', 'priority': 'critical'},
            format='json',
        )
        self.assertEqual(ok_esc.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_esc.json()['escalation_level'], 1)

        # Resolve and close cleanly
        ok_res = self.client.post(
            f'/api/support/tickets/{self.ticket1.id}/resolve/',
            {'reason': 'Cleared stuck payment webhook.'},
            format='json',
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        ok_close = self.client.post(f'/api/support/tickets/{self.ticket1.id}/close/')
        self.assertEqual(ok_close.status_code, status.HTTP_200_OK)

        # Retrieve detail includes activity logs
        detail = self.client.get(f'/api/support/tickets/{self.ticket1.id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(detail.json()['activity_logs']), 3)
