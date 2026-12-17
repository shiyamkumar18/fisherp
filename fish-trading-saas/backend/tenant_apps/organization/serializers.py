from rest_framework import serializers
from .models import (
    Branch, OrganizationDepartment, Shift, OrganizationRole,
    StaffProfile, ApprovalWorkflow, ApprovalRecord, AccessPolicy
)
from django.contrib.auth import get_user_model

User = get_user_model()


class BranchSerializer(serializers.ModelSerializer):
    staff_count = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = ['id', 'name', 'code', 'address', 'contact_phone', 'is_active', 'staff_count', 'created_at']
        read_only_fields = ['id', 'staff_count', 'created_at']

    def get_staff_count(self, obj):
        return obj.staff.count()


class OrganizationDepartmentSerializer(serializers.ModelSerializer):
    staff_count = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationDepartment
        fields = ['id', 'name', 'description', 'is_active', 'staff_count', 'created_at']
        read_only_fields = ['id', 'staff_count', 'created_at']

    def get_staff_count(self, obj):
        return obj.staff.count()


class ShiftSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shift
        fields = ['id', 'name', 'start_time', 'end_time', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class OrganizationRoleSerializer(serializers.ModelSerializer):
    staff_count = serializers.SerializerMethodField()
    assigned_branches = serializers.PrimaryKeyRelatedField(
        queryset=Branch.objects.all(), many=True, required=False
    )

    class Meta:
        model = OrganizationRole
        fields = [
            'id', 'name', 'description', 'base_role_mapping',
            'scope_type', 'assigned_branches', 'permissions',
            'is_active', 'staff_count', 'created_at',
        ]
        read_only_fields = ['id', 'staff_count', 'created_at']

    def validate_assigned_branches(self, branches):
        request = self.context.get('request')
        if request and request.user and not getattr(request.user, 'is_platform_user', False):
            company_id = getattr(request.user, 'company_id', None)
            for b in branches:
                if b.company_id != company_id:
                    raise serializers.ValidationError("All assigned branches must belong to your organization.")
        return branches

    def get_staff_count(self, obj):
        return obj.staff.count()


class UserNestedSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'phone', 'role', 'is_active']
        read_only_fields = ['id']


class StaffProfileSerializer(serializers.ModelSerializer):
    user = UserNestedSerializer(read_only=True)
    
    # We allow writing to these fields during creation/update via custom methods
    user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), source='user', write_only=True, required=False
    )

    def validate_user_id(self, value):
        request = self.context.get('request')
        if request and request.user and not getattr(request.user, 'is_platform_user', False):
            if getattr(value, 'company_id', None) != getattr(request.user, 'company_id', None):
                raise serializers.ValidationError("Cannot assign staff profile for a user outside your workspace.")
        return value
    
    branch_detail = BranchSerializer(source='branch', read_only=True)
    department_detail = OrganizationDepartmentSerializer(source='department', read_only=True)
    shift_detail = ShiftSerializer(source='shift', read_only=True)
    role_detail = OrganizationRoleSerializer(source='organization_role', read_only=True)
    
    class Meta:
        model = StaffProfile
        fields = [
            'id', 'user', 'user_id', 
            'branch', 'branch_detail', 
            'department', 'department_detail', 
            'shift', 'shift_detail', 
            'organization_role', 'role_detail',
            'manager', 'status', 'temporary_access_until', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']


class ApprovalWorkflowSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApprovalWorkflow
        fields = ['id', 'module', 'action', 'threshold_amount', 'required_roles', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']


class ApprovalRecordSerializer(serializers.ModelSerializer):
    requester_name = serializers.CharField(source='requester.username', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.username', read_only=True)
    
    class Meta:
        model = ApprovalRecord
        fields = [
            'id', 'workflow', 'requester', 'requester_name', 
            'content_type', 'object_id', 'status', 
            'approved_by', 'approved_by_name', 'comments', 'created_at'
        ]
        read_only_fields = ['id', 'requester', 'created_at']


class AccessPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = AccessPolicy
        fields = ['id', 'name', 'policy_type', 'configuration', 'is_active', 'created_at']
        read_only_fields = ['id', 'created_at']
