import React, { useState } from "react";
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Lock,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

const SECURITY_ACTIONS = new Set([
  "LOGIN",
  "LOGOUT",
  "FAILED_LOGIN",
  "SECURITY_EVENT",
  "PERMISSION_DENIED",
  "IMPERSONATION_START",
  "IMPERSONATION_STOP",
]);

function formatTimestamp(ts) {
  if (!ts) return "Unknown time";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "Unknown time";
  return d.toLocaleString();
}

export default function SecuritySessionsTab({
  profile,
  sessions = [],
  auditLogs = [],
  onOpenPasswordModal,
  onOpenTwoFactorModal,
  onLogoutDevice,
}) {
  const [confirmTarget, setConfirmTarget] = useState(null); // null | 'all' | sessionObject

  const securityLogs = auditLogs.filter((log) => {
    const action = String(log.action || "").toUpperCase();
    const label = `${log.entity_type || ""} ${log.entity_label || ""}`.toLowerCase();
    return (
      SECURITY_ACTIONS.has(action) ||
      label.includes("password") ||
      label.includes("2fa") ||
      label.includes("session")
    );
  });

  const handleConfirmRevoke = async () => {
    if (!confirmTarget) return;
    const idToRevoke = confirmTarget === "all" ? "all" : confirmTarget.id;
    setConfirmTarget(null);
    await onLogoutDevice(idToRevoke);
  };

  return (
    <div className="space-y-6">
      {/* Security Posture Summary Banner */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4" hoverEffect={false}>
        <div className="flex items-start gap-3.5">
          <div
            className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center ${
              profile.two_factor_enabled
                ? "bg-success/10 text-success"
                : "bg-warning/10 text-warning"
            }`}
          >
            {profile.two_factor_enabled ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-textPrimary">Account Security Center</h3>
              <Badge status={profile.two_factor_enabled ? "success" : "pending"}>
                {profile.two_factor_enabled ? "2FA Protected" : "2FA Recommended"}
              </Badge>
            </div>
            <p className="text-xs text-textSecondary mt-1">
              {profile.two_factor_enabled
                ? "Two-factor authentication and session controls are actively protecting your account."
                : "Enable Two-Factor Authentication below to require a 6-digit authenticator code on sign-in."}
            </p>
          </div>
        </div>
      </Card>

      {/* Authentication Controls */}
      <Card className="p-6 space-y-4" hoverEffect={false}>
        <div className="border-b border-border pb-4">
          <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
            <Lock size={18} className="text-gold" />
            Password & Two-Factor Authentication
          </h3>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-4 border border-border rounded-xl bg-bgSecondary/50 gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 h-9 w-9 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold">
              <Smartphone size={16} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-textPrimary">Two-Factor Authentication</h4>
              <p className="text-xs text-textSecondary mt-1">
                Protect your workspace sign-in with an authenticator app and one-time recovery codes.
              </p>
            </div>
          </div>

          {profile.two_factor_enabled ? (
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="flex items-center gap-1.5 text-xs font-bold text-success bg-success/10 px-3 py-1.5 rounded-full">
                <CheckCircle2 size={14} /> Enabled
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenTwoFactorModal}
              >
                Disable 2FA
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenTwoFactorModal}
              className="shrink-0"
            >
              Enable 2FA
            </Button>
          )}
        </div>

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-4 border border-border rounded-xl bg-bgSecondary/50 gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 h-9 w-9 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold">
              <KeyRound size={16} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-textPrimary">Change Password</h4>
              <p className="text-xs text-textSecondary mt-1">
                Update your password regularly (minimum 8 characters) to keep trading records secure.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenPasswordModal}
            className="shrink-0"
          >
            Update Password
          </Button>
        </div>

        {/* Security Recommendations Checklist */}
        <div className="rounded-xl border border-border bg-surface p-4 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-textSecondary">
            Security Checklist
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-textPrimary">
              <CheckCircle2
                size={14}
                className={profile.two_factor_enabled ? "text-success shrink-0" : "text-warning shrink-0"}
              />
              <span>2FA {profile.two_factor_enabled ? "enabled" : "not yet enabled"}</span>
            </div>
            <div className="flex items-center gap-2 text-textPrimary">
              <CheckCircle2
                size={14}
                className={profile.email ? "text-success shrink-0" : "text-warning shrink-0"}
              />
              <span>Recovery email {profile.email ? "on file" : "missing"}</span>
            </div>
            <div className="flex items-center gap-2 text-textPrimary">
              <CheckCircle2 size={14} className="text-success shrink-0" />
              <span>{sessions.length} active tracked session(s)</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Active Sessions */}
      <Card className="p-6 space-y-4" hoverEffect={false}>
        <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Monitor size={18} className="text-gold" />
              Active Sessions
            </h3>
            <p className="text-xs text-textSecondary mt-0.5">
              Review devices signed in to your account and revoke unfamiliar sessions.
            </p>
          </div>
          {sessions.length > 1 && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setConfirmTarget("all")}
            >
              Logout All Other Devices
            </Button>
          )}
        </div>

        <div className="space-y-3">
          {sessions.length === 0 ? (
            <p className="text-sm text-textSecondary py-4 text-center">
              No tracked device session records are available.
            </p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-border rounded-xl bg-bgSecondary/40"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-textPrimary">
                      {s.device_type || "Browser Session"}
                    </span>
                    {s.is_current && (
                      <Badge status="success">Current Session</Badge>
                    )}
                  </div>
                  <p className="text-xs text-textSecondary">
                    {s.ip_address ? `IP: ${s.ip_address}` : "IP unavailable"}
                    {s.location ? ` • ${s.location}` : ""}
                    {" • "}Last active: {formatTimestamp(s.last_activity)}
                  </p>
                  {s.user_agent && (
                    <p className="text-[11px] text-textSecondary/80 truncate max-w-xl">
                      {s.user_agent}
                    </p>
                  )}
                </div>
                {!s.is_current && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmTarget(s)}
                    className="shrink-0"
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Recent Security Events */}
      <Card className="p-6 space-y-4" hoverEffect={false}>
        <div className="border-b border-border pb-3.5">
          <h3 className="text-base font-bold flex items-center gap-2 text-textPrimary">
            <Activity size={17} className="text-gold" />
            Recent Security Activity
          </h3>
        </div>

        {securityLogs.length === 0 ? (
          <p className="text-xs text-textSecondary py-2">
            No recent sign-in, password, or 2FA audit events found.
          </p>
        ) : (
          <div className="space-y-2.5">
            {securityLogs.slice(0, 5).map((log, idx) => (
              <div
                key={log.id || idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-bgSecondary/30 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-textPrimary capitalize">
                    {String(log.action || "").replace(/_/g, " ").toLowerCase()}
                  </span>{" "}
                  <span className="text-textSecondary">
                    — {log.entity_label || log.reason || log.entity_type || "Security event"}
                  </span>
                </div>
                <span className="shrink-0 text-textSecondary">
                  {formatTimestamp(log.performed_at || log.timestamp)}
                  {log.ip_address ? ` • ${log.ip_address}` : ""}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget === "all"
            ? "Sign Out All Other Devices?"
            : "Revoke Device Session?"
        }
        description={
          confirmTarget === "all"
            ? "All other signed-in sessions will be terminated immediately. Your current session will remain active."
            : `Are you sure you want to end the session on "${confirmTarget?.device_type || "this device"}"?`
        }
        confirmLabel={confirmTarget === "all" ? "Sign Out Others" : "Revoke Session"}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setConfirmTarget(null)}
        danger
      />
    </div>
  );
}
