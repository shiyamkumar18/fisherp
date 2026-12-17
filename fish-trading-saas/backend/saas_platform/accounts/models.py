from django.contrib.auth.models import AbstractUser
from django.db import models
from django.core.validators import FileExtensionValidator
from django.core.exceptions import ValidationError
from django.contrib.auth.hashers import check_password, make_password
from django.utils import timezone
import uuid

# Canonical role choices for simplified 3-layer SaaS RBAC
ROLE_CHOICES = [
    # Standard Platform Roles (5)
    ('platform_superadmin', 'Platform Superadmin'),
    ('platform_operations', 'Platform Operations'),
    ('platform_support', 'Platform Support'),
    ('platform_finance', 'Platform Finance'),
    ('platform_devops', 'Platform DevOps'),
    # Standard Tenant Roles (8)
    ('owner', 'Owner'),
    ('organization_admin', 'Organization Admin'),
    ('finance_manager', 'Finance Manager'),
    ('accountant', 'Accountant'),
    ('operations_manager', 'Operations Manager'),
    ('branch_manager', 'Branch Manager'),
    ('staff', 'Staff'),
    ('viewer', 'Viewer'),
]

# Role hierarchy (higher number = more authority)
ROLE_HIERARCHY = {
    'platform_superadmin': 25,
    'platform_devops': 22,
    'platform_operations': 21,
    'platform_finance': 20,
    'platform_support': 18,
    # Tenant hierarchy
    'owner': 14,
    'organization_admin': 13,
    'finance_manager': 11,
    'accountant': 10,
    'operations_manager': 9,
    'branch_manager': 8,
    'staff': 3,
    'viewer': 1,
    # Legacy aliases retained in hierarchy map for compatibility
    'platform_operator': 25,
    'platform_super_admin': 25,
    'platform_sales_manager': 21,
    'platform_support_manager': 21,
    'platform_customer_success': 21,
    'platform_onboarding': 21,
    'platform_billing': 20,
    'platform_support_l2': 18,
    'platform_support_l1': 18,
    'tenant_admin': 13,
    'purchase_manager': 7,
    'auction_manager': 7,
    'inventory_manager': 7,
    'supervisor': 6,
    'sales_staff': 4,
    'trader': 4,
    'store': 3,
}

PLATFORM_ROLES = {
    'platform_superadmin',
    'platform_operations',
    'platform_support',
    'platform_finance',
    'platform_devops',
}
LEGACY_PLATFORM_ROLES = {
    'platform_operator',
    'platform_super_admin',
    'platform_maintainer',
    'platform_billing',
    'platform_support_manager',
    'platform_customer_success',
    'platform_sales_manager',
    'platform_onboarding',
    'platform_support_l2',
    'platform_support_l1',
}
TENANT_ROLES = {
    'owner',
    'organization_admin',
    'finance_manager',
    'accountant',
    'operations_manager',
    'branch_manager',
    'staff',
    'viewer',
}
LEGACY_TENANT_ROLES = {
    'tenant_admin',
    'purchase_manager',
    'auction_manager',
    'inventory_manager',
    'supervisor',
    'sales_staff',
    'trader',
    'store',
    'store_accounts',
}

# Canonical mapping from older role values to simplified core role.
LEGACY_ROLE_MAP = {
    'platform_operator': 'platform_superadmin',
    'platform_super_admin': 'platform_superadmin',
    'platform_maintainer': 'platform_superadmin',
    'platform_support_manager': 'platform_operations',
    'platform_customer_success': 'platform_operations',
    'platform_sales_manager': 'platform_operations',
    'platform_onboarding': 'platform_operations',
    'platform_support_l2': 'platform_support',
    'platform_support_l1': 'platform_support',
    'platform_billing': 'platform_finance',
    'tenant_admin': 'organization_admin',
    'purchase_manager': 'staff',
    'inventory_manager': 'staff',
    'auction_manager': 'staff',
    'supervisor': 'staff',
    'sales_staff': 'staff',
    'trader': 'staff',
    'store': 'staff',
    'store_accounts': 'staff',
}

