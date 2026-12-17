from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.http import JsonResponse
from rest_framework import status


class CustomSocialAccountAdapter(DefaultSocialAccountAdapter):
    """
    Custom social account adapter for django-allauth enforcing FisherP's
    verification, account-status, and 2FA security boundaries.
    """

    def is_auto_signup_allowed(self, request, sociallogin):
        # Never automatically create unlinked tenant accounts from social emails.
        return False

    def pre_social_login(self, request, sociallogin):
        email_verified = bool(
            (getattr(sociallogin, "account", None) and sociallogin.account.extra_data.get("email_verified"))
            or any(getattr(e, "verified", False) for e in getattr(sociallogin, "email_addresses", []))
        )
        if not email_verified:
            raise ImmediateHttpResponse(
                JsonResponse(
                    {
                        "error": "Your Google email address must be verified.",
                        "code": "email_not_verified",
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            )

        user = sociallogin.user
        if not user.pk:
            # Block unsafe email-based auto-linking or unauthorized tenant creation.
            raise ImmediateHttpResponse(
                JsonResponse(
                    {
                        "error": "No linked FisherP workspace found for this Google account.",
                        "code": "social_account_not_linked",
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            )

        if not user.is_active or getattr(user, "is_suspended", False):
            raise ImmediateHttpResponse(
                JsonResponse(
                    {
                        "error": "This user account is inactive or suspended.",
                        "code": "account_inactive",
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            )

        if user.two_factor_enabled:
            from .two_factor_auth import create_two_factor_challenge

            raise ImmediateHttpResponse(
                JsonResponse(create_two_factor_challenge(user), status=200)
            )
