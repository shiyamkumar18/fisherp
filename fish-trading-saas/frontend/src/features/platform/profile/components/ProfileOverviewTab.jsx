import React from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  KeyRound,
  Monitor,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/Badge";

function formatDateTime(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateOnly(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function ProfileOverviewTab({
  profile,
  sessions = [],
  auditLogs = [],
  onSelectTab,
}) {
  const fullName =
    [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() ||
    profile.username ||
    "Account User";

  const lastActiveRaw = profile.last_login || sessions[0]?.last_activity || null;
  const lastActiveFormatted = formatDateTime(lastActiveRaw) || "Not recorded";
  const joinedFormatted = formatDateOnly(profile.date_joined) || "Unavailable";

  const securityLogs = auditLogs.filter((item) =>
    ["LOGIN", "LOGOUT", "FAILED_LOGIN", "SECURITY_EVENT", "UPDATE"].includes(
      String(item.action || "").toUpperCase()
    )
  );
  const latestSecurityEvent = securityLogs[0] || auditLogs[0] || null;

  const authMethod =
    profile.has_usable_password === false
      ? "External SSO / OAuth"
      : profile.two_factor_enabled
      ? "Password + 2FA (TOTP)"
      : "Password";

  const statusLabel = profile.is_suspended
    ? "Suspended"
    : profile.is_active === false
    ? "Inactive"
    : "Active";

  const statusBadgeVariant = profile.is_suspended
    ? "danger"
    : profile.is_active === false
    ? "pending"
    : "success";

  return (
    <div className="space-y-6">
      {/* Compact Key Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 flex items-start justify-between gap-3" hoverEffect={false}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
              Workspace
            </p>
            <p className="mt-1 text-base font-bold text-textPrimary truncate">
              {profile.company_name || (profile.is_platform_user ? "Platform Operations" : "Unassigned")}
            </p>
            <p className="mt-0.5 text-xs text-textSecondary truncate">
              {profile.schema_name ? `@${profile.schema_name}` : "No workspace slug"}
            </p>
          </div>
          <div className="h-9 w-9 shrink-0 rounded-xl bg-goldSoft flex items-center justify-center text-gold">
            <Building2 size={18} />
          </div>
        </Card>

        <Card className="p-4 flex items-start justify-between gap-3" hoverEffect={false}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
              Two-Factor Auth
            </p>
            <p
              className={`mt-1 text-base font-bold ${
                profile.two_factor_enabled ? "text-success" : "text-warning"
              }`}
            >
              {profile.two_factor_enabled ? "Enabled" : "Disabled"}
            </p>
            <p className="mt-0.5 text-xs text-textSecondary truncate">
              {profile.two_factor_enabled ? "Authenticator verified" : "Action recommended"}
            </p>
          </div>
          <div
            className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${
              profile.two_factor_enabled
                ? "bg-success/10 text-success"
                : "bg-warning/10 text-warning"
            }`}
          >
            {profile.two_factor_enabled ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
          </div>
        </Card>

        <Card className="p-4 flex items-start justify-between gap-3" hoverEffect={false}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
              Active Sessions
            </p>
            <p className="mt-1 text-base font-bold text-textPrimary">
              {sessions.length} {sessions.length === 1 ? "Device" : "Devices"}
            </p>
            <p className="mt-0.5 text-xs text-textSecondary truncate">
              {sessions.length > 0 ? "Tracked browser sessions" : "Session tracking ready"}
            </p>
          </div>
          <div className="h-9 w-9 shrink-0 rounded-xl bg-bgSecondary flex items-center justify-center text-textSecondary border border-border">
            <Monitor size={18} />
          </div>
        </Card>

        <Card className="p-4 flex items-start justify-between gap-3" hoverEffect={false}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
              Last Sign-In
            </p>
            <p className="mt-1 text-sm font-bold text-textPrimary truncate" title={lastActiveFormatted}>
              {lastActiveFormatted}
            </p>
            <p className="mt-0.5 text-xs text-textSecondary truncate">
              {profile.last_login_ip ? `IP: ${profile.last_login_ip}` : "No IP recorded"}
            </p>
          </div>
          <div className="h-9 w-9 shrink-0 rounded-xl bg-bgSecondary flex items-center justify-center text-textSecondary border border-border">
            <Clock size={18} />
          </div>
        </Card>
      </div>

      {/* 2-Column Account & Security Detail Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-5" hoverEffect={false}>
          <div className="flex items-center justify-between border-b border-border pb-3.5">
            <div className="flex items-center gap-2.5">
              <UserCheck size={18} className="text-gold" />
              <h3 className="text-base font-bold text-textPrimary">Account Information</h3>
            </div>
            <Badge status={statusBadgeVariant}>{statusLabel}</Badge>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Full Name
              </dt>
              <dd className="mt-1 font-semibold text-textPrimary truncate">{fullName}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Username
              </dt>
              <dd className="mt-1 font-mono text-xs text-textPrimary truncate">
                @{profile.username || "unavailable"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Email Address
              </dt>
              <dd className="mt-1 font-medium text-textPrimary truncate">
                {profile.email || "Not provided"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Assigned Role
              </dt>
              <dd className="mt-1 font-semibold text-textPrimary truncate">
                {profile.role_display || profile.role || "User"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Authentication Method
              </dt>
              <dd className="mt-1 font-medium text-textPrimary truncate">{authMethod}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                Member Since
              </dt>
              <dd className="mt-1 font-medium text-textPrimary flex items-center gap-1.5">
                <Calendar size={13} className="text-textSecondary shrink-0" />
                <span>{joinedFormatted}</span>
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-6 space-y-5" hoverEffect={false}>
          <div className="flex items-center justify-between border-b border-border pb-3.5">
            <div className="flex items-center gap-2.5">
              <Shield size={18} className="text-gold" />
              <h3 className="text-base font-bold text-textPrimary">Security Summary</h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab?.("security")}
              className="text-xs font-semibold text-gold hover:underline inline-flex items-center gap-1"
            >
              Open Security Center <ArrowRight size={12} />
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bgSecondary/60 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <KeyRound size={16} className="text-gold shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-textPrimary">Password Sign-In</p>
                  <p className="text-xs text-textSecondary truncate">
                    {profile.has_usable_password === false
                      ? "Password not set (SSO-only account)"
                      : "Password configured for account login"}
                  </p>
                </div>
              </div>
              <Badge status={profile.has_usable_password === false ? "pending" : "success"}>
                {profile.has_usable_password === false ? "SSO" : "Active"}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bgSecondary/60 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <CheckCircle2
                  size={16}
                  className={profile.two_factor_enabled ? "text-success shrink-0" : "text-warning shrink-0"}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-textPrimary">
                    Two-Factor Authentication
                  </p>
                  <p className="text-xs text-textSecondary truncate">
                    {profile.two_factor_enabled
                      ? "TOTP authenticator & backup codes active"
                      : "Enable an authenticator app to secure sign-ins"}
                  </p>
                </div>
              </div>
              <Badge status={profile.two_factor_enabled ? "success" : "pending"}>
                {profile.two_factor_enabled ? "Enabled" : "Disabled"}
              </Badge>
            </div>

            <div className="rounded-xl border border-border bg-bgSecondary/40 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                Latest Security / Account Activity
              </p>
              {latestSecurityEvent ? (
                <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-textPrimary truncate">
                    {latestSecurityEvent.action}{" "}
                    {latestSecurityEvent.entity_type || latestSecurityEvent.module || "Account"} —{" "}
                    <span className="font-normal text-textSecondary">
                      {latestSecurityEvent.entity_label || latestSecurityEvent.reason || "Event recorded"}
                    </span>
                  </span>
                  <span className="shrink-0 text-textSecondary">
                    {formatDateTime(latestSecurityEvent.performed_at || latestSecurityEvent.timestamp) || "Recent"}
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-xs text-textSecondary">
                  No recent security or audit events recorded for this workspace.
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card className="p-6 space-y-4" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-textPrimary">Quick Actions</h3>
            <p className="text-xs text-textSecondary">
              Jump directly to key personal, security, and workspace controls.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              id: "personal",
              label: "Edit Personal Info",
              desc: "Name, phone & contact",
              icon: Briefcase,
            },
            {
              id: "security",
              label: "Manage Security",
              desc: "Password, 2FA & devices",
              icon: Shield,
            },
            {
              id: "notifications",
              label: "Manage Notifications",
              desc: "Email, SMS & alert rules",
              icon: Bell,
            },
            {
              id: "history",
              label: "Activity History",
              desc: "View audit timeline",
              icon: Activity,
            },
            {
              id: "preferences",
              label: "Work Preferences",
              desc: "Locale, tables & startup",
              icon: Settings,
            },
          ].map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onSelectTab?.(action.id)}
              className="group flex items-center gap-3 rounded-xl border border-border bg-bgSecondary/50 p-3.5 text-left hover:border-gold/50 hover:bg-hover transition-all cursor-pointer"
            >
              <div className="h-9 w-9 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold group-hover:bg-goldSoft transition-colors">
                <action.icon size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-textPrimary truncate">{action.label}</p>
                <p className="text-[11px] text-textSecondary truncate">{action.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
