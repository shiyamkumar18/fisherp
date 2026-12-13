# FisherP database inventory

**Audit snapshot:** 2026-11-15
**Read mode:** Read-only SQLite inspection. No records were changed.

## Database identity and limits

The configured Django database in `config/settings.py` is PostgreSQL and requires `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_HOST`. The root Compose service is named `postgres` and overrides the container-side DB host accordingly. The expected live PostgreSQL database could not be connected: Docker Desktop’s daemon was unavailable, `localhost:5432` was closed, and no DBConvert database was open. Therefore **no PostgreSQL schema, account, or row-count claim is made here**.

The only available file was `fish-trading-saas/backend/db.sqlite3` (1,527,808 bytes). It is not selected by the current Django settings. It was opened using SQLite read-only mode. It has one `main` schema and 71 tables.

### Snapshot totals

| Data group | Rows |
|---|---:|
| Django users (`accounts_user`) | 0 |
| Companies/tenants (`companies_company`) | 0 |
| Suppliers, buyers/customers, fish/categories, inventory, purchases, sales, payments, stock movements | 0 |
| Organization/staff/branches | 0 |
| Subscription/support/audit/notification data | 0 |
| Permission matrix (`permissions_role`) | 14 |
| Permission definitions (`permissions_permission`) | 210 |
| Role-permission assignments (`permissions_rolepermission`) | 715 |
| Django migration history (`django_migrations`) | 104 |
| All other tables | 0 |

The 14 permission-role rows are: Accountant, Auction Manager, Branch Manager, Finance Manager, Inventory Manager, Purchase Manager, Sales Staff, Staff, Store / Inventory Staff, Supervisor, System Admin, Tenant Admin, Trader, and Viewer. These are permission-matrix records, not login accounts.

## Table inventory

Every listed table has zero rows except where a count is shown. `id` is the primary key unless another key is stated. FK arrows name the physical SQLite target. Table names map to the corresponding Django model/app where applicable.

### Accounts, authentication, and Django

| Table | Rows | PK | Foreign keys | Purpose / related model |
|---|---:|---|---|---|
| `account_emailaddress` | 0 | `id` | `user_id → accounts_user.id` | Allauth email addresses |
| `account_emailconfirmation` | 0 | `id` | `email_address_id → account_emailaddress.id` | Allauth email verification |
| `accounts_auditlog` | 0 | `id` | `user_id → accounts_user.id`; `tenant_id → companies_company.id`; `impersonator_id → accounts_user.id` | Accounts-level audit events |
| `accounts_devicesession` | 0 | `id` | `user_id → accounts_user.id` | Tracked user sessions |
| `accounts_impersonationlog` | 0 | `id` | `impersonated_user_id`, `platform_user_id`, `approved_by_id → accounts_user.id`; `tenant_id → companies_company.id` | Platform impersonation history |
| `accounts_loginattempt` | 0 | `id` | — | Login attempt tracking |
| `accounts_phoneotpchallenge` | 0 | `id` | — | Phone OTP challenges |
| `accounts_platformstaffinvite` | 0 | `id` | `invited_by_id → accounts_user.id` | Platform staff invitations |
| `accounts_user` | 0 | `id` | `company_id → companies_company.id`; `tenant_role_id → permissions_tenantrole.id` | `saas_platform.accounts.User`; important non-secret columns include username, email, role, active/staff/superuser flags, company and tenant role |
| `accounts_user_groups` | 0 | `id` | `user_id → accounts_user.id`; `group_id → auth_group.id` | User/group join table |
| `accounts_user_user_permissions` | 0 | `id` | `user_id → accounts_user.id`; `permission_id → auth_permission.id` | User/permission join table |
| `auth_group` | 0 | `id` | — | Django groups |
| `auth_group_permissions` | 0 | `id` | `group_id → auth_group.id`; `permission_id → auth_permission.id` | Group/permission join table |
| `auth_permission` | 0 | `id` | `content_type_id → django_content_type.id` | Django model permissions |
| `authtoken_token` | 0 | `key` | `user_id → accounts_user.id` | DRF token-auth table |
| `django_admin_log` | 0 | `id` | `user_id → accounts_user.id`; `content_type_id → django_content_type.id` | Admin change history |
| `django_content_type` | 0 | `id` | — | Django model registry |
| `django_migrations` | 104 | `id` | — | Applied migration history |
| `django_session` | 0 | `session_key` | — | Django sessions |
| `django_site` | 0 | `id` | — | Django Sites framework |
| `socialaccount_socialaccount` | 0 | `id` | `user_id → accounts_user.id` | Allauth social identities |
| `socialaccount_socialapp` | 0 | `id` | — | Allauth provider configuration |
| `socialaccount_socialapp_sites` | 0 | `id` | `site_id → django_site.id`; `socialapp_id → socialaccount_socialapp.id` | Social app/site join table |
| `socialaccount_socialtoken` | 0 | `id` | `app_id → socialaccount_socialapp.id`; `account_id → socialaccount_socialaccount.id` | Allauth provider token records; no token values are reported |
| `token_blacklist_blacklistedtoken` | 0 | `id` | `token_id → token_blacklist_outstandingtoken.id` | SimpleJWT blacklist |
| `token_blacklist_outstandingtoken` | 0 | `id` | `user_id → accounts_user.id` | SimpleJWT outstanding refresh tokens |

