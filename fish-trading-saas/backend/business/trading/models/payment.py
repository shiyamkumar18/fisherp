from decimal import Decimal
import uuid
from datetime import datetime
from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError, ObjectDoesNotExist
from django.core.validators import FileExtensionValidator

from .purchase_batch import PurchaseBatch
from .sale import Sale
from .supplier import Supplier
from .buyer import Buyer
from services.base import CompanyManager


class Payment(models.Model):
    PAYMENT_TYPE_CHOICES = [
        ('purchase', 'Purchase Payment'),
        ('sale', 'Sale Payment'),
        ('refund', 'Refund'),
        ('advance', 'Advance Payment'),
        ('credit', 'Credit Repayment'),
    ]
    PAYMENT_MODE_CHOICES = [
        ('cash', 'Cash'),
        ('bank_transfer', 'Bank Transfer'),
        ('cheque', 'Cheque'),
        ('upi', 'UPI'),
        ('card', 'Card'),
        ('credit', 'Credit'),
    ]

    payment_type = models.CharField(max_length=15, choices=PAYMENT_TYPE_CHOICES)
    payment_mode = models.CharField(max_length=15, choices=PAYMENT_MODE_CHOICES, default='cash')
    purchase_batch = models.ForeignKey(PurchaseBatch, on_delete=models.CASCADE, null=True, blank=True, related_name='payments')
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, null=True, blank=True, related_name='payments')
    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, null=True, blank=True, related_name='payments')
    buyer = models.ForeignKey(Buyer, on_delete=models.CASCADE, null=True, blank=True, related_name='payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    date = models.DateField(default=timezone.localdate)
    reference_number = models.CharField(max_length=100, blank=True, null=True, help_text="Cheque/Transaction ID")
    bank_name = models.CharField(max_length=100, blank=True, null=True)
    account_number = models.CharField(max_length=50, blank=True, null=True)
    is_cleared = models.BooleanField(default=True, help_text="For cheques - has it cleared?")
    cleared_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, null=True)
    receipt_number = models.CharField(max_length=50, unique=True, blank=True, null=True)
    receipt_image = models.FileField(
        upload_to='payment_receipts/%Y/%m/', blank=True, null=True,
        validators=[FileExtensionValidator(allowed_extensions=['jpg', 'jpeg', 'png', 'webp', 'pdf'])]
    )
    
    # Lifecycle States
    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('pending_approval', 'Pending Approval'),
        ('approved', 'Approved'),
        ('paid', 'Paid'),
        ('partially_paid', 'Partially Paid'),
        ('failed', 'Failed'),
        ('cancelled', 'Cancelled'),
        ('reversed', 'Reversed'),
    ]
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft')
    
    RECON_CHOICES = [
        ('pending', 'Pending'),
        ('matched', 'Matched'),
        ('unmatched', 'Unmatched'),
    ]
    reconciliation_status = models.CharField(max_length=20, choices=RECON_CHOICES, default='pending')
    
    allocated_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    unallocated_balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    
    submitted_for_approval_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    approval_status = models.CharField(max_length=15, choices=[
        ('pending', 'Pending Approval'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ], default='approved', help_text="Deprecated: Use 'status' field instead")
    approved_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True,
                                    related_name='approved_payments')
    processed_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name='processed_payments')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    tenant = models.ForeignKey('accounts.User', on_delete=models.CASCADE, related_name='payments',
                               db_index=True, null=True, blank=True,
                               help_text="DEPRECATED: Tenant/Owner of this payment record")
    company = models.ForeignKey('companies.Company', on_delete=models.CASCADE,
                                related_name='payment_records', db_index=True,
                                help_text="Company this payment belongs to")
    branch = models.ForeignKey('organization.Branch', on_delete=models.SET_NULL, null=True, blank=True,
                               related_name='payments', db_index=True,
                               help_text="Branch where this payment was processed")
    created_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='created_payments', help_text="User who created this record")
    updated_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='updated_payments', help_text="User who last updated this record")
    is_deleted = models.BooleanField(default=False, help_text="Soft delete flag")

    objects = CompanyManager()
    all_objects = models.Manager()

    class Meta:
        ordering = ['-date', '-created_at']
        indexes = [
            models.Index(fields=['company', 'date', 'payment_type']),
            models.Index(
                fields=['company', '-date', '-created_at'],
                name='pay_comp_date_created_idx',
                condition=models.Q(is_deleted=False),
            ),
        ]

    def __str__(self):
        return f"{self.get_payment_type_display()} - {self.amount} - {self.date}"

    def save(self, *args, **kwargs):
        if not self.receipt_number:
            timestamp = timezone.now().strftime('%Y%m%d%H%M%S%f')
            self.receipt_number = f"RCP-{timestamp}-{uuid.uuid4().hex[:6]}"

        # Validate amount is positive
        amount = self.amount or Decimal("0.00")
        if amount <= 0:
            raise ValidationError({'amount': 'Payment amount must be greater than 0.'})

        if not getattr(self, 'company_id', None):
            if getattr(self, 'tenant_id', None) and getattr(self.tenant, 'company_id', None):
                self.company_id = self.tenant.company_id
            else:
                raise ValidationError({'company': 'Company is required.'})

        if isinstance(self.date, datetime):
            self.date = self.date.date()
        if self.date is None:
            self.date = timezone.localdate()
        super().save(*args, **kwargs)
