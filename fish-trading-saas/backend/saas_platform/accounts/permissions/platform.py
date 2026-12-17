from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone

from saas_platform.permissions.registry import (
    ALL_PLATFORM_CAPABILITIES,
    CAP_AUDIT_READ,
    CAP_BILLING_READ,
    CAP_BILLING_WRITE,
    CAP_COMMAND_OVERVIEW,
    CAP_CUSTOMER_SUCCESS_READ,
    CAP_CUSTOMER_SUCCESS_WRITE,
    CAP_DEVOPS_OPS,
    CAP_DEVOPS_READ,
    CAP_FINANCE_READ,
    CAP_GROWTH_READ,
    CAP_IMPERSONATE,
    CAP_NOTIFICATIONS_READ,
    CAP_NOTIFICATIONS_SEND,
    CAP_ONBOARDING_READ,
    CAP_ONBOARDING_WRITE,
    CAP_SECURITY_ADMIN,
    CAP_SECURITY_AUDIT_READ,
    CAP_STAFF_MANAGE,
    CAP_SUPPORT_MANAGE,
    CAP_SUPPORT_READ,
    CAP_SUPPORT_WRITE,
    CAP_TENANT_READ,
    CAP_TENANT_WRITE,
    PLATFORM_PERMISSION_GROUPS,
    STANDARD_PLATFORM_ROLES,
    get_platform_capabilities,
    resolve_platform_role_and_groups,
)

