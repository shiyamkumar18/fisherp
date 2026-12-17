import React, { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Globe, Lock, RotateCcw, Save, Upload } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

const BUSINESS_TYPES = [
  { value: "", label: "Select Business Type" },
  { value: "proprietorship", label: "Proprietorship" },
  { value: "partnership", label: "Partnership" },
  { value: "llp", label: "Limited Liability Partnership (LLP)" },
  { value: "pvt_ltd", label: "Private Limited" },
  { value: "public_ltd", label: "Public Limited" },
  { value: "cooperative", label: "Cooperative" },
  { value: "other", label: "Other" },
];

const INDUSTRY_TYPES = [
  { value: "fishing", label: "Fishing & Aquaculture" },
  { value: "seafood_processing", label: "Seafood Processing" },
  { value: "seafood_export", label: "Seafood Export" },
  { value: "seafood_retail", label: "Seafood Retail" },
  { value: "wholesale", label: "Wholesale Trading" },
  { value: "restaurant", label: "Restaurant / Hotel" },
  { value: "other", label: "Other" },
];

function buildProfileSnapshot(company = {}) {
  const regional = company.settings?.regional || {};
  return {
    name: company.name || "",
    phone: company.phone || "",
    email: company.email || "",
    gst: company.gst || "",
    business_registration_number: company.business_registration_number || "",
    website: company.website || "",
    business_type: company.business_type || "",
    industry_type: company.industry_type || "fishing",
    address: company.address || "",
    city: company.city || "",
    state: company.state || "",
    country: company.country || "India",
    postal_code: company.postal_code || "",
    regional: {
      timezone: regional.timezone || "Asia/Kolkata",
      currency: regional.currency || "INR",
      date_format: regional.date_format || "DD/MM/YYYY",
      language: regional.language || "en",
    },
  };
}

