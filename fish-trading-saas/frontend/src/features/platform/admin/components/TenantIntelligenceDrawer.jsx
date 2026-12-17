import React, { useEffect, useState } from "react";
import { X, Building, Server, Shield, Activity, DollarSign, ArrowRight, Loader2, AlertTriangle } from "lucide-react";
import { api } from "@/services/core/apiClient";
import { platformService } from "@/services/platformService";
import clsx from "clsx";
import { formatINR } from "@/utils/currency";
import { motion, AnimatePresence } from "framer-motion";
import { AdminButton, AdminStatusPill } from "./AdminUi";

function ImpersonateBtn({ tenantId }) {
  const [loading, setLoading] = useState(false);
  const [reason] = useState("Support drawer quick impersonate");

  const handleClick = async () => {
    setLoading(true);
    try {
      await platformService.startTenantImpersonation(tenantId, reason);
      window.location.href = "/dashboard";
    } catch (err) {
      alert(err?.message || "Failed to start impersonation");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminButton variant="primary" size="md" onClick={handleClick} disabled={loading} className="w-full">
      {loading ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
      <span>{loading ? "Starting..." : "Impersonate"}</span>
    </AdminButton>
  );
}

function SuspendBtn({ tenantId, onClose }) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (!window.confirm("Suspend this tenant? Their users will be locked out.")) return;
    setLoading(true);
    try {
      await api.post(`/platform/tenants/${tenantId}/suspend/`, { action: "suspend", reason: "Admin suspension" });
      alert("Tenant suspended.");
      onClose();
    } catch (err) {
      alert(err?.response?.data?.error || "Failed to suspend tenant");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminButton variant="danger" size="md" onClick={handleClick} disabled={loading} className="w-full">
      {loading ? <Loader2 size={14} className="animate-spin" /> : <AlertTriangle size={14} />}
      <span>{loading ? "Suspending..." : "Suspend Account"}</span>
    </AdminButton>
  );
}

export default function TenantIntelligenceDrawer({ tenantId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!tenantId) return;
    setLoading(true);
    api
      .get(`/platform/enterprise/tenant/${tenantId}/intelligence/`)
      .then((r) => setData(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [tenantId]);

  return (
    <AnimatePresence>
      {tenantId && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 h-full w-full max-w-[500px] bg-adminCard border-l border-adminBorder z-50 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-adminBorder bg-adminElevated shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-adminAccentSoft border border-adminAccent/35 flex items-center justify-center shrink-0">
                  <Building size={18} className="text-adminAccentStrong" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-adminText truncate">
                    {loading ? "Loading workspace..." : data?.tenant?.name}
                  </h2>
                  <p className="text-[11px] text-adminMuted font-mono truncate">
                    ID: {tenantId} • Joined{" "}
                    {data?.tenant?.created_at ? new Date(data.tenant.created_at).toLocaleDateString() : "..."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="p-2 text-adminMuted hover:text-adminText hover:bg-adminHover rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
              {loading ? (
                <div className="space-y-4 animate-pulse">
                  <div className="h-28 rounded-xl bg-adminElevated" />
                  <div className="h-36 rounded-xl bg-adminElevated" />
                  <div className="h-28 rounded-xl bg-adminElevated" />
                </div>
              ) : data ? (
                <>
                  {/* Subscription Box */}
                  <div className="bg-adminElevated/50 rounded-xl p-4 border border-adminBorder">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-adminMuted mb-3 flex items-center gap-2">
                      <DollarSign size={14} className="text-adminSuccess" /> Subscription Health
                    </h3>
                    {data.subscription ? (
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <p className="text-[11px] text-adminMuted mb-0.5">Plan</p>
                          <p className="text-sm font-semibold text-adminText capitalize">{data.subscription.tier}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-adminMuted mb-0.5">Status</p>
                          <AdminStatusPill status={data.subscription.status} />
                        </div>
                        <div>
                          <p className="text-[11px] text-adminMuted mb-0.5">MRR</p>
                          <p className="text-sm font-mono font-bold text-adminAccentStrong">{formatINR(data.subscription.mrr)}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-adminMuted">No active subscription found.</p>
                    )}
                  </div>

                  {/* Usage Metrics */}
                  <div className="bg-adminElevated/50 rounded-xl p-4 border border-adminBorder">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-adminMuted mb-3 flex items-center gap-2">
                      <Server size={14} className="text-adminInfo" /> Platform Usage
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: "Branches", val: data.metrics.branches },
                        { label: "Staff Users", val: data.metrics.staff },
                        { label: "Purchase Orders", val: data.metrics.purchases },
                        { label: "Sales Orders", val: data.metrics.sales },
                      ].map((m) => (
                        <div key={m.label} className="bg-adminInput p-3 rounded-lg border border-adminBorder">
                          <p className="text-[11px] text-adminMuted mb-0.5">{m.label}</p>
                          <p className="text-lg font-extrabold text-adminText tabular-nums">{m.val}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Security Events */}
                  <div className="bg-adminElevated/50 rounded-xl p-4 border border-adminBorder">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-adminMuted mb-3 flex items-center gap-2">
                      <Shield size={14} className="text-adminDanger" /> Recent Security Events
                    </h3>
                    {data.security_events.length > 0 ? (
                      <div className="space-y-2.5">
                        {data.security_events.map((ev, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-adminDanger/10 border border-adminDanger/25"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-adminDanger truncate">{ev.action}</p>
                              <p className="text-[10px] text-adminMuted">{new Date(ev.timestamp).toLocaleString()}</p>
                            </div>
                            <span className="text-[10px] font-mono text-adminMuted shrink-0">{ev.ip_address}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-4 text-xs text-adminSuccess flex flex-col items-center gap-1.5">
                        <Shield size={20} className="opacity-70" />
                        <span>No security flags detected</span>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            {/* Footer Actions */}
            {data && (
              <div className="p-4 sm:p-5 border-t border-adminBorder bg-adminElevated grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
                <ImpersonateBtn tenantId={tenantId} />
                <SuspendBtn tenantId={tenantId} onClose={onClose} />
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
