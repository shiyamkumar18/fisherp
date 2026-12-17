import React from "react";
import { Globe, LayoutGrid, Moon, RotateCcw, Save } from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";

export default function WorkPreferencesTab({
  form,
  onChangeTopField,
  onChangeWorkPref,
  isDirty,
  saving,
  onSave,
  onReset,
}) {
  const workPrefs = form.work_preferences || {};

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-6" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Globe size={18} className="text-gold" />
              Regional & Display Preferences
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Personalize language, timezone, formatting, and workspace defaults for your login.
            </p>
          </div>
          {isDirty && <Badge status="pending">Unsaved Changes</Badge>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="pref-language"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Language
            </label>
            <select
              id="pref-language"
              className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
              value={form.language || "en"}
              onChange={(e) => onChangeTopField("language", e.target.value)}
            >
              <option value="en">English</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="hi">Hindi (हिंदी)</option>
              <option value="ml">Malayalam (മലയാളം)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-timezone"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Timezone
            </label>
            <select
              id="pref-timezone"
              className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
              value={form.timezone || "UTC"}
              onChange={(e) => onChangeTopField("timezone", e.target.value)}
            >
              <option value="UTC">UTC (Coordinated Universal Time)</option>
              <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+05:30)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST, UTC+04:00)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT, UTC+08:00)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-date-format"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Date Format
            </label>
            <select
              id="pref-date-format"
              className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
              value={workPrefs.date_format || "DD/MM/YYYY"}
              onChange={(e) => onChangeWorkPref("date_format", e.target.value)}
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY (14/12/2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-14)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY (12/14/2026)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-currency-format"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
            >
              Number & Currency Format
            </label>
            <select
              id="pref-currency-format"
              className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
              value={workPrefs.currency_format || "INR"}
              onChange={(e) => onChangeWorkPref("currency_format", e.target.value)}
            >
              <option value="INR">INR (₹ 1,00,000.00)</option>
              <option value="USD">USD ($ 100,000.00)</option>
              <option value="AED">AED (AED 100,000.00)</option>
            </select>
          </div>
        </div>

        {/* Workspace Navigation & Table Defaults */}
        <div className="border-t border-border pt-6 space-y-4">
          <h4 className="text-sm font-bold text-textPrimary flex items-center gap-2">
            <LayoutGrid size={16} className="text-gold" />
            Dashboard & Table Display
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="work-pref-start-page"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
              >
                Default Startup Page
              </label>
              <select
                id="work-pref-start-page"
                className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
                value={workPrefs.start_page || "/dashboard"}
                onChange={(e) => onChangeWorkPref("start_page", e.target.value)}
              >
                <option value="/dashboard">Dashboard</option>
                <option value="/dashboard/orders">Orders Log</option>
                <option value="/dashboard/sales">Sales / Billing</option>
                <option value="/dashboard/purchases">Purchases</option>
                <option value="/dashboard/inventory">Inventory</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="work-pref-rows"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
              >
                Default Table Rows
              </label>
              <select
                id="work-pref-rows"
                className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
                value={workPrefs.rows_per_page || 20}
                onChange={(e) => onChangeWorkPref("rows_per_page", Number(e.target.value))}
              >
                <option value={10}>10 rows per page</option>
                <option value={20}>20 rows per page</option>
                <option value={25}>25 rows per page</option>
                <option value={50}>50 rows per page</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="work-pref-density"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
              >
                Table Density
              </label>
              <select
                id="work-pref-density"
                className="w-full h-11 px-3.5 rounded-xl border border-border bg-input text-sm text-textPrimary focus-visible:outline-none focus-visible:border-gold"
                value={workPrefs.table_density || "comfortable"}
                onChange={(e) => onChangeWorkPref("table_density", e.target.value)}
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>
          </div>
        </div>

        {/* Theme Mode */}
        <div className="border-t border-border pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border bg-bgSecondary/40 p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 h-9 w-9 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold">
                <Moon size={16} />
              </div>
              <div>
                <label
                  htmlFor="pref-theme"
                  className="text-sm font-bold text-textPrimary block"
                >
                  Application Theme
                </label>
                <p className="text-xs text-textSecondary mt-0.5">
                  FisherP runs with Deep Ocean Navy Dark Mode enabled across the trading portal.
                </p>
              </div>
            </div>
            <select
              id="pref-theme"
              className="h-10 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary opacity-80 cursor-not-allowed sm:w-56"
              value="dark"
              disabled
            >
              <option value="dark">Dark Mode (Always On)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-textSecondary">
            Preferences apply exclusively to your user profile and never modify tenant-wide settings.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            {isDirty && (
              <Button type="button" variant="outline" onClick={onReset} disabled={saving}>
                <RotateCcw size={14} />
                Reset
              </Button>
            )}
            <Button type="button" onClick={onSave} loading={saving}>
              <Save size={14} />
              Save Preferences
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