# PostgreSQL User model with roles
class User(AbstractUser):
    phone = models.CharField(max_length=20, blank=True)
    # Backward-compatible tenant key used across legacy API responses/tests.
    schema_name = models.CharField(max_length=63, blank=True, null=True)
    role = models.CharField(max_length=30, choices=ROLE_CHOICES, default='owner')
    legacy_role = models.CharField(max_length=30, blank=True, null=True, help_text="Original pre-migration role snapshot")
    permission_groups = models.JSONField(default=list, blank=True, help_text="Assigned permission group keys")
    scope_type = models.CharField(
        max_length=20,
        choices=[('platform', 'Platform'), ('organization', 'Organization'), ('branch', 'Branch')],
        default='organization',
        help_text="Authorization boundary scope",
        db_index=True,
    )
    assigned_branches = models.ManyToManyField(
        'organization.Branch',
        blank=True,
        related_name='assigned_users',
        help_text="Branches this user is authorized to operate within when branch-scoped",
    )
    token_version = models.PositiveIntegerField(default=1, help_text="Incremented on sensitive auth/role changes to revoke active JWTs")

    # Company/Tenant relationship
    company = models.ForeignKey(
        'companies.Company',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='users',
        help_text="Company this user belongs to",
        db_index=True
    )
    tenant_role = models.ForeignKey('permissions.TenantRole', null=True, blank=True, on_delete=models.SET_NULL, related_name='users', help_text='Assigned role within tenant')
    
    # Platform flag - real DB column synced in save() for SQL queries & JWT
    is_platform_user = models.BooleanField(
        default=False,
        help_text="Platform-level user (not tenant-bound)",
        db_index=True
    )
    
    # ====================
    # EXTENDED PROFILE
    # ====================
    department = models.CharField(max_length=100, blank=True, null=True, help_text="Department within the company")
    employee_id = models.CharField(max_length=50, blank=True, null=True, help_text="Company Employee ID")
    staff_id = models.CharField(max_length=50, blank=True, null=True, help_text="System Staff ID")
    timezone = models.CharField(max_length=50, default='UTC', help_text="User's preferred timezone")
    language = models.CharField(max_length=20, default='en', help_text="User's preferred UI language")
    theme = models.CharField(max_length=20, default='system', help_text="UI Theme preference")
    address = models.TextField(blank=True, null=True, help_text="User address")
    emergency_contact = models.CharField(max_length=100, blank=True, null=True, help_text="Emergency Contact Info")
    photo = models.ImageField(
        upload_to='user_photos/', 
        blank=True, 
        null=True, 
        help_text="Profile Photo",
        validators=[FileExtensionValidator(allowed_extensions=['jpg', 'jpeg', 'png', 'webp'])]
    )
    
    # Preferences & Permissions
    work_preferences_json = models.JSONField(default=dict, blank=True, help_text="Detailed work preferences")
    notification_settings_json = models.JSONField(default=dict, blank=True, help_text="Granular notification settings")
    granular_permissions = models.JSONField(default=dict, blank=True, help_text="Overrides for RBAC base roles")
    
    is_suspended = models.BooleanField(default=False, help_text="Suspended by Tenant Admin")

    # ====================
    # SECURITY FIELDS
    # ====================
    
    # Two-Factor Authentication
    two_factor_enabled = models.BooleanField(default=False, help_text="Enable 2FA for this user")
    two_factor_secret = models.CharField(max_length=32, blank=True, help_text="2FA secret key")
    backup_codes = models.JSONField(default=list, blank=True, help_text="Backup codes for 2FA")
    
    # IP & Session Tracking
    last_login_ip = models.GenericIPAddressField(null=True, blank=True, help_text="Last login IP address")
    registered_ip = models.GenericIPAddressField(null=True, blank=True, help_text="Registration IP address")
    
    # Account Security
    failed_login_attempts = models.PositiveIntegerField(default=0, help_text="Failed login attempts count")
    locked_until = models.DateTimeField(null=True, blank=True, help_text="Account locked until")
    
    # Required for django-tenants (not enabled yet)
    # auto_create_schema = True
    # auto_drop_schema = True

    def __str__(self):
        return self.username
    
    def save(self, *args, **kwargs):
        """
        Normalize legacy/canonical roles, compose permission groups, and enforce platform-vs-tenant separation rules.
        """
        from saas_platform.permissions.registry import (
            LEGACY_PLATFORM_ROLE_MAP,
            LEGACY_TENANT_ROLE_MAP,
            STANDARD_PLATFORM_ROLES,
            STANDARD_TENANT_ROLES,
        )

        raw_role = self.role
        if raw_role in (LEGACY_PLATFORM_ROLES | LEGACY_TENANT_ROLE_MAP.keys()) and raw_role not in (PLATFORM_ROLES | TENANT_ROLES):
            if not self.legacy_role:
                self.legacy_role = raw_role

        if raw_role in LEGACY_PLATFORM_ROLE_MAP:
            canonical_role, mapped_groups = LEGACY_PLATFORM_ROLE_MAP[raw_role]
            self.role = canonical_role
            if not self.permission_groups and mapped_groups:
                self.permission_groups = list(mapped_groups)
        elif raw_role in LEGACY_TENANT_ROLE_MAP:
            if raw_role == 'tenant_admin':
                if self.company and self.pk and getattr(self.company, 'admin_id', None) == self.pk:
                    self.role = 'owner'
                elif self._state.adding and (not self.company_id or not getattr(self.company, 'admin_id', None)):
                    self.role = 'owner'
                else:
                    self.role = 'organization_admin'
            else:
                canonical_role, mapped_groups = LEGACY_TENANT_ROLE_MAP[raw_role]
                self.role = canonical_role
                if not self.permission_groups and mapped_groups:
                    self.permission_groups = list(mapped_groups)

        # Superusers are platform-level by definition.
        if self.is_superuser and self.role not in PLATFORM_ROLES:
            self.role = 'platform_superadmin'

        link_company_admin = False
        if self.role in PLATFORM_ROLES:
            # Platform users are global and must not be bound to a tenant.
            self.is_platform_user = True
            self.company = None
            self.scope_type = 'platform'
            if not self.schema_name:
                self.schema_name = 'public'
            if not self.permission_groups:
                default_groups = STANDARD_PLATFORM_ROLES[self.role].get('default_groups', ())
                if default_groups:
                    self.permission_groups = list(default_groups)
        elif self.role in TENANT_ROLES:
            self.is_platform_user = False
            if self.scope_type == 'platform' or not self.scope_type:
                self.scope_type = STANDARD_TENANT_ROLES[self.role].get('default_scope', 'organization')
            # Tenant users must be linked to a company.
            if not self.company_id:
                if self.schema_name:
                    from saas_platform.companies.models import Company
                    company, _ = Company.objects.get_or_create(
                        slug=self.schema_name,
                        defaults={
                            'name': self.schema_name.replace('-', ' ').title(),
                            'is_active': True,
                        }
                    )
                    self.company = company
                elif self._state.adding:
                    from saas_platform.companies.models import Company
                    from django.utils.text import slugify
                    base_slug = slugify(self.username or self.email or "tenant")
                    slug = base_slug
                    counter = 1
                    while Company.objects.filter(slug=slug).exists():
                        slug = f"{base_slug}-{counter}"
                        counter += 1
                    company = Company.objects.create(
                        slug=slug,
                        name=(self.username or self.email or "Tenant").replace('-', ' ').title(),
                        is_active=True,
                    )
                    self.company = company
            elif self.company and self.company.slug:
                self.schema_name = self.company.slug

            if self.role == 'owner' and self.company_id and getattr(self.company, 'admin_id', None) is None:
                link_company_admin = True
        else:
            raise ValidationError(f"Unsupported role: {self.role}")

        # Only admin-portal roles should get Django admin access.
        self.is_staff = bool(
            self.is_superuser
            or self.role in {'platform_superadmin', 'platform_support', 'platform_operations', 'owner', 'organization_admin'}
        )

        # Ensure updated computed fields persist if caller used update_fields.
        update_fields = kwargs.get('update_fields')
        if update_fields is not None:
            uf = set(update_fields)
            uf.update({'role', 'is_platform_user', 'scope_type', 'is_staff'})
            if self.legacy_role:
                uf.add('legacy_role')
            kwargs['update_fields'] = list(uf)

        super().save(*args, **kwargs)

        if link_company_admin and self.company_id:
            from saas_platform.companies.models import Company
            Company.objects.filter(pk=self.company_id, admin__isnull=True).update(admin=self)

    def revoke_sessions(self):
        """Revoke all active JWT refresh tokens, access tokens (via token_version), and DeviceSessions."""
        User.objects.filter(pk=self.pk).update(token_version=models.F('token_version') + 1)
        self.token_version = (self.token_version or 1) + 1
        self.device_sessions.all().delete()
        try:
            from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
            for tok in OutstandingToken.objects.filter(user_id=self.pk):
                BlacklistedToken.objects.get_or_create(token=tok)
        except Exception:
            pass

    @property
    def is_platform_super_admin(self):
        return self.is_superuser or self.role == 'platform_superadmin'

    @property
    def is_platform_superadmin(self):
        return self.is_superuser or self.role == 'platform_superadmin'

    @property
    def is_platform_operator(self):
        """Legacy compatibility alias for platform_superadmin."""
        return self.role == 'platform_superadmin'

    @property
    def is_platform_operations(self):
        return self.role == 'platform_operations'

    @property
    def is_platform_support(self):
        return self.role == 'platform_support'

    @property
    def is_platform_maintainer(self):
        return self.is_superuser or self.role == 'platform_superadmin'

    @property
    def is_platform_devops(self):
        return self.role == 'platform_devops'

    @property
    def is_platform_finance(self):
        return self.role == 'platform_finance'

    @property
    def is_platform_billing(self):
        return self.role == 'platform_finance' and 'billing' in (self.permission_groups or [])

    @property
    def is_platform_support_l1(self):
        return self.role == 'platform_support' and 'support_l1' in (self.permission_groups or [])

    @property
    def is_platform_support_l2(self):
        return self.role == 'platform_support' and 'support_l2' in (self.permission_groups or [])

    @property
    def is_platform_support_manager(self):
        return self.role == 'platform_operations' and 'support_management' in (self.permission_groups or [])

    @property
    def is_platform_customer_success(self):
        return self.role == 'platform_operations' and 'customer_success' in (self.permission_groups or [])

    @property
    def is_platform_sales_manager(self):
        return self.role == 'platform_operations' and 'sales' in (self.permission_groups or [])

    @property
    def is_platform_onboarding(self):
        return self.role == 'platform_operations' and 'onboarding' in (self.permission_groups or [])

    @property
    def is_owner(self):
        return self.role == 'owner' or getattr(self, '_impersonating', False)

    @property
    def is_organization_admin(self):
        return self.role in {'owner', 'organization_admin'} or getattr(self, '_impersonating', False)

    @property
    def is_tenant_admin(self):
        """Tenant Admin: Owner or Organization Admin within own tenant."""
        return self.role in {'owner', 'organization_admin'} or getattr(self, '_impersonating', False)

    @property
    def is_finance_manager(self):
        return self.role == 'finance_manager' or getattr(self, '_impersonating', False)

    @property
    def is_accountant(self):
        """Accountant or Finance Manager: Financial authority within tenant."""
        return self.role in {'accountant', 'finance_manager'} or getattr(self, '_impersonating', False)

    @property
    def is_operations_manager(self):
        return self.role == 'operations_manager' or getattr(self, '_impersonating', False)

    @property
    def is_branch_manager(self):
        return self.role == 'branch_manager' or getattr(self, '_impersonating', False)

    @property
    def is_trader(self):
        """Trader: Dedicated sales-side operations within tenant (or impersonating)."""
        if getattr(self, '_impersonating', False):
            return True
        return self.role == 'staff' and 'trading_and_sales' in (self.permission_groups or [])

    @property
    def is_store(self):
        """Store: Dedicated inventory/purchase operations within tenant."""
        if getattr(self, '_impersonating', False):
            return True
        return self.role == 'staff' and bool(
            {'store_operations', 'purchase_management', 'inventory_management'} & set(self.permission_groups or [])
        )

    @property
    def is_sales_staff(self):
        return self.is_trader or getattr(self, '_impersonating', False)

    @property
    def is_store_accounts(self):
        return self.is_store or getattr(self, '_impersonating', False)

    @property
    def is_tenant_user(self):
        """Check if user belongs to a tenant (not platform user)."""
        return (self.role in TENANT_ROLES and not self.is_platform_user) or getattr(self, '_impersonating', False)

    @property
    def role_level(self):
        """Get role hierarchy level."""
        return ROLE_HIERARCHY.get(self.role, 0)

    def can_access_tenant_data(self, tenant):
        """Check if user can access a specific tenant's data."""
        if self.is_platform_user and not getattr(self, '_impersonating', False):
            return False
        if self.is_tenant_user:
            return self.id == tenant.id or (self.company and self.company.id == tenant.company_id)
        return False

    def can_view_financials(self):
        """Check if user can view financial data (profit, margins)."""
        return self.is_tenant_admin or self.is_accountant or self.is_finance_manager

    def can_manage_users(self):
        """Check if user can manage tenant users."""
        return self.is_tenant_admin

    def can_delete_records(self):
        """Check if user can delete financial records."""
        return self.is_tenant_admin


