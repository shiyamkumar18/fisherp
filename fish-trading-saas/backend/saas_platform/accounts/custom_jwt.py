from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication


class CustomJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication that sets impersonation flags on the user object
    after it is loaded from the database by SimpleJWT.
    """
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is not None:
            user, token = result
            if user.two_factor_enabled and token.get("mfa_verified") is not True:
                raise AuthenticationFailed("Second-factor verification is required.")

            from saas_platform.accounts.permissions import (
                get_active_impersonation,
            )
            impersonation = get_active_impersonation(request, user=user)
            has_impersonation_header = bool(
                request.META.get("HTTP_X_IMPERSONATE_TENANT")
                or request.META.get("HTTP_X_IMPERSONATION_ID")
            )
            if has_impersonation_header and impersonation is None:
                raise PermissionDenied("The impersonation session is invalid or expired.")
            if impersonation is not None:
                user._impersonating = True
                user.company = impersonation.tenant
        return result