### Tenants, organization, and permissions

| Table | Rows | PK | Foreign keys | Purpose / related model |
|---|---:|---|---|---|
| `companies_company` | 0 | `id` | `admin_id → accounts_user.id` | `saas_platform.companies.Company`; name, slug, business/industry type, verification and active state |
| `companies_domain` | 0 | `id` | `company_id → companies_company.id` | Company domains |
| `organization_accesspolicy` | 0 | `id` | `company_id → companies_company.id` | Tenant access policy |
| `organization_approvalrecord` | 0 | `id` | `workflow_id → organization_approvalworkflow.id`; `requester_id`, `approved_by_id → accounts_user.id`; `company_id → companies_company.id` | Approval instances |
| `organization_approvalworkflow` | 0 | `id` | `company_id → companies_company.id` | Approval workflow definitions |
| `organization_branch` | 0 | `id` | `company_id → companies_company.id` | Tenant branches |
| `organization_organizationdepartment` | 0 | `id` | `company_id → companies_company.id` | Tenant departments |
| `organization_organizationrole` | 0 | `id` | `company_id → companies_company.id` | Organization-specific roles |
| `organization_shift` | 0 | `id` | `company_id → companies_company.id` | Work shifts |
| `organization_staffprofile` | 0 | `id` | `user_id → accounts_user.id`; `shift_id → organization_shift.id`; `organization_role_id → organization_organizationrole.id`; `manager_id → organization_staffprofile.id`; `department_id → organization_organizationdepartment.id`; `company_id → companies_company.id`; `branch_id → organization_branch.id` | Staff profile and hierarchy |
| `permissions_permission` | 210 | `id` | — | Permission module/action definitions |
| `permissions_role` | 14 | `id` | — | Role matrix definitions |
| `permissions_rolepermission` | 715 | `id` | `role_id → permissions_role.id`; `permission_id → permissions_permission.id` | Role-to-permission assignments |
| `permissions_tenantrole` | 0 | `id` | `role_id → permissions_role.id`; `tenant_id → companies_company.id` | Tenant-specific role assignments |

### Trading, dashboard, and business records

