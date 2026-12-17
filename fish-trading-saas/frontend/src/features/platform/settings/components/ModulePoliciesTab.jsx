import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Mic,
  Package,
  RotateCcw,
  Save,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";

const MODULE_META = {
  sales: {
    title: "Sales & Billing Rules",
    desc: "Configure sales invoice approval flags, credit day guidelines, and discount guardrails.",
    icon: ShoppingCart,
    defaults: {
      require_approval: false,
      default_credit_days: 7,
      max_discount_pct: 15,
      require_customer_on_credit: true,
    },
  },
  purchase: {
    title: "Purchase Batch Rules",
    desc: "Control purchase intake approvals, supplier reference checks, and overhead guidelines.",
    icon: ShoppingBag,
    defaults: {
      require_approval: false,
      require_supplier_reference: false,
      approval_threshold_amount: 50000,
    },
  },
  inventory: {
    title: "Inventory & Cold Storage Rules",
    desc: "Manage stock adjustment approvals, low-stock warning thresholds, and negative-stock safeguards.",
    icon: Package,
    defaults: {
      require_approval: false,
      prevent_negative_stock: true,
      low_stock_alert_kg: 25,
      allow_manual_adjustments: true,
    },
  },
  payment: {
    title: "Financial & Settlement Rules",
    desc: "Configure payment reference requirements, settlement approvals, and refund controls.",
    icon: Banknote,
    defaults: {
      require_approval: false,
      require_reference_non_cash: true,
      high_value_threshold: 100000,
    },
  },
  voice: {
    title: "Voice AI Assistant Rules",
    desc: "Manage availability, Tamil/Tanglish NLP parsing, and strict pre-save confirmations.",
    icon: Mic,
    defaults: {
      enabled: true,
      tamil_support: true,
      strict_confirmation: true,
    },
  },
};

