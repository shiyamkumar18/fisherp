from . import python_polyfills
from . import unittest_polyfills

try:
    from business.trading.celery import app as celery_app
except Exception:  # pragma: no cover - optional if celery unavailable during static inspection
    celery_app = None

__all__ = ("celery_app",)
