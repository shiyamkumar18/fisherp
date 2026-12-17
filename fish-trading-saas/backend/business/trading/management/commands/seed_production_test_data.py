from datetime import timedelta
from decimal import Decimal
import re

from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from business.trading.models import (
    Buyer,
    Fish,
    FishCategory,
    Inventory,
    JournalEntry,
    MarketFishPrice,
    Payment,
    PaymentAuditLog,
    PurchaseBatch,
    PurchaseBatchHistory,
    Sale,
    StockMovement,
    Supplier,
)
from business.trading.services.payment_service import PaymentService
from saas_platform.accounts.models import User
from saas_platform.companies.models import Company
from saas_platform.subscriptions.models import Subscription, SubscriptionTier


CATEGORIES = [
    {
        "name": "Saltwater Fish",
        "category_type": "saltwater",
        "description": "Wild-caught pelagic and reef species from coastal landing centers.",
        "color_code": "#0EA5E9",
        "priority": 1,
        "is_featured": True,
        "is_active": True,
    },
    {
        "name": "Freshwater Fish",
        "category_type": "freshwater",
        "description": "Inland riverine and reservoir catches for daily regional trading.",
        "color_code": "#10B981",
        "priority": 2,
        "is_featured": True,
        "is_active": True,
    },
    {
        "name": "Shellfish & Crustaceans",
        "category_type": "saltwater",
        "description": "High-value prawns, crabs, and shellfish graded for cold-chain dispatch.",
        "color_code": "#F59E0B",
        "priority": 3,
        "is_featured": True,
        "is_active": True,
    },
    {
        "name": "Export Grade Pelagics",
        "category_type": "saltwater",
        "description": "Premium sashimi and export-packed fillets with strict cold-chain logs.",
        "color_code": "#D4B477",
        "priority": 4,
        "is_featured": True,
        "is_active": True,
    },
]

FISH_CATALOG = [
    {
        "name": "Seer Fish (Vanjaram)",
        "category": "Saltwater Fish",
        "unit_type": "box",
        "box_weight_kg": "20.00",
        "min_price_per_kg": "420.00",
        "avg_price_per_kg": "510.00",
        "max_price_per_kg": "590.00",
    },
    {
        "name": "Indian Mackerel (Ayila)",
        "category": "Saltwater Fish",
        "unit_type": "box",
        "box_weight_kg": "25.00",
        "min_price_per_kg": "180.00",
        "avg_price_per_kg": "225.00",
        "max_price_per_kg": "275.00",
    },
    {
        "name": "White Pomfret",
        "category": "Export Grade Pelagics",
        "unit_type": "box",
        "box_weight_kg": "15.00",
        "min_price_per_kg": "410.00",
        "avg_price_per_kg": "485.00",
        "max_price_per_kg": "560.00",
    },
    {
        "name": "Tiger Prawns",
        "category": "Shellfish & Crustaceans",
        "unit_type": "bucket",
        "box_weight_kg": None,
        "min_price_per_kg": "490.00",
        "avg_price_per_kg": "610.00",
        "max_price_per_kg": "740.00",
    },
    {
        "name": "Yellowfin Tuna",
        "category": "Export Grade Pelagics",
        "unit_type": "kg",
        "box_weight_kg": None,
        "min_price_per_kg": "265.00",
        "avg_price_per_kg": "335.00",
        "max_price_per_kg": "410.00",
    },
    {
        "name": "Rohu Carp",
        "category": "Freshwater Fish",
        "unit_type": "kg",
        "box_weight_kg": None,
        "min_price_per_kg": "145.00",
        "avg_price_per_kg": "178.00",
        "max_price_per_kg": "215.00",
    },
]