function PolicySwitch({ id, checked, disabled, onChange, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
        checked ? "bg-primary border-primary" : "bg-bgSecondary border-borderStrong"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full transition-transform ${
          checked ? "translate-x-5 bg-ctaText" : "translate-x-1 bg-textSecondary"
        }`}
      />
    </button>
  );
}

export default function ModulePoliciesTab({
  moduleKey,
  companySettings = {},
  canEdit = false,
  onSavePolicy,
  onOpenWorkflows,
  onDirtyChange,
}) {
  const meta = MODULE_META[moduleKey] || MODULE_META.sales;
  const Icon = meta.icon;

  const [policy, setPolicy] = useState(() => ({
    ...meta.defaults,
    ...(companySettings[moduleKey] || {}),
  }));
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify({ ...meta.defaults, ...(companySettings[moduleKey] || {}) })
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const next = { ...meta.defaults, ...(companySettings[moduleKey] || {}) };
    setPolicy(next);
    setSavedJson(JSON.stringify(next));
    setError("");
  }, [moduleKey, companySettings, meta.defaults]);

  const isDirty = useMemo(() => JSON.stringify(policy) !== savedJson, [policy, savedJson]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const updateField = (key, value) => {
    setPolicy((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const handleSave = async () => {
    if (
      (policy.default_credit_days !== undefined && Number(policy.default_credit_days) < 0) ||
      (policy.max_discount_pct !== undefined &&
        (Number(policy.max_discount_pct) < 0 || Number(policy.max_discount_pct) > 100)) ||
      (policy.low_stock_alert_kg !== undefined && Number(policy.low_stock_alert_kg) < 0)
    ) {
      setError("Numeric thresholds cannot be negative (and max discount must be 0–100%).");
      return;
    }

    setSaving(true);
    try {
      await onSavePolicy(moduleKey, policy);
      setSavedJson(JSON.stringify(policy));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    try {
      setPolicy(JSON.parse(savedJson));
    } catch {
      setPolicy({ ...meta.defaults, ...(companySettings[moduleKey] || {}) });
    }
    setError("");
  };

  return (
    <Card className="p-6 space-y-6" hoverEffect={false}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
            <Icon size={18} className="text-gold" />
            {meta.title}
          </h3>
          <p className="text-xs text-textSecondary mt-1">{meta.desc}</p>
        </div>
        {isDirty && <Badge status="pending">Unsaved Policy Changes</Badge>}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger flex items-center gap-2">
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      {moduleKey === "voice" ? (
        <div className="space-y-3">
          {[
            {
              key: "enabled",
              title: "Enable Voice Assistant",
              desc: "Allow authorized staff to open the Voice Assistant drawer for hands-free entry (requires Voice AI subscription entitlement).",
            },
            {
              key: "tamil_support",
              title: "Tamil & Tanglish NLP Parsing",
              desc: "Enable Tamil and Tanglish fisheries terminology parsing alongside English commands.",
            },
            {
              key: "strict_confirmation",
              title: "Strict Pre-Save Confirmation",
              desc: "Require explicit manual confirmation before committing parsed voice orders to ledgers.",
            },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-4 rounded-xl border border-border bg-bgSecondary/35 p-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-textPrimary">{row.title}</p>
                <p className="text-xs text-textSecondary mt-0.5">{row.desc}</p>
              </div>
              <PolicySwitch
                id={`policy-${row.key}`}
                checked={Boolean(policy[row.key])}
                disabled={!canEdit}
                label={row.title}
                onChange={(val) => updateField(row.key, val)}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Core Manager Approval Switch */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-bgSecondary/35 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-textPrimary">Require Manager Approval</p>
                <Badge status={policy.require_approval ? "success" : "default"}>
                  {policy.require_approval ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <p className="text-xs text-textSecondary mt-1">
                Flag sensitive {moduleKey} transactions for supervisor/manager review under your Approval Workflows.
              </p>
            </div>
            <PolicySwitch
              id={`policy-${moduleKey}-approval`}
              checked={Boolean(policy.require_approval)}
              disabled={!canEdit}
              label={`Require Manager Approval for ${moduleKey}`}
              onChange={(val) => updateField("require_approval", val)}
            />
          </div>

          {/* Module-Specific Saved Thresholds */}
          {moduleKey === "sales" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pol-credit-days" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Default Buyer Credit Terms (Days)
                </label>
                <Input
                  id="pol-credit-days"
                  type="number"
                  min={0}
                  value={policy.default_credit_days ?? 7}
                  disabled={!canEdit}
                  onChange={(e) => updateField("default_credit_days", Number(e.target.value))}
                />
              </div>
              <div>
                <label htmlFor="pol-max-discount" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Max Allowed Discount Guideline (%)
                </label>
                <Input
                  id="pol-max-discount"
                  type="number"
                  min={0}
                  max={100}
                  value={policy.max_discount_pct ?? 15}
                  disabled={!canEdit}
                  onChange={(e) => updateField("max_discount_pct", Number(e.target.value))}
                />
              </div>
            </div>
          )}

          {moduleKey === "purchase" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pol-pur-thresh" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Manager Review Threshold Amount
                </label>
                <Input
                  id="pol-pur-thresh"
                  type="number"
                  min={0}
                  value={policy.approval_threshold_amount ?? 50000}
                  disabled={!canEdit}
                  onChange={(e) => updateField("approval_threshold_amount", Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bgSecondary/30 px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-textPrimary">Supplier Reference Check</p>
                  <p className="text-xs text-textSecondary">Prompt for harbor receipt / slip reference</p>
                </div>
                <PolicySwitch
                  id="pol-pur-ref"
                  checked={Boolean(policy.require_supplier_reference)}
                  disabled={!canEdit}
                  label="Supplier Reference Check"
                  onChange={(val) => updateField("require_supplier_reference", val)}
                />
              </div>
            </div>
          )}

          {moduleKey === "inventory" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pol-low-stock" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Low Stock Alert Threshold (kg)
                </label>
                <Input
                  id="pol-low-stock"
                  type="number"
                  min={0}
                  value={policy.low_stock_alert_kg ?? 25}
                  disabled={!canEdit}
                  onChange={(e) => updateField("low_stock_alert_kg", Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bgSecondary/30 px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-textPrimary">Prevent Negative Stock</p>
                  <p className="text-xs text-textSecondary">Block sales exceeding remaining batch weight</p>
                </div>
                <PolicySwitch
                  id="pol-inv-neg"
                  checked={policy.prevent_negative_stock !== false}
                  disabled={!canEdit}
                  label="Prevent Negative Stock"
                  onChange={(val) => updateField("prevent_negative_stock", val)}
                />
              </div>
            </div>
          )}

          {moduleKey === "payment" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pol-pay-thresh" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  High-Value Payment Threshold
                </label>
                <Input
                  id="pol-pay-thresh"
                  type="number"
                  min={0}
                  value={policy.high_value_threshold ?? 100000}
                  disabled={!canEdit}
                  onChange={(e) => updateField("high_value_threshold", Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bgSecondary/30 px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-textPrimary">Require Non-Cash Reference ID</p>
                  <p className="text-xs text-textSecondary">Enforce UTR / Bank / Cheque reference on settlements</p>
                </div>
                <PolicySwitch
                  id="pol-pay-ref"
                  checked={policy.require_reference_non_cash !== false}
                  disabled={!canEdit}
                  label="Require Non-Cash Reference ID"
                  onChange={(val) => updateField("require_reference_non_cash", val)}
                />
              </div>
            </div>
          )}

          {onOpenWorkflows && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-xs">
              <span className="text-textSecondary">
                Multi-stage approvers and amount triggers are enforced via <strong className="text-textPrimary">Approval Workflows</strong>.
              </span>
              <button
                type="button"
                onClick={onOpenWorkflows}
                className="inline-flex items-center gap-1 font-bold text-gold hover:underline shrink-0 cursor-pointer"
              >
                Manage Approval Workflows <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {canEdit && (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-textSecondary">
            Saves only the {meta.title} configuration to your workspace settings.
          </span>
          <div className="flex items-center justify-end gap-2.5">
            {isDirty && (
              <Button type="button" variant="outline" onClick={handleReset} disabled={saving}>
                <RotateCcw size={14} />
                Cancel
              </Button>
            )}
            <Button type="button" onClick={handleSave} loading={saving} disabled={!isDirty}>
              <Save size={14} />
              Save Policy
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