| Table | Rows | PK | Foreign keys | Purpose / related model |
|---|---:|---|---|---|
| `dashboard_dailyinventorysummary` | 0 | `id` | `company_id → companies_company.id` | Daily inventory aggregate |
| `dashboard_dailypurchasesummary` | 0 | `id` | `company_id → companies_company.id` | Daily purchase aggregate |
| `dashboard_dailysalessummary` | 0 | `id` | `company_id → companies_company.id` | Daily sales aggregate |
| `trading_buyer` | 0 | `id` | `referred_by_id → trading_buyer.id`; `company_id → companies_company.id`; `created_by_id`, `updated_by_id`, `tenant_id → accounts_user.id` | Buyer/customer directory |
| `trading_buyer_preferred_fish_types` | 0 | `id` | `fish_id → trading_fish.id`; `buyer_id → trading_buyer.id` | Buyer/fish many-to-many join table |
| `trading_fish` | 0 | `id` | `tenant_id`, `created_by_id`, `updated_by_id → accounts_user.id`; `company_id → companies_company.id`; `category_id → trading_fishcategory.id` | Fish/product catalog |
| `trading_fishcategory` | 0 | `id` | — | Fish product categories |
| `trading_inventory` | 0 | `id` | `company_id → companies_company.id`; `created_by_id`, `updated_by_id`, `tenant_id → accounts_user.id`; `purchase_batch_id → trading_purchasebatch.id`; `fish_id → trading_fish.id` | Current stock/inventory |
| `trading_journalentry` | 0 | `id` | `payment_id → trading_payment.id`; `company_id → companies_company.id` | Payment-linked accounting journal entries |
| `trading_marketfishprice` | 0 | `id` | `fish_id → trading_fish.id`; `company_id → companies_company.id` | Market fish prices |
| `trading_payment` | 0 | `id` | `updated_by_id`, `created_by_id`, `processed_by_id`, `approved_by_id`, `tenant_id → accounts_user.id`; `company_id → companies_company.id`; `supplier_id → trading_supplier.id`; `sale_id → trading_sale.id`; `purchase_batch_id → trading_purchasebatch.id`; `buyer_id → trading_buyer.id` | Business payments |
| `trading_paymentauditlog` | 0 | `id` | `payment_id → trading_payment.id`; `company_id → companies_company.id`; `changed_by_id → accounts_user.id` | Payment change history |
| `trading_purchasebatch` | 0 | `id` | `updated_by_id`, `created_by_id`, `tenant_id → accounts_user.id`; `company_id → companies_company.id`; `supplier_id → trading_supplier.id`; `fish_category_id → trading_fishcategory.id`; `fish_id → trading_fish.id` | Purchase/batch intake |
| `trading_purchasebatchhistory` | 0 | `id` | `changed_by_id → accounts_user.id`; `batch_id → trading_purchasebatch.id` | Purchase batch history |
| `trading_sale` | 0 | `id` | `company_id → companies_company.id`; `updated_by_id`, `created_by_id`, `tenant_id → accounts_user.id`; `buyer_id → trading_buyer.id`; `batch_id → trading_purchasebatch.id` | Sales; invoice identifiers and delivery state live on this model, not a separate invoice/delivery table |
| `trading_salespermissionconfig` | 0 | `id` | `company_id → companies_company.id` | Tenant sales permission configuration |
| `trading_stockmovement` | 0 | `id` | `tenant_id`, `updated_by_id`, `created_by_id → accounts_user.id`; `purchase_batch_id → trading_purchasebatch.id`; `inventory_id → trading_inventory.id`; `fish_id → trading_fish.id`; `company_id → companies_company.id` | Stock movement history |
| `trading_supplier` | 0 | `id` | `company_id → companies_company.id`; `updated_by_id`, `created_by_id`, `tenant_id → accounts_user.id` | Supplier directory |
| `trading_whatsappconfig` | 0 | `id` | `company_id → companies_company.id` | Tenant WhatsApp integration settings |
| `trading_whatsappmessagelog` | 0 | `id` | `company_id → companies_company.id` | WhatsApp message log |

### Subscriptions, support, audit, notifications, and platform operations

