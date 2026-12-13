"""Re-runnable verification harness for docs/CODE_REVIEW.md.

Asserts the findings against the *live* settings module and models, so the review can be
reproduced after a change. Run with the project venv, from anywhere:

    python scripts/verify_review_findings.py

Exit code is 0 even when assertions fail; read the CONFIRMED / NOT REPRO summary.
"""

import os
import sys
import importlib

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)
os.chdir(BACKEND_DIR)

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
os.environ.setdefault("SECRET_KEY", "dummy-secret-key-for-local-verification-only-0123456789")
os.environ.setdefault("DB_NAME", "fisherp")
os.environ.setdefault("DB_USER", "fisherp")
os.environ.setdefault("DB_PASSWORD", "fisherp")
os.environ.setdefault("DB_HOST", "localhost")
os.environ.setdefault("DEBUG", "True")

import django

django.setup()

from django.conf import settings

CONFIRMED = []
NOT_REPRODUCED = []


def check(label, condition, detail=""):
    (CONFIRMED if condition else NOT_REPRODUCED).append(label)
    prefix = "CONFIRMED   " if condition else "NOT REPRO   "
    print(prefix + label + (("  ::  " + detail) if detail else ""))


print("=" * 78)
print("P0-5: duplicate settings blocks - the second silently wins")
print("=" * 78)
rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
print("effective DEFAULT_THROTTLE_RATES  :", rates)
check(
    "P0-5a effective throttle rates come from the BOTTOM block (anon=100/day), not the top (anon=50/hour)",
    rates.get("anon") == "100/day" and rates.get("user") == "1000/day",
    "anon=%s user=%s login=%s" % (rates.get("anon"), rates.get("user"), rates.get("login")),
)
cors = settings.CORS_ALLOWED_ORIGINS
print("effective CORS_ALLOWED_ORIGINS    :", cors)
check(
    "P0-5b effective CORS list is the BOTTOM block (contains :3000 and :8000)",
    "http://localhost:3000" in cors and "http://localhost:8000" in cors,
    str(cors),
)
print("CSRF_TRUSTED_ORIGINS              :", settings.CSRF_TRUSTED_ORIGINS)

print()
print("=" * 78)
print("P0-3: RolePermission.objects.filter(role=<TenantRole>)")
print("=" * 78)
from saas_platform.permissions.models import RolePermission, TenantRole, Role

print("RolePermission.role targets:", RolePermission._meta.get_field("role").related_model.__name__)

# TenantRole.__str__ touches self.tenant (a DB query), which fails first and masks the
# real error. Give it a harmless repr so the FK type check is what actually runs.
TenantRole.__str__ = lambda self: "TenantRole(pk=%s)" % (self.pk,)
tenant_role_obj = TenantRole(pk=1, tenant_id=1, role_id=1)

try:
    qs = RolePermission.objects.filter(
        role=tenant_role_obj, permission__module="sales", permission__action="view", allowed=True
    )
    sql = str(qs.query)
    print("NO EXCEPTION. SQL was built:", sql)
    check("P0-3 filter raises when given a TenantRole", False, "queryset built without error")
except Exception as exc:  # noqa: BLE001
    print("%s: %s" % (type(exc).__name__, exc))
    check(
        "P0-3 filter raises when given a TenantRole (so except Exception: pass skips the matrix)",
        True,
        type(exc).__name__,
    )

# Also exercise the exact expression used by check_module_permission().
from saas_platform.accounts.permissions.base import check_module_permission


class FakeUser:
    is_authenticated = True
    is_platform_user = False
    is_tenant_admin = False
    granular_permissions = {}
    role = "trader"
    tenant_role = tenant_role_obj


result = check_module_permission(FakeUser(), "financials", "view")
print("check_module_permission(FakeUser with tenant_role, 'financials', 'view') ->", result)
check(
    "P0-3 check_module_permission swallows the error and answers from legacy_defaults "
    "(trader is NOT in legacy financials list, so False) - matrix never consulted",
    result is False,
    "legacy path returned %r" % (result,),
)

