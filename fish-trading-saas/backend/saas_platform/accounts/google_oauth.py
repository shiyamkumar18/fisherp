import base64
import hashlib
import hmac
import logging
import secrets
from urllib.parse import urlencode, urlparse

import jwt
import requests
from allauth.socialaccount.models import SocialAccount
from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from saas_platform.accounts.models_audit import AuditLog
from saas_platform.accounts.two_factor_auth import create_two_factor_challenge
from saas_platform.accounts.utils import (
    clear_failed_login,
    get_client_ip,
    get_subscription_for_user,
    get_user_role,
    user_role_flags,
    get_tokens_for_user,
)
from saas_platform.companies.models import Company
from tenant_apps.organization.models import StaffProfile

logger = logging.getLogger("accounts.auth")

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")

OAUTH_STATE_TTL_SECONDS = 300
OAUTH_EXCHANGE_TTL_SECONDS = 60
TENANT_SELECTION_TTL_SECONDS = 300
ACCOUNT_LINK_TTL_SECONDS = 300
ACCOUNT_LINK_MAX_ATTEMPTS = 5
STATE_COOKIE_NAME = "fisherp_google_oauth_state"

PLACEHOLDER_VALUES = {
    "",
    "YOUR_GOOGLE_CLIENT_ID",
    "YOUR_GOOGLE_SECRET",
    "CHANGE_ME",
}

_JWK_CLIENT = jwt.PyJWKClient(GOOGLE_JWKS_URL, cache_keys=True, lifespan=3600)


class GoogleOAuthError(Exception):
    """Domain error raised during Google OAuth validation or exchange."""

    def __init__(self, code, message, http_status=status.HTTP_400_BAD_REQUEST):
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


