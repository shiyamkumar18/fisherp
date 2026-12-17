from rest_framework import permissions
from .base import check_module_permission
from .platform import is_impersonating


class IsTenantAdmin(permissions.BasePermission):
    """
    Tenant Admin - Full business control within own tenant.
    """
    message = "Tenant Admin access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_user and is_impersonating(request):
            return True
        return request.user.is_tenant_admin


class IsAccountant(permissions.BasePermission):
    """
    Accountant - Financial authority within tenant.
    """
    message = "Accountant access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_user and is_impersonating(request):
            return True
        return request.user.is_accountant or request.user.is_tenant_admin


class IsSalesStaff(permissions.BasePermission):
    """
    Sales Staff - Sales operations focus.
    """
    message = "Sales Staff access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_user and is_impersonating(request):
            return True
        return request.user.is_sales_staff or request.user.is_tenant_admin or request.user.is_accountant


class IsStoreAccounts(permissions.BasePermission):
    """
    Store/Accounts - Purchase & Inventory focus.
    """
    message = "Store/Accounts access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_user and is_impersonating(request):
            return True
        return request.user.is_store_accounts or request.user.is_tenant_admin or request.user.is_accountant


class IsTenantUser(permissions.BasePermission):
    """Any authenticated tenant user (excludes platform operator from business data)."""
    message = "Tenant user access required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_platform_user and is_impersonating(request):
            return True
        return request.user.is_tenant_user


class TenantObjectPermission(permissions.BasePermission):
    """
    Object-level permission that ensures the record belongs to the user's company
    AND falls within their authorized branch boundary (Layer C Scope).
    """
    def has_object_permission(self, request, view, obj):
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return False

        if getattr(user, "is_platform_user", False) or getattr(user, "is_superuser", False):
            return bool(is_impersonating(request, user=user))

        obj_company_id = getattr(obj, "company_id", None)
        if obj_company_id is not None and obj_company_id != getattr(user, "company_id", None):
            return False

        obj_branch_id = getattr(obj, "branch_id", None)
        if obj_branch_id is not None:
            from saas_platform.permissions.registry import get_user_branch_ids, is_user_branch_scoped
            if is_user_branch_scoped(user):
                return obj_branch_id in get_user_branch_ids(user)

        return True


class CanManageUsers(permissions.BasePermission):
    """
    Permission to manage tenant users.
    """
    message = "User management restricted to Tenant Admin."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_tenant_admin


class CanDeleteRecord(permissions.BasePermission):
    """
    Permission to delete records.
    Only Tenant Admin can hard delete records.
    """
    message = "Delete access restricted to Tenant Admin."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_tenant_admin
