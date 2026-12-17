from django.contrib.auth import get_user_model
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings


class CustomJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication that preloads the user's company and sets
    impersonation flags on the user object after SimpleJWT loads the user.
    """

    def get_user(self, validated_token):
        try:
            user_id = validated_token[api_settings.USER_ID_CLAIM]
        except KeyError as exc:
            raise InvalidToken(_("Token contained no recognizable user identification")) from exc

        User = get_user_model()
        try:
            user = User.objects.select_related("company").get(
                **{api_settings.USER_ID_FIELD: user_id}
            )
        except User.DoesNotExist as exc:
            raise AuthenticationFailed(_("User not found"), code="user_not_found") from exc

        if not user.is_active:
            raise AuthenticationFailed(_("User is inactive"), code="user_inactive")

        if getattr(user, "is_suspended", False):
            raise AuthenticationFailed(_("User account is suspended"), code="user_suspended")

        token_version = validated_token.get("tv")
        effective_tv = int(token_version) if token_version is not None else 1
        if effective_tv != int(getattr(user, "token_version", 1) or 1):
            raise AuthenticationFailed(_("Session revoked due to role or security update"), code="token_revoked")

        return user

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is not None:
            user, token = result
            if user.two_factor_enabled and token.get("mfa_verified") is not True:
                raise AuthenticationFailed("Second-factor verification is required.")

            has_impersonation_header = bool(
                request.META.get("HTTP_X_IMPERSONATE_TENANT")
                or request.META.get("HTTP_X_IMPERSONATION_ID")
            )
            has_session_cookie = bool(getattr(request, "COOKIES", None) and "sessionid" in request.COOKIES)
            if has_impersonation_header or (getattr(user, "is_platform_user", False) and has_session_cookie):
                from saas_platform.accounts.permissions import get_active_impersonation

                impersonation = get_active_impersonation(request, user=user)
                if has_impersonation_header and impersonation is None:
                    raise PermissionDenied("The impersonation session is invalid or expired.")
                if impersonation is not None:
                    user._impersonating = True
                    user.company = impersonation.tenant
        return result
