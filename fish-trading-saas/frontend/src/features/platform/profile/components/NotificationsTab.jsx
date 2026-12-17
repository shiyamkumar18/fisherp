import React from "react";
import { Bell, Mail, MessageSquare, RotateCcw, Save, ShieldCheck } from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";

const DELIVERY_CHANNELS = [
  {
    id: "email_alerts",
    title: "Email Notifications",
    desc: "Receive daily trading summaries, invoice alerts, and security notices via email.",
    icon: Mail,
  },
  {
    id: "sms_alerts",
    title: "SMS Priority Alerts",
    desc: "Receive SMS alerts for urgent payment failures and high-priority account activity.",
    icon: MessageSquare,
  },
];

const CATEGORY_GROUPS = [
  {
    group: "Account & Security",
    items: [
      {
        id: "security_alerts",
        title: "Account & Security Notifications",
        desc: "New device sign-ins, password changes, and two-factor authentication updates.",
      },
      {
        id: "system_announcements",
        title: "System Announcements",
        desc: "Planned maintenance windows, release updates, and platform service notices.",
      },
    ],
  },
  {
    group: "Trading & Operations",
    items: [
      {
        id: "purchase_updates",
        title: "Purchase Notifications",
        desc: "New purchase batches, supplier arrivals, and landed-cost updates.",
      },
      {
        id: "sales_updates",
        title: "Sales Notifications",
        desc: "Sales invoices, buyer order dispatches, and credit billing updates.",
      },
      {
        id: "inventory_alerts",
        title: "Inventory Notifications",
        desc: "Low-stock thresholds, spoilage warnings, and cold-storage alerts.",
      },
      {
        id: "price_alerts",
        title: "Market Price Shifts",
        desc: "Significant changes in recorded fish species purchase or selling rates.",
      },
      {
        id: "payment_updates",
        title: "Payment & Settlement Notifications",
        desc: "Customer receipts, supplier settlements, and overdue balance reminders.",
      },
    ],
  },
];

function ToggleSwitch({ id, checked, onChange, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
        checked
          ? "bg-primary border-primary"
          : "bg-bgSecondary border-borderStrong"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full transition-transform ${
          checked
            ? "translate-x-5 bg-ctaText"
            : "translate-x-1 bg-textSecondary"
        }`}
      />
    </button>
  );
}

export default function NotificationsTab({
  settings = {},
  onToggleSetting,
  isDirty,
  saving,
  onSave,
  onReset,
}) {
  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-6" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Bell size={18} className="text-gold" />
              Notification Preferences
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Choose which delivery channels and operational categories notify your account.
            </p>
          </div>
          {isDirty && <Badge status="pending">Unsaved Changes</Badge>}
        </div>

        {/* Supported Delivery Channels */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-textSecondary">
              Delivery Channels
            </h4>
            <span className="text-[11px] text-textSecondary">
              Supported channels: Email & SMS
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {DELIVERY_CHANNELS.map((channel) => {
              const checked = Boolean(settings?.[channel.id]);
              return (
                <div
                  key={channel.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-border bg-bgSecondary/40 p-4 hover:border-gold/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold">
                      <channel.icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`notif-${channel.id}`}
                          className="text-sm font-bold text-textPrimary cursor-pointer"
                        >
                          {channel.title}
                        </label>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            checked
                              ? "bg-success/10 text-success"
                              : "bg-border/40 text-textSecondary"
                          }`}
                        >
                          {checked ? "On" : "Off"}
                        </span>
                      </div>
                      <p className="text-xs text-textSecondary mt-1">{channel.desc}</p>
                    </div>
                  </div>
                  <ToggleSwitch
                    id={`notif-${channel.id}`}
                    checked={checked}
                    onChange={(val) => onToggleSetting(channel.id, val)}
                    label={channel.title}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Groups */}
        {CATEGORY_GROUPS.map((section) => (
          <div key={section.group} className="space-y-3 border-t border-border pt-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-textSecondary flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-gold" />
              {section.group}
            </h4>

            <div className="space-y-2.5">
              {section.items.map((item) => {
                const checked = Boolean(settings?.[item.id]);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border bg-bgSecondary/30 px-4 py-3.5 hover:border-gold/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`notif-${item.id}`}
                          className="text-sm font-bold text-textPrimary cursor-pointer"
                        >
                          {item.title}
                        </label>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            checked
                              ? "bg-success/10 text-success"
                              : "bg-border/40 text-textSecondary"
                          }`}
                        >
                          {checked ? "Enabled" : "Muted"}
                        </span>
                      </div>
                      <p className="text-xs text-textSecondary mt-0.5">{item.desc}</p>
                    </div>
                    <ToggleSwitch
                      id={`notif-${item.id}`}
                      checked={checked}
                      onChange={(val) => onToggleSetting(item.id, val)}
                      label={item.title}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-textSecondary">
            Saved directly to your account profile without affecting other workspace members.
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