SUPPLIERS = [
    {
        "name": "Kasimedu Deepsea Fleet",
        "phone": "9840112201",
        "email": "dispatch@kasimedufleet.example.com",
        "supplier_type": "company",
        "place_of_origin": "Kasimedu Harbor, Chennai",
        "payment_terms": "15_days",
        "credit_limit": "350000.00",
        "rating": "4.80",
        "bank_name": "HDFC Bank",
        "bank_ifsc": "HDFC0001204",
    },
    {
        "name": "Rameswaram Trawler Union",
        "phone": "9840112202",
        "email": "accounts@rameswaramtrawlers.example.com",
        "supplier_type": "company",
        "place_of_origin": "Rameswaram Jetty",
        "payment_terms": "7_days",
        "credit_limit": "250000.00",
        "rating": "4.65",
        "bank_name": "State Bank of India",
        "bank_ifsc": "SBIN0004120",
    },
    {
        "name": "Malabar Coast Brokers",
        "phone": "9840112203",
        "email": "settlements@malabarbrokers.example.com",
        "supplier_type": "broker",
        "place_of_origin": "Cochin Harbour, Kochi",
        "payment_terms": "30_days",
        "credit_limit": "300000.00",
        "rating": "4.45",
        "bank_name": "Federal Bank",
        "bank_ifsc": "FDRL0001051",
    },
    {
        "name": "Mangalore Aqua Supply",
        "phone": "9840112204",
        "email": "supply@mangaloreaqua.example.com",
        "supplier_type": "wholesaler",
        "place_of_origin": "Mangalore Old Port",
        "payment_terms": "7_days",
        "credit_limit": "200000.00",
        "rating": "4.50",
        "bank_name": "Canara Bank",
        "bank_ifsc": "CNRB0000812",
    },
    {
        "name": "Godavari Basin Fisheries",
        "phone": "9840112205",
        "email": "orders@godavaribasin.example.com",
        "supplier_type": "farmer",
        "place_of_origin": "Rajahmundry Basin, AP",
        "payment_terms": "immediate",
        "credit_limit": "150000.00",
        "rating": "4.35",
        "bank_name": "ICICI Bank",
        "bank_ifsc": "ICIC0000319",
    },
]

BUYERS = [
    {
        "name": "Blue Crest Wholesale Foods",
        "business_name": "Blue Crest Seafoods Pvt Ltd",
        "phone": "9940223301",
        "email": "procurement@bluecrestfoods.example.com",
        "buyer_type": "wholesale",
        "gst_number": "33AAACB4412K1Z8",
        "credit_limit": "300000.00",
        "default_discount_percent": "2.00",
        "address": "Bay 14, Koyambedu Seafood Terminal, Chennai",
        "preferred": ["Seer Fish (Vanjaram)", "White Pomfret"],
    },
    {
        "name": "Marina Bay Exports",
        "business_name": "Marina Bay Marine Exports",
        "phone": "9940223302",
        "email": "exportdesk@marinabay.example.com",
        "buyer_type": "export",
        "gst_number": "32AABCM9120R1Z2",
        "credit_limit": "450000.00",
        "default_discount_percent": "3.00",
        "address": "Willingdon Island Cold Terminal, Kochi",
        "preferred": ["White Pomfret", "Yellowfin Tuna", "Tiger Prawns"],
    },
    {
        "name": "Coromandel Grand Hospitality",
        "business_name": "Coromandel Hotels Group",
        "phone": "9940223303",
        "email": "fnb@coromandelgrand.example.com",
        "buyer_type": "hotel",
        "gst_number": "33AADCC7781M1Z5",
        "credit_limit": "180000.00",
        "default_discount_percent": "1.00",
        "address": "118 Mount Road, Guindy, Chennai",
        "preferred": ["Seer Fish (Vanjaram)", "Tiger Prawns"],
    },
    {
        "name": "Harbor Fresh Mart",
        "business_name": "Harbor Fresh Retail LLP",
        "phone": "9940223304",
        "email": "billing@harborfresh.example.com",
        "buyer_type": "retail",
        "gst_number": "33AAEHF5520P1Z1",
        "credit_limit": "90000.00",
        "default_discount_percent": "0.00",
        "address": "Shop 9, Besant Nagar Cold Arcade, Chennai",
        "preferred": ["Indian Mackerel (Ayila)", "Rohu Carp"],
    },
    {
        "name": "Deccan Coastal Kitchen",
        "business_name": "Deccan Kitchens Pvt Ltd",
        "phone": "9940223305",
        "email": "ap@deccankitchen.example.com",
        "buyer_type": "restaurant",
        "gst_number": "36AAECD3301L1Z4",
        "credit_limit": "150000.00",
        "default_discount_percent": "1.50",
        "address": "Jubilee Hills Road 36, Hyderabad",
        "preferred": ["Tiger Prawns", "Rohu Carp"],
    },
]

