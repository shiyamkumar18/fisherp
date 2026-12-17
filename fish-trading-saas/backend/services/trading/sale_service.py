from decimal import Decimal
from django.utils import timezone
from django.db import transaction
from django.core.exceptions import ValidationError
from ..base import BaseService
from business.trading.models import Sale, Payment, Inventory
from business.trading.helpers import _user_company

class SaleService(BaseService):
    def __init__(self, user):
        super().__init__(user)
    
    @transaction.atomic
    def create_sale(self, data):
        """Create sale with scoping, row-level batch/inventory locking, and atomic guarantees."""
        from business.trading.models import PurchaseBatch

        data.setdefault('status', 'approved')
        company = data.get('company')
        if not company:
            from business.trading.helpers import _user_company
            company = _user_company(self.user)
            data['company'] = company
            data['tenant'] = self.user

        # Extract non-model fields if any
        data.pop('inventory_id', None)
        data.pop('qty', None)

        batch_obj = data.get('batch')
        batch_id = getattr(batch_obj, 'pk', None) or data.get('batch_id')
        if batch_id:
            locked_batch = PurchaseBatch.all_objects.select_for_update().get(pk=batch_id)
            data['batch'] = locked_batch
            if not data.get('branch') and not data.get('branch_id') and locked_batch.branch_id:
                data['branch_id'] = locked_batch.branch_id
            Inventory.all_objects.select_for_update().filter(purchase_batch_id=locked_batch.pk).first()

        sale = Sale(**data)
        sale.full_clean()
        sale.save()
        
        # Trigger explicit stock deduction if applicable
        ACTIVE_STATES = ['approved', 'paid', 'partial', 'overdue']
        if sale.status in ACTIVE_STATES and not getattr(sale, 'is_deleted', False):
            from services.trading.inventory_service import InventoryService
            InventoryService(self.user).deduct_stock_for_sale(sale)
            
        # Recalculate credit metrics
        if sale.buyer and sale.tenant:
            from services.trading.credit_service import CreditService
            CreditService(sale.tenant).calculate_buyer_metrics(sale.buyer)
            
        return sale
    
    @transaction.atomic
    def update_sale(self, instance, data):
        """Atomic update with row-level lock and stock synchronization."""
        from business.trading.models import PurchaseBatch

        locked_instance = Sale.all_objects.select_for_update().get(pk=instance.pk)
        batch_id = getattr(data.get('batch'), 'pk', None) or data.get('batch_id') or locked_instance.batch_id
        if batch_id:
            PurchaseBatch.all_objects.select_for_update().filter(pk=batch_id).first()

        old_status = locked_instance.status
        old_is_deleted = getattr(locked_instance, 'is_deleted', False)

        for field, value in data.items():
            setattr(locked_instance, field, value)
        locked_instance.full_clean()
        locked_instance.save()
        instance = locked_instance
        
        # Determine stock movement needs
        ACTIVE_STATES = ['approved', 'paid', 'partial', 'overdue']
        new_status = instance.status
        new_is_deleted = getattr(instance, 'is_deleted', False)
        
        was_active = old_status in ACTIVE_STATES and not old_is_deleted
        is_active = new_status in ACTIVE_STATES and not new_is_deleted
        
        from services.trading.inventory_service import InventoryService
        inv_service = InventoryService(self.user)
        
        if not was_active and is_active:
            inv_service.deduct_stock_for_sale(instance)
        elif was_active and not is_active:
            movement_type = 'return' if new_status == 'returned' else 'correction'
            inv_service.restore_stock_for_sale(instance, movement_type=movement_type)
            
        # Recalculate credit metrics
        if instance.buyer and instance.tenant:
            from services.trading.credit_service import CreditService
            CreditService(instance.tenant).calculate_buyer_metrics(instance.buyer)
            
        return instance
    
    @transaction.atomic
    def record_payment(self, sale, amount, payment_date=None, reference=''):
        """Record payment for sale."""
        amount = Decimal(str(amount))
        if amount <= 0:
            raise ValidationError({'amount': 'Payment amount must be greater than 0.'})

        locked_sale = Sale.objects.select_for_update().get(pk=sale.pk)
        payment = Payment.objects.create(
            payment_type='sale',
            payment_mode='bank_transfer',  # default
            amount=amount,
            date=payment_date or timezone.now().date(),
            sale=locked_sale,
            reference_number=reference,
            processed_by=self.user,
            tenant=locked_sale.tenant,
            company=locked_sale.company,
            buyer=locked_sale.buyer,
            notes=f'Payment for sale {locked_sale.invoice_number}'
        )

        locked_sale.amount_received = (locked_sale.amount_received or Decimal('0.00')) + amount
        locked_sale.save()
        locked_sale.refresh_from_db(fields=['amount_received', 'pending_amount', 'payment_status'])

        sale.amount_received = locked_sale.amount_received
        sale.pending_amount = locked_sale.pending_amount
        sale.payment_status = locked_sale.payment_status
        return payment
    
    def mark_delivered(self, sale, delivered_by=None):
        """Mark as delivered."""
        sale.delivery_status = 'delivered'
        sale.delivery_confirmed_at = timezone.now()
        
        if not delivered_by:
            delivered_by = "System"
            if self.user:
                try:
                    delivered_by = self.user.get_full_name() or self.user.username
                except AttributeError:
                    pass
        
        sale.delivered_by = delivered_by
        sale.save()
    
    @transaction.atomic
    def process_return(self, sale, return_date, reason, refund_amount=0):
        """Process return atomically, restore batch/inventory stock, record refund, and update buyer credit."""
        ACTIVE_STATES = ['approved', 'paid', 'partial', 'overdue']
        locked_sale = Sale.all_objects.select_for_update().get(pk=sale.pk)

        if locked_sale.is_returned or locked_sale.status == 'returned':
            raise ValidationError({'sale': 'This sale has already been returned.'})

        refund_dec = Decimal(str(refund_amount or 0))
        if refund_dec < 0:
            raise ValidationError({'refund_amount': 'Refund amount cannot be negative.'})

        was_active = locked_sale.status in ACTIVE_STATES and not getattr(locked_sale, 'is_deleted', False)

        locked_sale.is_returned = True
        locked_sale.return_date = return_date or timezone.localdate()
        locked_sale.return_reason = reason
        locked_sale.refund_amount = refund_dec
        locked_sale.save()

        if was_active:
            from services.trading.inventory_service import InventoryService
            InventoryService(self.user).restore_stock_for_sale(locked_sale, movement_type='return')

        if refund_dec > 0:
            Payment.objects.create(
                payment_type='refund',
                payment_mode='cash',
                amount=refund_dec,
                date=locked_sale.return_date,
                sale=locked_sale,
                buyer=locked_sale.buyer,
                company=locked_sale.company,
                tenant=locked_sale.tenant,
                processed_by=self.user,
                status='paid',
                notes=f"Refund for returned sale {locked_sale.invoice_number}: {reason}".strip(),
            )

        if locked_sale.buyer and locked_sale.tenant:
            from services.trading.credit_service import CreditService
            CreditService(locked_sale.tenant).calculate_buyer_metrics(locked_sale.buyer)

        sale.is_returned = locked_sale.is_returned
        sale.return_date = locked_sale.return_date
        sale.return_reason = locked_sale.return_reason
        sale.refund_amount = locked_sale.refund_amount
        sale.status = locked_sale.status
        sale.payment_status = locked_sale.payment_status
        return locked_sale

    @transaction.atomic
    def soft_delete_sale(self, sale):
        """Soft-delete a sale atomically and restore inventory if it was deducted."""
        ACTIVE_STATES = ['approved', 'paid', 'partial', 'overdue']
        locked_sale = Sale.all_objects.select_for_update().get(pk=sale.pk)
        was_active = locked_sale.status in ACTIVE_STATES and not getattr(locked_sale, 'is_deleted', False) and not locked_sale.is_returned

        locked_sale.is_deleted = True
        locked_sale.save(update_fields=['is_deleted'])

        if was_active:
            from services.trading.inventory_service import InventoryService
            InventoryService(self.user).restore_stock_for_sale(locked_sale, movement_type='correction')

        if locked_sale.buyer and locked_sale.tenant:
            from services.trading.credit_service import CreditService
            CreditService(locked_sale.tenant).calculate_buyer_metrics(locked_sale.buyer)

        return locked_sale
    
    def get_queryset(self):
        """Scoped sales for user."""
        from business.trading.models import Sale
        manager = getattr(Sale, 'objects')
        return manager.for_user(self.user)
