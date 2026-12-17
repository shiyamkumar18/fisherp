import React, { useEffect, useState } from "react";
import { AlertTriangle, Bell, Loader2, Lock, Play, RefreshCw, ShieldAlert, UserPlus, X } from "lucide-react";
import clsx from "clsx";
import { apiClient as api } from "@/services/apiClient";
import { platformService } from "@/services/platformService";

function ModalShell({ title, icon: Icon, onClose, children, danger = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-adminCard border border-adminBorder rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div
          className={clsx(
            "flex items-center justify-between px-5 py-4 border-b border-adminBorder",
            danger ? "bg-adminDanger/10" : "bg-adminElevated"
          )}
        >
          <div className="flex items-center gap-2.5">
            {Icon && <Icon size={17} className={danger ? "text-adminDanger" : "text-adminAccentStrong"} />}
            <h2 className="font-bold text-adminText text-sm tracking-wide">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-lg hover:bg-adminElevated text-adminMuted hover:text-adminText cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ImpersonateModal({ tenants, initialTenantId = "", onClose, onToast }) {
  const [tenantId, setTenantId] = useState(initialTenantId ? String(initialTenantId) : "");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!tenantId || reason.trim().length < 10) {
      onToast("Select a tenant and provide an audit reason of at least 10 characters.", "error");
      return;
    }
    setLoading(true);
    try {
      await platformService.startTenantImpersonation(tenantId, reason.trim());
      onToast("Audited impersonation started. Opening tenant workspace…", "success");
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 900);
      onClose();
    } catch (err) {
      onToast(err?.response?.data?.error || err?.message || "Failed to start impersonation.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Impersonate Tenant Workspace" icon={Play} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-xs">
        <p className="text-adminMuted leading-relaxed">
          Temporarily enter the selected workspace as Tenant Admin with a visible impersonation banner and Exit button. Every action is <span className="text-adminDanger font-bold">audit-logged</span>.
        </p>

        <div>
          <label htmlFor="imp-tenant" className="block mb-1.5 font-bold uppercase tracking-wider text-adminMuted">
            Target Tenant
          </label>
          <select
            id="imp-tenant"
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            className="w-full h-10 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
          >
            <option value="">-- Choose a tenant --</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (@{t.slug})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="imp-reason" className="block mb-1.5 font-bold uppercase tracking-wider text-adminMuted">
            Audit Purpose (Min 10 chars) *
          </label>
          <textarea
            id="imp-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Ticket #TCK-12: diagnosing invoice tax discrepancy…"
            className="w-full bg-adminInput border border-adminBorder rounded-lg px-3 py-2 text-sm text-adminText resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={!tenantId || reason.trim().length < 10 || loading}
          className="w-full py-2.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent disabled:opacity-40 text-adminCtaText text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} />}
          {loading ? "Starting session…" : "Start Audited Impersonation"}
        </button>
      </form>
    </ModalShell>
  );
}

export function BroadcastModal({ tenants, onClose, onToast }) {
  const [target, setTarget] = useState("all");
  const [tenantId, setTenantId] = useState("");
  const [title, setTitle] = useState("Platform Service Notice");
  const [priority, setPriority] = useState("info");
  const [message, setMessage] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(false);

  const selectedTenant = tenants.find((t) => String(t.id) === String(tenantId));

  const handleDispatch = async () => {
    setLoading(true);
    try {
      if (target === "all") {
        const res = await api.post("/platform/notifications/broadcasts/", {
          title: title.trim(),
          message: message.trim(),
          priority,
          alert_type: "system",
          audience: "all",
        });
        onToast(res.data?.message || "Platform broadcast delivered.", "success");
      } else {
        const res = await api.post(`/platform/tenants/${tenantId}/notify/`, {
          title: title.trim(),
          message: message.trim(),
          priority,
        });
        onToast(res.data?.message || "Notification sent to tenant.", "success");
      }
      onClose();
    } catch (err) {
      onToast(err?.response?.data?.error || "Failed to send notification.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Broadcast Platform Alert" icon={Bell} onClose={onClose}>
      {!previewMode ? (
        <div className="space-y-4 text-xs">
          <div className="flex gap-2">
            {["all", "single"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTarget(mode)}
                className={clsx(
                  "flex-1 py-2 rounded-lg font-bold border transition-colors cursor-pointer",
                  target === mode
                    ? "bg-adminAccentStrong/15 border-adminAccentStrong text-adminAccentStrong"
                    : "bg-adminInput border-adminBorder text-adminMuted"
                )}
              >
                {mode === "all" ? `All Tenants (${tenants.length})` : "Specific Tenant"}
              </button>
            ))}
          </div>

          {target === "single" && (
            <select
              aria-label="Target tenant"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="w-full h-10 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
            >
              <option value="">-- Select tenant --</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block mb-1 font-bold uppercase text-adminMuted">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs text-adminText"
              />
            </div>
            <div>
              <label className="block mb-1 font-bold uppercase text-adminMuted">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-2 text-xs text-adminText"
              >
                <option value="info">Info</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block mb-1 font-bold uppercase text-adminMuted">Message *</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              placeholder="Write the operational alert or maintenance announcement…"
              className="w-full bg-adminInput border border-adminBorder rounded-lg px-3 py-2 text-sm text-adminText resize-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setPreviewMode(true)}
            disabled={!title.trim() || !message.trim() || (target === "single" && !tenantId)}
            className="w-full py-2.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent disabled:opacity-40 text-adminCtaText text-sm font-bold cursor-pointer"
          >
            Preview Dispatch
          </button>
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          <div className="rounded-lg border border-adminAccentStrong/35 bg-adminInput p-3.5 space-y-1.5">
            <p className="text-adminAccentStrong font-bold uppercase">
              {priority} • Target: {target === "all" ? `All ${tenants.length} Tenants` : selectedTenant?.name}
            </p>
            <p className="text-sm font-bold text-adminText">{title}</p>
            <p className="text-adminMuted">{message}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode(false)}
              className="flex-1 py-2 rounded-lg border border-adminBorder text-adminMuted font-bold cursor-pointer"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleDispatch}
              className="flex-1 py-2 rounded-lg bg-adminAccentStrong text-adminCtaText font-bold cursor-pointer"
            >
              {loading ? "Sending…" : "Confirm & Send"}
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}

export function ResetSubscriptionModal({ tenants, initialTenantId = "", onClose, onToast, onSuccess }) {
  const [tenantId, setTenantId] = useState(initialTenantId ? String(initialTenantId) : "");
  const [days, setDays] = useState(30);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedTenant = tenants.find((t) => String(t.id) === String(tenantId));

  const submit = async (e) => {
    e.preventDefault();
    if (!tenantId) return;
    setLoading(true);
    try {
      await platformService.extendSubscription(tenantId, days, reason.trim() || "Operator manual extension");
      onToast(`Subscription extended by ${days} days for ${selectedTenant?.name || "tenant"}.`, "success");
      onSuccess?.();
      onClose();
    } catch (err) {
      onToast(err?.response?.data?.error || "Failed to extend subscription.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Extend / Reset Subscription" icon={RefreshCw} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div>
          <label className="block mb-1.5 font-bold uppercase text-adminMuted">Select Tenant</label>
          <select
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            className="w-full h-10 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
          >
            <option value="">-- Choose a tenant --</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        {selectedTenant && (
          <div className="rounded-lg border border-adminBorder bg-adminInput p-3 space-y-1">
            <p className="text-adminText font-bold">
              Current Plan: {selectedTenant.tier || "None"} ({selectedTenant.subscription_status || "none"})
            </p>
            <p className="text-adminMuted">
              Expiry: {selectedTenant.expiry_date ? new Date(selectedTenant.expiry_date).toLocaleDateString() : "N/A"}
            </p>
          </div>
        )}

        <div>
          <label className="block mb-1.5 font-bold uppercase text-adminMuted">Extension Duration</label>
          <div className="flex gap-2">
            {[7, 14, 30, 60, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={clsx(
                  "flex-1 py-2 rounded-lg font-bold border cursor-pointer",
                  days === d
                    ? "bg-adminAccentStrong border-adminAccentStrong text-adminCtaText"
                    : "bg-adminInput border-adminBorder text-adminMuted"
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block mb-1.5 font-bold uppercase text-adminMuted">Audit Reason</label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Grace extension pending wire transfer…"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs text-adminText"
          />
        </div>

        <button
          type="submit"
          disabled={!tenantId || loading}
          className="w-full py-2.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent disabled:opacity-40 text-adminCtaText text-sm font-bold cursor-pointer"
        >
          {loading ? "Extending…" : `Confirm +${days} Days Extension`}
        </button>
      </form>
    </ModalShell>
  );
}

export function ForceLogoutModal({ tenants, onClose, onToast, onSuccess }) {
  const [tenantId, setTenantId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedTenant = tenants.find((t) => String(t.id) === String(tenantId));

  const submit = async (e) => {
    e.preventDefault();
    if (!tenantId || reason.trim().length < 5) return;
    setLoading(true);
    try {
      const res = await api.post(`/platform/tenants/${tenantId}/force-logout/`, {
        reason: reason.trim(),
      });
      onToast(res.data?.message || "Sessions terminated cleanly.", "success");
      onSuccess?.();
      onClose();
    } catch (err) {
      onToast(err?.response?.data?.error || "Failed to force logout tenant.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Force Logout Tenant Sessions" icon={Lock} onClose={onClose} danger>
      <form onSubmit={submit} className="space-y-4 text-xs">
        <p className="text-adminMuted leading-relaxed">
          Immediately revokes tracked browser sessions and refresh tokens for all users in the selected tenant.
        </p>

        <select
          aria-label="Select tenant to force logout"
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          className="w-full h-10 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
        >
          <option value="">-- Choose tenant --</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>

        {selectedTenant && (
          <div className="rounded-lg border border-adminDanger/30 bg-adminDanger/10 p-3 text-adminText">
            Scope: <strong>{selectedTenant.user_count ?? 0}</strong> tenant user(s),{" "}
            <strong>{selectedTenant.active_sessions ?? 0}</strong> tracked device session(s).
          </div>
        )}

        <div>
          <label className="block mb-1.5 font-bold uppercase text-adminMuted">Security Reason (Min 5 chars) *</label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Suspected compromised credentials"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs text-adminText"
          />
        </div>

        <button
          type="submit"
          disabled={!tenantId || reason.trim().length < 5 || loading}
          className="w-full py-2.5 rounded-lg bg-adminDanger hover:bg-adminDanger/90 disabled:opacity-40 text-white text-sm font-bold cursor-pointer"
        >
          {loading ? "Terminating…" : "Confirm Force Logout"}
        </button>
      </form>
    </ModalShell>
  );
}

export function EmergencyLockdownModal({ tenants, onClose, onToast, onSuccess }) {
  const [tenantId, setTenantId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmWord, setConfirmWord] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedTenant = tenants.find((t) => String(t.id) === String(tenantId));

  const submit = async (e) => {
    e.preventDefault();
    if (!tenantId || reason.trim().length < 10 || confirmWord !== "LOCKDOWN") return;
    setLoading(true);
    try {
      await api.post(`/platform/tenants/${tenantId}/suspend/`, {
        action: "suspend",
        reason: reason.trim(),
      });
      await api.post(`/platform/tenants/${tenantId}/force-logout/`, {
        reason: `Emergency Lockdown: ${reason.trim()}`,
      });
      onToast(`Emergency Lockdown executed for ${selectedTenant?.name}. Re-enable from Tenant Intelligence.`, "success");
      onSuccess?.();
      onClose();
    } catch (err) {
      onToast(err?.response?.data?.error || "Emergency Lockdown failed.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Emergency Tenant Lockdown" icon={ShieldAlert} onClose={onClose} danger>
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div className="rounded-lg border border-adminDanger/40 bg-adminDanger/10 p-3 space-y-1 text-adminText">
          <p className="font-bold flex items-center gap-1.5 text-adminDanger">
            <AlertTriangle size={14} /> High-Impact Security Operation
          </p>
          <p className="text-adminMuted">
            Suspends the target tenant workspace, blocks API writes/logins, and revokes all active sessions. Platform administrators remain unaffected. To recover, reactivate the tenant from <strong>Tenant Intelligence</strong>.
          </p>
        </div>

        <select
          aria-label="Select tenant for emergency lockdown"
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          className="w-full h-10 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
        >
          <option value="">-- Choose target tenant --</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>

        <div>
          <label className="block mb-1 font-bold uppercase text-adminMuted">Incident Reason (Min 10 chars) *</label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="Incident ID or verified breach reason…"
            className="w-full bg-adminInput border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText resize-none"
          />
        </div>

        <div>
          <label className="block mb-1 font-bold uppercase text-adminMuted">
            Type <span className="text-adminDanger font-mono">LOCKDOWN</span> to confirm
          </label>
          <input
            value={confirmWord}
            onChange={(e) => setConfirmWord(e.target.value.toUpperCase())}
            placeholder="LOCKDOWN"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs font-mono text-adminText"
          />
        </div>

        <button
          type="submit"
          disabled={!tenantId || reason.trim().length < 10 || confirmWord !== "LOCKDOWN" || loading}
          className="w-full py-2.5 rounded-lg bg-adminDanger hover:bg-adminDanger/90 disabled:opacity-40 text-white text-sm font-bold cursor-pointer"
        >
          {loading ? "Executing Lockdown…" : "Execute Tenant Lockdown"}
        </button>
      </form>
    </ModalShell>
  );
}

export function InviteTenantModal({ onClose, onToast, onSuccess }) {
  const [company, setCompany] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
    const arr = Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]);
    setPassword(arr.join(""));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!company.trim() || !email.trim() || password.length < 8) {
      onToast("Company name, valid admin email, and an 8+ character password are required.", "error");
      return;
    }
    setLoading(true);
    try {
      await api.post("/register/", {
        email: email.trim(),
        company_name: company.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: email.trim().split("@")[0],
        password,
      });
      onToast(`Tenant workspace "${company.trim()}" provisioned for ${email.trim()}.`, "success");
      onSuccess?.();
      onClose();
    } catch (err) {
      onToast(
        err?.response?.data?.error ||
          err?.response?.data?.email?.[0] ||
          "Failed to provision tenant.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Provision & Invite Tenant" icon={UserPlus} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3.5 text-xs">
        <div>
          <label htmlFor="inv-company" className="block mb-1 font-bold uppercase text-adminMuted">Company Name *</label>
          <input
            id="inv-company"
            required
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g. Harbor Catch Pvt Ltd"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block mb-1 font-bold uppercase text-adminMuted">First Name</label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs text-adminText"
            />
          </div>
          <div>
            <label className="block mb-1 font-bold uppercase text-adminMuted">Last Name</label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs text-adminText"
            />
          </div>
        </div>
        <div>
          <label htmlFor="inv-email" className="block mb-1 font-bold uppercase text-adminMuted">Admin Email *</label>
          <input
            id="inv-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@harborcatch.com"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-sm text-adminText"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="inv-pass" className="font-bold uppercase text-adminMuted">Initial Password (Min 8 chars) *</label>
            <button type="button" onClick={generatePassword} className="text-adminAccentStrong hover:underline font-semibold cursor-pointer">
              Generate Strong
            </button>
          </div>
          <input
            id="inv-pass"
            type="text"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter or generate password"
            className="w-full h-9 bg-adminInput border border-adminBorder rounded-lg px-3 text-xs font-mono text-adminText"
          />
        </div>
        <button
          type="submit"
          disabled={!company.trim() || !email.trim() || password.length < 8 || loading}
          className="w-full py-2.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent disabled:opacity-40 text-adminCtaText text-sm font-bold cursor-pointer"
        >
          {loading ? "Provisioning…" : "Create & Invite Tenant"}
        </button>
      </form>
    </ModalShell>
  );
}
