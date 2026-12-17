# Deferred imports to avoid circular import
def is_impersonating(user_or_request):
    if hasattr(user_or_request, 'user'):
        from saas_platform.accounts.permissions import is_impersonating
        return is_impersonating(user_or_request)
    return bool(getattr(user_or_request, '_impersonating', False))


def get_impersonated_tenant(user_or_request):
    if hasattr(user_or_request, 'user'):
        from saas_platform.accounts.permissions import get_impersonated_tenant
        return get_impersonated_tenant(user_or_request)
    if getattr(user_or_request, '_impersonating', False):
        return getattr(user_or_request, 'company', None)
    return None


from business.trading.helpers import _user_company  # noqa: E402


from django.db import models  # noqa: E402


class CompanyManager(models.Manager):
    """Scoped manager for tenant/company and branch isolation."""

    def for_user(self, user):
        if not user or not getattr(user, 'is_authenticated', False):
            return self.get_queryset().none()
        if (
            (user.is_superuser or getattr(user, 'is_platform_user', False))
            and not getattr(user, '_impersonating', False)
        ):
            return self.get_queryset().none()
        company = _user_company(user)
        if company is None:
            return self.get_queryset().none()

        qs = self.get_queryset().filter(company=company)
        has_branch_field = any(f.name == 'branch' for f in self.model._meta.get_fields())
        if has_branch_field:
            from saas_platform.permissions.registry import get_user_branch_ids, is_user_branch_scoped
            if is_user_branch_scoped(user):
                branch_ids = get_user_branch_ids(user)
                if branch_ids:
                    qs = qs.filter(models.Q(branch_id__in=branch_ids) | models.Q(branch__isnull=True))
                else:
                    qs = qs.filter(branch__isnull=True)
        return qs

class BaseService:
    """Base class for services with tenant scoping."""

    def __init__(self, user):
        self.user = user
        self.company = self._get_company()

    def _get_company(self):
        if is_impersonating(self.user):
            return get_impersonated_tenant(self.user)
        return _user_company(self.user)

    def get_scoped_queryset(self, model):
        """Get queryset scoped to user/company."""
        # Assume models have .objects.for_user(user)
        return model.objects.for_user(self.user)

    def get_create_scope(self):
        """Get scope for create ops."""
        company = self.company
        is_impersonating_user = is_impersonating(self.user)
        return {
            'company': company,
            'tenant': company.admin if is_impersonating_user and company else self.user,
            'created_by': self.user,
            'updated_by': self.user,
        }
