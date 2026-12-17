import logging
from django.core.cache import cache
from django.db import transaction
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver

from business.trading.models import Sale, PurchaseBatch, Payment, Inventory, Buyer, Supplier, MarketFishPrice
from business.dashboard.tasks import trigger_incremental_rollup_update

logger = logging.getLogger(__name__)


def get_dashboard_cache_version(company_id):
    """Return the current tenant-scoped cache version integer."""
    if not company_id:
        return 1
    key = f"dash_ver_{company_id}"
    ver = cache.get(key)
    if ver is None:
        cache.add(key, 1, timeout=None)
        ver = cache.get(key) or 1
    return ver


def bump_dashboard_cache_version(company_id):
    """Atomically advance tenant dashboard cache version to invalidate all tenant analytics."""
    if not company_id:
        return
    key = f"dash_ver_{company_id}"
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 2, timeout=None)
    except Exception:
        cache.set(key, (cache.get(key) or 1) + 1, timeout=None)
    cache.delete(f"dashboard_tenant_admin_{company_id}")


def _on_business_change(company_id, entity_type=None, date_str=None):
    if not company_id:
        return

    # Bump tenant cache version right away so uncommitted TestCase reads & post-write checks stay consistent,
    # and also bump on commit for concurrent readers.
    bump_dashboard_cache_version(company_id)

    def _run():
        bump_dashboard_cache_version(company_id)
        if entity_type and date_str:
            lock_key = f"rollup_debounce_{company_id}_{entity_type}_{date_str}"
            if cache.add(lock_key, 1, timeout=3):
                try:
                    trigger_incremental_rollup_update.delay(company_id, entity_type, date_str)
                except Exception as exc:
                    logger.warning("Skipped async rollup dispatch (%s): %s", entity_type, exc)

    transaction.on_commit(_run)


@receiver([post_save, post_delete], sender=Sale)
def handle_sale_change(sender, instance, **kwargs):
    company_id = getattr(instance, 'company_id', None)
    if company_id:
        date_str = instance.date.strftime('%Y-%m-%d') if getattr(instance, 'date', None) else None
        _on_business_change(company_id, 'sale', date_str)


@receiver([post_save, post_delete], sender=PurchaseBatch)
def handle_purchase_change(sender, instance, **kwargs):
    company_id = getattr(instance, 'company_id', None)
    if company_id:
        date_str = instance.date.strftime('%Y-%m-%d') if getattr(instance, 'date', None) else None
        _on_business_change(company_id, 'purchase', date_str)


@receiver([post_save, post_delete], sender=Payment)
def handle_payment_change(sender, instance, **kwargs):
    _on_business_change(getattr(instance, 'company_id', None))


@receiver([post_save, post_delete], sender=Inventory)
def handle_inventory_change(sender, instance, **kwargs):
    company_id = getattr(instance, 'company_id', None)
    if company_id:
        from django.utils import timezone
        date_str = timezone.now().date().strftime('%Y-%m-%d')
        _on_business_change(company_id, 'inventory', date_str)


@receiver([post_save, post_delete], sender=Buyer)
@receiver([post_save, post_delete], sender=Supplier)
@receiver([post_save, post_delete], sender=MarketFishPrice)
def handle_reference_change(sender, instance, **kwargs):
    _on_business_change(getattr(instance, 'company_id', None))
