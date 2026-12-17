from django.utils.deprecation import MiddlewareMixin
from django.http import JsonResponse

from saas_platform.permissions.registry import normalize_action, normalize_module


class PermissionCheckMiddleware(MiddlewareMixin):
    """Enforce DB TenantRole overrides when explicitly attached to a user."""

    def process_view(self, request, view_func, view_args, view_kwargs):
        if not request.user.is_authenticated:
            return None
        if getattr(request.user, "is_superuser", False) or getattr(request.user, "is_platform_user", False):
            return None
        tenant_role = getattr(request.user, "tenant_role", None)
        if not tenant_role:
            return None

        path = request.path.lower()
        module = None
        if path.startswith("/api/"):
            parts = [p for p in path[len("/api/"):].split("/") if p]
            if parts:
                module = normalize_module(parts[0])
        if not module or module in ("auth", "login", "register", "permissions", "companies"):
            return None

        if request.method == "GET":
            action = "view"
        elif request.method == "POST":
            action = "create"
        elif request.method in ("PUT", "PATCH"):
            action = "edit"
        elif request.method == "DELETE":
            action = "delete"
        else:
            action = "view"
        action = normalize_action(action)

        allowed = tenant_role.role.role_permissions.filter(
            permission__module=module,
            permission__action=action,
            allowed=True,
        ).exists()
        if not allowed:
            return JsonResponse({"detail": "Permission denied"}, status=403)
        return None