class PhoneOTPChallenge(models.Model):
    PURPOSE_LOGIN = 'login'
    PURPOSE_REGISTER = 'register'
    PURPOSE_CHOICES = [
        (PURPOSE_LOGIN, 'Login'),
        (PURPOSE_REGISTER, 'Register'),
    ]

    phone = models.CharField(max_length=20, db_index=True)
    purpose = models.CharField(max_length=20, choices=PURPOSE_CHOICES, default=PURPOSE_LOGIN)
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    code_hash = models.CharField(max_length=255)
    expires_at = models.DateTimeField()
    verified_at = models.DateTimeField(null=True, blank=True)
    is_used = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.phone} ({self.purpose})"

    def set_code(self, raw_code):
        self.code_hash = make_password(raw_code)

    def check_code(self, raw_code):
        return check_password(raw_code, self.code_hash)

    def is_expired(self):
        return timezone.now() >= self.expires_at


class DeviceSession(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='device_sessions')
    session_key = models.CharField(max_length=40, unique=True, help_text="Django session key")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True, null=True)
    device_type = models.CharField(max_length=50, blank=True, null=True)
    location = models.CharField(max_length=100, blank=True, null=True)
    last_activity = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-last_activity']

    def __str__(self):
        return f"{self.user.username} - {self.ip_address} ({self.device_type})"


