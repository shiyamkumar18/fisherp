from django.contrib.auth import logout
from django.contrib.auth.models import AnonymousUser
from django.utils.deprecation import MiddlewareMixin
from .permissions import get_active_impersonation


class TwoFactorSessionMiddleware(MiddlewareMixin):
    def process_request(self, request):
        user = getattr(request, "user", None)
        if (
            user
            and user.is_authenticated
            and user.two_factor_enabled
            and str(request.session.get("mfa_verified_user_id")) != str(user.pk)
        ):
            logout(request)
            request.user = AnonymousUser()
        return None


class ImpersonationMiddleware(MiddlewareMixin):
    def process_request(self, request):
        request.is_impersonating = False
        request.get_impersonated_tenant = None
        if getattr(request, "user", None) and request.user.is_authenticated:
            log = get_active_impersonation(request, user=request.user)
            if log is None:
                return None
            request.is_impersonating = True
            request.get_impersonated_tenant = log.tenant
            request.user._impersonating = True
            request.user.company = log.tenant
        return None

    def process_response(self, request, response):
        if hasattr(request, 'is_impersonating') and request.is_impersonating:
            pass
        return response
