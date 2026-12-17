import os
import secrets
import stat
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from saas_platform.accounts.models import (
    LEGACY_PLATFORM_ROLES,
    LEGACY_ROLE_MAP,
    PLATFORM_ROLES,
    ROLE_CHOICES,
)
from saas_platform.permissions.registry import (
    LEGACY_PLATFORM_ROLE_MAP,
    LEGACY_TENANT_ROLE_MAP,
)
from saas_platform.companies.models import Company


DEMO_COMPANY_NAME = "FisherP Demo Seafood Trading"
DEMO_COMPANY_SLUG = "fisherp-demo"
DEMO_EMAIL_DOMAIN = "demo.fisherp.invalid"
CREDENTIALS_HEADER = "# FISHERP DEVELOPMENT/DEMO ONLY - never use in production"

DEMO_ACCOUNTS = (
    ("superadmin", "platform_operator", True),
    ("platformadmin", "platform_support", False),
    ("platform_devops_demo", "platform_devops", False),
    ("platform_finance_demo", "platform_finance", False),
    ("platform_billing_demo", "platform_billing", False),
    ("platform_support_manager_demo", "platform_support_manager", False),
    ("platform_customer_success_demo", "platform_customer_success", False),
    ("platform_sales_manager_demo", "platform_sales_manager", False),
    ("platform_onboarding_demo", "platform_onboarding", False),
    ("platform_support_l2_demo", "platform_support_l2", False),
    ("platform_support_l1_demo", "platform_support_l1", False),
    ("owner_demo", "tenant_admin", False),
    ("orgadmin_demo", "tenant_admin", False),
    ("accountant_demo", "accountant", False),
    ("finance_manager_demo", "finance_manager", False),
    ("purchase_demo", "purchase_manager", False),
    ("inventory_demo", "inventory_manager", False),
    ("auction_manager_demo", "auction_manager", False),
    ("manager_demo", "branch_manager", False),
    ("supervisor_demo", "supervisor", False),
    ("sales_demo", "trader", False),
    ("store_demo", "store", False),
    ("staff_demo", "staff", False),
    ("viewer_demo", "viewer", False),
)


def _canonical_demo_spec(username, legacy_or_canonical_role, is_superuser):
    if legacy_or_canonical_role in LEGACY_PLATFORM_ROLE_MAP:
        canon, groups = LEGACY_PLATFORM_ROLE_MAP[legacy_or_canonical_role]
        return canon, list(groups), True
    if legacy_or_canonical_role == "tenant_admin":
        canon = "owner" if username == "owner_demo" else "organization_admin"
        return canon, [], False
    if legacy_or_canonical_role in LEGACY_TENANT_ROLE_MAP:
        canon, groups = LEGACY_TENANT_ROLE_MAP[legacy_or_canonical_role]
        return canon, list(groups), False
    return legacy_or_canonical_role, [], legacy_or_canonical_role in PLATFORM_ROLES


def _validate_profile_coverage():
    persisted_roles = {value for value, _label in ROLE_CHOICES}
    seeded_roles = {
        _canonical_demo_spec(username, role, is_superuser)[0]
        for username, role, is_superuser in DEMO_ACCOUNTS
    }
    if not persisted_roles.issubset(seeded_roles | {"operations_manager"}):
        raise CommandError(
            "Demo account profiles do not cover the current canonical User.role values."
        )
    if sum(is_superuser for _username, _role, is_superuser in DEMO_ACCOUNTS) != 1:
        raise CommandError("Exactly one demo account must be a Django superuser.")


def _credential_text(accounts):
    lines = [
        CREDENTIALS_HEADER,
        "# Local development accounts. This file is ignored by Git.",
        "# Keep your Windows file ACL restricted to your own user account.",
        "# username | role | email | password/status",
    ]
    for username, role, email, password in accounts:
        lines.append(f"{username} | {role} | {email} | {password}")
    return "\n".join(lines) + "\n"


def _read_credentials_file(path):
    rows = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = [value.strip() for value in line.split("|", maxsplit=3)]
        if len(parts) != 4:
            raise CommandError("The demo credentials file has an invalid row.")
        username, role, email, password_or_status = parts
        if username in rows:
            raise CommandError("The demo credentials file contains duplicate users.")
        rows[username] = (role, email, password_or_status)

    expected = {
        username: (role, f"{username}@{DEMO_EMAIL_DOMAIN}")
        for username, role, _is_superuser in DEMO_ACCOUNTS
    }
    if set(rows) != set(expected):
        raise CommandError(
            "The demo credentials file does not match the current demo account profiles."
        )
    for username, (role, email, _password_or_status) in rows.items():
        canon_expected = _canonical_demo_spec(username, expected[username][0], False)[0]
        accepted_roles = {expected[username][0], canon_expected}
        if role not in accepted_roles or email.lower() != expected[username][1].lower():
            raise CommandError(
                f"The demo credentials file has an unexpected profile for {username}."
            )
    return rows