class PlatformStaffInvite(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('revoked', 'Revoked'),
    ]

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=30, choices=ROLE_CHOICES)
    permission_groups = models.JSONField(default=list, blank=True)
    department = models.CharField(max_length=100, blank=True, null=True)
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    invited_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='sent_invites')
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.email} - {self.role} ({self.status})"

    def is_expired(self):
        return timezone.now() >= self.expires_at

    def is_valid(self):
        return self.status == 'pending' and not self.is_expired()


class TenantStaffInvite(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('revoked', 'Revoked'),
        ('expired', 'Expired'),
    ]

    company = models.ForeignKey(
        'companies.Company',
        on_delete=models.CASCADE,
        related_name='staff_invites',
    )
    email = models.EmailField(db_index=True)
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    role = models.CharField(max_length=30, choices=ROLE_CHOICES, default='staff')
    permission_groups = models.JSONField(default=list, blank=True)
    scope_type = models.CharField(
        max_length=20,
        choices=[('organization', 'Organization'), ('branch', 'Branch')],
        default='organization',
    )
    assigned_branches = models.ManyToManyField(
        'organization.Branch',
        blank=True,
        related_name='pending_invites',
    )
    department = models.ForeignKey(
        'organization.OrganizationDepartment',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='staff_invites',
    )
    organization_role = models.ForeignKey(
        'organization.OrganizationRole',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='staff_invites',
    )
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    invited_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='sent_tenant_invites',
    )
    accepted_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='accepted_tenant_invites',
    )
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['company', 'status']),
            models.Index(fields=['email', 'status']),
        ]

    def __str__(self):
        return f"{self.email} @ {self.company.slug} - {self.role} ({self.status})"

    def is_expired(self):
        return timezone.now() >= self.expires_at

    def is_valid(self):
        return self.status == 'pending' and not self.is_expired()
