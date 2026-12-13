from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone
from django.core.exceptions import ObjectDoesNotExist


class IsPlatformSuperAdmin(permissions.BasePermission):
    """
    Platform Super Admin - Highest privilege role for emergency access.
    """
    message = "Platform Super Admin access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_platform_super_admin


class IsPlatformOperator(permissions.BasePermission):
    """
    Platform Operator - Manages SaaS but cannot see business data directly.
    """
    message = "Platform Operator access required for SaaS management."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_platform_operator or request.user.is_platform_super_admin


class IsPlatformSupport(permissions.BasePermission):
    """
    Platform Support - cross-tenant troubleshooting with limited permissions.
    """
    message = "Platform Support access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_platform_support or request.user.is_platform_super_admin


class IsPlatformOperatorOrReadOnlySupport(permissions.BasePermission):
    """
    Allows Platform Operators full access, but Platform Support read-only access.
    """
    message = "Platform Operator access required, or Platform Support for viewing only."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_super_admin or request.user.is_platform_operator:
            return True
        if request.user.is_platform_support:
            return request.method in permissions.SAFE_METHODS
        return False


class CanUseImpersonation(permissions.BasePermission):
    """
    Permission to use impersonation feature.
    Allows platform operators and platform support to impersonate tenants.
    """
    message = "Only platform operators and support staff can impersonate tenants."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return (request.user.is_platform_operator or 
                request.user.is_platform_support or 
                request.user.is_platform_super_admin)


# =====================
# Impersonation Helpers
# =====================

def has_impersonation_context(request):
    """Return whether the request contains any impersonation indicator."""
    if request.META.get("HTTP_X_IMPERSONATE_TENANT"):
        return True
    if request.META.get("HTTP_X_IMPERSONATION_ID"):
        return True
    session = getattr(request, "session", None)
    return bool(
        session
        and any(
            session.get(key) is not None
            for key in ("impersonation_log_id", "impersonation_id", "impersonating_tenant_id")
        )
    )


def _can_impersonate(user):
    return bool(
        user
        and user.is_authenticated
        and (
            getattr(user, "is_superuser", False)
            or getattr(user, "is_platform_super_admin", False)
            or getattr(user, "is_platform_operator", False)
            or getattr(user, "is_platform_support", False)
            or getattr(user, "is_platform_maintainer", False)
        )
    )


def get_active_impersonation(request, user=None):
    """Resolve an active, session-bound impersonation log for an authorized platform user."""
    if user is None:
        if not hasattr(request, 'user') or request.user is None or not request.user.is_authenticated:
            return None
        user = request.user

    if not _can_impersonate(user):
        return None

    session = getattr(request, "session", None)
    session_log_id = session.get("impersonation_log_id") if session else None
    header_log_id = request.META.get("HTTP_X_IMPERSONATION_ID")
    if request.META.get("HTTP_X_IMPERSONATE_TENANT"):
        return None
    if header_log_id and str(header_log_id) != str(session_log_id):
        return None

    log_id = header_log_id or session_log_id
    session_key = getattr(session, "session_key", None) if session else None
    if not log_id or not session_key:
        return None

    try:
        log_id = int(log_id)
    except (TypeError, ValueError):
        return None

    cache_key = (user.pk, log_id, session_key)
    cached = getattr(request, "_impersonation_log_cache", {})
    if cache_key not in cached:
        from saas_platform.accounts.models_audit import ImpersonationLog

        cached[cache_key] = ImpersonationLog.objects.filter(
            pk=log_id,
            platform_user=user,
            is_active=True,
            session_id=session_key,
        ).select_related("tenant", "impersonated_user").first()
        request._impersonation_log_cache = cached
    return cached[cache_key]


def is_impersonating(request, user=None):
    """Check whether the request has a valid server-side impersonation session."""
    return get_active_impersonation(request, user=user) is not None


def get_impersonated_tenant(request, user=None):
    """Get the tenant being impersonated in current request."""
    log = get_active_impersonation(request, user=user)
    return log.tenant if log else None


def start_impersonation(request, tenant, reason, impersonated_user=None):
    """
    Start impersonation session for platform operator.
    """
    from saas_platform.accounts.models_audit import ImpersonationLog, get_client_ip

    if not _can_impersonate(request.user):
        raise PermissionDenied("Only authorized platform staff can impersonate tenants.")
    if not reason or len(reason.strip()) < 10:
        raise ValueError("An impersonation reason of at least 10 characters is required.")
    if ImpersonationLog.objects.filter(platform_user=request.user, is_active=True).exists():
        raise ValueError("End the active impersonation session before starting another.")

    if not request.session.session_key:
        request.session.create()

    impersonated_user = impersonated_user or getattr(tenant, 'admin', None)
    if impersonated_user and impersonated_user.company_id != tenant.id:
        raise ValueError("The impersonated user must belong to the selected tenant.")
    with transaction.atomic():
        impersonation_log = ImpersonationLog.objects.log_impersonation_start(
            platform_user=request.user,
            tenant=tenant,
            impersonated_user=impersonated_user,
            reason=reason.strip(),
            ip_address=get_client_ip(request),
            user_agent=request.META.get('HTTP_USER_AGENT', '')[:500],
            session_id=request.session.session_key,
            session_key=request.session.session_key,
        )
    request.session['impersonating_tenant_id'] = tenant.id
    request.session['impersonation_log_id'] = impersonation_log.id
    request.session['impersonating_user_id'] = impersonated_user.id if impersonated_user else None
    request.session['impersonation_start_time'] = timezone.now().isoformat()
    request.session.modified = True
    return impersonation_log


def end_impersonation(request):
    """
    End impersonation session for platform operator.
    """
    from saas_platform.accounts.models_audit import ImpersonationLog, AuditLog, get_client_ip
    log_id = request.session.get("impersonation_log_id")
    log = None
    if log_id and request.session.session_key:
        log = ImpersonationLog.objects.filter(
            pk=log_id,
            platform_user=request.user,
            session_id=request.session.session_key,
            is_active=True,
        ).first()

    request.session.pop('impersonating_tenant_id', None)
    request.session.pop('impersonation_log_id', None)
    request.session.pop('impersonation_id', None)
    request.session.pop('impersonating_user_id', None)
    request.session.pop('impersonation_start_time', None)
    if log:
        with transaction.atomic():
            log.end_impersonation()
            AuditLog.log_impersonation_end(
                platform_user=request.user,
                tenant=log.tenant,
                ip_address=get_client_ip(request),
                session_key=request.session.session_key or "",
            )
    request.session.modified = True
    return True