def _sha256_hex(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def get_google_oauth_credentials():
    """Return configured (client_id, client_secret) or (None, None) if missing/placeholder."""
    provider_app = (
        getattr(settings, "SOCIALACCOUNT_PROVIDERS", {})
        .get("google", {})
        .get("APP", {})
    )
    client_id = (
        getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
        or provider_app.get("client_id", "")
    ).strip()
    client_secret = (
        getattr(settings, "GOOGLE_OAUTH_CLIENT_SECRET", "")
        or provider_app.get("secret", "")
    ).strip()

    if client_id in PLACEHOLDER_VALUES or client_secret in PLACEHOLDER_VALUES:
        return None, None
    return client_id, client_secret


def get_allowed_frontend_origins():
    """Return explicit allowlist of frontend origins permitted for OAuth redirects."""
    origins = set()
    for origin in getattr(settings, "GOOGLE_OAUTH_ALLOWED_ORIGINS", []) or []:
        parsed = urlparse(origin.strip())
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            origins.add(f"{parsed.scheme}://{parsed.netloc}".lower())

    for origin in getattr(settings, "CORS_ALLOWED_ORIGINS", []) or []:
        parsed = urlparse(origin.strip())
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            origins.add(f"{parsed.scheme}://{parsed.netloc}".lower())

    frontend_url = getattr(settings, "FRONTEND_URL", "")
    if frontend_url:
        parsed = urlparse(frontend_url.strip())
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            origins.add(f"{parsed.scheme}://{parsed.netloc}".lower())

    if getattr(settings, "DEBUG", False):
        origins.update(
            {
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5174",
                "http://localhost:8000",
                "http://127.0.0.1:8000",
                "http://localhost:8001",
                "http://127.0.0.1:8001",
            }
        )

    if "testserver" in getattr(settings, "ALLOWED_HOSTS", []):
        origins.add("http://testserver")

    return origins


def validate_frontend_redirect_uri(raw_redirect_uri):
    """
    Validate and normalize the post-callback frontend redirect URI against an explicit allowlist.
    Prevents open redirects.
    """
    if not raw_redirect_uri:
        return "/auth/callback"

    candidate = str(raw_redirect_uri).strip()
    if "\\" in candidate:
        raise GoogleOAuthError("invalid_redirect_uri", "Invalid redirect URI.")

    # Safe relative paths only (e.g. /auth/callback or /login)
    if candidate.startswith("/"):
        if candidate.startswith("//"):
            raise GoogleOAuthError("invalid_redirect_uri", "Invalid redirect URI.")
        parsed_rel = urlparse(candidate)
        if parsed_rel.path not in {"/auth/callback", "/auth/callback/", "/login", "/login/"}:
            raise GoogleOAuthError("invalid_redirect_uri", "Redirect path is not permitted.")
        return parsed_rel.path

    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise GoogleOAuthError("invalid_redirect_uri", "Invalid redirect URI.")

    origin = f"{parsed.scheme}://{parsed.netloc}".lower()
    if origin not in get_allowed_frontend_origins():
        raise GoogleOAuthError("invalid_redirect_uri", "Redirect origin is not allowlisted.")

    if parsed.path not in {"/auth/callback", "/auth/callback/", "/login", "/login/"}:
        raise GoogleOAuthError("invalid_redirect_uri", "Redirect path is not permitted.")

    return f"{parsed.scheme}://{parsed.netloc}{parsed.path}"


def build_google_callback_url(request, frontend_redirect_uri=None):
    """
    Build the server-side Google OAuth callback URI that Google redirects back to.
    Prefers explicit GOOGLE_OAUTH_CALLBACK_URL env var; otherwise uses an allowlisted
    request/proxy origin so local Vite proxying works without host-header injection.
    """
    configured = getattr(settings, "GOOGLE_OAUTH_CALLBACK_URL", "").strip()
    if configured:
        return configured

    callback_path = reverse("google-callback")
    host = request.get_host()
    scheme = "https" if request.is_secure() else "http"

    if host and not host.startswith(("host.docker.internal", "web:")):
        return f"{scheme}://{host}{callback_path}"

    forwarded_host = (request.META.get("HTTP_X_FORWARDED_HOST") or "").split(",")[0].strip()
    forwarded_proto = (request.META.get("HTTP_X_FORWARDED_PROTO") or scheme).split(",")[0].strip()
    if forwarded_host:
        candidate_origin = f"{forwarded_proto}://{forwarded_host}".lower()
        if candidate_origin in get_allowed_frontend_origins():
            return f"{forwarded_proto}://{forwarded_host}{callback_path}"

    if frontend_redirect_uri and frontend_redirect_uri.startswith(("http://", "https://")):
        parsed = urlparse(frontend_redirect_uri)
        return f"{parsed.scheme}://{parsed.netloc}{callback_path}"

    return request.build_absolute_uri(callback_path)


def generate_pkce_pair():
    """Generate RFC 7636 PKCE verifier and S256 challenge."""
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def create_oauth_state(frontend_redirect_uri, callback_url, company_hint=""):
    """Persist short-lived OAuth state, nonce, PKCE verifier, and cookie binding hash."""
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    binding_secret = secrets.token_urlsafe(32)
    code_verifier, code_challenge = generate_pkce_pair()

    state_key = f"fisherp:oauth:google:state:{_sha256_hex(state)}"
    payload = {
        "binding_hash": _sha256_hex(binding_secret),
        "nonce": nonce,
        "code_verifier": code_verifier,
        "frontend_redirect_uri": frontend_redirect_uri,
        "callback_url": callback_url,
        "company_hint": (company_hint or "").strip(),
    }
    if not cache.add(state_key, payload, timeout=OAUTH_STATE_TTL_SECONDS):
        raise GoogleOAuthError(
            "state_persistence_failed",
            "Unable to start Google Sign-In. Please try again.",
            http_status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return {
        "state": state,
        "nonce": nonce,
        "binding_secret": binding_secret,
        "code_challenge": code_challenge,
    }


def consume_oauth_state(state, binding_cookie):
    """Validate and atomically consume the OAuth state and browser-bound CSRF cookie."""
    if not state or not binding_cookie:
        raise GoogleOAuthError(
            "invalid_state",
            "Your Google Sign-In session expired or is invalid. Please try again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    state_key = f"fisherp:oauth:google:state:{_sha256_hex(str(state))}"
    payload = cache.get(state_key)
    cache.delete(state_key)

    if not payload or not isinstance(payload, dict):
        raise GoogleOAuthError(
            "invalid_state",
            "Your Google Sign-In session expired or was already used. Please try again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    expected_hash = payload.get("binding_hash", "")
    actual_hash = _sha256_hex(str(binding_cookie))
    if not expected_hash or not hmac.compare_digest(expected_hash, actual_hash):
        raise GoogleOAuthError(
            "invalid_state",
            "Security verification failed for this sign-in attempt. Please try again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    return payload


def build_google_authorize_url(client_id, callback_url, state, nonce, code_challenge):
    params = {
        "client_id": client_id,
        "redirect_uri": callback_url,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


def exchange_google_code(code, code_verifier, callback_url, client_id, client_secret):
    """Exchange Google authorization code server-side using PKCE and client secret."""
    try:
        response = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": callback_url,
                "grant_type": "authorization_code",
                "code_verifier": code_verifier,
            },
            timeout=10,
        )
    except requests.Timeout as exc:
        logger.warning("Google OAuth token exchange timed out.")
        raise GoogleOAuthError(
            "google_timeout",
            "Google Sign-In timed out while verifying your credentials. Please try again.",
            http_status=status.HTTP_504_GATEWAY_TIMEOUT,
        ) from exc
    except requests.RequestException as exc:
        logger.warning("Google OAuth token exchange network failure.")
        raise GoogleOAuthError(
            "google_network_error",
            "Unable to reach Google authentication servers. Please try again.",
            http_status=status.HTTP_502_BAD_GATEWAY,
        ) from exc

    if response.status_code != 200:
        logger.warning("Google OAuth token exchange rejected with status=%s", response.status_code)
        raise GoogleOAuthError(
            "invalid_authorization_code",
            "Google authorization failed or expired. Please sign in again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        token_payload = response.json()
    except ValueError as exc:
        raise GoogleOAuthError(
            "invalid_google_response",
            "Received an invalid response from Google.",
            http_status=status.HTTP_502_BAD_GATEWAY,
        ) from exc

    id_token = token_payload.get("id_token")
    if not id_token:
        raise GoogleOAuthError(
            "missing_id_token",
            "Google did not return an identity token.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )
    return token_payload


def verify_google_id_token(id_token, client_id, expected_nonce=None, jwk_client=None):
    """
    Cryptographically verify a Google OIDC ID token:
    - RS256 signature via Google's JWKS
    - issuer in GOOGLE_ISSUERS
    - audience == client_id
    - expiration and issued-at claims
    - nonce match (when provided)
    - email_verified == True
    """
    client = jwk_client or _JWK_CLIENT
    try:
        signing_key = client.get_signing_key_from_jwt(id_token)
        claims = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=client_id,
            issuer=list(GOOGLE_ISSUERS),
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except jwt.PyJWTError as exc:
        logger.warning("Google ID token verification failed: %s", exc.__class__.__name__)
        raise GoogleOAuthError(
            "invalid_id_token",
            "Google identity verification failed. Please sign in again.",
            http_status=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    if expected_nonce is not None:
        token_nonce = str(claims.get("nonce") or "")
        if not token_nonce or not hmac.compare_digest(token_nonce, expected_nonce):
            raise GoogleOAuthError(
                "invalid_nonce",
                "Security nonce validation failed. Please sign in again.",
                http_status=status.HTTP_401_UNAUTHORIZED,
            )

    email = (claims.get("email") or "").strip().lower()
    sub = (claims.get("sub") or "").strip()
    if not sub or not email:
        raise GoogleOAuthError(
            "missing_identity_claims",
            "Google account details are incomplete.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    if claims.get("email_verified") is not True:
        raise GoogleOAuthError(
            "email_not_verified",
            "Your Google email address must be verified before signing in.",
            http_status=status.HTTP_403_FORBIDDEN,
        )

    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "given_name": (claims.get("given_name") or "").strip(),
        "family_name": (claims.get("family_name") or "").strip(),
        "name": (claims.get("name") or "").strip(),
        "picture": (claims.get("picture") or "").strip(),
    }


def verify_google_access_token(access_token, client_id):
    """Validate a Google OAuth access token via tokeninfo for direct API POST flows."""
    try:
        resp = requests.get(
            GOOGLE_TOKENINFO_URL,
            params={"access_token": access_token},
            timeout=10,
        )
    except requests.RequestException as exc:
        raise GoogleOAuthError(
            "google_network_error",
            "Unable to reach Google verification servers.",
            http_status=status.HTTP_502_BAD_GATEWAY,
        ) from exc

    if resp.status_code != 200:
        raise GoogleOAuthError(
            "invalid_access_token",
            "Invalid or expired Google token.",
            http_status=status.HTTP_401_UNAUTHORIZED,
        )

    info = resp.json()
    aud = (info.get("aud") or info.get("azp") or "").strip()
    if aud != client_id:
        raise GoogleOAuthError(
            "invalid_token_audience",
            "Google token was not issued for this application.",
            http_status=status.HTTP_401_UNAUTHORIZED,
        )
    if str(info.get("email_verified")).lower() != "true":
        raise GoogleOAuthError(
            "email_not_verified",
            "Your Google email address must be verified before signing in.",
            http_status=status.HTTP_403_FORBIDDEN,
        )
    sub = (info.get("sub") or "").strip()
    email = (info.get("email") or "").strip().lower()
    if not sub or not email:
        raise GoogleOAuthError(
            "missing_identity_claims",
            "Google account details are incomplete.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )
    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "given_name": (info.get("given_name") or "").strip(),
        "family_name": (info.get("family_name") or "").strip(),
        "name": (info.get("name") or "").strip(),
        "picture": "",
    }


def get_user_trusted_companies(user):
    """
    Resolve all trusted Company memberships for a user from server-side records only.
    Never resolves tenants from email domains or unverified claims.
    """
    companies = []
    seen_ids = set()

    def _add(company):
        if company is not None and company.id not in seen_ids:
            seen_ids.add(company.id)
            companies.append(company)

    if getattr(user, "company_id", None):
        _add(user.company)

    for owned in Company.objects.filter(admin=user).order_by("id"):
        _add(owned)

    staff_profile = (
        StaffProfile.objects.filter(user=user)
        .exclude(status="suspended")
        .select_related("company")
        .first()
    )
    if staff_profile and staff_profile.company_id:
        _add(staff_profile.company)

    return companies


def _validate_user_account_status(user):
    if not user.is_active:
        raise GoogleOAuthError(
            "account_inactive",
            "This user account is inactive. Please contact your administrator.",
            http_status=status.HTTP_403_FORBIDDEN,
        )
    if getattr(user, "is_suspended", False):
        raise GoogleOAuthError(
            "account_suspended",
            "This user account has been suspended. Please contact your administrator.",
            http_status=status.HTTP_403_FORBIDDEN,
        )
    if user.locked_until and user.locked_until > timezone.now():
        raise GoogleOAuthError(
            "account_locked",
            "This account is temporarily locked. Please try again later.",
            http_status=status.HTTP_429_TOO_MANY_REQUESTS,
        )


def _validate_company_and_subscription(user, company):
    if not company.is_active:
        raise GoogleOAuthError(
            "company_inactive",
            "This company account is not active. Please contact support.",
            http_status=status.HTTP_403_FORBIDDEN,
        )
    if not user.is_superuser and not user.is_platform_maintainer:
        # Check subscription scoped to the selected company
        from saas_platform.subscriptions.models import Subscription

        subscription = (
            Subscription.objects.filter(company=company).order_by("-created_at").first()
        )
        if subscription and not subscription.is_active():
            raise GoogleOAuthError(
                "subscription_expired",
                "Subscription expired. Please renew to continue.",
                http_status=status.HTTP_403_FORBIDDEN,
            )


def complete_user_google_auth(user, request):
    """
    Finalize Google authentication for a verified user and resolved tenant:
    - Enforces 2FA challenge if user.two_factor_enabled
    - Otherwise updates audit/login metadata and issues normal JWT access/refresh tokens
    """
    client_ip = get_client_ip(request)
    is_platform = bool(user.is_platform_user or user.is_platform_maintainer)
    redirect_url = "/admin/dashboard" if is_platform else "/dashboard"

    if user.two_factor_enabled:
        return create_two_factor_challenge(user)

    clear_failed_login(user.email or user.username)
    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login = timezone.now()
    user.last_login_ip = client_ip
    user.save(
        update_fields=[
            "failed_login_attempts",
            "locked_until",
            "last_login",
            "last_login_ip",
        ]
    )

    AuditLog.log_login(
        user=user,
        ip_address=client_ip,
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:500],
    )

    tokens = get_tokens_for_user(user, mfa_verified=False)
    company_name = user.company.name if user.company else None
    company_slug = user.company.slug if user.company else None

    return {
        "message": "Login successful",
        "user_id": user.id,
        "username": user.username,
        "email": user.email,
        "phone": user.phone,
        "role": get_user_role(user),
        "role_display": user.get_role_display()
        if hasattr(user, "get_role_display")
        else user.role,
        "tenant_slug": company_slug,
        "company_name": company_name,
        "schema_name": company_slug or user.schema_name,
        **user_role_flags(user),
        "can_view_financials": user.can_view_financials(),
        "can_manage_users": user.can_manage_users(),
        "can_delete_records": user.can_delete_records(),
        "two_factor_enabled": user.two_factor_enabled,
        "redirect_url": redirect_url,
        **tokens,
    }


def _resolve_tenant_step(user, request, company_hint=""):
    is_platform = bool(user.is_platform_user or user.is_platform_maintainer or user.is_superuser)
    if is_platform:
        if user.company_id is not None:
            raise GoogleOAuthError(
                "invalid_platform_binding",
                "Platform accounts cannot be bound to a tenant.",
                http_status=status.HTTP_403_FORBIDDEN,
            )
        return complete_user_google_auth(user, request)

    companies = get_user_trusted_companies(user)
    if not companies:
        raise GoogleOAuthError(
            "no_tenant_membership",
            "No company workspace is associated with this account. Please create a company or contact your administrator.",
            http_status=status.HTTP_403_FORBIDDEN,
        )

    selected_company = None
    hint = (company_hint or "").strip()
    if hint:
        matches = [
            c
            for c in companies
            if c.slug.lower() == hint.lower() or c.name.lower() == hint.lower()
        ]
        if not matches:
            raise GoogleOAuthError(
                "invalid_tenant",
                "You do not have access to the requested company workspace.",
                http_status=status.HTTP_403_FORBIDDEN,
            )
        if len(matches) == 1:
            selected_company = matches[0]
    elif len(companies) == 1:
        selected_company = companies[0]

    if selected_company is None:
        selection_token = secrets.token_urlsafe(32)
        selection_key = f"fisherp:oauth:google:tenant:{_sha256_hex(selection_token)}"
        cache.set(
            selection_key,
            {
                "user_id": user.id,
                "allowed_company_ids": [c.id for c in companies],
            },
            timeout=TENANT_SELECTION_TTL_SECONDS,
        )
        return {
            "requires_tenant_selection": True,
            "tenant_selection_token": selection_token,
            "tenants": [
                {"id": c.id, "name": c.name, "slug": c.slug}
                for c in companies
            ],
            "message": "Select the company workspace you want to access.",
        }

    _validate_company_and_subscription(user, selected_company)
    if user.company_id != selected_company.id:
        user.company = selected_company
        user.schema_name = selected_company.slug
        user.save(update_fields=["company", "schema_name"])

    return complete_user_google_auth(user, request)


def resolve_google_claims(google_claims, request, company_hint=""):
    """
    Resolve verified Google OIDC claims into an authenticated FisherP response or challenge.
    Never creates arbitrary tenants or auto-links unverified email collisions.
    """
    from django.contrib.auth import get_user_model

    User = get_user_model()
    google_sub = google_claims["sub"]
    email = google_claims["email"]

    social = (
        SocialAccount.objects.select_related("user", "user__company")
        .filter(provider="google", uid=google_sub)
        .first()
    )

    if social is not None:
        user = social.user
        _validate_user_account_status(user)
        return _resolve_tenant_step(user, request, company_hint=company_hint)

    # No existing SocialAccount for this Google subject.
    existing_user = User.objects.filter(email__iexact=email).first()
    if existing_user is not None:
        _validate_user_account_status(existing_user)

        other_google = SocialAccount.objects.filter(
            user=existing_user, provider="google"
        ).first()
        if other_google is not None and other_google.uid != google_sub:
            raise GoogleOAuthError(
                "google_account_mismatch",
                "This FisherP account is already linked to a different Google profile.",
                http_status=status.HTTP_409_CONFLICT,
            )

        if existing_user.is_platform_user or existing_user.is_superuser:
            raise GoogleOAuthError(
                "platform_google_link_required",
                "Platform administrator accounts cannot auto-link via Google. Sign in with your password.",
                http_status=status.HTTP_403_FORBIDDEN,
            )

        # Require password verification before linking an existing password/OTP account.
        link_token = secrets.token_urlsafe(32)
        link_key = f"fisherp:oauth:google:link:{_sha256_hex(link_token)}"
        cache.set(
            link_key,
            {
                "user_id": existing_user.id,
                "google_sub": google_sub,
                "email": email,
                "extra_data": google_claims,
                "company_hint": (company_hint or "").strip(),
            },
            timeout=ACCOUNT_LINK_TTL_SECONDS,
        )
        return {
            "requires_account_link": True,
            "link_token": link_token,
            "email": email,
            "message": (
                "An account with this email already exists using another sign-in method. "
                "Verify your password to securely link Google Sign-In."
            ),
        }

    # Brand new Google identity with no existing application user or tenant membership.
    return {
        "no_tenant_membership": True,
        "email": email,
        "first_name": google_claims.get("given_name", ""),
        "last_name": google_claims.get("family_name", ""),
        "message": (
            "No FisherP workspace is linked to this Google email yet. "
            "Register a new company workspace or ask your company admin to add your account."
        ),
    }


def complete_tenant_selection(selection_token, company_id, request):
    from django.contrib.auth import get_user_model

    User = get_user_model()
    selection_key = f"fisherp:oauth:google:tenant:{_sha256_hex(str(selection_token))}"
    payload = cache.get(selection_key)
    if not payload:
        raise GoogleOAuthError(
            "invalid_tenant_selection",
            "Tenant selection session expired. Please sign in with Google again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        target_company_id = int(company_id)
    except (TypeError, ValueError) as exc:
        raise GoogleOAuthError(
            "invalid_tenant",
            "Select a valid company workspace.",
            http_status=status.HTTP_400_BAD_REQUEST,
        ) from exc

    if target_company_id not in payload.get("allowed_company_ids", []):
        raise GoogleOAuthError(
            "forbidden_tenant",
            "You are not a member of the selected company workspace.",
            http_status=status.HTTP_403_FORBIDDEN,
        )

    user = User.objects.filter(pk=payload["user_id"]).first()
    if user is None:
        raise GoogleOAuthError("user_not_found", "User account no longer exists.", http_status=status.HTTP_404_NOT_FOUND)

    _validate_user_account_status(user)
    trusted_companies = {c.id: c for c in get_user_trusted_companies(user)}
    company = trusted_companies.get(target_company_id)
    if company is None:
        raise GoogleOAuthError(
            "forbidden_tenant",
            "You are not a member of the selected company workspace.",
            http_status=status.HTTP_403_FORBIDDEN,
        )

    _validate_company_and_subscription(user, company)
    cache.delete(selection_key)

    if user.company_id != company.id:
        user.company = company
        user.schema_name = company.slug
        user.save(update_fields=["company", "schema_name"])

    return complete_user_google_auth(user, request)


def complete_account_link(link_token, password, request):
    from django.contrib.auth import authenticate, get_user_model

    User = get_user_model()
    link_key = f"fisherp:oauth:google:link:{_sha256_hex(str(link_token))}"
    payload = cache.get(link_key)
    if not payload:
        raise GoogleOAuthError(
            "invalid_link_token",
            "Your account linking session expired. Please start Google Sign-In again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )

    attempts_key = f"{link_key}:attempts"
    cache.add(attempts_key, 0, timeout=ACCOUNT_LINK_TTL_SECONDS)
    attempts = cache.incr(attempts_key)
    if attempts > ACCOUNT_LINK_MAX_ATTEMPTS:
        cache.delete(link_key)
        raise GoogleOAuthError(
            "too_many_attempts",
            "Too many incorrect password attempts. Please start Google Sign-In again.",
            http_status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    user = User.objects.filter(pk=payload["user_id"]).first()
    if user is None:
        cache.delete(link_key)
        raise GoogleOAuthError("user_not_found", "Account not found.", http_status=status.HTTP_404_NOT_FOUND)

    _validate_user_account_status(user)
    authed = authenticate(username=user.username, password=password)
    if authed is None:
        raise GoogleOAuthError(
            "invalid_credentials",
            "Incorrect password. Unable to link your Google account.",
            http_status=status.HTTP_401_UNAUTHORIZED,
        )

    with transaction.atomic():
        SocialAccount.objects.get_or_create(
            provider="google",
            uid=payload["google_sub"],
            defaults={"user": user, "extra_data": payload.get("extra_data") or {}},
        )
    cache.delete(link_key)
    cache.delete(attempts_key)

    return _resolve_tenant_step(user, request, company_hint=payload.get("company_hint", ""))


def create_oauth_exchange_code(outcome_payload):
    """Store callback outcome behind a single-use opaque code so tokens never enter URLs."""
    code = secrets.token_urlsafe(32)
    exchange_key = f"fisherp:oauth:google:exchange:{_sha256_hex(code)}"
    if not cache.add(exchange_key, outcome_payload, timeout=OAUTH_EXCHANGE_TTL_SECONDS):
        raise GoogleOAuthError(
            "exchange_storage_failed",
            "Unable to finalize Google Sign-In. Please try again.",
            http_status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    return code


def consume_oauth_exchange_code(oauth_code):
    if not oauth_code:
        raise GoogleOAuthError(
            "missing_exchange_code",
            "Missing authentication exchange code.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )
    exchange_key = f"fisherp:oauth:google:exchange:{_sha256_hex(str(oauth_code))}"
    payload = cache.get(exchange_key)
    cache.delete(exchange_key)
    if not payload or not isinstance(payload, dict):
        raise GoogleOAuthError(
            "invalid_exchange_code",
            "Your sign-in link has expired or was already used. Please sign in again.",
            http_status=status.HTTP_400_BAD_REQUEST,
        )
    return payload
