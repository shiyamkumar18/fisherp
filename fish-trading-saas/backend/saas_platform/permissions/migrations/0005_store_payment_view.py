from django.db import migrations


def grant_store_payment_view(apps, schema_editor):
    Permission = apps.get_model('permissions', 'Permission')
    Role = apps.get_model('permissions', 'Role')
    RolePermission = apps.get_model('permissions', 'RolePermission')

    role = Role.objects.get(name='Store / Inventory Staff')
    permission = Permission.objects.get(module='payments', action='view')
    RolePermission.objects.update_or_create(
        role=role,
        permission=permission,
        defaults={'allowed': True},
    )


class Migration(migrations.Migration):
    dependencies = [
        ('permissions', '0004_alter_role_options'),
    ]

    operations = [
        migrations.RunPython(grant_store_payment_view, migrations.RunPython.noop),
    ]
