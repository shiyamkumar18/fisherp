from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from allauth.core.exceptions import ImmediateHttpResponse
from django.http import JsonResponse

class CustomSocialAccountAdapter(DefaultSocialAccountAdapter):
    """
    Custom social account adapter for django-allauth to handle social logins
    in a multi-tenant environment if needed.
    """
    def pre_social_login(self, request, sociallogin):
        user = sociallogin.user
        if user.pk and user.is_active and user.two_factor_enabled:
            from .two_factor_auth import create_two_factor_challenge

            raise ImmediateHttpResponse(
                JsonResponse(create_two_factor_challenge(user), status=200)
            )