export default function WorkspaceProfileTab({
  company = {},
  canEdit = false,
  onSaveCompany,
  onDirtyChange,
  resetSignal = 0,
}) {
  const [form, setForm] = useState(() => buildProfileSnapshot(company));
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(buildProfileSnapshot(company)));
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const snap = buildProfileSnapshot(company);
    setForm(snap);
    setSavedJson(JSON.stringify(snap));
    setLogoFile(null);
    setLogoPreview(null);
    setErrors({});
  }, [company, resetSignal]);

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  const isDirty = useMemo(
    () => Boolean(logoFile) || JSON.stringify(form) !== savedJson,
    [form, savedJson, logoFile]
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const setRegional = (key, value) => {
    setForm((prev) => ({
      ...prev,
      regional: { ...prev.regional, [key]: value },
    }));
  };

  const handleLogoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = "Organization name is required.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Enter a valid business email.";
    }
    if (form.website && !/^https?:\/\/.+/i.test(form.website.trim())) {
      errs.website = "Website must start with http:// or https://";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const executeSave = async () => {
    setConfirmSaveOpen(false);
    setSaving(true);
    try {
      await onSaveCompany(
        {
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          gst: form.gst.trim(),
          business_registration_number: form.business_registration_number.trim(),
          website: form.website.trim(),
          business_type: form.business_type,
          industry_type: form.industry_type,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          country: form.country.trim(),
          postal_code: form.postal_code.trim(),
          settings: {
            ...(company.settings || {}),
            regional: form.regional,
          },
        },
        logoFile
      );
      setSavedJson(JSON.stringify(form));
      setLogoFile(null);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSave = () => {
    if (!validate()) return;
    const prev = JSON.parse(savedJson);
    const identityChanged =
      prev.name !== form.name || prev.email !== form.email || prev.gst !== form.gst;
    if (identityChanged) {
      setConfirmSaveOpen(true);
      return;
    }
    executeSave();
  };

  const handleReset = () => {
    try {
      setForm(JSON.parse(savedJson));
    } catch {
      setForm(buildProfileSnapshot(company));
    }
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoFile(null);
    setLogoPreview(null);
    setErrors({});
  };

  const displayLogo = logoPreview || company.logo || null;

  return (
    <div className="space-y-6">
      {/* Workspace Configuration Status Bar */}
      <Card className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" hoverEffect={false}>
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-16 w-16 shrink-0 rounded-2xl border border-border bg-bgSecondary flex items-center justify-center overflow-hidden">
            {displayLogo ? (
              <img src={displayLogo} alt={company.name || "Company Logo"} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xl font-extrabold text-gold uppercase">
                {(form.name || company.name || "F")[0]}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-textPrimary truncate">
                {form.name || company.name || "Workspace Organization"}
              </h3>
              <Badge status={company.is_active === false ? "danger" : "success"}>
                {company.is_active === false ? "Inactive" : "Active Workspace"}
              </Badge>
              {company.is_verified && <Badge status="primary">Verified</Badge>}
            </div>
            <p className="text-xs text-textSecondary mt-1 truncate">
              Tenant ID: <span className="font-mono text-textPrimary">{company.slug || "—"}</span>
              {company.owner_name ? ` • Primary Admin: ${company.owner_name}` : ""}
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleLogoSelect}
              aria-label="Upload company logo"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              {logoFile ? "Change Selected Logo" : "Upload Logo"}
            </Button>
          </div>
        )}
      </Card>

      {/* Company Information */}
      <Card className="p-6 space-y-6" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2 text-textPrimary">
              <Building2 size={18} className="text-gold" />
              Company Information
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Registered legal identity, contact information, and tax registration details.
            </p>
          </div>
          {isDirty && <Badge status="pending">Unsaved Changes</Badge>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="ws-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Workspace / Company Name *
            </label>
            <Input
              id="ws-name"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              disabled={!canEdit}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name && <p className="mt-1 text-xs text-danger">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="ws-slug" className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-textSecondary">
              <span>Workspace Identifier</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-textSecondary">
                <Lock size={10} /> Read-Only
              </span>
            </label>
            <Input id="ws-slug" value={company.slug || ""} disabled className="font-mono" />
          </div>

          <div>
            <label htmlFor="ws-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Business Email
            </label>
            <Input
              id="ws-email"
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              disabled={!canEdit}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && <p className="mt-1 text-xs text-danger">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="ws-phone" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Phone Number
            </label>
            <Input
              id="ws-phone"
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              disabled={!canEdit}
            />
          </div>

          <div>
            <label htmlFor="ws-gst" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              GST / Tax ID
            </label>
            <Input
              id="ws-gst"
              value={form.gst}
              onChange={(e) => setField("gst", e.target.value)}
              disabled={!canEdit}
            />
          </div>

          <div>
            <label htmlFor="ws-reg" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Business Registration Number
            </label>
            <Input
              id="ws-reg"
              value={form.business_registration_number}
              onChange={(e) => setField("business_registration_number", e.target.value)}
              disabled={!canEdit}
              placeholder="CIN / Trade License ID"
            />
          </div>

          <div>
            <label htmlFor="ws-website" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Website
            </label>
            <Input
              id="ws-website"
              type="url"
              value={form.website}
              onChange={(e) => setField("website", e.target.value)}
              disabled={!canEdit}
              placeholder="https://example.com"
              aria-invalid={Boolean(errors.website)}
            />
            {errors.website && <p className="mt-1 text-xs text-danger">{errors.website}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ws-btype" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Business Type
              </label>
              <select
                id="ws-btype"
                value={form.business_type}
                onChange={(e) => setField("business_type", e.target.value)}
                disabled={!canEdit}
                className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
              >
                {BUSINESS_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ws-itype" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Industry
              </label>
              <select
                id="ws-itype"
                value={form.industry_type}
                onChange={(e) => setField("industry_type", e.target.value)}
                disabled={!canEdit}
                className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
              >
                {INDUSTRY_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="ws-address" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Business Address
            </label>
            <Input
              id="ws-address"
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              disabled={!canEdit}
              placeholder="Street / Market stall / Harbor dock"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 md:col-span-2 gap-4">
            <div>
              <label htmlFor="ws-city" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                City
              </label>
              <Input
                id="ws-city"
                value={form.city}
                onChange={(e) => setField("city", e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div>
              <label htmlFor="ws-state" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                State / Region
              </label>
              <Input
                id="ws-state"
                value={form.state}
                onChange={(e) => setField("state", e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div>
              <label htmlFor="ws-postal" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Postal Code
              </label>
              <Input
                id="ws-postal"
                value={form.postal_code}
                onChange={(e) => setField("postal_code", e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Regional Settings */}
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="border-b border-border pb-4">
          <h3 className="text-base font-bold flex items-center gap-2 text-textPrimary">
            <Globe size={18} className="text-gold" />
            Regional Defaults
          </h3>
          <p className="text-xs text-textSecondary mt-1">
            Organization-wide country, currency, timezone, and date formatting defaults.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label htmlFor="ws-country" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Country
            </label>
            <Input
              id="ws-country"
              value={form.country}
              onChange={(e) => setField("country", e.target.value)}
              disabled={!canEdit}
            />
          </div>

          <div>
            <label htmlFor="ws-tz" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Timezone
            </label>
            <select
              id="ws-tz"
              value={form.regional.timezone}
              onChange={(e) => setRegional("timezone", e.target.value)}
              disabled={!canEdit}
              className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
            </select>
          </div>

          <div>
            <label htmlFor="ws-currency" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Currency
            </label>
            <select
              id="ws-currency"
              value={form.regional.currency}
              onChange={(e) => setRegional("currency", e.target.value)}
              disabled={!canEdit}
              className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="AED">AED</option>
            </select>
          </div>

          <div>
            <label htmlFor="ws-datefmt" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Date Format
            </label>
            <select
              id="ws-datefmt"
              value={form.regional.date_format}
              onChange={(e) => setRegional("date_format", e.target.value)}
              disabled={!canEdit}
              className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>

          <div>
            <label htmlFor="ws-lang" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Language
            </label>
            <select
              id="ws-lang"
              value={form.regional.language}
              onChange={(e) => setRegional("language", e.target.value)}
              disabled={!canEdit}
              className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold disabled:opacity-50"
            >
              <option value="en">English</option>
              <option value="ta">Tamil</option>
              <option value="hi">Hindi</option>
              <option value="ml">Malayalam</option>
            </select>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-xs text-textSecondary">
              Changes affect organization invoices, company headers, and regional formatting.
            </span>
            <div className="flex items-center justify-end gap-2.5">
              {isDirty && (
                <Button type="button" variant="outline" onClick={handleReset} disabled={saving}>
                  <RotateCcw size={14} />
                  Cancel
                </Button>
              )}
              <Button
                type="button"
                onClick={handleRequestSave}
                loading={saving}
                disabled={!isDirty}
              >
                <Save size={14} />
                Save Workspace Profile
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm Company Identity Update?"
        description="You changed the company name, email, or GST/Tax ID. These details appear on invoices and business records."
        confirmLabel="Confirm & Save"
        onConfirm={executeSave}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </div>
  );
}
