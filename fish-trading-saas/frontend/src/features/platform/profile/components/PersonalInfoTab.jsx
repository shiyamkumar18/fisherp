import React from "react";
import { Briefcase, Lock, RotateCcw, Save } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";

export default function PersonalInfoTab({
  profile,
  form,
  onChangeField,
  isDirty,
  saving,
  validationErrors = {},
  onSave,
  onReset,
}) {
  const statusLabel = profile.is_suspended
    ? "Suspended"
    : profile.is_active === false
    ? "Inactive"
    : "Active";

  const statusVariant = profile.is_suspended
    ? "danger"
    : profile.is_active === false
    ? "pending"
    : "success";

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-6" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Briefcase size={18} className="text-gold" />
              Personal Details
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Keep your personal identity and emergency contact details current.
            </p>
          </div>
          {isDirty && (
            <Badge status="pending">Unsaved Changes</Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="profile-first-name"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              First Name
            </label>
            <Input
              id="profile-first-name"
              value={form.first_name}
              onChange={(e) => onChangeField("first_name", e.target.value)}
              placeholder="Enter first name"
              aria-invalid={Boolean(validationErrors.first_name)}
            />
            {validationErrors.first_name && (
              <p className="mt-1 text-xs text-danger">{validationErrors.first_name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-last-name"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Last Name
            </label>
            <Input
              id="profile-last-name"
              value={form.last_name}
              onChange={(e) => onChangeField("last_name", e.target.value)}
              placeholder="Enter last name"
              aria-invalid={Boolean(validationErrors.last_name)}
            />
            {validationErrors.last_name && (
              <p className="mt-1 text-xs text-danger">{validationErrors.last_name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Email Address
            </label>
            <Input
              id="profile-email"
              type="email"
              value={form.email}
              onChange={(e) => onChangeField("email", e.target.value)}
              placeholder="name@company.com"
              aria-invalid={Boolean(validationErrors.email)}
            />
            {validationErrors.email ? (
              <p className="mt-1 text-xs text-danger">{validationErrors.email}</p>
            ) : (
              <p className="mt-1 text-[11px] text-textSecondary">
                Used for login notifications and account recovery.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Phone Number
            </label>
            <Input
              id="profile-phone"
              type="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => onChangeField("phone", e.target.value)}
              placeholder="10-digit mobile number"
              aria-invalid={Boolean(validationErrors.phone)}
            />
            {validationErrors.phone ? (
              <p className="mt-1 text-xs text-danger">{validationErrors.phone}</p>
            ) : (
              <p className="mt-1 text-[11px] text-textSecondary">
                Must be 10 digits if provided.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="profile-department"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Department
            </label>
            <Input
              id="profile-department"
              value={form.department}
              onChange={(e) => onChangeField("department", e.target.value)}
              placeholder="e.g. Auction Floor, Cold Storage"
            />
          </div>

          <div>
            <label
              htmlFor="profile-employee-id"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Employee ID
            </label>
            <Input
              id="profile-employee-id"
              value={form.employee_id}
              onChange={(e) => onChangeField("employee_id", e.target.value)}
              placeholder="e.g. EMP-042"
            />
          </div>

          <div>
            <label
              htmlFor="profile-emergency-contact"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Emergency Contact
            </label>
            <Input
              id="profile-emergency-contact"
              value={form.emergency_contact}
              onChange={(e) => onChangeField("emergency_contact", e.target.value)}
              placeholder="Contact name & number"
            />
          </div>

          <div>
            <label
              htmlFor="profile-address"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Work / Mailing Address
            </label>
            <Input
              id="profile-address"
              value={form.address}
              onChange={(e) => onChangeField("address", e.target.value)}
              placeholder="Harbor branch or office address"
            />
          </div>
        </div>

        {/* Protected / Read-Only Account Metadata */}
        <div className="border-t border-border pt-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-textPrimary flex items-center gap-2">
                <Lock size={14} className="text-textSecondary" />
                Account & Workspace Identity (Protected)
              </h4>
              <p className="text-xs text-textSecondary mt-0.5">
                Managed by workspace administrators and cannot be modified here.
              </p>
            </div>
            <Badge status={statusVariant}>{statusLabel}</Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-bgSecondary/60 px-3.5 py-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                Username
              </p>
              <p className="mt-1 text-sm font-mono text-textPrimary truncate">
                @{profile.username || "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bgSecondary/60 px-3.5 py-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                User / Staff ID
              </p>
              <p className="mt-1 text-sm font-semibold text-textPrimary truncate">
                {profile.staff_id || (profile.id ? `#${profile.id}` : "—")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bgSecondary/60 px-3.5 py-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                Account Role
              </p>
              <p className="mt-1 text-sm font-semibold text-textPrimary truncate">
                {profile.role_display || profile.role || "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bgSecondary/60 px-3.5 py-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                Workspace
              </p>
              <p className="mt-1 text-sm font-semibold text-textPrimary truncate">
                {profile.company_name || (profile.is_platform_user ? "Platform" : "Unassigned")}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-textSecondary">
            Profile photo upload is not enabled in the current API; avatar uses account initials.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            {isDirty && (
              <Button type="button" variant="outline" onClick={onReset} disabled={saving}>
                <RotateCcw size={14} />
                Cancel Changes
              </Button>
            )}
            <Button type="button" onClick={onSave} loading={saving}>
              <Save size={14} />
              Save Changes
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