PURCHASES = [
    {
        "fish": "Seer Fish (Vanjaram)",
        "supplier": "Kasimedu Deepsea Fleet",
        "purchase_type": "package",
        "date_offset": 11,
        "packages": 16,
        "package_weight": "20.00",
        "price_per_kg": "425.00",
        "labour_cost": "1400.00",
        "ice_cost": "900.00",
        "transport_cost": "2200.00",
        "commission_cost": "1200.00",
        "quality_grade": "A+",
        "freshness": "9.20",
        "quality": "9.00",
        "workflow_state": "stock_posted",
        "storage": "Cold Room A",
        "temp": "1.4",
        "reorder_level": 4,
        "expiry_offset": 4,
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "bank_transfer",
    },
    {
        "fish": "Indian Mackerel (Ayila)",
        "supplier": "Rameswaram Trawler Union",
        "purchase_type": "auction",
        "date_offset": 9,
        "packages": 20,
        "package_weight": "25.00",
        "price_per_kg": "182.00",
        "labour_cost": "1100.00",
        "ice_cost": "750.00",
        "transport_cost": "2400.00",
        "commission_cost": "850.00",
        "quality_grade": "A",
        "freshness": "8.60",
        "quality": "8.40",
        "workflow_state": "stock_posted",
        "storage": "Cold Room B",
        "temp": "2.1",
        "reorder_level": 8,
        "expiry_offset": 1,  # Expiring soon alert
        "paid_ratio": Decimal("0.65"),
        "payment_mode": "upi",
    },
    {
        "fish": "White Pomfret",
        "supplier": "Malabar Coast Brokers",
        "purchase_type": "package",
        "date_offset": 7,
        "packages": 14,
        "package_weight": "15.00",
        "price_per_kg": "415.00",
        "labour_cost": "950.00",
        "ice_cost": "680.00",
        "transport_cost": "1950.00",
        "commission_cost": "1100.00",
        "quality_grade": "A+",
        "freshness": "9.40",
        "quality": "9.30",
        "workflow_state": "stock_posted",
        "storage": "Blast Freezer 1",
        "temp": "0.8",
        "reorder_level": 4,
        "expiry_offset": 6,
        "paid_ratio": Decimal("0.50"),
        "payment_mode": "bank_transfer",
    },
    {
        "fish": "Tiger Prawns",
        "supplier": "Mangalore Aqua Supply",
        "purchase_type": "bucket",
        "date_offset": 4,
        "packages": 12,
        "package_weight": "12.00",
        "price_per_kg": "510.00",
        "labour_cost": "800.00",
        "ice_cost": "950.00",
        "transport_cost": "1700.00",
        "commission_cost": "600.00",
        "quality_grade": "A+",
        "freshness": "9.10",
        "quality": "8.90",
        "workflow_state": "stock_posted",
        "storage": "Chiller Bay 2",
        "temp": "1.1",
        "reorder_level": 6,
        "expiry_offset": 3,
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "cheque",
    },
    {
        "fish": "Yellowfin Tuna",
        "supplier": "Kasimedu Deepsea Fleet",
        "purchase_type": "direct",
        "date_offset": 2,
        "packages": 15,
        "package_weight": "22.00",
        "price_per_kg": "275.00",
        "labour_cost": "1200.00",
        "ice_cost": "850.00",
        "transport_cost": "1800.00",
        "commission_cost": "700.00",
        "quality_grade": "A",
        "freshness": "8.85",
        "quality": "8.70",
        "workflow_state": "stock_posted",
        "storage": "Cold Room A",
        "temp": "1.6",
        "reorder_level": 5,
        "expiry_offset": 5,
        "paid_ratio": Decimal("0.40"),
        "payment_mode": "bank_transfer",
    },
    {
        "fish": "Rohu Carp",
        "supplier": "Godavari Basin Fisheries",
        "purchase_type": "kg",
        "date_offset": 1,
        "packages": 18,
        "package_weight": "20.00",
        "price_per_kg": "148.00",
        "labour_cost": "700.00",
        "ice_cost": "500.00",
        "transport_cost": "1500.00",
        "commission_cost": "300.00",
        "quality_grade": "A",
        "freshness": "8.75",
        "quality": "8.50",
        "workflow_state": "stock_posted",
        "storage": "Cold Room B",
        "temp": "2.4",
        "reorder_level": 5,
        "expiry_offset": 4,
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "cash",
    },
    {
        "fish": "Seer Fish (Vanjaram)",
        "supplier": "Rameswaram Trawler Union",
        "purchase_type": "package",
        "date_offset": 0,
        "packages": 10,
        "package_weight": "20.00",
        "price_per_kg": "435.00",
        "labour_cost": "900.00",
        "ice_cost": "600.00",
        "transport_cost": "1600.00",
        "commission_cost": "500.00",
        "quality_grade": "A+",
        "freshness": "9.50",
        "quality": "9.40",
        "workflow_state": "stock_posted",
        "storage": "Cold Room A",
        "temp": "1.2",
        "reorder_level": 3,
        "expiry_offset": 5,
        "paid_ratio": Decimal("0.00"),
        "payment_mode": "bank_transfer",
    },
    {
        "fish": "White Pomfret",
        "supplier": "Malabar Coast Brokers",
        "purchase_type": "auction",
        "date_offset": 0,
        "packages": 8,
        "package_weight": "15.00",
        "price_per_kg": "430.00",
        "labour_cost": "600.00",
        "ice_cost": "450.00",
        "transport_cost": "1100.00",
        "commission_cost": "400.00",
        "quality_grade": "A",
        "freshness": "9.00",
        "quality": "8.80",
        "workflow_state": "approved",  # Ready to post stock via UI button
        "storage": "Blast Freezer 1",
        "temp": "1.0",
        "reorder_level": 3,
        "expiry_offset": 6,
        "paid_ratio": Decimal("0.00"),
        "payment_mode": "bank_transfer",
    },
]

