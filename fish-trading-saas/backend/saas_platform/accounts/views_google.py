from urllib.parse import urlencode

from django.conf import settings
from django.http import HttpResponseRedirect
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from saas_platform.accounts.google_oauth import (
    OAUTH_STATE_TTL_SECONDS,
    STATE_COOKIE_NAME,
    GoogleOAuthError,
    build_google_authorize_url,
    build_google_callback_url,
    complete_account_link,
    complete_tenant_selection,
    consume_oauth_exchange_code,
    consume_oauth_state,
    create_oauth_exchange_code,
    create_oauth_state,
    exchange_google_code,
    get_google_oauth_credentials,
    resolve_google_claims,
    validate_frontend_redirect_uri,
    verify_google_access_token,
    verify_google_id_token,
)
from saas_platform.accounts.throttles import LoginThrottle


class GoogleTokenLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(required=False)
    access_token = serializers.CharField(required=False)
    code = serializers.CharField(required=False)
    code_verifier = serializers.CharField(required=False, allow_blank=True)
    redirect_uri = serializers.CharField(required=False, allow_blank=True)
    company_name = serializers.CharField(required=False, allow_blank=True)


class GoogleExchangeSerializer(serializers.Serializer):
    oauth_code = serializers.CharField()


class GoogleSelectTenantSerializer(serializers.Serializer):
    tenant_selection_token = serializers.CharField()
    company_id = serializers.IntegerField()


class GoogleLinkAccountSerializer(serializers.Serializer):
    link_token = serializers.CharField()
    password = serializers.CharField()


def _redirect_with_params(base_uri, **params):
    clean_params = {k: v for k, v in params.items() if v not in (None, "")}
    separator = "&" if "?" in base_uri else "?"
    target = f"{base_uri}{separator}{urlencode(clean_params)}" if clean_params else base_uri
    return HttpResponseRedirect(target)


def _prefers_json(request):
    accept = request.META.get("HTTP_ACCEPT", "")
    return "application/json" in accept and "text/html" not in accept


