"""
Test-specific Django settings.

Overrides production settings for the automated test suite:
- Provides a default SECRET_KEY so tests run without a .env file
- Sets DEBUG=True to disable SECURE_SSL_REDIRECT and HSTS
- Explicitly disables SSL enforcement for HTTP test clients

Usage: set DJANGO_SETTINGS_MODULE=config.settings_test before running pytest,
or use the pytest.ini DJANGO_SETTINGS_MODULE directive.
"""
import os
from django.core.exceptions import ImproperlyConfigured

# Provide test-only Django defaults. Database credentials must come from the
# environment or an ignored local .env file.
os.environ.setdefault(
    "SECRET_KEY",
    "django-insecure-test-only-not-for-production-change-this-before-deploying",
)
os.environ.setdefault("DEBUG", "True")
os.environ.setdefault("DB_NAME", "fisherp_test")
os.environ.setdefault("DB_HOST", "localhost")
os.environ.setdefault("DB_PORT", "5432")

from config.settings import *  # noqa: E402, F401, F403  # keep after env defaults

# ---- Force safe test values regardless of .env contents ----
DEBUG = True
SECRET_KEY = os.environ["SECRET_KEY"]
TEST_DB_NAME = os.getenv("TEST_DB_NAME", "test_fisherp_db").strip()
TEST_DB_USER = os.getenv("TEST_DB_USER", "").strip()
TEST_DB_PASSWORD = os.getenv("TEST_DB_PASSWORD", "")

if not TEST_DB_USER or not TEST_DB_PASSWORD:
    raise ImproperlyConfigured(
        "Set TEST_DB_USER and TEST_DB_PASSWORD to an isolated test-only database role."
    )
if not TEST_DB_NAME or TEST_DB_NAME == os.getenv("DB_NAME"):
    raise ImproperlyConfigured(
        "TEST_DB_NAME must identify a database separate from DB_NAME."
    )

# Allow Django's test client host & isolate OAuth test origins from host .env vars.
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]
GOOGLE_OAUTH_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]

# Use PostgreSQL for tests to match production database behavior.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": TEST_DB_NAME,
        "USER": TEST_DB_USER,
        "PASSWORD": TEST_DB_PASSWORD,
        "HOST": os.environ["DB_HOST"],
        "PORT": os.environ["DB_PORT"],
        "TEST": {"NAME": TEST_DB_NAME},
        "CONN_MAX_AGE": 0,
        "OPTIONS": {
            "connect_timeout": 10,
            "application_name": "fisherp_test",
            "sslmode": os.getenv("DB_SSLMODE", "disable"),
        },
    }
}
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "fisherp-test-cache",
    }
}
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

# Disable throttling for test execution to avoid intermittent 429 failures.
REST_FRAMEWORK = {
    "EXCEPTION_HANDLER": "rest_framework.views.exception_handler",
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "saas_platform.accounts.custom_jwt.CustomJWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_THROTTLE_CLASSES": [],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "50/hour",
        "user": "500/hour",
        "login": "5/min",
        "impersonate": "100000/hour",
    },
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

# Disable SSL enforcement so HTTP test clients don't get 301 redirects
SECURE_SSL_REDIRECT = False
SECURE_HSTS_SECONDS = 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
DEBUG_PROPAGATE_EXCEPTIONS = True
