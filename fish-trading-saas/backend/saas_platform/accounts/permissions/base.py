from rest_framework import permissions
from django.utils import timezone


def check_module_permission(user, module, action, request=None):
    """
    Unified three-layer role & module permission checker.

    Check order:
      1. Unauthenticated / inactive / suspended -> deny
      2. Platform user -> allow ONLY during verified server-side impersonation
      3. Centralized Registry Layer A (Role) + Layer B (Permission Groups,
         OrganizationRole template, DB RolePermission, granular_permissions)
    """
    if not user or not getattr(user, 'is_authenticated', False):
        return False
    if not getattr(user, 'is_active', True) or getattr(user, 'is_suspended', False):
        return False

    # Platform users NEVER bypass tenant module checks unless inside an active impersonation session.
    if getattr(user, 'is_platform_user', False) or getattr(user, 'is_superuser', False):
        if getattr(user, '_impersonating', False):
            return True
        if request is not None:
            from .platform import is_impersonating
            return bool(is_impersonating(request, user=user))
        return False

    from saas_platform.permissions.registry import (
        get_tenant_module_matrix,
        normalize_action,
        normalize_module,
    )

    mod = normalize_module(module)
    act = normalize_action(action)

    if mod == 'platform_administration':
        return False

    # Check DB-driven legacy TenantRole if explicitly attached on user
    tenant_role = getattr(user, 'tenant_role', None)
    if tenant_role is not None:
        from saas_platform.permissions.models import RolePermission
        role_obj = getattr(tenant_role, 'role', tenant_role)
        # Try both canonical module and raw module for compatibility
        if RolePermission.objects.filter(
            role=role_obj,
            permission__module__in={mod, module},
            permission__action__in={act, action},
            allowed=True,
        ).exists():
            return True

    matrix = get_tenant_module_matrix(user)
    return bool(matrix.get(mod, {}).get(act, False))


def check_role_permission(user, required_role):
    """
    Check if user has the required role or higher.
    """
    if not user or not user.is_authenticated:
        return False
    from saas_platform.accounts.models import ROLE_HIERARCHY
    user_role_level = user.role_level
    required_level = ROLE_HIERARCHY.get(required_role, 0)
    return user_role_level >= required_level


def check_feature_access(user, feature_name):
    """
    Check if user can access a specific feature based on their subscription.
    """
    from saas_platform.subscriptions.models import Subscription
    if user.is_platform_user:
        return (True, "Platform operator")
    subscription_qs = Subscription.objects.filter(status='active')
    if user.company_id:
        subscription_qs = subscription_qs.filter(company=user.company)
    else:
        subscription_qs = subscription_qs.none()
    subscription = subscription_qs.order_by('-created_at').first()
    if not subscription:
        return (False, "No active subscription")
    if subscription.expiry_date and subscription.expiry_date < timezone.now():
        return (False, "Subscription expired")
    if subscription.can_access_feature(feature_name):
        return (True, f"Feature enabled in {subscription.tier.name} tier")
    return (False, f"Feature '{feature_name}' not available in {subscription.tier.name} tier")


def get_role_display_name(role):
    """Get human-readable role name."""
    from saas_platform.permissions.registry import (
        LEGACY_PLATFORM_ROLE_MAP,
        LEGACY_TENANT_ROLE_MAP,
        STANDARD_PLATFORM_ROLES,
        STANDARD_TENANT_ROLES,
    )

    if role in STANDARD_PLATFORM_ROLES:
        return STANDARD_PLATFORM_ROLES[role]["label"]
    if role in STANDARD_TENANT_ROLES:
        return STANDARD_TENANT_ROLES[role]["label"]
    if role in LEGACY_PLATFORM_ROLE_MAP:
        return STANDARD_PLATFORM_ROLES[LEGACY_PLATFORM_ROLE_MAP[role][0]]["label"]
    if role in LEGACY_TENANT_ROLE_MAP:
        return STANDARD_TENANT_ROLES[LEGACY_TENANT_ROLE_MAP[role][0]]["label"]
    return "Unknown"


def get_role_description(role):
    """Get detailed role description."""
    from saas_platform.permissions.registry import (
        LEGACY_PLATFORM_ROLE_MAP,
        LEGACY_TENANT_ROLE_MAP,
        STANDARD_PLATFORM_ROLES,
        STANDARD_TENANT_ROLES,
    )

    if role in STANDARD_PLATFORM_ROLES:
        return STANDARD_PLATFORM_ROLES[role]["description"]
    if role in STANDARD_TENANT_ROLES:
        return STANDARD_TENANT_ROLES[role]["description"]
    if role in LEGACY_PLATFORM_ROLE_MAP:
        return STANDARD_PLATFORM_ROLES[LEGACY_PLATFORM_ROLE_MAP[role][0]]["description"]
    if role in LEGACY_TENANT_ROLE_MAP:
        return STANDARD_TENANT_ROLES[LEGACY_TENANT_ROLE_MAP[role][0]]["description"]
    return ""