SALES = [
    {
        "batch_index": 0,
        "buyer": "Blue Crest Wholesale Foods",
        "sale_type": "wholesale",
        "date_offset": 9,
        "packages": 6,
        "weight_per_package": "20.00",
        "price_per_kg": "535.00",
        "discount_percent": "2.00",
        "tax_percent": "5.00",
        "delivery_status": "delivered",
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "bank_transfer",
    },
    {
        "batch_index": 0,
        "buyer": "Coromandel Grand Hospitality",
        "sale_type": "retail",
        "date_offset": 5,
        "packages": 5,
        "weight_per_package": "20.00",
        "price_per_kg": "550.00",
        "discount_percent": "1.00",
        "tax_percent": "5.00",
        "delivery_status": "delivered",
        "paid_ratio": Decimal("0.70"),
        "payment_mode": "card",
    },
    {
        "batch_index": 1,
        "buyer": "Harbor Fresh Mart",
        "sale_type": "retail",
        "date_offset": 7,
        "packages": 14,  # Leaves 6 remaining <= reorder_level 8 -> triggers low stock alert cleanly!
        "weight_per_package": "25.00",
        "price_per_kg": "240.00",
        "discount_percent": "0.00",
        "tax_percent": "5.00",
        "delivery_status": "delivered",
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "upi",
    },
    {
        "batch_index": 2,
        "buyer": "Marina Bay Exports",
        "sale_type": "export",
        "date_offset": 4,
        "packages": 7,
        "weight_per_package": "15.00",
        "price_per_kg": "530.00",
        "discount_percent": "3.00",
        "tax_percent": "5.00",
        "delivery_status": "shipped",
        "paid_ratio": Decimal("0.60"),
        "payment_mode": "bank_transfer",
    },
    {
        "batch_index": 3,
        "buyer": "Deccan Coastal Kitchen",
        "sale_type": "bulk",
        "date_offset": 2,
        "packages": 5,
        "weight_per_package": "12.00",
        "price_per_kg": "660.00",
        "discount_percent": "1.50",
        "tax_percent": "5.00",
        "delivery_status": "delivered",
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "upi",
    },
    {
        "batch_index": 4,
        "buyer": "Marina Bay Exports",
        "sale_type": "export",
        "date_offset": 1,
        "packages": 6,
        "weight_per_package": "22.00",
        "price_per_kg": "365.00",
        "discount_percent": "2.50",
        "tax_percent": "5.00",
        "delivery_status": "shipped",
        "paid_ratio": Decimal("0.50"),
        "payment_mode": "bank_transfer",
    },
    {
        "batch_index": 5,
        "buyer": "Harbor Fresh Mart",
        "sale_type": "retail",
        "date_offset": 0,  # Today's cash sale
        "packages": 5,
        "weight_per_package": "20.00",
        "price_per_kg": "195.00",
        "discount_percent": "0.00",
        "tax_percent": "5.00",
        "delivery_status": "delivered",
        "paid_ratio": Decimal("1.00"),
        "payment_mode": "cash",
    },
    {
        "batch_index": 6,
        "buyer": "Blue Crest Wholesale Foods",
        "sale_type": "wholesale",
        "date_offset": 0,  # Today's pending credit order
        "packages": 4,
        "weight_per_package": "20.00",
        "price_per_kg": "545.00",
        "discount_percent": "2.00",
        "tax_percent": "5.00",
        "delivery_status": "pending",
        "paid_ratio": Decimal("0.00"),
        "payment_mode": "bank_transfer",
    },
]