# Canonical + legacy compatibility role -> capability lookup
PLATFORM_ROLE_CAPABILITIES = {
    "platform_superadmin": ALL_PLATFORM_CAPABILITIES,
    "platform_operator": ALL_PLATFORM_CAPABILITIES,
    "platform_operations": STANDARD_PLATFORM_ROLES["platform_operations"]["base_capabilities"],
    "platform_support": STANDARD_PLATFORM_ROLES["platform_support"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["support_l2_legacy"]["capabilities"],
    "platform_devops": STANDARD_PLATFORM_ROLES["platform_devops"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["devops_ops"]["capabilities"],
    "platform_finance": STANDARD_PLATFORM_ROLES["platform_finance"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["finance_reporting"]["capabilities"],
    "platform_billing": STANDARD_PLATFORM_ROLES["platform_finance"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["billing"]["capabilities"],
    "platform_support_manager": STANDARD_PLATFORM_ROLES["platform_operations"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["support_management"]["capabilities"],
    "platform_customer_success": STANDARD_PLATFORM_ROLES["platform_operations"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["customer_success"]["capabilities"],
    "platform_sales_manager": STANDARD_PLATFORM_ROLES["platform_operations"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["sales"]["capabilities"],
    "platform_onboarding": STANDARD_PLATFORM_ROLES["platform_operations"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["onboarding"]["capabilities"],
    "platform_support_l2": STANDARD_PLATFORM_ROLES["platform_support"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["support_l2"]["capabilities"],
    "platform_support_l1": STANDARD_PLATFORM_ROLES["platform_support"]["base_capabilities"] | PLATFORM_PERMISSION_GROUPS["support_l1"]["capabilities"],
}


def resolve_platform_role(user):
    role, _groups = resolve_platform_role_and_groups(user)
    return role


def get_user_platform_capabilities(user):
    return get_platform_capabilities(user)


def has_platform_capability(user, capability):
    if not capability:
        return False
    caps = get_user_platform_capabilities(user)
    if isinstance(capability, (tuple, list, set, frozenset)):
        return any(cap in caps for cap in capability)
    return capability in caps


def has_any_platform_role(user):
    return resolve_platform_role(user) is not None


class BasePlatformCapabilityPermission(permissions.BasePermission):
    read_capability = None
    write_capability = None
    message = "You do not have permission to perform this platform action."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in permissions.SAFE_METHODS:
            return has_platform_capability(request.user, self.read_capability)
        cap = self.write_capability if self.write_capability is not None else self.read_capability
        if not cap:
            return False
        return has_platform_capability(request.user, cap)


def platform_capability_permission(read_cap, write_cap=None, message=None):
    attrs = {
        "read_capability": read_cap,
        "write_capability": write_cap,
    }
    if message:
        attrs["message"] = message
    return type("DynamicPlatformCapabilityPermission", (BasePlatformCapabilityPermission,), attrs)


class IsPlatformSuperAdmin(permissions.BasePermission):
    """Platform Superadmin - Highest platform authority."""
    message = "Platform Superadmin access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, "is_suspended", False) or not getattr(request.user, "is_active", False):
            return False
        return resolve_platform_role(request.user) == "platform_superadmin" or bool(request.user.is_superuser)


class IsPlatformOperator(permissions.BasePermission):
    """Compatibility alias for Platform Superadmin."""
    message = "Platform Superadmin access required for SaaS management."

    def has_permission(self, request, view):
        return resolve_platform_role(request.user) == "platform_superadmin"


class IsPlatformSupport(permissions.BasePermission):
    """Platform Support roles with CAP_SUPPORT_READ."""
    message = "Platform Support access required."

    def has_permission(self, request, view):
        return has_platform_capability(request.user, CAP_SUPPORT_READ)


class IsPlatformOperatorOrReadOnlySupport(permissions.BasePermission):
    """Allows Platform Superadmin full access, and Support roles with audit/billing read safe-method visibility."""
    message = "Platform Superadmin access required, or authorized Support read access."

    def has_permission(self, request, view):
        role = resolve_platform_role(request.user)
        if not role:
            return False
        if role == "platform_superadmin":
            return True
        if role == "platform_support" and has_platform_capability(request.user, CAP_AUDIT_READ):
            return request.method in permissions.SAFE_METHODS
        return False


class IsActivePlatformStaff(permissions.BasePermission):
    """Allows any active, unsuspended platform staff role (all 11 platform roles)."""
    message = "Platform staff access required."

    def has_permission(self, request, view):
        return has_any_platform_role(request.user)


class CanUseImpersonation(permissions.BasePermission):
    """
    Permission to use impersonation feature.
    Restricted to explicit roles with CAP_IMPERSONATE.
    """
    message = "Your platform role is not authorized to impersonate tenants."

    def has_permission(self, request, view):
        return has_platform_capability(request.user, CAP_IMPERSONATE)


CanAccessCommandOverview = platform_capability_permission(CAP_COMMAND_OVERVIEW)
CanReadOrManageTenants = platform_capability_permission(CAP_TENANT_READ, CAP_TENANT_WRITE)
CanReadOrManageBilling = platform_capability_permission(CAP_BILLING_READ, CAP_BILLING_WRITE)
CanViewBillingOrFinance = platform_capability_permission(
    (CAP_BILLING_READ, CAP_FINANCE_READ),
    CAP_BILLING_WRITE,
)
CanViewFinanceAnalytics = platform_capability_permission(CAP_FINANCE_READ, CAP_SECURITY_ADMIN)
CanViewOrOperateDevOps = platform_capability_permission(CAP_DEVOPS_READ, CAP_DEVOPS_OPS)
CanAccessGrowthAnalytics = platform_capability_permission(CAP_GROWTH_READ, CAP_SECURITY_ADMIN)
CanAccessOnboardingOrCS = platform_capability_permission(
    (CAP_ONBOARDING_READ, CAP_CUSTOMER_SUCCESS_READ, CAP_GROWTH_READ),
    (CAP_ONBOARDING_WRITE, CAP_CUSTOMER_SUCCESS_WRITE),
)
CanManageSupportTeam = platform_capability_permission(CAP_SUPPORT_MANAGE, CAP_STAFF_MANAGE)
CanWorkSupportTickets = platform_capability_permission(CAP_SUPPORT_READ, CAP_SUPPORT_WRITE)
CanAccessNotificationsCenter = platform_capability_permission(CAP_NOTIFICATIONS_READ, CAP_NOTIFICATIONS_SEND)
CanViewAuditLogs = platform_capability_permission((CAP_AUDIT_READ, CAP_SECURITY_AUDIT_READ), CAP_SECURITY_ADMIN)
CanAccessSecurityOperations = platform_capability_permission(CAP_SECURITY_AUDIT_READ, CAP_SECURITY_ADMIN)
CanAccessChurnInsights = platform_capability_permission(
    (CAP_CUSTOMER_SUCCESS_READ, CAP_FINANCE_READ, CAP_BILLING_READ, CAP_GROWTH_READ),
    CAP_SECURITY_ADMIN,
)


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
    return has_platform_capability(user, CAP_IMPERSONATE)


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