| Table | Rows | PK | Foreign keys | Purpose / related model |
|---|---:|---|---|---|
| `audit_auditlog` | 0 | `id` | `user_id → accounts_user.id`; `support_ticket_id → support_supportticket.id`; `impersonation_log_id → accounts_impersonationlog.id`; `company_id → companies_company.id`; `branch_id → organization_branch.id`; `approval_workflow_id → organization_approvalworkflow.id` | Enterprise audit trail |
| `notifications_notification` | 0 | `id` | `user_id → accounts_user.id`; `company_id → companies_company.id`; `branch_id → organization_branch.id` | User/tenant notifications |
| `notifications_notificationpreference` | 0 | `id` | `user_id → accounts_user.id` | User notification preferences |
| `platform_mgr_platformincident` | 0 | `id` | `created_by_id → accounts_user.id` | Platform incidents |
| `subscriptions_subscription` | 0 | `id` | `updated_by_id`, `created_by_id`, `tenant_id → accounts_user.id`; `company_id → companies_company.id`; `tier_id → subscriptions_subscriptiontier.id` | Tenant subscription |
| `subscriptions_subscriptionaddon` | 0 | `id` | — | Available subscription add-ons |
| `subscriptions_subscriptionaddonpurchase` | 0 | `id` | `subscription_id → subscriptions_subscription.id`; `addon_id → subscriptions_subscriptionaddon.id` | Purchased add-ons |
| `subscriptions_subscriptiontier` | 0 | `id` | — | Subscription plans/tiers |
| `support_supportticket` | 0 | `id` | `linked_subscription_id → subscriptions_subscription.id`; `branch_id → organization_branch.id`; `tenant_id → companies_company.id`; `linked_impersonation_id → accounts_impersonationlog.id`; `creator_id`, `assignee_id → accounts_user.id` | Support tickets |
| `support_ticketattachment` | 0 | `id` | `message_id → support_ticketmessage.id`; `uploaded_by_id → accounts_user.id`; `ticket_id → support_supportticket.id` | Support attachments |
| `support_ticketmessage` | 0 | `id` | `ticket_id → support_supportticket.id`; `author_id → accounts_user.id` | Support ticket messages |

No dedicated `customer`, `invoice`, `delivery`, or generic `transaction` table appears in this snapshot. Customer-like counterparties are `trading_buyer`; invoice number/delivery state are fields on `trading_sale`; payment and journal-entry records are separate. No separate tenant table exists in this snapshot: `Company` is the tenant entity. Voice models exist in source, but no corresponding voice tables appear in this SQLite schema.

## Important non-secret columns by table

The columns below are schema names only; no row values are included. Credential-bearing columns, OTP material, session contents, and token values are intentionally excluded.