class Command(BaseCommand):
    help = "Seed production-grade, financially reconciled test trading data into existing tenant workspaces."

    def add_arguments(self, parser):
        parser.add_argument(
            "--username",
            type=str,
            help="Target specific tenant user (and their company) to seed.",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Clear existing trading records for the target company before reseeding.",
        )

    def handle(self, *args, **options):
        from django.conf import settings

        if not settings.DEBUG:
            raise CommandError("seed_production_test_data is blocked when DEBUG=False.")

        call_command("setup_groups_and_permissions")
        call_command("seed_subscription_tiers")

        target_username = options.get("username")
        companies = self._resolve_target_companies(target_username)
        if not companies:
            raise CommandError("No eligible tenant companies found to seed.")

        with transaction.atomic():
            category_map = self._seed_categories()
            for company, owner_user in companies:
                self._ensure_subscription(company, owner_user)
                if options.get("reset"):
                    self._reset_company(company)
                elif PurchaseBatch.all_objects.filter(company=company).exists():
                    self.stdout.write(
                        f"Skipping {company.name} (id={company.id}): trading records already exist. Pass --reset to recreate."
                    )
                    continue

                summary = self._seed_company(company, owner_user, category_map)
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Seeded {company.name} (id={company.id}, admin={owner_user.username}): "
                        f"{summary['fish']} fish, {summary['suppliers']} suppliers, {summary['buyers']} buyers, "
                        f"{summary['batches']} batches, {summary['sales']} sales, {summary['payments']} payments."
                    )
                )

        cache.clear()
        self.stdout.write(self.style.SUCCESS("Cache cleared and production-grade test data ready."))

    def _resolve_target_companies(self, username=None):
        if username:
            user = User.objects.filter(username=username).select_related("company").first()
            if not user or not user.company:
                raise CommandError(f"User '{username}' does not exist or has no company.")
            return [(user.company, user)]

        results = []
        for company in Company.objects.filter(is_active=True).order_by("id"):
            owner = (
                company.admin
                if company.admin and company.admin.company_id == company.id
                else User.objects.filter(company=company, role="tenant_admin").order_by("id").first()
                or User.objects.filter(company=company).order_by("id").first()
            )
            if owner:
                results.append((company, owner))
        return results

    def _seed_categories(self):
        cat_map = {}
        for payload in CATEGORIES:
            obj, _ = FishCategory.objects.update_or_create(
                name=payload["name"],
                defaults=payload,
            )
            cat_map[obj.name] = obj
        return cat_map

    def _ensure_subscription(self, company, owner_user):
        tier = (
            SubscriptionTier.objects.filter(name="enterprise").first()
            or SubscriptionTier.objects.filter(name="premium").first()
            or SubscriptionTier.objects.first()
        )
        if not tier:
            raise CommandError("No SubscriptionTier rows available.")

        expiry = timezone.now() + timedelta(days=365)
        existing = Subscription.objects.filter(company=company).order_by("-created_at").first()
        if existing:
            existing.tier = tier
            existing.status = "active"
            existing.expiry_date = expiry
            existing.save()
        else:
            Subscription.objects.create(
                company=company,
                tenant=owner_user,
                tier=tier,
                status="active",
                billing_cycle="yearly",
                billing_email=company.email or owner_user.email,
                billing_address=company.get_full_address() or "Harbor Trade Center, Chennai",
                last_payment_date=timezone.now() - timedelta(days=5),
                last_payment_amount=tier.price_yearly,
                total_paid_till_date=tier.price_yearly,
                payment_method="Bank Transfer",
                expiry_date=expiry,
            )

    def _reset_company(self, company):
        PaymentAuditLog.objects.filter(company=company).delete()
        JournalEntry.objects.filter(company=company).delete()
        Payment.all_objects.filter(company=company).delete()
        StockMovement.all_objects.filter(company=company).delete()
        Sale.all_objects.filter(company=company).delete()
        Inventory.all_objects.filter(company=company).delete()
        PurchaseBatchHistory.objects.filter(batch__company=company).delete()
        PurchaseBatch.all_objects.filter(company=company).delete()
        Buyer.all_objects.filter(company=company).delete()
        Supplier.all_objects.filter(company=company).delete()
        MarketFishPrice.all_objects.filter(company=company).delete()
        Fish.all_objects.filter(company=company).delete()

    def _seed_company(self, company, owner_user, category_map):
        today = timezone.localdate()
        now = timezone.now()
        code_prefix = re.sub(r"[^A-Z0-9]", "", company.slug.upper())[:4] or f"C{company.id}"

        fish_map = {}
        for item in FISH_CATALOG:
            fish, _ = Fish.all_objects.update_or_create(
                tenant=owner_user,
                name=item["name"],
                defaults={
                    "company": company,
                    "category": category_map[item["category"]],
                    "unit_type": item["unit_type"],
                    "box_weight_kg": Decimal(item["box_weight_kg"]) if item["box_weight_kg"] else None,
                    "min_price_per_kg": Decimal(item["min_price_per_kg"]),
                    "avg_price_per_kg": Decimal(item["avg_price_per_kg"]),
                    "max_price_per_kg": Decimal(item["max_price_per_kg"]),
                    "is_active": True,
                    "created_by": owner_user,
                    "updated_by": owner_user,
                },
            )
            fish_map[fish.name] = fish

        supplier_map = {}
        for idx, item in enumerate(SUPPLIERS, start=1):
            sup, _ = Supplier.all_objects.update_or_create(
                company=company,
                name=item["name"],
                defaults={
                    "tenant": owner_user,
                    "phone": item["phone"],
                    "email": item["email"],
                    "supplier_type": item["supplier_type"],
                    "place_of_origin": item["place_of_origin"],
                    "payment_terms": item["payment_terms"],
                    "credit_limit": Decimal(item["credit_limit"]),
                    "rating": Decimal(item["rating"]),
                    "bank_name": item["bank_name"],
                    "bank_account": f"5010004422{company.id}{idx:02d}",
                    "bank_ifsc": item["bank_ifsc"],
                    "is_active": True,
                    "is_verified": True,
                    "created_by": owner_user,
                    "updated_by": owner_user,
                },
            )
            supplier_map[sup.name] = sup

        buyer_map = {}
        for item in BUYERS:
            buyer, _ = Buyer.all_objects.update_or_create(
                company=company,
                name=item["name"],
                defaults={
                    "tenant": owner_user,
                    "business_name": item["business_name"],
                    "phone": item["phone"],
                    "email": item["email"],
                    "buyer_type": item["buyer_type"],
                    "gst_number": item["gst_number"],
                    "credit_limit": Decimal(item["credit_limit"]),
                    "default_discount_percent": Decimal(item["default_discount_percent"]),
                    "address": item["address"],
                    "is_active": True,
                    "is_verified": True,
                    "is_preferred": item["buyer_type"] in {"wholesale", "export", "hotel"},
                    "created_by": owner_user,
                    "updated_by": owner_user,
                },
            )
            buyer.preferred_fish_types.set([fish_map[fname] for fname in item["preferred"] if fname in fish_map])
            buyer_map[buyer.name] = buyer

        batches = []
        inventories_by_batch = {}
        payments_count = 0

        for idx, item in enumerate(PURCHASES, start=1):
            fish = fish_map[item["fish"]]
            supplier = supplier_map[item["supplier"]]
            batch_date = today - timedelta(days=item["date_offset"])
            batch_number = f"BAT-{code_prefix}-{batch_date.strftime('%Y%m%d')}-{idx:03d}"

            batch = PurchaseBatch.all_objects.create(
                tenant=owner_user,
                company=company,
                batch_number=batch_number,
                purchase_type=item["purchase_type"],
                supplier=supplier,
                fish=fish,
                fish_category=fish.category,
                date=batch_date,
                number_of_packages=item["packages"],
                package_weight=Decimal(item["package_weight"]),
                price_per_kg=Decimal(item["price_per_kg"]),
                labour_cost=Decimal(item["labour_cost"]),
                ice_cost=Decimal(item["ice_cost"]),
                transport_cost=Decimal(item["transport_cost"]),
                commission_cost=Decimal(item["commission_cost"]),
                amount_paid=Decimal("0.00"),
                place_of_buying=supplier.place_of_origin,
                quality_grade=item["quality_grade"],
                freshness_score=Decimal(item["freshness"]),
                quality_score=Decimal(item["quality"]),
                estimated_expiry_date=today + timedelta(days=item["expiry_offset"]),
                transport_vehicle_number=f"TN-09-CF-{4100 + idx}",
                transport_driver_name=f"Raja Logistics #{idx}",
                workflow_state=item["workflow_state"],
                created_by=owner_user,
                updated_by=owner_user,
            )
            batches.append(batch)

            PurchaseBatchHistory.objects.create(
                batch=batch,
                changed_by=owner_user,
                action="created" if item["workflow_state"] != "stock_posted" else "stock_posted",
                notes=f"Batch {batch.batch_number} registered at {supplier.place_of_origin}",
            )

            if item["workflow_state"] == "stock_posted":
                inv = Inventory.all_objects.create(
                    tenant=owner_user,
                    company=company,
                    fish=batch.fish,
                    purchase_batch=batch,
                    initial_packages=batch.number_of_packages,
                    remaining_packages=batch.number_of_packages,
                    sold_packages=0,
                    initial_weight_kg=batch.total_weight,
                    remaining_weight_kg=batch.total_weight,
                    expiry_date=batch.estimated_expiry_date,
                    storage_location=item["storage"],
                    current_temperature=Decimal(item["temp"]),
                    temperature_last_checked=now,
                    bin_number=f"BIN-{code_prefix}-{idx:02d}",
                    rack_number=f"R-{(idx % 4) + 1}",
                    reorder_level=item["reorder_level"],
                    last_moved_at=now,
                    last_moved_by=owner_user.username,
                    created_by=owner_user,
                    updated_by=owner_user,
                )
                inventories_by_batch[batch.id] = inv

                StockMovement.all_objects.create(
                    fish=batch.fish,
                    purchase_batch=batch,
                    inventory=inv,
                    movement_type="purchase",
                    quantity_packages=batch.number_of_packages,
                    weight_kg=batch.total_weight,
                    notes=f"Initial intake from {batch.batch_number}",
                    company=company,
                    tenant=owner_user,
                    created_by=owner_user,
                    updated_by=owner_user,
                )

            if item["paid_ratio"] > 0:
                pay_amt = (batch.total_expense * item["paid_ratio"]).quantize(Decimal("0.01"))
                pay = Payment.all_objects.create(
                    tenant=owner_user,
                    company=company,
                    payment_type="purchase",
                    payment_mode=item["payment_mode"],
                    purchase_batch=batch,
                    supplier=supplier,
                    amount=pay_amt,
                    date=batch.date,
                    reference_number=f"UTR-{code_prefix}-P{idx:03d}" if item["payment_mode"] != "cash" else None,
                    bank_name=supplier.bank_name if item["payment_mode"] == "bank_transfer" else None,
                    account_number=supplier.bank_account if item["payment_mode"] == "bank_transfer" else None,
                    notes=f"Supplier settlement for {batch.batch_number}",
                    created_by=owner_user,
                    updated_by=owner_user,
                )
                PaymentService.mark_as_paid(pay, owner_user)
                payments_count += 1

        sales_list = []
        for idx, item in enumerate(SALES, start=1):
            batch = batches[item["batch_index"]]
            buyer = buyer_map[item["buyer"]]
            sale_date = today - timedelta(days=item["date_offset"])
            inv_no = f"INV-{code_prefix}-{sale_date.strftime('%Y%m%d')}-{idx:03d}"

            sale = Sale.all_objects.create(
                tenant=owner_user,
                company=company,
                invoice_number=inv_no,
                batch=batch,
                buyer=buyer,
                sale_type=item["sale_type"],
                date=sale_date,
                number_of_packages_sold=item["packages"],
                selling_weight_per_package=Decimal(item["weight_per_package"]),
                selling_price_per_kg=Decimal(item["price_per_kg"]),
                discount_percent=Decimal(item["discount_percent"]),
                tax_percent=Decimal(item["tax_percent"]),
                amount_received=Decimal("0.00"),
                delivery_status=item["delivery_status"],
                delivery_address=buyer.address,
                due_date=sale_date + timedelta(days=7),
                notes=f"Trade invoice for {buyer.name} ({batch.fish.name})",
                created_by=owner_user,
                updated_by=owner_user,
            )
            sales_list.append(sale)

            inv = inventories_by_batch.get(batch.id)
            if inv:
                sold_weight = Decimal(item["packages"]) * Decimal(item["weight_per_package"])
                inv.update_stock(item["packages"])
                StockMovement.all_objects.create(
                    fish=batch.fish,
                    purchase_batch=batch,
                    inventory=inv,
                    movement_type="sale",
                    quantity_packages=-item["packages"],
                    weight_kg=-sold_weight,
                    notes=f"Dispatched against {sale.invoice_number}",
                    company=company,
                    tenant=owner_user,
                    created_by=owner_user,
                    updated_by=owner_user,
                )

            if item["paid_ratio"] > 0:
                coll_amt = (sale.final_amount * item["paid_ratio"]).quantize(Decimal("0.01"))
                pay = Payment.all_objects.create(
                    tenant=owner_user,
                    company=company,
                    payment_type="sale",
                    payment_mode=item["payment_mode"],
                    sale=sale,
                    buyer=buyer,
                    amount=coll_amt,
                    date=sale.date,
                    reference_number=f"RCPT-{code_prefix}-S{idx:03d}" if item["payment_mode"] != "cash" else None,
                    bank_name="HDFC Corporate Escrow" if item["payment_mode"] == "bank_transfer" else None,
                    notes=f"Customer collection for {sale.invoice_number}",
                    created_by=owner_user,
                    updated_by=owner_user,
                )
                PaymentService.mark_as_paid(pay, owner_user)
                payments_count += 1

        # Add one pending_approval collection and one draft payout so approval workflow buttons can be verified
        open_sale = sales_list[-1]
        pending_pay = Payment.all_objects.create(
            tenant=owner_user,
            company=company,
            payment_type="sale",
            payment_mode="bank_transfer",
            sale=open_sale,
            buyer=open_sale.buyer,
            amount=(open_sale.final_amount * Decimal("0.50")).quantize(Decimal("0.01")),
            date=today,
            reference_number=f"UTR-{code_prefix}-PEND01",
            bank_name="ICICI Treasury",
            notes="Awaiting finance manager approval before ledger posting",
            created_by=owner_user,
            updated_by=owner_user,
        )
        PaymentService.submit_for_approval(pending_pay, owner_user)
        payments_count += 1

        open_batch = batches[6]
        draft_pay = Payment.all_objects.create(
            tenant=owner_user,
            company=company,
            payment_type="purchase",
            payment_mode="upi",
            purchase_batch=open_batch,
            supplier=open_batch.supplier,
            amount=Decimal("25000.00"),
            date=today,
            reference_number=f"UPI-{code_prefix}-DRFT01",
            notes="Draft advance payout prepared for boat settlement",
            created_by=owner_user,
            updated_by=owner_user,
        )
        PaymentService._log_audit(
            payment=draft_pay,
            action="created",
            changed_by=owner_user,
            reason="Drafted during daily dock settlement",
        )
        payments_count += 1

        # Recompute supplier and buyer rollups so every ledger balance matches underlying records
        for sup in supplier_map.values():
            sup.total_deliveries = PurchaseBatch.all_objects.filter(supplier=sup, is_deleted=False).count()
            sup.on_time_deliveries = max(0, sup.total_deliveries - 1) if sup.total_deliveries else 0
            sup.payment_due_date = today + timedelta(days=7)
            sup.save(update_fields=["total_deliveries", "on_time_deliveries", "payment_due_date"])
            sup.update_outstanding()

        for buyer in buyer_map.values():
            buyer_sales = Sale.all_objects.filter(buyer=buyer, is_deleted=False)
            buyer.total_orders = buyer_sales.count()
            buyer.total_purchases = sum((s.final_amount for s in buyer_sales), Decimal("0.00"))
            buyer.total_credit_allowed = buyer.total_purchases
            buyer.total_credit_repaid = sum((s.amount_received for s in buyer_sales), Decimal("0.00"))
            buyer.current_credit_balance = sum((s.pending_amount for s in buyer_sales), Decimal("0.00"))
            buyer.save(
                update_fields=[
                    "total_orders",
                    "total_purchases",
                    "total_credit_allowed",
                    "total_credit_repaid",
                    "current_credit_balance",
                ]
            )

        # Seed coastal market prices across 5 hubs for market price analytics
        mandi_hubs = [
            ("chennai", "Kasimedu Coastal Mandi"),
            ("kochi", "Cochin Fisheries Harbour"),
            ("rameswaram", "Rameswaram Jetty Market"),
            ("vizag", "Visakhapatnam Fishing Harbour"),
        ]
        for day_offset in range(0, 7, 2):
            rec_time = now - timedelta(days=day_offset)
            for fish_idx, fish in enumerate(fish_map.values()):
                city, market_name = mandi_hubs[(fish_idx + day_offset) % len(mandi_hubs)]
                base_rate = fish.avg_price_per_kg or Decimal("250.00")
                delta = Decimal(str((3 - day_offset) * 4))
                MarketFishPrice.all_objects.create(
                    fish=fish,
                    city=city,
                    market_name=market_name,
                    price_per_kg=base_rate + delta,
                    source="harbor_desk",
                    confidence_score=Decimal("0.95"),
                    recorded_at=rec_time,
                    company=company,
                    is_global=False,
                )

        return {
            "fish": len(fish_map),
            "suppliers": len(supplier_map),
            "buyers": len(buyer_map),
            "batches": len(batches),
            "sales": len(sales_list),
            "payments": payments_count,
        }
