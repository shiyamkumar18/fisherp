"""
Permissions API Views
=====================
Provides endpoints consumed by the frontend to:
  1. List all roles with their default permission matrix       -> GET /api/permissions/roles/
  2. Get one role's permission matrix by key/name              -> GET /api/permissions/roles/<name>/
  3. Check a single user + module + action                     -> GET /api/permissions/check/?module=&action=
  4. Centralized role & permission registry + user counts      -> GET /api/permissions/registry/
"""
from django.contrib.auth import get_user_model
from django.db.models import Count, Prefetch
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Permission, Role, RolePermission
from .registry import (
    CANONICAL_ACTIONS,
    LEGACY_TENANT_ROLE_MAP,
    STANDARD_TENANT_ROLES,
    TENANT_MODULE_KEYS,
    get_role_catalog_payload,
    get_user_branch_ids,
    is_user_branch_scoped,
    resolve_platform_role_and_groups,
    resolve_tenant_role_and_groups,
)

User = get_user_model()


class RoleListView(APIView):
    """
    GET /api/permissions/roles/
    Returns canonical standard tenant roles + DB roles with permission matrices.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        roles = Role.objects.prefetch_related(
            Prefetch(
                'role_permissions',
                queryset=RolePermission.objects.select_related('permission').filter(allowed=True),
            )
        ).order_by('id')

        all_modules = list(Permission.objects.values_list('module', flat=True).distinct().order_by('module'))
        all_actions = list(Permission.objects.values_list('action', flat=True).distinct().order_by('action'))

        data = []
        seen_names = set()
        for key, spec in STANDARD_TENANT_ROLES.items():
            seen_names.add(spec["label"].lower())
            seen_names.add(key.lower())
            data.append({
                'id': key,
                'key': key,
                'name': spec['label'],
                'description': spec['description'],
                'default_scope': spec['default_scope'],
                'is_standard': True,
                'is_system_admin': False,
                'permissions': spec['matrix'],
            })

        for role in roles:
            if role.name.lower() in seen_names:
                continue
            perm_matrix = {
                module: {action: False for action in all_actions}
                for module in all_modules
            }
            for rp in role.role_permissions.all():
                mod = rp.permission.module
                act = rp.permission.action
                if mod in perm_matrix and act in perm_matrix[mod]:
                    perm_matrix[mod][act] = True

            data.append({
                'id': role.id,
                'key': role.name.lower().replace(' ', '_'),
                'name': role.name,
                'description': role.description,
                'is_standard': False,
                'is_system_admin': role.is_system_admin,
                'permissions': perm_matrix,
            })

        return Response(data)


class RoleDetailView(APIView):
    """
    GET /api/permissions/roles/<role_name>/
    Supports canonical role keys (e.g. 'operations_manager'), legacy keys, or DB role names.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, role_name):
        key = (role_name or '').strip()
        lowered = key.lower().replace(' ', '_')
        if lowered in STANDARD_TENANT_ROLES:
            spec = STANDARD_TENANT_ROLES[lowered]
            return Response({
                'id': lowered,
                'key': lowered,
                'name': spec['label'],
                'description': spec['description'],
                'default_scope': spec['default_scope'],
                'is_system_admin': False,
                'permissions': spec['matrix'],
            })
        if lowered in LEGACY_TENANT_ROLE_MAP:
            canon_key, groups = LEGACY_TENANT_ROLE_MAP[lowered]
            spec = STANDARD_TENANT_ROLES[canon_key]
            from .registry import TENANT_PERMISSION_GROUPS
            merged = {m: dict(acts) for m, acts in spec['matrix'].items()}
            for g in groups:
                g_mat = TENANT_PERMISSION_GROUPS.get(g, {}).get('matrix', {})
                for m, acts in g_mat.items():
                    for a, val in acts.items():
                        if val and m in merged and a in merged[m]:
                            merged[m][a] = True
            return Response({
                'id': canon_key,
                'key': canon_key,
                'name': spec['label'],
                'description': spec['description'],
                'default_scope': spec['default_scope'],
                'permission_groups': list(groups),
                'is_system_admin': False,
                'permissions': merged,
            })

        try:
            role = Role.objects.prefetch_related(
                Prefetch(
                    'role_permissions',
                    queryset=RolePermission.objects.select_related('permission').filter(allowed=True),
                )
            ).get(name__iexact=key)
        except Role.DoesNotExist:
            return Response(
                {'detail': f"Role '{role_name}' not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        all_modules = list(Permission.objects.values_list('module', flat=True).distinct().order_by('module'))
        all_actions = list(Permission.objects.values_list('action', flat=True).distinct().order_by('action'))

        perm_matrix = {
            module: {action: False for action in all_actions}
            for module in all_modules
        }
        for rp in role.role_permissions.all():
            mod = rp.permission.module
            act = rp.permission.action
            if mod in perm_matrix and act in perm_matrix[mod]:
                perm_matrix[mod][act] = True

        return Response({
            'id': role.id,
            'name': role.name,
            'description': role.description,
            'is_system_admin': role.is_system_admin,
            'permissions': perm_matrix,
        })


class PermissionRegistryView(APIView):
    """
    GET /api/permissions/registry/
    Returns the centralized three-layer permission registry scoped to platform vs tenant context.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        is_platform = bool(getattr(user, 'is_platform_user', False) or getattr(user, 'is_superuser', False))
        is_impersonating = bool(getattr(user, '_impersonating', False))
        scope_filter = 'platform' if (is_platform and not is_impersonating) else 'tenant'

        payload = get_role_catalog_payload(scope=scope_filter)
        if scope_filter == 'tenant' and getattr(user, 'company_id', None):
            counts = dict(
                User.objects.filter(company_id=user.company_id)
                .values_list('role')
                .annotate(total=Count('id'))
            )
            for r in payload['tenant_roles']:
                r['assigned_count'] = counts.get(r['key'], 0)
            payload['platform_roles'] = []
            payload['platform_permission_groups'] = []
        else:
            counts = dict(
                User.objects.filter(is_platform_user=True)
                .values_list('role')
                .annotate(total=Count('id'))
            )
            for r in payload['platform_roles']:
                r['assigned_count'] = counts.get(r['key'], 0)

        return Response(payload)


class PermissionCheckView(APIView):
    """
    GET /api/permissions/check/?module=sales&action=create
    Returns three-layer evaluation for the authenticated user.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        module = request.query_params.get('module', '').strip()
        action = request.query_params.get('action', '').strip()

        if not module or not action:
            return Response(
                {'detail': 'Both "module" and "action" query parameters are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from saas_platform.accounts.permissions import check_module_permission
        allowed = check_module_permission(request.user, module, action, request=request)
        if getattr(request.user, 'is_platform_user', False) and not getattr(request.user, '_impersonating', False):
            role, groups = resolve_platform_role_and_groups(request.user)
            scope_type = 'platform'
            branch_ids = []
        else:
            role, groups = resolve_tenant_role_and_groups(request.user)
            scope_type = 'branch' if is_user_branch_scoped(request.user) else 'organization'
            branch_ids = sorted(get_user_branch_ids(request.user))

        return Response({
            'module': module,
            'action': action,
            'allowed': allowed,
            'role': role,
            'permission_groups': list(groups),
            'scope_type': scope_type,
            'assigned_branch_ids': branch_ids,
        })