class GoogleLogin(APIView):
    """
    Canonical Google OAuth endpoint (/api/auth/google/):
    - GET: Initiates OAuth 2.0 Authorization Code + PKCE + State + Nonce redirect to Google.
    - POST: Exchanges a verified Google ID token, authorization code, or access token for FisherP auth.
    """

    permission_classes = [permissions.AllowAny]

    def get_throttles(self):
        if self.request.method == "POST":
            return [LoginThrottle()]
        return []

    @extend_schema(exclude=True)
    def get(self, request):
        raw_redirect_uri = request.GET.get("redirect_uri")
        try:
            frontend_redirect_uri = validate_frontend_redirect_uri(raw_redirect_uri)
        except GoogleOAuthError as exc:
            return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)

        client_id, client_secret = get_google_oauth_credentials()
        if not client_id or not client_secret:
            if _prefers_json(request):
                return Response(
                    {
                        "error": "Google Sign-In is not configured on this server.",
                        "code": "google_not_configured",
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            return _redirect_with_params(frontend_redirect_uri, error="google_not_configured")

        callback_url = build_google_callback_url(request, frontend_redirect_uri=frontend_redirect_uri)
        company_hint = request.GET.get("company_name", "")

        try:
            state_bundle = create_oauth_state(
                frontend_redirect_uri=frontend_redirect_uri,
                callback_url=callback_url,
                company_hint=company_hint,
            )
        except GoogleOAuthError as exc:
            if _prefers_json(request):
                return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)
            return _redirect_with_params(frontend_redirect_uri, error=exc.code)

        authorize_url = build_google_authorize_url(
            client_id=client_id,
            callback_url=callback_url,
            state=state_bundle["state"],
            nonce=state_bundle["nonce"],
            code_challenge=state_bundle["code_challenge"],
        )

        response = HttpResponseRedirect(authorize_url)
        response.set_cookie(
            STATE_COOKIE_NAME,
            state_bundle["binding_secret"],
            max_age=OAUTH_STATE_TTL_SECONDS,
            httponly=True,
            secure=not settings.DEBUG,
            samesite="Lax",
            path="/",
        )
        return response

    @extend_schema(
        request=GoogleTokenLoginSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = GoogleTokenLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        client_id, client_secret = get_google_oauth_credentials()
        if not client_id or not client_secret:
            return Response(
                {
                    "error": "Google Sign-In is not configured on this server.",
                    "code": "google_not_configured",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            if data.get("id_token"):
                claims = verify_google_id_token(data["id_token"], client_id=client_id)
            elif data.get("code"):
                callback_url = (
                    data.get("redirect_uri")
                    or build_google_callback_url(request)
                )
                token_payload = exchange_google_code(
                    code=data["code"],
                    code_verifier=data.get("code_verifier", ""),
                    callback_url=callback_url,
                    client_id=client_id,
                    client_secret=client_secret,
                )
                claims = verify_google_id_token(token_payload["id_token"], client_id=client_id)
            elif data.get("access_token"):
                claims = verify_google_access_token(data["access_token"], client_id=client_id)
            else:
                return Response(
                    {"error": "A Google id_token, authorization code, or access_token is required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            outcome = resolve_google_claims(
                claims,
                request=request,
                company_hint=data.get("company_name", ""),
            )
            return Response(outcome, status=status.HTTP_200_OK)
        except GoogleOAuthError as exc:
            return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)


class GoogleCallbackView(APIView):
    """
    OAuth 2.0 Callback (/api/auth/google/callback/):
    Validates Google's redirect response, exchanges the code with PKCE, verifies OIDC ID token,
    and redirects back to the frontend with a one-time opaque exchange code.
    """

    permission_classes = [permissions.AllowAny]

    @extend_schema(exclude=True)
    def get(self, request):
        fallback_redirect = "/auth/callback"
        state = request.GET.get("state")
        binding_cookie = request.COOKIES.get(STATE_COOKIE_NAME)
        oauth_error = request.GET.get("error")

        state_payload = None
        frontend_redirect = fallback_redirect

        try:
            state_payload = consume_oauth_state(state, binding_cookie)
            frontend_redirect = validate_frontend_redirect_uri(
                state_payload.get("frontend_redirect_uri")
            )
        except GoogleOAuthError as exc:
            code = "cancelled" if oauth_error == "access_denied" else exc.code
            resp = _redirect_with_params(frontend_redirect, error=code)
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp

        if oauth_error:
            mapped = "cancelled" if oauth_error == "access_denied" else "google_auth_denied"
            resp = _redirect_with_params(frontend_redirect, error=mapped)
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp

        auth_code = request.GET.get("code")
        if not auth_code:
            resp = _redirect_with_params(frontend_redirect, error="missing_authorization_code")
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp

        client_id, client_secret = get_google_oauth_credentials()
        if not client_id or not client_secret:
            resp = _redirect_with_params(frontend_redirect, error="google_not_configured")
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp

        try:
            token_payload = exchange_google_code(
                code=auth_code,
                code_verifier=state_payload["code_verifier"],
                callback_url=state_payload["callback_url"],
                client_id=client_id,
                client_secret=client_secret,
            )
            claims = verify_google_id_token(
                token_payload["id_token"],
                client_id=client_id,
                expected_nonce=state_payload["nonce"],
            )
            outcome = resolve_google_claims(
                claims,
                request=request,
                company_hint=state_payload.get("company_hint", ""),
            )
            exchange_code = create_oauth_exchange_code(outcome)
            resp = _redirect_with_params(frontend_redirect, oauth_code=exchange_code)
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp
        except GoogleOAuthError as exc:
            resp = _redirect_with_params(frontend_redirect, error=exc.code)
            resp.delete_cookie(STATE_COOKIE_NAME, path="/")
            return resp


class GoogleExchangeView(APIView):
    """Exchange a single-use opaque OAuth exchange code for tokens or challenge state."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]

    @extend_schema(request=GoogleExchangeSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = GoogleExchangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = consume_oauth_exchange_code(serializer.validated_data["oauth_code"])
            return Response(payload, status=status.HTTP_200_OK)
        except GoogleOAuthError as exc:
            return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)


class GoogleSelectTenantView(APIView):
    """Select an authorized tenant workspace after multi-tenant Google sign-in."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]

    @extend_schema(request=GoogleSelectTenantSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = GoogleSelectTenantSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = complete_tenant_selection(
                selection_token=serializer.validated_data["tenant_selection_token"],
                company_id=serializer.validated_data["company_id"],
                request=request,
            )
            return Response(payload, status=status.HTTP_200_OK)
        except GoogleOAuthError as exc:
            return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)


class GoogleLinkAccountView(APIView):
    """
    Securely link a verified Google identity to an existing FisherP account
    only after verifying the existing account's password.
    """

    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]

    @extend_schema(request=GoogleLinkAccountSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = GoogleLinkAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = complete_account_link(
                link_token=serializer.validated_data["link_token"],
                password=serializer.validated_data["password"],
                request=request,
            )
            return Response(payload, status=status.HTTP_200_OK)
        except GoogleOAuthError as exc:
            return Response({"error": exc.message, "code": exc.code}, status=exc.http_status)
