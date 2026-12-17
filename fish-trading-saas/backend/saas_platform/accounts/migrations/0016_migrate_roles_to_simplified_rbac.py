from django.db import migrations


PLATFORM_ROLE_MAP = {
    "platform_superadmin": ("platform_superadmin", []),
    "platform_operator": (
        "platform_superadmin",
        [
            "billing",
            "finance_reporting",
            "support_l1",
            "support_l2",
            "support_management",
            "customer_success",
            "sales",
            "onboarding",
            "devops_ops",
        ],
    ),
    "platform_super_admin": (
        "platform_superadmin",
        [
            "billing",
            "finance_reporting",
            "support_l1",
            "support_l2",
            "support_management",
            "customer_success",
            "sales",
            "onboarding",
            "devops_ops",
        ],
    ),
    "platform_maintainer": (
        "platform_superadmin",
        [
            "billing",
            "finance_reporting",
            "support_l1",
            "support_l2",
            "support_management",
            "customer_success",
            "sales",
            "onboarding",
            "devops_ops",
        ],
    ),
    "platform_support_manager": ("platform_operations", ["support_management"]),
    "platform_customer_success": ("platform_operations", ["customer_success"]),
    "platform_sales_manager": ("platform_operations", ["sales"]),
    "platform_onboarding": ("platform_operations", ["onboarding"]),
    "platform_support": ("platform_support", ["support_l2_legacy"]),
    "platform_support_l2": ("platform_support", ["support_l2"]),
    "platform_support_l1": ("platform_support", ["support_l1"]),
    "platform_finance": ("platform_finance", ["finance_reporting"]),
    "platform_billing": ("platform_finance", ["billing"]),
    "platform_devops": ("platform_devops", ["devops_ops"]),
    "platform_operations": ("platform_operations", ["customer_success", "onboarding"]),
}

TENANT_ROLE_MAP = {
    "owner": ("owner", [], "organization"),
    "organization_admin": ("organization_admin", [], "organization"),
    "finance_manager": ("finance_manager", [], "organization"),
    "accountant": ("accountant", [], "organization"),
    "operations_manager": ("operations_manager", [], "branch"),
    "branch_manager": ("branch_manager", [], "branch"),
    "purchase_manager": ("staff", ["purchase_management"], "organization"),
    "inventory_manager": ("staff", ["inventory_management"], "organization"),
    "auction_manager": ("staff", ["auction_management"], "organization"),
    "supervisor": ("staff", ["supervision"], "organization"),
    "trader": ("staff", ["trading_and_sales"], "organization"),
    "sales_staff": ("staff", ["trading_and_sales"], "organization"),
    "store": ("staff", ["store_operations"], "organization"),
    "store_accounts": ("staff", ["store_operations"], "organization"),
    "staff": ("staff", ["basic_operations"], "organization"),
    "viewer": ("viewer", [], "organization"),
}


def migrate_roles_forward(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    StaffProfile = apps.get_model("organization", "StaffProfile")

    staff_branch_by_user = {
        sp.user_id: sp.branch_id
        for sp in StaffProfile.objects.exclude(branch_id__isnull=True)
    }

    for user in User.objects.select_related("company").all().order_by("id"):
        old_role = user.role
        if not user.legacy_role:
            user.legacy_role = old_role

        if user.is_superuser or old_role in PLATFORM_ROLE_MAP:
            new_role, groups = PLATFORM_ROLE_MAP.get(old_role, ("platform_superadmin", ["billing", "finance_reporting", "support_l1", "support_l2", "support_management", "customer_success", "sales", "onboarding", "devops_ops"]))
            if user.is_superuser:
                new_role = "platform_superadmin"
                groups = PLATFORM_ROLE_MAP["platform_operator"][1]
            new_groups = list(groups) if not user.permission_groups else user.permission_groups
            is_staff = bool(
                user.is_superuser or new_role in {"platform_superadmin", "platform_support", "platform_operations"}
            )
            User.objects.filter(pk=user.pk).update(
                legacy_role=user.legacy_role or old_role,
                role=new_role,
                permission_groups=new_groups,
                scope_type="platform",
                is_platform_user=True,
                company_id=None,
                is_staff=is_staff,
            )
            continue

        if old_role == "tenant_admin":
            company = user.company
            is_owner = bool(company and company.admin_id == user.id)
            new_role = "owner" if is_owner else "organization_admin"
            User.objects.filter(pk=user.pk).update(
                legacy_role=user.legacy_role or old_role,
                role=new_role,
                scope_type="organization",
                is_platform_user=False,
                is_staff=True,
            )
            continue

        if old_role in TENANT_ROLE_MAP:
            new_role, groups, default_scope = TENANT_ROLE_MAP[old_role]
            new_groups = list(groups) if (not user.permission_groups and groups) else user.permission_groups
            User.objects.filter(pk=user.pk).update(
                legacy_role=user.legacy_role or old_role,
                role=new_role,
                permission_groups=new_groups,
                scope_type=default_scope,
                is_platform_user=False,
                is_staff=False,
            )
            branch_id = staff_branch_by_user.get(user.id)
            if branch_id:
                user.assigned_branches.add(branch_id)


def migrate_roles_reverse(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    for user in User.objects.exclude(legacy_role__isnull=True).exclude(legacy_role=""):
        restored = user.legacy_role
        User.objects.filter(pk=user.pk).update(
            role=restored,
            permission_groups=[],
            scope_type="organization",
            is_platform_user=(restored in PLATFORM_ROLE_MAP or user.is_superuser),
            is_staff=bool(
                user.is_superuser or restored in {"platform_operator", "platform_support", "tenant_admin"}
            ),
        )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0015_platformstaffinvite_permission_groups_and_more"),
        ("organization", "0002_organizationrole_assigned_branches_and_more"),
    ]

    operations = [
        migrations.RunPython(migrate_roles_forward, reverse_code=migrate_roles_reverse),
    ]