| Table | Important non-secret columns |
|---|---|
| `account_emailaddress` | `email`, `verified`, `primary`, `user_id` |
| `account_emailconfirmation` | `created`, `sent`, `email_address_id` |
| `accounts_auditlog` | `action`, `model_name`, `object_id`, `object_repr`, `changes`, `ip_address`, `user_id`, `tenant_id` |
| `accounts_devicesession` | `user_id`, `ip_address`, `user_agent`, `device_type`, `location`, `last_activity` |
| `accounts_impersonationlog` | `reason`, `start_time`, `end_time`, `is_active`, `tenant_id`, `platform_user_id`, `impersonated_user_id` |
| `accounts_loginattempt` | `email`, `ip_address`, `status`, `attempted_at`, `user_agent` |
| `accounts_phoneotpchallenge` | `phone`, `purpose`, `expires_at`, `verified_at`, `is_used`, `attempts` |
| `accounts_platformstaffinvite` | `email`, `role`, `department`, `status`, `expires_at`, `created_at`, `invited_by_id` |
| `accounts_user` | `username`, `email`, `role`, `is_active`, `is_staff`, `is_superuser`, `is_platform_user`, `is_suspended`, `company_id`, `tenant_role_id` |
| `accounts_user_groups` | `user_id`, `group_id` |
| `accounts_user_user_permissions` | `user_id`, `permission_id` |
| `audit_auditlog` | `module`, `entity_type`, `entity_id`, `entity_label`, `action`, `before_state`, `company_id`, `user_id` |
| `auth_group` | `name` |
| `auth_group_permissions` | `group_id`, `permission_id` |
| `auth_permission` | `content_type_id`, `codename`, `name` |
| `authtoken_token` | `created`, `user_id` |
| `companies_company` | `name`, `slug`, `business_type`, `industry_type`, `is_active`, `is_verified`, `admin_id` |
| `companies_domain` | `domain`, `is_primary`, `company_id`, `created_at` |
| `dashboard_dailyinventorysummary` | `date`, `stock_value`, `low_stock_count`, `spoilage_loss`, `company_id` |
| `dashboard_dailypurchasesummary` | `date`, `purchase_count`, `total_weight`, `total_cost`, `pending_amount`, `company_id` |
| `dashboard_dailysalessummary` | `date`, `sales_count`, `total_revenue`, `total_cost`, `total_profit`, `pending_amount`, `company_id` |
| `django_admin_log` | `object_id`, `object_repr`, `action_flag`, `change_message`, `content_type_id`, `user_id` |
| `django_content_type` | `app_label`, `model` |
| `django_migrations` | `app`, `name`, `applied` |
| `django_session` | `expire_date` |
| `django_site` | `name`, `domain` |
| `notifications_notification` | `title`, `message`, `category`, `priority`, `delivery_type`, `user_id`, `company_id`, `branch_id` |
| `notifications_notificationpreference` | `email_enabled`, `sms_enabled`, `opt_out_categories`, `user_id` |
| `organization_accesspolicy` | `name`, `policy_type`, `configuration`, `is_active`, `company_id` |
| `organization_approvalrecord` | `content_type`, `object_id`, `status`, `comments`, `workflow_id`, `requester_id`, `approved_by_id` |
| `organization_approvalworkflow` | `module`, `action`, `threshold_amount`, `required_roles`, `company_id` |
| `organization_branch` | `name`, `code`, `address`, `contact_phone`, `is_active`, `company_id` |
| `organization_organizationdepartment` | `name`, `description`, `is_active`, `company_id` |
| `organization_organizationrole` | `name`, `base_role_mapping`, `permissions`, `company_id` |
| `organization_shift` | `name`, `start_time`, `end_time`, `is_active`, `company_id` |
| `organization_staffprofile` | `status`, `temporary_access_until`, `user_id`, `shift_id`, `organization_role_id`, `manager_id`, `department_id`, `branch_id`, `company_id` |
| `permissions_permission` | `module`, `action` |
| `permissions_role` | `name`, `description`, `is_system_admin` |
| `permissions_rolepermission` | `allowed`, `role_id`, `permission_id` |
| `permissions_tenantrole` | `tenant_id`, `role_id` |
| `platform_mgr_platformincident` | `title`, `description`, `status`, `severity`, `created_by_id` |
| `socialaccount_socialaccount` | `provider`, `uid`, `last_login`, `date_joined`, `user_id` |
| `socialaccount_socialapp` | `provider`, `name`, `client_id`, `provider_id`, `settings` |
| `socialaccount_socialapp_sites` | `socialapp_id`, `site_id` |
| `socialaccount_socialtoken` | `expires_at`, `account_id`, `app_id` |
| `subscriptions_subscription` | `status`, `start_date`, `expiry_date`, `last_renewal_date`, `tier_id`, `company_id`, `tenant_id` |
| `subscriptions_subscriptionaddon` | `name`, `addon_type`, `description`, `price_monthly`, `price_yearly`, `features` |
| `subscriptions_subscriptionaddonpurchase` | `status`, `start_date`, `expiry_date`, `price_paid`, `subscription_id`, `addon_id` |
| `subscriptions_subscriptiontier` | `name`, `description`, `max_users`, `max_storage_gb`, `price_monthly`, `price_yearly` |
| `support_supportticket` | `subject`, `description`, `priority`, `status`, `sla_breach_at`, `tenant_id`, `creator_id`, `assignee_id` |
| `support_ticketattachment` | `uploaded_at`, `ticket_id`, `uploaded_by_id`, `message_id` |
| `support_ticketmessage` | `content`, `is_internal`, `created_at`, `author_id`, `ticket_id` |
| `token_blacklist_blacklistedtoken` | `blacklisted_at`, `token_id` |
| `token_blacklist_outstandingtoken` | `created_at`, `expires_at`, `user_id`, `jti` |
| `trading_buyer` | `name`, `phone`, `email`, `address`, `buyer_type`, `credit_limit`, `company_id`, `tenant_id` |
| `trading_buyer_preferred_fish_types` | `buyer_id`, `fish_id` |
| `trading_fish` | `name`, `unit_type`, `box_weight_kg`, `min_price_per_kg`, `max_price_per_kg`, `avg_price_per_kg`, `category_id`, `company_id` |
| `trading_fishcategory` | `name`, `category_type`, `description`, `icon`, `priority`, `is_featured`, `is_active` |
| `trading_inventory` | `initial_packages`, `remaining_packages`, `sold_packages`, `initial_weight_kg`, `remaining_weight_kg`, `status`, `fish_id`, `purchase_batch_id` |
| `trading_journalentry` | `date`, `account_debit`, `account_credit`, `amount`, `reference`, `payment_id`, `company_id` |
| `trading_marketfishprice` | `city`, `market_name`, `price_per_kg`, `source`, `confidence_score`, `recorded_at`, `fish_id`, `company_id` |
| `trading_payment` | `payment_type`, `payment_mode`, `amount`, `date`, `reference_number`, `supplier_id`, `sale_id`, `purchase_batch_id`, `buyer_id` |
| `trading_paymentauditlog` | `action`, `timestamp`, `changes`, `reason`, `payment_id`, `changed_by_id`, `company_id` |
| `trading_purchasebatch` | `batch_number`, `purchase_type`, `fisherman_name`, `place_of_buying`, `date`, `number_of_packages`, `supplier_id`, `fish_id`, `company_id` |
| `trading_purchasebatchhistory` | `timestamp`, `action`, `changes`, `notes`, `batch_id`, `changed_by_id` |
| `trading_sale` | `sale_type`, `invoice_number`, `date`, `number_of_packages_sold`, `delivery_status`, `buyer_id`, `batch_id`, `company_id` |
| `trading_salespermissionconfig` | `role`, `can_create_sale`, `can_edit_sale`, `can_cancel_sale`, `can_approve_sale`, `can_view_profit`, `company_id` |
| `trading_stockmovement` | `movement_type`, `quantity_packages`, `weight_kg`, `notes`, `timestamp`, `inventory_id`, `fish_id`, `company_id` |
| `trading_supplier` | `name`, `phone`, `email`, `alternate_phone`, `address`, `place_of_origin`, `supplier_type`, `company_id` |
| `trading_whatsappconfig` | `sender_number`, `templates`, `is_enabled`, `company_id` |
| `trading_whatsappmessagelog` | `recipient`, `message_type`, `message_body`, `status`, `retry_count`, `error_message`, `company_id` |

## Important model columns

The following are model-level fields, not observed values. Password hashes, OTP values, signing secrets, tokens, and session contents are intentionally omitted.

- `User`: username, email, phone, role, `company_id`, `tenant_role_id`, `is_active`, `is_staff`, `is_superuser`, `is_platform_user`, `is_suspended`.
- `Company`: name, slug, phone/email, business/industry type, `admin_id`, `is_active`, `is_verified`.
- Fish catalog: category and fish names/types, unit and price fields, active state, company/tenant ownership.
- Trading: supplier/buyer identity and credit/outstanding metadata; purchase batch weights/costs; sale/invoice/delivery state; payment amount/type/mode/status; inventory quantities and stock movement references.
- Organization: company, branch, department, role, staff/user, manager, shift, approval workflow/record.
- Subscription: tier, company/tenant, status, dates, entitlements and add-on relations.

For exact PostgreSQL schemas and current live row counts, rerun this inventory after Docker/PostgreSQL is available. The file snapshot is not a substitute for that connection.
