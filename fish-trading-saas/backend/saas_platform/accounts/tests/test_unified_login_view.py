from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import timedelta
import pyotp

from saas_platform.companies.models import Company
from saas_platform.accounts.models_audit import ImpersonationLog
from saas_platform.accounts.models import PhoneOTPChallenge

User = get_user_model()


class UnifiedLoginViewTests(TestCase):
    login_url = "/api/auth/login/"

    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(
            name="Tenant One",
            slug="tenant1",
            is_active=True,
            is_verified=True,
        )
        self.other_company = Company.objects.create(
            name="Tenant Two",
            slug="tenant2",
            is_active=True,
            is_verified=True,
        )
        self.tenant_user = User.objects.create(
            username="tenant_admin",
            email="tenant@example.com",
            role="tenant_admin",
            company=self.company,
        )
        self.tenant_user.set_password("tenant123")
        self.tenant_user.save()

        self.platform_user = User.objects.create(
            username="platform_operator",
            email="platform@example.com",
            role="platform_operator",
        )
        self.platform_user.set_password("platform123")
        self.platform_user.save()

    def test_tenant_login_succeeds_without_company_name_for_existing_company_users(self):
        response = self.client.post(
            self.login_url,
            {"username": self.tenant_user.username, "password": "tenant123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["company_name"], self.company.name)
        self.assertEqual(response.data["tenant_slug"], self.company.slug)

    def test_tenant_login_accepts_matching_company_slug(self):
        response = self.client.post(
            self.login_url,
            {
                "username": self.tenant_user.username,
                "password": "tenant123",
                "company_name": self.company.slug,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["company_name"], self.company.name)
        self.assertEqual(response.data["redirect_url"], "/dashboard.html")

    def test_tenant_login_rejects_wrong_company_name(self):
        response = self.client.post(
            self.login_url,
            {
                "username": self.tenant_user.username,
                "password": "tenant123",
                "company_name": self.other_company.name,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"], "Invalid company or credentials")

    def test_platform_login_still_works_without_company_name(self):
        response = self.client.post(
            self.login_url,
            {"username": self.platform_user.username, "password": "platform123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["redirect_url"], "/platform/dashboard.html")

    def test_refresh_rotates_refresh_token(self):
        refresh = str(RefreshToken.for_user(self.tenant_user))

        response = self.client.post(
            "/api/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertNotEqual(response.data["refresh"], refresh)

        replay = self.client.post(
            "/api/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(replay.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_blacklists_refresh_token(self):
        refresh = str(RefreshToken.for_user(self.tenant_user))

        response = self.client.post(
            "/api/auth/logout/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        replay = self.client.post(
            "/api/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(replay.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_two_factor_login_issues_only_one_time_challenge_until_verified(self):
        secret = pyotp.random_base32()
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = secret
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])

        response = self.client.post(
            self.login_url,
            {"username": self.tenant_user.username, "password": "tenant123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["requires_2fa"])
        self.assertIn("challenge_token", response.data)
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)
        self.assertNotIn("temp_token", response.data)

        challenge_token = response.data["challenge_token"]
        verify_response = self.client.post(
            "/api/auth/2fa/login/verify/",
            {
                "challenge_token": challenge_token,
                "code": pyotp.TOTP(secret).now(),
            },
            format="json",
        )

        self.assertEqual(verify_response.status_code, status.HTTP_200_OK)
        self.assertIn("access", verify_response.data)
        self.assertIn("refresh", verify_response.data)
        access = RefreshToken(verify_response.data["refresh"]).access_token
        self.assertIs(access["mfa_verified"], True)

        replay_response = self.client.post(
            "/api/auth/2fa/login/verify/",
            {
                "challenge_token": challenge_token,
                "code": pyotp.TOTP(secret).now(),
            },
            format="json",
        )
        self.assertEqual(replay_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_two_factor_user_cannot_refresh_a_pre_mfa_token(self):
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])
        refresh = str(RefreshToken.for_user(self.tenant_user))

        response = self.client.post(
            "/api/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_two_factor_user_cannot_use_a_pre_mfa_access_token(self):
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])
        access = str(RefreshToken.for_user(self.tenant_user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get("/api/auth/profile/")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_multi_identifier_login_requires_two_factor(self):
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])

        response = self.client.post(
            "/api/login/",
            {"identifier": self.tenant_user.email, "password": "tenant123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["requires_2fa"])
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)

    def test_phone_otp_login_requires_two_factor(self):
        self.tenant_user.phone = "1234567890"
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["phone", "two_factor_enabled", "two_factor_secret"])
        challenge = PhoneOTPChallenge(
            phone=self.tenant_user.phone,
            purpose=PhoneOTPChallenge.PURPOSE_LOGIN,
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        challenge.set_code("123456")
        challenge.save()

        response = self.client.post(
            "/api/verify-otp/",
            {
                "phone": self.tenant_user.phone,
                "otp": "123456",
                "verification_id": str(challenge.token),
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["requires_2fa"])
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)

    def test_tenant_login_requires_two_factor(self):
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])

        response = self.client.post(
            f"/api/login/{self.company.slug}/",
            {"username": self.tenant_user.username, "password": "tenant123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["requires_2fa"])
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)

    def test_platform_login_requires_two_factor(self):
        self.platform_user.two_factor_enabled = True
        self.platform_user.two_factor_secret = pyotp.random_base32()
        self.platform_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])

        response = self.client.post(
            "/api/platform/login/",
            {"username": self.platform_user.username, "password": "platform123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["requires_2fa"])
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)

    def test_session_login_cannot_bypass_two_factor(self):
        self.tenant_user.two_factor_enabled = True
        self.tenant_user.two_factor_secret = pyotp.random_base32()
        self.tenant_user.save(update_fields=["two_factor_enabled", "two_factor_secret"])
        self.client.force_login(self.tenant_user)

        response = self.client.get("/api/auth/profile/")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_tenant_user_cannot_select_an_impersonated_tenant_with_a_header(self):
        access = str(RefreshToken.for_user(self.tenant_user).access_token)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {access}",
            HTTP_X_IMPERSONATE_TENANT=self.other_company.slug,
        )

        response = self.client.get("/api/auth/profile/")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_active_platform_impersonation_requires_the_matching_session_and_log(self):
        session = self.client.session
        session.save()
        log = ImpersonationLog.objects.create(
            platform_user=self.platform_user,
            tenant=self.company,
            reason="Investigate a tenant support issue",
            session_id=session.session_key,
        )
        session["impersonation_log_id"] = log.id
        session["impersonating_tenant_id"] = self.company.id
        session.save()
        access = str(RefreshToken.for_user(self.platform_user).access_token)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {access}",
            HTTP_X_IMPERSONATION_ID=str(log.id),
        )

        response = self.client.get("/api/auth/profile/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["company_name"], self.company.name)

    def test_login_api_get_returns_method_not_allowed(self):
        response = self.client.get(self.login_url)

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
