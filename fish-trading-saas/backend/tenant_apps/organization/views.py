from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError as DRFValidationError
from rest_framework.response import Response
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework.filters import BaseFilterBackend

from saas_platform.accounts.models_audit import AuditLog, get_client_ip
from saas_platform.accounts.permissions import get_impersonated_tenant, is_impersonating
from saas_platform.accounts.utils import validate_password_strength
from saas_platform.permissions.registry import can_assign_tenant_role

from .models import (
    Branch, OrganizationDepartment, Shift, OrganizationRole,
    StaffProfile, ApprovalWorkflow, ApprovalRecord, AccessPolicy
)
from .serializers import (
    BranchSerializer, OrganizationDepartmentSerializer, ShiftSerializer,
    OrganizationRoleSerializer, StaffProfileSerializer, ApprovalWorkflowSerializer,
    ApprovalRecordSerializer, AccessPolicySerializer
)

User = get_user_model()


def _resolve_company_for_request(request):
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return None
    if getattr(user, 'is_platform_user', False) or getattr(user, 'is_superuser', False):
        if is_impersonating(request, user=user):
            return get_impersonated_tenant(request, user=user)
        return None
    return getattr(user, 'company', None)


class TenantFilterBackend(BaseFilterBackend):
    """Filter queryset strictly to the user's company (or active impersonated tenant)."""
    def filter_queryset(self, request, queryset, view):
        company = _resolve_company_for_request(request)
        if not company:
            return queryset.none()
        return queryset.filter(company=company)


class IsTenantAdminOrReadOnly(permissions.BasePermission):
    """
    Allow safe reads to authenticated tenant users; restrict writes to Owner/Org Admin.
    Platform users cannot read or write unless inside an active impersonation session.
    """

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        if getattr(user, 'is_platform_user', False) or getattr(user, 'is_superuser', False):
            return bool(is_impersonating(request, user=user))
        if not getattr(user, 'company_id', None):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(getattr(user, 'is_tenant_admin', False))


class IsTenantAdminStrict(permissions.BasePermission):
    """Strict tenant admin guard for sensitive role/policy/staff administration endpoints."""

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        if getattr(user, 'is_platform_user', False) or getattr(user, 'is_superuser', False):
            return bool(is_impersonating(request, user=user))
        return bool(getattr(user, 'company_id', None) and getattr(user, 'is_tenant_admin', False))


class BaseTenantViewSet(viewsets.ModelViewSet):
    """Base ViewSet that strictly filters by tenant and assigns company on save."""
    permission_classes = [permissions.IsAuthenticated, IsTenantAdminOrReadOnly]
    filter_backends = [TenantFilterBackend]

    def perform_create(self, serializer):
        company = _resolve_company_for_request(self.request)
        if not company:
            raise PermissionDenied("Active tenant workspace required.")
        serializer.save(company=company)


