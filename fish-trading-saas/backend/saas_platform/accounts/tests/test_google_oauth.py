"""
Comprehensive tests for FisherP Google OAuth 2.0 + OIDC + PKCE + Multi-Tenant + 2FA flow.
Uses ephemeral RSA test keys and mocked HTTP calls (no live Google credentials required).
"""
import time
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import jwt
import pyotp
import pytest
from allauth.socialaccount.models import SocialAccount
from cryptography.hazmat.primitives.asymmetric import rsa
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from saas_platform.accounts.google_oauth import verify_google_id_token
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription, SubscriptionTier

pytestmark = pytest.mark.django_db

User = get_user_model()

TEST_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"
TEST_CLIENT_SECRET = "test-google-client-secret"


@pytest.fixture(scope="module")
def rsa_keys():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


@pytest.fixture
def google_env(settings):
    settings.GOOGLE_OAUTH_CLIENT_ID = TEST_CLIENT_ID
    settings.GOOGLE_OAUTH_CLIENT_SECRET = TEST_CLIENT_SECRET
    settings.GOOGLE_OAUTH_CALLBACK_URL = ""
    settings.SOCIALACCOUNT_PROVIDERS = {
        "google": {"APP": {"client_id": TEST_CLIENT_ID, "secret": TEST_CLIENT_SECRET}}
    }
    return settings


def _make_company(name="Oceanic Trading", slug=None, is_active=True, admin=None):
    import uuid

    slug = slug or f"co-{uuid.uuid4().hex[:8]}"
    return Company.objects.create(
        name=name,
        slug=slug,
        is_active=is_active,
        is_verified=True,
        admin=admin,
    )


def _make_active_subscription(company, expired=False):
    tier, _ = SubscriptionTier.objects.get_or_create(
        name="free",
        defaults={"max_users": 5, "max_storage_gb": 1, "price_monthly": 0, "price_yearly": 0},
    )
    expiry = timezone.now() - timedelta(days=2) if expired else timezone.now() + timedelta(days=30)
    return Subscription.objects.create(
        company=company,
        tenant=company.admin,
        tier=tier,
        status="expired" if expired else "active",
        start_date=timezone.now() - timedelta(days=10),
        expiry_date=expiry,
    )


def _make_user(
    email=None,
    role="tenant_admin",
    company=None,
    password="StrongPassword!123",
    link_google_sub=None,
    **kwargs,
):
    import uuid

    uid = uuid.uuid4().hex[:8]
    username = kwargs.pop("username", f"user_{uid}")
    email = email or f"{username}@example.com"
    if role not in {"platform_operator", "platform_support"} and company is None:
        company = _make_company(name=f"Company {uid}")
    user = User(username=username, email=email, role=role, company=company, **kwargs)
    user.set_password(password)
    user.save()
    if company is not None and company.admin_id is None and role == "tenant_admin":
        company.admin = user
        company.save(update_fields=["admin"])
    if link_google_sub:
        SocialAccount.objects.create(
            user=user,
            provider="google",
            uid=link_google_sub,
            extra_data={"email": email, "email_verified": True},
        )
    return user


def _sign_id_token(
    private_key,
    *,
    sub="google-sub-123",
    email="trader@example.com",
    email_verified=True,
    nonce="test-nonce",
    aud=TEST_CLIENT_ID,
    iss="https://accounts.google.com",
    exp_delta=300,
):
    now = int(time.time())
    payload = {
        "iss": iss,
        "aud": aud,
        "sub": sub,
        "email": email,
        "email_verified": email_verified,
        "given_name": "Karthik",
        "family_name": "Subramanian",
        "nonce": nonce,
        "iat": now,
        "exp": now + exp_delta,
    }
    return jwt.encode(payload, private_key, algorithm="RS256", headers={"kid": "test-kid"})


def _mock_jwk_client(public_key):
    class FakeJwkClient:
        def get_signing_key_from_jwt(self, _token):
            return SimpleNamespace(key=public_key)

    return FakeJwkClient()


