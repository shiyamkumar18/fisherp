from django.db import transaction
from django.core.exceptions import ValidationError
from business.trading.models import PurchaseBatch, PurchaseBatchHistory
from services.trading.inventory_service import InventoryService
from services.base import BaseService

class PurchaseBatchService(BaseService):
    
    @transaction.atomic
    def create_purchase_batch(self, validated_data):
        """
        Creates a new PurchaseBatch and initializes inventory.
        Handles atomic transaction.
        """
        # Create the purchase batch instance
        batch = PurchaseBatch(**validated_data)
        
        # Trigger model validation and calculation
        batch.full_clean()
        batch.save()
        
        # Track history
        PurchaseBatchHistory.objects.create(
            batch=batch,
            changed_by=self.user,
            action='created',
            changes={},
            notes="Batch created"
        )
        
        # Now automatically create inventory for this batch
        inventory_service = InventoryService(user=self.user, request=getattr(self, 'request', None))
        inventory_data = {
            'purchase_batch': batch,
            'fish': batch.fish,
            'initial_packages': batch.number_of_packages,
            'remaining_packages': batch.number_of_packages,
            'initial_weight_kg': batch.total_weight,
            'remaining_weight_kg': batch.total_weight,
            'status': 'in_stock',
            'company': batch.company,
            'tenant': batch.tenant,
            'created_by': batch.created_by,
            'updated_by': batch.created_by
        }
        inventory_service.create_inventory(inventory_data)
        
        return batch

    @transaction.atomic
    def update_purchase_batch(self, instance, validated_data):
        """
        Updates an existing PurchaseBatch.
        Locks PurchaseBatch before Inventory to match SaleService lock ordering and prevent races.
        """
        locked_instance = PurchaseBatch.all_objects.select_for_update().get(pk=instance.pk)
        old_packages = locked_instance.number_of_packages
        old_weight = locked_instance.total_weight

        # Keep track of changes
        changes = {}
        for attr, value in validated_data.items():
            old_val = getattr(locked_instance, attr)
            if old_val != value:
                changes[attr] = {'old': str(old_val), 'new': str(value)}
            setattr(locked_instance, attr, value)

        locked_instance.full_clean()
        locked_instance.save()
        instance = locked_instance
        
        if changes:
            PurchaseBatchHistory.objects.create(
                batch=instance,
                changed_by=self.user,
                action='updated',
                changes=changes,
                notes="Batch updated"
            )
        
        # Sync inventory if necessary
        if instance.number_of_packages != old_packages:
            packages_diff = instance.number_of_packages - old_packages
            weight_diff = instance.total_weight - old_weight

            from business.trading.models import Inventory, StockMovement
            inventory = Inventory.all_objects.select_for_update().filter(purchase_batch=instance, is_deleted=False).first()
            if inventory is not None:
                inventory.adjust_stock(
                    packages_delta=packages_diff,
                    weight_delta=weight_diff,
                    movement_type='correction',
                )
                StockMovement.objects.create(
                    fish=instance.fish,
                    purchase_batch=instance,
                    inventory=inventory,
                    movement_type='correction',
                    quantity_packages=packages_diff,
                    weight_kg=weight_diff,
                    notes=f"PurchaseBatch {instance.id} updated packages from {old_packages} to {instance.number_of_packages}",
                    company=instance.company,
                    tenant=instance.tenant,
                )

        return instance