print()
print("=" * 78)
print("P1-2: root-level scripts importable, shadowing real module names")
print("=" * 78)
for name in ("fuzzywuzzy", "exceptions", "fix_test_runner", "fix_models", "check_imports"):
    try:
        mod = importlib.import_module(name)
        src = str(getattr(mod, "__file__", "?"))
        print("%-16s -> %s" % (name, src))
        if name in ("fuzzywuzzy", "exceptions", "fix_test_runner"):
            check(
                "P1-2 %s resolves to a backend-root file" % name,
                src.replace("\\", "/").endswith("backend/%s.py" % name),
                src,
            )
    except Exception as exc:  # noqa: BLE001
        print("%-16s -> IMPORT FAILED: %s" % (name, exc))

print()
print("=" * 78)
print("P0-6: APIError is imported from the root shadow module")
print("=" * 78)
try:
    import exceptions as root_exceptions

    print("exceptions.__file__ :", root_exceptions.__file__)
    print("exceptions.APIError :", getattr(root_exceptions, "APIError", None))
    check(
        "P0-6 config.exceptions imports APIError from the root shadow file",
        str(root_exceptions.__file__).replace("\\", "/").endswith("backend/exceptions.py"),
        str(root_exceptions.__file__),
    )
except Exception as exc:  # noqa: BLE001
    print("import exceptions failed:", exc)

print()
print("=" * 78)
print("P1-1: SHARED_APPS / TENANT_APPS are not real django-tenants lists")
print("=" * 78)
for pkg in ("django_tenants", "tenant_schemas"):
    try:
        importlib.import_module(pkg)
        print("%s: INSTALLED" % pkg)
    except ImportError:
        print("%s: not installed" % pkg)
print("SHARED_APPS:", getattr(settings, "SHARED_APPS", None))
print("TENANT_APPS:", getattr(settings, "TENANT_APPS", None))
check(
    "P1-1 TENANT_APPS contains third-party libraries",
    "rest_framework" in settings.TENANT_APPS and "corsheaders" in settings.TENANT_APPS,
    "rest_framework and corsheaders present",
)

print()
print("=" * 78)
print("P0-4: middleware ordering and JWT visibility")
print("=" * 78)
for i, mw in enumerate(settings.MIDDLEWARE):
    print("  %2d: %s" % (i, mw))
perm_idx = settings.MIDDLEWARE.index(
    "saas_platform.permissions.middleware.PermissionCheckMiddleware"
)
auth_idx = settings.MIDDLEWARE.index(
    "django.contrib.auth.middleware.AuthenticationMiddleware"
)
check(
    "P0-4 PermissionCheckMiddleware runs after AuthenticationMiddleware (sees AnonymousUser for JWT traffic)",
    perm_idx > auth_idx,
    "perm@%d auth@%d" % (perm_idx, auth_idx),
)

from saas_platform.permissions.models import Permission

print("Permission.Action values:", [c[0] for c in Permission.Action.choices])
mw_path = os.path.join("saas_platform", "permissions", "middleware.py")
with open(mw_path, encoding="utf-8") as fh:
    mw_src = fh.read()
check(
    "P0-4b middleware never emits the 'create' action",
    'action = "create"' not in mw_src and "action = 'create'" not in mw_src,
    'no "create" branch in middleware.py',
)

print()
print("=" * 78)
print("P1-4: pytest testpaths point at directories that do not exist")
print("=" * 78)
for path in ("accounts", "trading", "dashboard", "subscriptions", "companies", "health", "tests"):
    print("  %-15s exists=%s" % (path, os.path.isdir(path)))
check(
    "P1-4 at least one pytest testpath is missing at backend root",
    not os.path.isdir("accounts"),
    "accounts/ does not exist",
)

print()
print("=" * 78)
print("TEST_RUNNER points at a root-level script")
print("=" * 78)
print("TEST_RUNNER =", settings.TEST_RUNNER)
try:
    from django.utils.module_loading import import_string

    runner = import_string(settings.TEST_RUNNER)
    print("resolved:", runner, "from", sys.modules[runner.__module__].__file__)
except Exception as exc:  # noqa: BLE001
    print("resolve failed:", exc)

print()
print("=" * 78)
print("SUMMARY")
print("=" * 78)
print("confirmed: %d" % len(CONFIRMED))
for item in CONFIRMED:
    print("  + " + item)
print("not reproduced: %d" % len(NOT_REPRODUCED))
for item in NOT_REPRODUCED:
    print("  - " + item)