class TestGoogleOAuthInitiation:
    def test_get_google_login_redirects_to_google_with_pkce_state_nonce(self, google_env):
        client = APIClient()
        resp = client.get(
            "/api/auth/google/",
            {"redirect_uri": "http://localhost:5174/auth/callback"},
            HTTP_HOST="localhost:8001",
        )
        assert resp.status_code == status.HTTP_302_FOUND
        parsed = urlparse(resp["Location"])
        assert parsed.netloc == "accounts.google.com"
        assert parsed.path == "/o/oauth2/v2/auth"
        query = parse_qs(parsed.query)
        assert query["client_id"] == [TEST_CLIENT_ID]
        assert query["response_type"] == ["code"]
        assert query["code_challenge_method"] == ["S256"]
        assert query["state"][0]
        assert query["nonce"][0]
        assert query["code_challenge"][0]
        assert "fisherp_google_oauth_state" in resp.cookies

    def test_get_google_login_rejects_open_redirect(self, google_env):
        client = APIClient()
        resp = client.get(
            "/api/auth/google/",
            {"redirect_uri": "https://evil.example.com/auth/callback"},
            HTTP_HOST="localhost:8001",
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert resp.data["code"] == "invalid_redirect_uri"

    def test_get_google_login_missing_credentials_redirects_safely(self, settings):
        settings.GOOGLE_OAUTH_CLIENT_ID = ""
        settings.GOOGLE_OAUTH_CLIENT_SECRET = ""
        settings.SOCIALACCOUNT_PROVIDERS = {"google": {"APP": {"client_id": "", "secret": ""}}}

        client = APIClient()
        resp = client.get(
            "/api/auth/google/",
            {"redirect_uri": "http://localhost:5174/auth/callback"},
            HTTP_HOST="localhost:8001",
        )
        assert resp.status_code == status.HTTP_302_FOUND
        assert resp["Location"].startswith("http://localhost:5174/auth/callback?error=google_not_configured")

    def test_get_google_login_missing_credentials_returns_503_for_json(self, settings):
        settings.GOOGLE_OAUTH_CLIENT_ID = ""
        settings.GOOGLE_OAUTH_CLIENT_SECRET = ""
        settings.SOCIALACCOUNT_PROVIDERS = {"google": {"APP": {"client_id": "", "secret": ""}}}

        client = APIClient()
        resp = client.get("/api/auth/google/", HTTP_ACCEPT="application/json", HTTP_HOST="localhost:8001")
        assert resp.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
        assert resp.data["code"] == "google_not_configured"


class TestGoogleIdTokenVerification:
    def test_rejects_tampered_signature(self, rsa_keys):
        _, public_key = rsa_keys
        other_private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        token = _sign_id_token(other_private)

        with pytest.raises(Exception) as exc_info:
            verify_google_id_token(token, TEST_CLIENT_ID, "test-nonce", jwk_client=_mock_jwk_client(public_key))
        assert exc_info.value.code == "invalid_id_token"

    def test_rejects_wrong_audience_issuer_expired_and_nonce(self, rsa_keys):
        private_key, public_key = rsa_keys
        jwk = _mock_jwk_client(public_key)

        wrong_aud = _sign_id_token(private_key, aud="other-client")
        with pytest.raises(Exception) as exc1:
            verify_google_id_token(wrong_aud, TEST_CLIENT_ID, "test-nonce", jwk_client=jwk)
        assert exc1.value.code == "invalid_id_token"

        wrong_iss = _sign_id_token(private_key, iss="https://evil.example.com")
        with pytest.raises(Exception) as exc2:
            verify_google_id_token(wrong_iss, TEST_CLIENT_ID, "test-nonce", jwk_client=jwk)
        assert exc2.value.code == "invalid_id_token"

        expired = _sign_id_token(private_key, exp_delta=-60)
        with pytest.raises(Exception) as exc3:
            verify_google_id_token(expired, TEST_CLIENT_ID, "test-nonce", jwk_client=jwk)
        assert exc3.value.code == "invalid_id_token"

        wrong_nonce = _sign_id_token(private_key, nonce="attacker-nonce")
        with pytest.raises(Exception) as exc4:
            verify_google_id_token(wrong_nonce, TEST_CLIENT_ID, "expected-nonce", jwk_client=jwk)
        assert exc4.value.code == "invalid_nonce"

    def test_rejects_unverified_google_email(self, rsa_keys):
        private_key, public_key = rsa_keys
        token = _sign_id_token(private_key, email_verified=False)

        with pytest.raises(Exception) as exc_info:
            verify_google_id_token(token, TEST_CLIENT_ID, "test-nonce", jwk_client=_mock_jwk_client(public_key))
        assert exc_info.value.code == "email_not_verified"


class TestGoogleOAuthCallbackAndSecurity:
    def _start_oauth(self, client, company_name=""):
        params = {"redirect_uri": "http://localhost:5174/auth/callback"}
        if company_name:
            params["company_name"] = company_name
        init_resp = client.get("/api/auth/google/", params, HTTP_HOST="localhost:8001")
        assert init_resp.status_code == status.HTTP_302_FOUND
        query = parse_qs(urlparse(init_resp["Location"]).query)
        return query["state"][0], query["nonce"][0]

    def test_successful_callback_and_single_use_exchange(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        user = _make_user(email="pilot@seafood.com", link_google_sub="google-sub-pilot")
        _make_active_subscription(user.company)

        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="google-sub-pilot", email="pilot@seafood.com", nonce=nonce)

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(
                status_code=200,
                json=lambda: {"id_token": id_token, "access_token": "google-access"},
            )
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code-123", "state": state},
                HTTP_HOST="localhost:8001",
            )

        assert cb_resp.status_code == status.HTTP_302_FOUND
        cb_query = parse_qs(urlparse(cb_resp["Location"]).query)
        oauth_code = cb_query["oauth_code"][0]

        ex_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert ex_resp.status_code == status.HTTP_200_OK
        assert "access" in ex_resp.data
        assert "refresh" in ex_resp.data
        assert ex_resp.data["email"] == "pilot@seafood.com"
        assert ex_resp.data["tenant_slug"] == user.company.slug

        # Replay of one-time oauth_code must fail
        replay_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert replay_resp.status_code == status.HTTP_400_BAD_REQUEST
        assert replay_resp.data["code"] == "invalid_exchange_code"

    def test_cancelled_oauth_redirects_with_cancelled_error(self, google_env):
        client = APIClient()
        state, _ = self._start_oauth(client)

        cb_resp = client.get(
            "/api/auth/google/callback/",
            {"error": "access_denied", "state": state},
            HTTP_HOST="localhost:8001",
        )
        assert cb_resp.status_code == status.HTTP_302_FOUND
        assert cb_resp["Location"] == "http://localhost:5174/auth/callback?error=cancelled"

    def test_invalid_state_and_missing_cookie_rejected(self, google_env):
        client = APIClient()
        state, _ = self._start_oauth(client)

        # Fresh client without state-binding cookie simulates CSRF
        csrf_client = APIClient()
        resp = csrf_client.get(
            "/api/auth/google/callback/",
            {"code": "auth-code", "state": state},
            HTTP_HOST="localhost:8001",
        )
        assert resp.status_code == status.HTTP_302_FOUND
        assert "error=invalid_state" in resp["Location"]

        # Original client with tampered state
        resp2 = client.get(
            "/api/auth/google/callback/",
            {"code": "auth-code", "state": "wrong-state"},
            HTTP_HOST="localhost:8001",
        )
        assert resp2.status_code == status.HTTP_302_FOUND
        assert "error=invalid_state" in resp2["Location"]

    def test_new_user_without_tenant_membership_is_not_auto_provisioned(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="new-sub-999", email="brandnew@fishery.com", nonce=nonce)

        companies_before = Company.objects.count()
        users_before = User.objects.count()

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {"id_token": id_token})
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code", "state": state},
                HTTP_HOST="localhost:8001",
            )

        assert Company.objects.count() == companies_before
        assert User.objects.count() == users_before

        oauth_code = parse_qs(urlparse(cb_resp["Location"]).query)["oauth_code"][0]
        ex_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert ex_resp.status_code == status.HTTP_200_OK
        assert ex_resp.data["no_tenant_membership"] is True
        assert "access" not in ex_resp.data

    def test_existing_password_account_requires_password_confirmation_before_linking(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        user = _make_user(email="existing@fishery.com", password="SecretPassword!123")
        _make_active_subscription(user.company)

        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="sub-to-link", email="existing@fishery.com", nonce=nonce)

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {"id_token": id_token})
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code", "state": state},
                HTTP_HOST="localhost:8001",
            )

        oauth_code = parse_qs(urlparse(cb_resp["Location"]).query)["oauth_code"][0]
        ex_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert ex_resp.status_code == status.HTTP_200_OK
        assert ex_resp.data["requires_account_link"] is True
        assert "access" not in ex_resp.data
        assert not SocialAccount.objects.filter(user=user, provider="google").exists()

        link_token = ex_resp.data["link_token"]

        # Wrong password rejected
        bad_link = client.post(
            "/api/auth/google/link/",
            {"link_token": link_token, "password": "wrong-password"},
            format="json",
        )
        assert bad_link.status_code == status.HTTP_401_UNAUTHORIZED
        assert not SocialAccount.objects.filter(user=user, provider="google").exists()

        # Correct password links Google account and issues tokens
        ok_link = client.post(
            "/api/auth/google/link/",
            {"link_token": link_token, "password": "SecretPassword!123"},
            format="json",
        )
        assert ok_link.status_code == status.HTTP_200_OK
        assert "access" in ok_link.data
        assert SocialAccount.objects.filter(user=user, provider="google", uid="sub-to-link").exists()

    def test_inactive_user_rejected(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        _make_user(email="inactive@fishery.com", is_active=False, link_google_sub="inactive-sub")

        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="inactive-sub", email="inactive@fishery.com", nonce=nonce)

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {"id_token": id_token})
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code", "state": state},
                HTTP_HOST="localhost:8001",
            )

        assert cb_resp.status_code == status.HTTP_302_FOUND
        assert "error=account_inactive" in cb_resp["Location"]

    def test_multiple_tenant_selection_enforced_and_unauthorized_tenant_blocked(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        company_a = _make_company(name="Harbor Alpha")
        user = _make_user(email="multi@fishery.com", company=company_a, link_google_sub="multi-sub")
        company_b = _make_company(name="Harbor Beta", admin=user)
        foreign_company = _make_company(name="Foreign Rival")
        _make_active_subscription(company_a)
        _make_active_subscription(company_b)

        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="multi-sub", email="multi@fishery.com", nonce=nonce)

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {"id_token": id_token})
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code", "state": state},
                HTTP_HOST="localhost:8001",
            )

        oauth_code = parse_qs(urlparse(cb_resp["Location"]).query)["oauth_code"][0]
        ex_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert ex_resp.status_code == status.HTTP_200_OK
        assert ex_resp.data["requires_tenant_selection"] is True
        assert "access" not in ex_resp.data
        sel_token = ex_resp.data["tenant_selection_token"]

        # Selecting foreign tenant is blocked
        forbid_resp = client.post(
            "/api/auth/google/select-tenant/",
            {"tenant_selection_token": sel_token, "company_id": foreign_company.id},
            format="json",
        )
        assert forbid_resp.status_code == status.HTTP_403_FORBIDDEN

        # Selecting authorized company B succeeds
        ok_resp = client.post(
            "/api/auth/google/select-tenant/",
            {"tenant_selection_token": sel_token, "company_id": company_b.id},
            format="json",
        )
        assert ok_resp.status_code == status.HTTP_200_OK
        assert "access" in ok_resp.data
        assert ok_resp.data["tenant_slug"] == company_b.slug

    def test_two_factor_enforced_before_issuing_tokens(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        secret = pyotp.random_base32()
        user = _make_user(
            email="mfa@fishery.com",
            two_factor_enabled=True,
            two_factor_secret=secret,
            link_google_sub="mfa-sub",
        )
        _make_active_subscription(user.company)

        client = APIClient()
        state, nonce = self._start_oauth(client)
        id_token = _sign_id_token(private_key, sub="mfa-sub", email="mfa@fishery.com", nonce=nonce)

        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)), patch(
            "saas_platform.accounts.google_oauth.requests.post"
        ) as mock_post:
            mock_post.return_value = SimpleNamespace(status_code=200, json=lambda: {"id_token": id_token})
            cb_resp = client.get(
                "/api/auth/google/callback/",
                {"code": "auth-code", "state": state},
                HTTP_HOST="localhost:8001",
            )

        oauth_code = parse_qs(urlparse(cb_resp["Location"]).query)["oauth_code"][0]
        ex_resp = client.post("/api/auth/google/exchange/", {"oauth_code": oauth_code}, format="json")
        assert ex_resp.status_code == status.HTTP_200_OK
        assert ex_resp.data["requires_2fa"] is True
        assert "access" not in ex_resp.data

        totp_code = pyotp.TOTP(secret).now()
        verify_resp = client.post(
            "/api/auth/2fa/login/verify/",
            {"challenge_token": ex_resp.data["challenge_token"], "code": totp_code},
            format="json",
        )
        assert verify_resp.status_code == status.HTTP_200_OK
        assert "access" in verify_resp.data
        assert "refresh" in verify_resp.data

    def test_post_endpoint_with_id_token_works_and_enforces_rules(self, google_env, rsa_keys):
        private_key, public_key = rsa_keys
        user = _make_user(email="api-google@fishery.com", link_google_sub="api-sub")
        _make_active_subscription(user.company)
        id_token = _sign_id_token(private_key, sub="api-sub", email="api-google@fishery.com", nonce=None)

        client = APIClient()
        with patch("saas_platform.accounts.google_oauth._JWK_CLIENT", _mock_jwk_client(public_key)):
            resp = client.post("/api/auth/google/", {"id_token": id_token}, format="json")

        assert resp.status_code == status.HTTP_200_OK
        assert "access" in resp.data
        assert resp.data["tenant_slug"] == user.company.slug
