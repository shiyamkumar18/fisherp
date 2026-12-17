import os
import secrets
import stat
import tempfile
from pathlib import Path
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command, CommandError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from business.trading.models import Fish, FishCategory
from saas_platform.accounts.management.commands.seed_demo_users import (
    DEMO_ACCOUNTS,
    DEMO_COMPANY_NAME,
    DEMO_COMPANY_SLUG,
    DEMO_EMAIL_DOMAIN,
)
from saas_platform.accounts.permissions.base import check_module_permission
from saas_platform.companies.models import Company


User = get_user_model()


@override_settings(DEBUG=True)
class SeedDemoUsersCommandTests(TestCase):
    def setUp(self):
        self.demo_users_enabled = patch.dict(
            os.environ,
            {"DEMO_USERS_ENABLED": "true"},
        )
        self.demo_users_enabled.start()
        self.temp_dir = tempfile.TemporaryDirectory()
        self.credentials_path = Path(self.temp_dir.name) / "local_demo_credentials.txt"

    def tearDown(self):
        self.temp_dir.cleanup()
        self.demo_users_enabled.stop()

    def seed(self, **options):
        output = StringIO()
        call_command(
            "seed_demo_users",
            credentials_file=str(self.credentials_path),
            stdout=output,
            **options,
        )
        return output.getvalue()

    def read_credentials(self):
        rows = {}
        for line in self.credentials_path.read_text(encoding="utf-8").splitlines():
            if not line or line.startswith("#"):
                continue
            username, role, email, password = [
                value.strip() for value in line.split("|", maxsplit=3)
            ]
            rows[username] = {
                "role": role,
                "email": email,
                "password": password,
            }
        return rows

    def test_seed_creates_each_canonical_role_and_only_one_superuser(self):
        output = self.seed()

        self.assertIn("24 created, 0 updated, 0 skipped, 0 failed", output)
        self.assertNotIn("token_urlsafe", output)
        self.assertEqual(User.objects.count(), len(DEMO_ACCOUNTS))
        self.assertEqual(
            User.objects.filter(is_superuser=True).values_list("username", flat=True).get(),
            "superadmin",
        )
        company = Company.objects.get(slug=DEMO_COMPANY_SLUG)
        self.assertEqual(company.name, DEMO_COMPANY_NAME)
        self.assertEqual(company.admin.username, "owner_demo")
        self.assertTrue(company.is_active)
        self.assertTrue(company.is_verified)

        for username, role, is_superuser in DEMO_ACCOUNTS:
            user = User.objects.get(username=username)
            self.assertTrue(user.is_active)
            canonical_expected = {
                "platform_operator": "platform_superadmin",
                "platform_support_manager": "platform_operations",
                "platform_customer_success": "platform_operations",
                "platform_sales_manager": "platform_operations",
                "platform_onboarding": "platform_operations",
                "platform_billing": "platform_finance",
                "platform_support_l2": "platform_support",
                "platform_support_l1": "platform_support",
                "tenant_admin": "owner" if username == "owner_demo" else "organization_admin",
                "purchase_manager": "staff",
                "inventory_manager": "staff",
                "auction_manager": "staff",
                "supervisor": "staff",
                "trader": "staff",
                "sales_staff": "staff",
                "store": "staff",
                "store_accounts": "staff",
            }.get(role, role)
            self.assertEqual(user.role, canonical_expected)
            self.assertEqual(user.is_superuser, is_superuser)
            self.assertEqual(
                user.is_staff,
                is_superuser
                or canonical_expected in {"platform_superadmin", "platform_operations", "platform_support", "owner", "organization_admin"},
            )
            self.assertEqual(
                user.company_id,
                None if user.is_platform_user else company.pk,
            )
            self.assertTrue(user.email.endswith(f"@{DEMO_EMAIL_DOMAIN}"))

        credentials = self.read_credentials()
        self.assertEqual(set(credentials), {row[0] for row in DEMO_ACCOUNTS})
        passwords = [row["password"] for row in credentials.values()]
        self.assertEqual(len(set(passwords)), len(passwords))
        for username, _role, _is_superuser in DEMO_ACCOUNTS:
            password = credentials[username]["password"]
            user = User.objects.get(username=username)
            self.assertGreaterEqual(len(password), 32)
            self.assertNotEqual(user.password, password)
            self.assertTrue(user.check_password(password))

        for password in passwords:
            self.assertNotIn(password, output)
        if os.name != "nt":
            self.assertEqual(
                stat.S_IMODE(self.credentials_path.stat().st_mode),
                stat.S_IRUSR | stat.S_IWUSR,
            )

    def test_every_seeded_account_authenticates_through_the_active_login_api(self):
        self.seed()
        credentials = self.read_credentials()
        client = APIClient()

        for username, role, _is_superuser in DEMO_ACCOUNTS:
            with self.subTest(username=username):
                response = client.post(
                    "/api/auth/login/",
                    {
                        "email": username,
                        "password": credentials[username]["password"],
                    },
                    format="json",
                )
                self.assertEqual(response.status_code, 200, response.data)
                self.assertIn("access", response.data)
                expected_canonical = {
                    "platform_operator": "platform_superadmin",
                    "platform_support_manager": "platform_operations",
                    "platform_customer_success": "platform_operations",
                    "platform_sales_manager": "platform_operations",
                    "platform_onboarding": "platform_operations",
                    "platform_billing": "platform_finance",
                    "platform_support_l2": "platform_support",
                    "platform_support_l1": "platform_support",
                    "tenant_admin": "owner" if username == "owner_demo" else "organization_admin",
                    "purchase_manager": "staff",
                    "inventory_manager": "staff",
                    "auction_manager": "staff",
                    "supervisor": "staff",
                    "trader": "staff",
                    "sales_staff": "staff",
                    "store": "staff",
                    "store_accounts": "staff",
                }.get(role, role)
                self.assertEqual(response.data["role"], expected_canonical)
                expected_redirect = (
                    "/platform/dashboard.html"
                    if role.startswith("platform_")
                    else "/dashboard.html"
                )
                self.assertEqual(response.data["redirect_url"], expected_redirect)

    def test_login_api_accepts_email_case_insensitively(self):
        self.seed()
        credentials = self.read_credentials()["staff_demo"]
        response = APIClient().post(
            "/api/auth/login/",
            {
                "email": credentials["email"].upper(),
                "password": credentials["password"],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["role"], "staff")

    def test_existing_passwords_are_not_reset_on_idempotent_rerun(self):
        self.seed()
        first_hashes = dict(
            User.objects.values_list("username", "password")
        )
        first_file = self.credentials_path.read_text(encoding="utf-8")

        output = self.seed()

        self.assertIn(
            "Demo accounts verified: 24; credentials hash-checked: 24; "
            "passwords unavailable for 0",
            output,
        )
        self.assertEqual(
            dict(User.objects.values_list("username", "password")),
            first_hashes,
        )
        self.assertEqual(
            self.credentials_path.read_text(encoding="utf-8"),
            first_file,
        )

    def test_existing_matching_demo_user_password_is_preserved(self):
        company = Company.objects.create(
            name=DEMO_COMPANY_NAME,
            slug=DEMO_COMPANY_SLUG,
            is_active=True,
            is_verified=True,
        )
        existing = User(
            username="staff_demo",
            email=f"staff_demo@{DEMO_EMAIL_DOMAIN}",
            role="tenant_admin",
            company=company,
        )
        existing_password = secrets.token_urlsafe(24)
        existing.set_password(existing_password)
        existing.save()

        self.seed()

        existing.refresh_from_db()
        self.assertEqual(existing.role, "staff")
        self.assertTrue(existing.check_password(existing_password))
        self.assertIn(
            "NOT RESET - use the existing private password",
            self.credentials_path.read_text(encoding="utf-8"),
        )
        output = self.seed()
        self.assertIn(
            "Demo accounts verified: 24; credentials hash-checked: 23; "
            "passwords unavailable for 1",
            output,
        )

    def test_seed_refuses_to_demote_an_existing_superuser(self):
        company = Company.objects.create(
            name=DEMO_COMPANY_NAME,
            slug=DEMO_COMPANY_SLUG,
            is_active=True,
            is_verified=True,
        )
        existing = User(
            username="staff_demo",
            email=f"staff_demo@{DEMO_EMAIL_DOMAIN}",
            role="tenant_admin",
            company=company,
            is_superuser=True,
            is_staff=True,
        )
        existing.set_password(secrets.token_urlsafe(24))
        existing.save()

        with self.assertRaisesMessage(CommandError, "Refusing to demote existing superuser"):
            self.seed()

        existing.refresh_from_db()
        self.assertTrue(existing.is_superuser)
        self.assertEqual(existing.role, "platform_superadmin")
        self.assertEqual(User.objects.count(), 1)
        self.assertFalse(self.credentials_path.exists())

    def test_explicit_password_reset_rotates_only_demo_account_passwords(self):
        self.seed()
        old_credentials = self.read_credentials()

        output = self.seed(
            reset_passwords=True,
        )

        new_credentials = self.read_credentials()
        self.assertIn("0 created, 24 updated, 0 skipped, 0 failed", output)
        for username, _role, _is_superuser in DEMO_ACCOUNTS:
            user = User.objects.get(username=username)
            self.assertFalse(user.check_password(old_credentials[username]["password"]))
            self.assertTrue(user.check_password(new_credentials[username]["password"]))
            self.assertNotEqual(
                old_credentials[username]["password"],
                new_credentials[username]["password"],
            )

    @override_settings(DEBUG=False)
    def test_seed_is_disabled_outside_debug_mode(self):
        with self.assertRaises(CommandError):
            self.seed()
        self.assertFalse(Company.objects.filter(slug=DEMO_COMPANY_SLUG).exists())
        self.assertFalse(self.credentials_path.exists())

    def test_seed_requires_explicit_development_opt_in(self):
        with patch.dict(os.environ, {"DEMO_USERS_ENABLED": "false"}):
            with self.assertRaises(CommandError):
                self.seed()
        self.assertFalse(Company.objects.filter(slug=DEMO_COMPANY_SLUG).exists())
        self.assertFalse(self.credentials_path.exists())

    def test_unrelated_existing_credentials_file_is_never_overwritten(self):
        original = "keep this file unchanged\n"
        self.credentials_path.write_text(original, encoding="utf-8")

        with self.assertRaises(CommandError):
            self.seed()

        self.assertEqual(
            self.credentials_path.read_text(encoding="utf-8"),
            original,
        )
        self.assertFalse(Company.objects.filter(slug=DEMO_COMPANY_SLUG).exists())

    def test_existing_credentials_are_checked_against_password_hashes(self):
        self.seed()
        contents = self.credentials_path.read_text(encoding="utf-8")
        lines = contents.splitlines()
        for index, line in enumerate(lines):
            if line.startswith("viewer_demo |"):
                lines[index] = line.rsplit("|", maxsplit=1)[0] + "|incorrect-password"
                break
        self.credentials_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        hashes = dict(User.objects.values_list("username", "password"))
        tampered_file = self.credentials_path.read_text(encoding="utf-8")

        with self.assertRaises(CommandError):
            self.seed()

        self.assertEqual(
            dict(User.objects.values_list("username", "password")),
            hashes,
        )
        self.assertEqual(
            self.credentials_path.read_text(encoding="utf-8"),
            tampered_file,
        )

    def test_identity_conflict_rolls_back_company_users_and_credentials(self):
        conflicting = User(
            username="sales_demo",
            email="someone-else@example.com",
            role="staff",
        )
        conflicting.set_password(secrets.token_urlsafe(24))
        conflicting.save()

        with self.assertRaises(CommandError):
            self.seed()

        self.assertEqual(User.objects.count(), 1)
        self.assertFalse(Company.objects.filter(slug=DEMO_COMPANY_SLUG).exists())
        self.assertFalse(self.credentials_path.exists())

    def test_role_permissions_and_tenant_isolation_remain_enforced(self):
        self.seed()
        viewer = User.objects.get(username="viewer_demo")
        trader = User.objects.get(username="sales_demo")
        purchase_user = User.objects.get(username="purchase_demo")

        self.assertTrue(check_module_permission(viewer, "sales", "view"))
        self.assertFalse(check_module_permission(viewer, "sales", "edit"))
        self.assertTrue(check_module_permission(trader, "sales", "edit"))
        self.assertTrue(
            check_module_permission(purchase_user, "purchases", "edit")
        )

        other_company = Company.objects.create(
            name="Other test company",
            slug="other-test-company",
            is_active=True,
            is_verified=True,
        )
        other_user = User(
            username="other_company_admin",
            email="other@example.com",
            role="tenant_admin",
            company=other_company,
        )
        other_user.set_password(secrets.token_urlsafe(24))
        other_user.save()
        category = FishCategory.objects.create(name="Other company category")
        other_fish = Fish.objects.create(
            name="Other company fish",
            category=category,
            tenant=other_user,
            company=other_company,
        )

        client = APIClient()
        client.force_authenticate(user=viewer)
        response = client.get("/api/trading/fish/")
        self.assertEqual(response.status_code, 200)
        results = response.data.get("results", response.data)
        self.assertNotIn(other_fish.pk, [row["id"] for row in results])

        forbidden_write = client.post(
            "/api/trading/fish/",
            {"name": "Unauthorized fish", "category": category.pk},
            format="json",
        )
        self.assertEqual(forbidden_write.status_code, 403)