def _write_new_credentials_file(path, contents):
    descriptor = os.open(
        path,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        stat.S_IRUSR | stat.S_IWUSR,
    )
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as file:
            file.write(contents)
            file.flush()
            os.fsync(file.fileno())
        os.chmod(path, stat.S_IRUSR | stat.S_IWUSR)
    except Exception:
        try:
            os.close(descriptor)
        except OSError:
            pass
        path.unlink(missing_ok=True)
        raise


def _write_replacement_credentials_file(path, contents):
    temporary_path = path.with_name(f".{path.name}.{secrets.token_hex(8)}.tmp")
    try:
        _write_new_credentials_file(temporary_path, contents)
    except OSError as exc:
        raise CommandError("Could not stage the replacement credentials file.") from exc
    return temporary_path


class Command(BaseCommand):
    help = "Create development-only demo users without resetting existing passwords."

    def add_arguments(self, parser):
        parser.add_argument(
            "--credentials-file",
            help="Credentials file path (defaults to docs/local_demo_credentials.txt).",
        )
        parser.add_argument(
            "--reset-passwords",
            action="store_true",
            help="Generate new passwords for matching demo accounts and replace their local file.",
        )

    def handle(self, *args, **options):
        if (
            not settings.DEBUG
            or os.getenv("DEMO_USERS_ENABLED", "").lower() != "true"
        ):
            raise CommandError(
                "Demo users require DEBUG=True and the explicit "
                "DEMO_USERS_ENABLED=true development opt-in."
            )

        _validate_profile_coverage()
        User = get_user_model()
        requested_credentials_path = Path(
            options["credentials_file"]
            or os.getenv("FISHERP_DEMO_CREDENTIALS_FILE")
            or Path(settings.BASE_DIR).parent.parent
            / "docs"
            / "local_demo_credentials.txt"
        ).expanduser()
        if requested_credentials_path.is_symlink():
            raise CommandError("The credentials-file path must not be a symbolic link.")
        credentials_path = requested_credentials_path.resolve()
        credentials_path.parent.mkdir(parents=True, exist_ok=True)

        existing_file = credentials_path.exists()
        existing_credentials = None
        if existing_file:
            contents = credentials_path.read_text(encoding="utf-8")
            if not contents.startswith(CREDENTIALS_HEADER):
                raise CommandError(
                    "The credentials file already exists and is not a recognized demo file; "
                    "it will not be overwritten."
                )
            existing_credentials = _read_credentials_file(credentials_path)
            if not options["reset_passwords"]:
                self._report_existing_accounts(User, existing_credentials)
                return

        generated_passwords = {}
        while len(generated_passwords) < len(DEMO_ACCOUNTS):
            password = secrets.token_urlsafe(36)
            if password not in generated_passwords.values():
                username = next(
                    username
                    for username, _role, _is_superuser in DEMO_ACCOUNTS
                    if username not in generated_passwords
                )
                generated_passwords[username] = password
        account_rows = []
        created_count = 0
        updated_count = 0
        skipped_count = 0
        temporary_credentials_path = None
        created_credentials_path = False

        try:
            with transaction.atomic():
                company, _ = Company.objects.get_or_create(
                    slug=DEMO_COMPANY_SLUG,
                    defaults={
                        "name": DEMO_COMPANY_NAME,
                        "industry_type": "seafood_retail",
                        "is_active": True,
                        "is_verified": True,
                    },
                )
                if company.name != DEMO_COMPANY_NAME:
                    raise CommandError(
                        f"Company slug {DEMO_COMPANY_SLUG!r} belongs to another organization."
                    )
                if not company.is_active or not company.is_verified:
                    raise CommandError(
                        "The existing demo company is inactive or unverified; "
                        "it was not changed."
                    )

                for username, raw_role, is_superuser in DEMO_ACCOUNTS:
                    canonical_role, groups, is_platform = _canonical_demo_spec(username, raw_role, is_superuser)
                    email = f"{username}@{DEMO_EMAIL_DOMAIN}"
                    by_username = User.objects.filter(username=username).first()
                    by_email = User.objects.filter(email__iexact=email).first()
                    if by_username and by_email and by_username.pk != by_email.pk:
                        raise CommandError(
                            f"Demo account identity conflict for {username}; no changes were committed."
                        )
                    user = by_username or by_email
                    if user and user.is_superuser and not is_superuser:
                        raise CommandError(
                            f"Refusing to demote existing superuser {username}; "
                            "no changes were committed."
                        )
                    if user and (
                        user.username != username
                        or (user.email or "").lower() != email.lower()
                    ):
                        raise CommandError(
                            f"Username or email {username!r} is already owned by another account; "
                            "no changes were committed."
                        )

                    created = user is None
                    if created:
                        user = User(username=username, email=email)
                    changed = created or any(
                        (
                            user.email != email,
                            user.role != canonical_role,
                            list(user.permission_groups or []) != groups,
                            user.company_id != (None if is_platform else company.pk),
                            not user.is_active,
                            user.is_superuser != is_superuser,
                        )
                    )
                    user.email = email
                    user.role = canonical_role
                    user.permission_groups = groups
                    user.legacy_role = raw_role
                    user.company = None if is_platform else company
                    user.is_active = True
                    user.is_superuser = is_superuser
                    if created or options["reset_passwords"]:
                        user.set_password(generated_passwords[username])
                    user.save()

                    if created:
                        created_count += 1
                        password_entry = generated_passwords[username]
                    elif changed:
                        updated_count += 1
                        password_entry = (
                            generated_passwords[username]
                            if options["reset_passwords"]
                            else "NOT RESET - use the existing private password"
                        )
                    elif options["reset_passwords"]:
                        updated_count += 1
                        password_entry = generated_passwords[username]
                    else:
                        skipped_count += 1
                        password_entry = (
                            "NOT RESET - use the existing private password"
                        )
                    account_rows.append((username, canonical_role, email, password_entry))

                owner = User.objects.get(username="owner_demo")
                if company.admin_id is None:
                    company.admin = owner
                    company.save(update_fields=["admin"])

                credential_contents = _credential_text(account_rows)
                if existing_file:
                    temporary_credentials_path = _write_replacement_credentials_file(
                        credentials_path,
                        credential_contents,
                    )
                else:
                    _write_new_credentials_file(
                        credentials_path,
                        credential_contents,
                    )
                    created_credentials_path = True

            if temporary_credentials_path:
                os.replace(temporary_credentials_path, credentials_path)
                os.chmod(
                    credentials_path,
                    stat.S_IRUSR | stat.S_IWUSR,
                )
                temporary_credentials_path = None
        except Exception:
            if created_credentials_path:
                credentials_path.unlink(missing_ok=True)
            if temporary_credentials_path:
                temporary_credentials_path.unlink(missing_ok=True)
            raise

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo users processed: {created_count} created, "
                f"{updated_count} updated, {skipped_count} skipped, "
                "0 failed. No passwords were written to console output."
            )
        )
        self.stdout.write(f"Credentials saved to {credentials_path}")
        self.stdout.write(
            "Development/demo only. Do not deploy these accounts to production."
        )

    def _report_existing_accounts(self, User, credentials):
        company = Company.objects.filter(slug=DEMO_COMPANY_SLUG).first()
        if not company or company.name != DEMO_COMPANY_NAME:
            raise CommandError(
                "The credentials file exists, but the expected demo company is missing."
            )
        if not company.is_active or not company.is_verified:
            raise CommandError(
                "The credentials file exists, but the demo company is inactive or unverified."
            )

        verified_passwords = 0
        unavailable_passwords = 0
        for username, raw_role, is_superuser in DEMO_ACCOUNTS:
            canonical_role, _groups, is_platform = _canonical_demo_spec(username, raw_role, is_superuser)
            try:
                user = User.objects.get(
                    username=username,
                    email=f"{username}@{DEMO_EMAIL_DOMAIN}",
                )
            except User.DoesNotExist as exc:
                raise CommandError(
                    "The credentials file already exists and a demo account is missing; "
                    "no database changes were made. Use --reset-passwords only "
                    "after reviewing the impact."
                ) from exc
            expected_company_id = None if is_platform else company.pk
            expected_is_staff = (
                is_superuser
                or canonical_role in {"platform_superadmin", "platform_support", "platform_operations", "owner", "organization_admin"}
            )
            if (
                user.role != canonical_role
                or not user.is_active
                or user.is_superuser != is_superuser
                or user.is_staff != expected_is_staff
                or user.is_platform_user != is_platform
                or user.company_id != expected_company_id
            ):
                raise CommandError(
                    "Demo account state does not match the existing credentials file; "
                    "no database changes were made."
                )
            stored_password = credentials[username][2]
            if (
                stored_password != "NOT RESET - use the existing private password"
                and not user.check_password(stored_password)
            ):
                raise CommandError(
                    f"The stored demo credential for {username} does not authenticate. "
                    "No passwords or database records were changed."
                )
            if stored_password == "NOT RESET - use the existing private password":
                unavailable_passwords += 1
            else:
                verified_passwords += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo accounts verified: {len(DEMO_ACCOUNTS)}; "
                f"credentials hash-checked: {verified_passwords}; "
                f"passwords unavailable for {unavailable_passwords}. "
                "Credentials and database records were left unchanged."
            )
        )