class BranchViewSet(BaseTenantViewSet):
    queryset = Branch.objects.prefetch_related('staff').order_by('id')
    serializer_class = BranchSerializer

    def destroy(self, request, *args, **kwargs):
        branch = self.get_object()
        if StaffProfile.objects.filter(branch=branch).exists():
            return Response(
                {'error': 'Cannot delete branch while staff profiles are assigned to it. Reassign staff or deactivate it instead.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class OrganizationDepartmentViewSet(BaseTenantViewSet):
    queryset = OrganizationDepartment.objects.prefetch_related('staff').order_by('id')
    serializer_class = OrganizationDepartmentSerializer

    def destroy(self, request, *args, **kwargs):
        department = self.get_object()
        if StaffProfile.objects.filter(department=department).exists():
            return Response(
                {'error': 'Cannot delete department while staff members are assigned to it. Reassign staff or deactivate it instead.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class ShiftViewSet(BaseTenantViewSet):
    queryset = Shift.objects.all()
    serializer_class = ShiftSerializer


class OrganizationRoleViewSet(BaseTenantViewSet):
    queryset = OrganizationRole.objects.prefetch_related('assigned_branches', 'staff').order_by('id')
    serializer_class = OrganizationRoleSerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantAdminStrict]

    def _validate_role_permissions(self, request, base_role, perms):
        ok, msg = can_assign_tenant_role(
            request.user,
            base_role or 'staff',
            target_permissions=perms,
        )
        if not ok:
            raise PermissionDenied(msg)

    def perform_create(self, serializer):
        company = _resolve_company_for_request(self.request)
        if not company:
            raise PermissionDenied("Active tenant workspace required.")
        self._validate_role_permissions(
            self.request,
            serializer.validated_data.get('base_role_mapping', 'staff'),
            serializer.validated_data.get('permissions', {}),
        )
        role = serializer.save(company=company)
        AuditLog.log_create(
            user=self.request.user,
            model_name='OrganizationRole',
            object_id=role.id,
            object_repr=role.name,
            tenant=company,
            ip_address=get_client_ip(self.request),
        )

    def perform_update(self, serializer):
        role_obj = self.get_object()
        self._validate_role_permissions(
            self.request,
            serializer.validated_data.get('base_role_mapping', role_obj.base_role_mapping or 'staff'),
            serializer.validated_data.get('permissions', role_obj.permissions),
        )
        updated = serializer.save()
        for sp in StaffProfile.objects.filter(organization_role=updated).select_related('user'):
            sp.user.revoke_sessions()
        AuditLog.log_update(
            user=self.request.user,
            model_name='OrganizationRole',
            object_id=updated.id,
            object_repr=updated.name,
            changes={'scope_type': updated.scope_type, 'is_active': updated.is_active},
            tenant=updated.company,
            ip_address=get_client_ip(self.request),
        )

    @action(detail=True, methods=['post'])
    def duplicate(self, request, pk=None):
        """Duplicate an existing custom role into a new role template."""
        source = self.get_object()
        self._validate_role_permissions(
            request,
            source.base_role_mapping or 'staff',
            source.permissions or {},
        )
        base_name = (request.data.get('name') or f"{source.name} (Copy)").strip()[:150]
        candidate = base_name
        idx = 2
        while OrganizationRole.objects.filter(company=source.company, name__iexact=candidate).exists():
            candidate = f"{base_name[:140]} {idx}"
            idx += 1

        with transaction.atomic():
            copy_obj = OrganizationRole.objects.create(
                company=source.company,
                name=candidate,
                description=source.description,
                base_role_mapping=source.base_role_mapping,
                scope_type=source.scope_type,
                permissions=source.permissions,
                is_active=True,
            )
            copy_obj.assigned_branches.set(source.assigned_branches.all())

        AuditLog.log_create(
            user=request.user,
            model_name='OrganizationRole',
            object_id=copy_obj.id,
            object_repr=f"Duplicated {source.name} -> {copy_obj.name}",
            tenant=source.company,
            ip_address=get_client_ip(request),
        )
        serializer = self.get_serializer(copy_obj)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def toggle_active(self, request, pk=None):
        """Activate or deactivate a custom role safely."""
        role = self.get_object()
        role.is_active = not role.is_active
        role.save(update_fields=['is_active', 'updated_at'])
        for sp in StaffProfile.objects.filter(organization_role=role).select_related('user'):
            sp.user.revoke_sessions()
        AuditLog.log_update(
            user=request.user,
            model_name='OrganizationRole',
            object_id=role.id,
            object_repr=role.name,
            changes={'is_active': role.is_active},
            tenant=role.company,
            ip_address=get_client_ip(request),
        )
        return Response(self.get_serializer(role).data)

    def destroy(self, request, *args, **kwargs):
        role = self.get_object()
        assigned_profiles = StaffProfile.objects.filter(organization_role=role)
        reassign_id = request.data.get('reassign_to_role_id') or request.query_params.get('reassign_to_role_id')
        if assigned_profiles.exists():
            if not reassign_id:
                return Response(
                    {'error': 'Cannot delete role while staff profiles are assigned to it. Reassign users or supply reassign_to_role_id.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                target_role = OrganizationRole.objects.get(id=reassign_id, company=role.company, is_active=True)
            except OrganizationRole.DoesNotExist:
                return Response({'error': 'Target reassignment role not found in this organization.'}, status=status.HTTP_400_BAD_REQUEST)
            if target_role.id == role.id:
                return Response({'error': 'Cannot reassign users to the role being deleted.'}, status=status.HTTP_400_BAD_REQUEST)
            with transaction.atomic():
                for sp in assigned_profiles.select_related('user'):
                    sp.organization_role = target_role
                    sp.save(update_fields=['organization_role', 'updated_at'])
                    sp.user.revoke_sessions()
        return super().destroy(request, *args, **kwargs)


class StaffProfileViewSet(BaseTenantViewSet):
    queryset = StaffProfile.objects.select_related('user', 'branch', 'department', 'organization_role').order_by('id')
    serializer_class = StaffProfileSerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantAdminStrict]

    def perform_create(self, serializer):
        company = _resolve_company_for_request(self.request)
        if not company:
            raise PermissionDenied("Active tenant workspace required.")
        profile = serializer.save(company=company)
        if profile.branch_id:
            profile.user.assigned_branches.add(profile.branch_id)
            profile.user.revoke_sessions()

    def perform_update(self, serializer):
        profile = serializer.save()
        if profile.branch_id:
            profile.user.assigned_branches.add(profile.branch_id)
        profile.user.revoke_sessions()

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        """Deactivate a staff member and revoke active sessions (owner protected)."""
        profile = self.get_object()
        user = profile.user
        if user.role == 'owner' or getattr(profile.company, 'admin_id', None) == user.id:
            return Response(
                {'error': 'Cannot deactivate or suspend the organization owner. Transfer ownership first.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            profile.status = 'suspended'
            profile.save(update_fields=['status', 'updated_at'])

            user.is_active = False
            user.is_suspended = True
            user.save(update_fields=['is_active', 'is_suspended'])
            user.revoke_sessions()

        AuditLog.log_update(
            user=request.user,
            model_name='StaffProfile',
            object_id=profile.id,
            object_repr=f"Deactivated {user.username}",
            changes={'status': 'suspended', 'is_active': False},
            tenant=profile.company,
            ip_address=get_client_ip(request),
        )
        return Response({'status': 'staff deactivated'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def reset_password(self, request, pk=None):
        """Reset the user's password with strength checks and session revocation."""
        profile = self.get_object()
        user = profile.user
        if user.role == 'owner' and request.user.id != user.id:
            return Response({'error': 'Only the organization owner can reset their own password.'}, status=status.HTTP_403_FORBIDDEN)

        new_password = request.data.get('password')
        if not new_password:
            return Response({'error': 'Password is required'}, status=status.HTTP_400_BAD_REQUEST)
        is_valid, msg = validate_password_strength(new_password)
        if not is_valid:
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save(update_fields=['password'])
        user.revoke_sessions()
        AuditLog.log_update(
            user=request.user,
            model_name='User',
            object_id=user.id,
            object_repr=f"Password reset for {user.username}",
            changes={'action': 'password_reset'},
            tenant=profile.company,
            ip_address=get_client_ip(request),
        )
        return Response({'status': 'password reset successful'}, status=status.HTTP_200_OK)


class ApprovalWorkflowViewSet(BaseTenantViewSet):
    queryset = ApprovalWorkflow.objects.all()
    serializer_class = ApprovalWorkflowSerializer

    def destroy(self, request, *args, **kwargs):
        workflow = self.get_object()
        if ApprovalRecord.objects.filter(workflow=workflow, status='pending').exists():
            return Response(
                {'error': 'Cannot delete workflow while pending approval requests exist.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class ApprovalRecordViewSet(BaseTenantViewSet):
    queryset = ApprovalRecord.objects.all()
    serializer_class = ApprovalRecordSerializer

    def perform_create(self, serializer):
        company = _resolve_company_for_request(self.request)
        if not company:
            raise PermissionDenied("Active tenant workspace required.")
        serializer.save(
            company=company,
            requester=self.request.user
        )

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approve a pending record."""
        record = self.get_object()
        if record.status != 'pending':
            return Response({'error': 'Record is not pending.'}, status=status.HTTP_400_BAD_REQUEST)
            
        # Here we would normally check if request.user has required_roles
        record.status = 'approved'
        record.approved_by = request.user
        record.comments = request.data.get('comments', '')
        record.save()
        return Response({'status': 'approved'})

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Reject a pending record."""
        record = self.get_object()
        if record.status != 'pending':
            return Response({'error': 'Record is not pending.'}, status=status.HTTP_400_BAD_REQUEST)
            
        record.status = 'rejected'
        record.approved_by = request.user
        record.comments = request.data.get('comments', '')
        record.save()
        return Response({'status': 'rejected'})


class AccessPolicyViewSet(BaseTenantViewSet):
    queryset = AccessPolicy.objects.all()
    serializer_class = AccessPolicySerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantAdminStrict]
