import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  LifeBuoy,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import clsx from "clsx";
import { apiClient as api } from "@/services/apiClient";
import { formatINR } from "@/utils/currency";
import {
  PLATFORM_CAPABILITIES as C,
  PLATFORM_ROLE_META,
  getPlatformRoleMeta,
  hasPlatformCapability,
  normalizePlatformRole,
} from "../../config/platformRbac";
import { ImpersonateModal } from "./CommandActionModals";

function MetricCard({ label, value, sub, tone = "text-adminText", onClick }) {
  return (
    <div
      onClick={onClick}
      className={clsx(
        "rounded-xl border border-adminBorder bg-adminCard p-4 flex flex-col justify-between transition-colors",
        onClick && "cursor-pointer hover:border-adminAccentStrong/50"
      )}
    >
      <span className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">{label}</span>
      <div className={clsx("mt-2 text-2xl font-extrabold tabular-nums", tone)}>
        {value ?? "—"}
      </div>
      {sub && <div className="mt-1 text-[11px] text-adminMuted truncate">{sub}</div>}
    </div>
  );
}

function StatusPill({ status }) {
  const s = String(status || "unknown").toLowerCase();
  const tone =
    ["operational", "healthy", "active", "resolved", "closed"].includes(s)
      ? "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30"
      : ["degraded", "warning", "trial", "in_progress", "assigned"].includes(s)
      ? "bg-adminWarning/15 text-adminWarning border-adminWarning/30"
      : ["unavailable", "critical", "payment_failed", "suspended", "escalated_l3", "breached"].includes(s)
      ? "bg-adminDanger/15 text-adminDanger border-adminDanger/30"
      : "bg-adminElevated text-adminMuted border-adminBorder";

  return (
    <span className={clsx("inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border", tone)}>
      {String(status || "Unknown").replace(/_/g, " ")}
    </span>
  );
}

function SectionCard({ title, subtitle, actionLabel, onAction, children }) {
  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 border-b border-adminBorder pb-3.5">
        <div>
          <h2 className="text-sm font-bold text-adminText">{title}</h2>
          {subtitle && <p className="text-xs text-adminMuted mt-0.5">{subtitle}</p>}
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-semibold text-adminAccentStrong hover:text-adminText inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>{actionLabel}</span>
            <ArrowRight size={13} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export default function RoleCommandWorkspace({ user }) {
  const navigate = useNavigate();
  const rawRole = String(user?.legacy_role || user?.role || "").toLowerCase();
  const canonicalRole = normalizePlatformRole(user?.role);
  const groups = Array.isArray(user?.permission_groups) ? user.permission_groups : [];
  const role = (() => {
    if (
      [
        "platform_billing",
        "platform_support_manager",
        "platform_customer_success",
        "platform_sales_manager",
        "platform_onboarding",
        "platform_support_l2",
        "platform_support_l1",
      ].includes(rawRole)
    ) {
      return rawRole;
    }
    if (canonicalRole === "platform_finance") {
      return groups.includes("billing") && !groups.includes("finance_reporting")
        ? "platform_billing"
        : "platform_finance";
    }
    if (canonicalRole === "platform_support") {
      if (groups.includes("support_l1") && !groups.includes("support_l2")) return "platform_support_l1";
      if (groups.includes("support_l2") && !groups.includes("support_l2_legacy")) return "platform_support_l2";
      return "platform_support_l1";
    }
    if (canonicalRole === "platform_operations") {
      if (groups.includes("support_management")) return "platform_support_manager";
      if (groups.includes("customer_success")) return "platform_customer_success";
      if (groups.includes("sales")) return "platform_sales_manager";
      if (groups.includes("onboarding")) return "platform_onboarding";
    }
    return canonicalRole || rawRole;
  })();
  const roleMeta = PLATFORM_ROLE_META[role] || getPlatformRoleMeta(role);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [data, setData] = useState({});
  const [impersonateOpen, setImpersonateOpen] = useState(false);
  const [banner, setBanner] = useState(null);

  const canImpersonate = hasPlatformCapability(user, C.IMPERSONATE);

  const loadRoleData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);

      const requests = {};

      if (hasPlatformCapability(user, C.COMMAND_OVERVIEW)) {
        requests.dashboard = api.get("/platform/dashboard/");
      }
      if (hasPlatformCapability(user, C.TENANT_READ)) {
        requests.tenants = api.get("/platform/tenants/?page_size=25");
      }
      if (hasPlatformCapability(user, C.DEVOPS_READ)) {
        requests.diagHealth = api.get("/platform/diagnostics/health/");
        if (hasPlatformCapability(user, C.DEVOPS_OPS)) {
          requests.diagIncidents = api.get("/platform/diagnostics/incidents/");
          requests.diagJobs = api.get("/platform/diagnostics/jobs/");
          requests.errorTracking = api.get("/platform/error-tracking/");
          requests.backupStatus = api.get("/platform/backup-status/");
        }
      }
      if (hasPlatformCapability(user, C.FINANCE_READ)) {
        requests.revenue = api.get("/platform/enterprise/revenue/");
        requests.revenueTenants = api.get("/platform/enterprise/revenue/tenants/");
        requests.churn = api.get("/platform/enterprise/churn/prediction/");
        requests.billingHistory = api.get("/platform/billing-history/?page_size=10");
      }
      if (hasPlatformCapability(user, C.BILLING_READ) && !hasPlatformCapability(user, C.FINANCE_READ)) {
        requests.subscriptions = api.get("/platform/subscriptions/?page_size=25");
        requests.tiers = api.get("/platform/tiers/");
        if (hasPlatformCapability(user, C.BILLING_WRITE)) {
          requests.failedBilling = api.get("/platform/enterprise/billing/failed/");
        }
      }
      if (hasPlatformCapability(user, C.SUPPORT_READ)) {
        requests.tickets = api.get("/support/tickets/");
        requests.warRoom = api.get("/support/tickets/war_room_metrics/");
      }
      if (hasPlatformCapability(user, C.SUPPORT_MANAGE)) {
        requests.staffKpis = api.get("/platform/staff/kpis/");
        requests.staffDir = api.get("/platform/staff/directory/");
      }
      if (hasPlatformCapability(user, [C.GROWTH_READ, C.ONBOARDING_READ, C.CUSTOMER_SUCCESS_READ])) {
        requests.growthKpis = api.get("/platform/growth/kpis/");
        requests.growthActions = api.get("/platform/growth/actions/");
        if (hasPlatformCapability(user, C.GROWTH_READ)) {
          requests.growthFunnel = api.get("/platform/growth/funnel/");
          requests.growthPlans = api.get("/platform/growth/plans/");
        }
        if (hasPlatformCapability(user, [C.ONBOARDING_READ, C.CUSTOMER_SUCCESS_READ])) {
          requests.growthKanban = api.get("/platform/growth/kanban/");
          requests.growthTenants = api.get("/platform/growth/tenants/");
        }
        if (hasPlatformCapability(user, C.CUSTOMER_SUCCESS_READ)) {
          requests.churn = requests.churn || api.get("/platform/enterprise/churn/prediction/");
        }
      }

      const keys = Object.keys(requests);
      const settled = await Promise.allSettled(keys.map((k) => requests[k]));
      const next = {};
      keys.forEach((k, idx) => {
        if (settled[idx].status === "fulfilled") {
          next[k] = settled[idx].value.data;
        }
      });

      setData(next);
      setLastRefreshed(Date.now());
      setLoading(false);
      setRefreshing(false);
    },
    [user]
  );

  useEffect(() => {
    loadRoleData(false);
  }, [loadRoleData]);

  const handleRetryPayment = async (subId) => {
    try {
      await api.post("/platform/enterprise/billing/failed/", { action: "retry", subscription_id: subId });
      setBanner({ type: "success", text: `Cleared failed billing counter for subscription #${subId}.` });
      loadRoleData(true);
    } catch {
      setBanner({ type: "error", text: "Unable to process billing retry action." });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-[1600px] mx-auto animate-pulse" aria-busy="true" aria-label={`Loading ${roleMeta.dashboardTitle}`}>
        <div className="h-16 rounded-xl bg-adminCard border border-adminBorder" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-adminCard border border-adminBorder" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-adminCard border border-adminBorder" />
      </div>
    );
  }

  const dash = data.dashboard || {};
  const tenants = data.tenants?.tenants || [];
  const ticketList = Array.isArray(data.tickets) ? data.tickets : data.tickets?.results || [];
  const war = data.warRoom || {};
  const diagServices = data.diagHealth?.services_health || [];
  const revKpis = data.revenue?.executive_kpis || {};
  const growthKpis = data.growthKpis?.kpis || {};
  const growthTenants = data.growthTenants?.results || [];
  const failedBilling = data.failedBilling?.results || [];
  const churnList = data.churn?.results || [];

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-adminBorder pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-adminAccent/15 text-adminAccentStrong border border-adminAccentStrong/35">
              {roleMeta.label}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-adminText tracking-tight">
              {roleMeta.dashboardTitle}
            </h1>
          </div>
          <p className="text-sm text-adminMuted">{roleMeta.dashboardSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[11px] text-adminMuted font-mono bg-adminCard border border-adminBorder px-2.5 py-1.5 rounded-lg">
            Refreshed{" "}
            {lastRefreshed
              ? new Date(lastRefreshed).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })
              : "—"}
          </span>
          <button
            type="button"
            onClick={() => loadRoleData(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-lg border border-adminBorder bg-adminCard hover:bg-adminElevated text-xs font-semibold text-adminText inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} className={refreshing ? "animate-spin text-adminAccentStrong" : "text-adminMuted"} />
            <span>Refresh</span>
          </button>
          {canImpersonate && tenants.length > 0 && (
            <button
              type="button"
              onClick={() => setImpersonateOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent text-xs font-bold text-adminCtaText inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play size={13} />
              <span>Audited Impersonate</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={clsx(
            "rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between",
            banner.type === "success"
              ? "bg-adminSuccess/10 border-adminSuccess/30 text-adminSuccess"
              : "bg-adminDanger/10 border-adminDanger/30 text-adminDanger"
          )}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-[11px] underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ROLE: DEVOPS */}
      {role === "platform_devops" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard
              label="Global Infra Status"
              value={data.diagHealth?.global_status?.status || "Unknown"}
              sub={`${data.diagHealth?.global_status?.incident_count ?? 0} active incidents`}
              tone={data.diagHealth?.global_status?.status === "Operational" ? "text-adminSuccess" : "text-adminWarning"}
              onClick={() => navigate("/admin/diagnostics")}
            />
            <MetricCard
              label="CPU / Memory Load"
              value={`${data.diagHealth?.kpis?.api_cpu_pct ?? 0}% / ${data.diagHealth?.kpis?.ram_usage_pct ?? 0}%`}
              sub={data.diagHealth?.kpis?.ram_detail || "Host utilization"}
            />
            <MetricCard
              label="Error Rate (7d)"
              value={`${data.errorTracking?.error_rate_7_days ?? 0}%`}
              sub={`${data.errorTracking?.total_errors_7_days ?? 0} security/auth exceptions`}
            />
            <MetricCard
              label="Backup Snapshot"
              value={data.backupStatus?.status || "Unknown"}
              sub={`Retention: ${data.backupStatus?.retention_days ?? "—"} days`}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7">
              <SectionCard
                title="Live Service Probes"
                subtitle="Real-time PostgreSQL, Redis, Django API, and Celery worker checks"
                actionLabel="Open Full Diagnostics"
                onAction={() => navigate("/admin/diagnostics")}
              >
                <div className="space-y-2.5">
                  {diagServices.map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-3 rounded-lg border border-adminBorder bg-adminInput/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-adminText flex items-center gap-2">
                          <Server size={13} className="text-adminAccentStrong" />
                          <span>{svc.name}</span>
                        </div>
                        {svc.issue && <p className="text-[11px] text-adminMuted mt-0.5 truncate">{svc.issue}</p>}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] font-mono text-adminMuted">
                          {svc.response_time_ms != null ? `${svc.response_time_ms} ms` : "N/A"}
                        </span>
                        <StatusPill status={svc.status} />
                      </div>
                    </div>
                  ))}
                  {diagServices.length === 0 && (
                    <p className="text-xs text-adminMuted">No telemetry checks returned.</p>
                  )}
                </div>
              </SectionCard>
            </div>

            <div className="xl:col-span-5">
              <SectionCard
                title="Background Job Queues & Incidents"
                subtitle="Worker queue depth and live infrastructure alerts"
                actionLabel="Open Alerts"
                onAction={() => navigate("/admin/alerts")}
              >
                <div className="space-y-3">
                  {(data.diagJobs?.results || []).map((job) => (
                    <div key={job.queue} className="rounded-lg border border-adminBorder bg-adminInput/70 p-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-adminText font-mono">{job.queue}</p>
                        <p className="text-[11px] text-adminMuted">
                          Pending {job.pending} • Active {job.active} • Failed {job.failed}
                        </p>
                      </div>
                      <StatusPill status={job.status} />
                    </div>
                  ))}
                  {(data.diagIncidents?.results || []).length === 0 ? (
                    <div className="rounded-lg border border-adminSuccess/25 bg-adminSuccess/5 p-3 text-xs text-adminSuccess flex items-center gap-2">
                      <CheckCircle2 size={14} />
                      <span>Zero open infrastructure threshold incidents.</span>
                    </div>
                  ) : (
                    (data.diagIncidents?.results || []).map((inc) => (
                      <div key={inc.id} className="rounded-lg border border-adminDanger/30 bg-adminDanger/10 p-3">
                        <p className="text-xs font-bold text-adminDanger">{inc.service} — {inc.severity}</p>
                        <p className="text-[11px] text-adminText mt-0.5">{inc.description}</p>
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}

      {/* ROLE: FINANCE */}
      {role === "platform_finance" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="Monthly Recurring Revenue" value={formatINR(revKpis.mrr || 0)} sub={`ARR: ${formatINR(revKpis.arr || 0)}`} tone="text-adminAccentStrong" />
            <MetricCard label="Net Revenue Collected" value={formatINR(revKpis.net_revenue || 0)} sub={`ARPU: ${formatINR(revKpis.arpu || 0)}`} tone="text-adminSuccess" />
            <MetricCard label="Churn Rate" value={`${revKpis.churn_rate ?? 0}%`} sub={`${revKpis.failed_payments ?? 0} accounts with failed payments`} tone={Number(revKpis.churn_rate) > 5 ? "text-adminWarning" : "text-adminText"} />
            <MetricCard label="Active Subscriptions" value={data.revenue?.subscription_overview?.active ?? 0} sub={`${data.revenue?.subscription_overview?.expiring_soon ?? 0} expiring in 7d`} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7">
              <SectionCard
                title="Revenue Reconciliation by Tier & Tenant"
                subtitle="Read-only financial ledger computed from verified Subscription & Billing records"
                actionLabel="Open Revenue Intelligence"
                onAction={() => navigate("/admin/revenue")}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-adminBorder text-adminMuted uppercase text-[10px]">
                        <th className="py-2 pr-3">Tenant</th>
                        <th className="py-2 px-3">Plan</th>
                        <th className="py-2 px-3 text-right">MRR</th>
                        <th className="py-2 pl-3 text-right">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-adminBorder/60">
                      {(data.revenueTenants?.results || []).slice(0, 8).map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-3 font-semibold text-adminText">{row.tenant_name}</td>
                          <td className="py-2.5 px-3 text-adminMuted uppercase">{row.tier}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-adminAccentStrong">{formatINR(row.mrr || 0)}</td>
                          <td className="py-2.5 pl-3 text-right"><StatusPill status={row.risk_level} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {(data.revenueTenants?.results || []).length === 0 && (
                    <p className="text-xs text-adminMuted py-4">No active recurring subscription ledger entries yet.</p>
                  )}
                </div>
              </SectionCard>
            </div>

            <div className="xl:col-span-5">
              <SectionCard
                title="Recent Collections & Churn Risk"
                subtitle="Latest recorded subscription payments"
                actionLabel="View Subscriptions"
                onAction={() => navigate("/admin/subscriptions")}
              >
                <div className="space-y-2.5">
                  {(data.billingHistory?.billing_history || []).slice(0, 5).map((item) => (
                    <div key={item.id} className="rounded-lg border border-adminBorder bg-adminInput/70 p-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-adminText">{item.tenant_name}</p>
                        <p className="text-[11px] text-adminMuted">{item.tier} • {item.payment_method || "Recorded"}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-mono font-bold text-adminSuccess">{formatINR(item.last_payment_amount || 0)}</p>
                        <StatusPill status={item.status} />
                      </div>
                    </div>
                  ))}
                  {(data.billingHistory?.billing_history || []).length === 0 && (
                    <p className="text-xs text-adminMuted">No settled subscription payments recorded yet.</p>
                  )}
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}

      {/* ROLE: BILLING */}
      {role === "platform_billing" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="MRR Tracked" value={dash.mrr != null ? formatINR(dash.mrr) : "—"} sub={`${dash.active_tenants ?? 0} active paid/trial workspaces`} tone="text-adminAccentStrong" />
            <MetricCard label="Failed Billing Queue" value={failedBilling.length} sub="Requires recovery or outreach" tone={failedBilling.length > 0 ? "text-adminDanger" : "text-adminSuccess"} />
            <MetricCard label="Expiring in 7 Days" value={dash.expiring_soon ?? 0} sub={`${dash.expired_tenants ?? 0} currently expired`} tone="text-adminWarning" />
            <MetricCard label="Billing Tickets" value={ticketList.filter((t) => t.category === "billing").length} sub="Open or in progress billing requests" onClick={() => navigate("/admin/support")} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7">
              <SectionCard
                title="Failed Payments & Dunning Queue"
                subtitle="Audit-logged billing retries and subscription recovery controls"
                actionLabel="Open Subscriptions"
                onAction={() => navigate("/admin/subscriptions")}
              >
                {failedBilling.length === 0 ? (
                  <p className="text-xs text-adminMuted py-3">No failed subscription charges currently in queue.</p>
                ) : (
                  <div className="space-y-2.5">
                    {failedBilling.map((item) => (
                      <div key={item.id} className="rounded-lg border border-adminBorder bg-adminInput/70 p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-adminText">{item.tenant_name}</p>
                          <p className="text-[11px] text-adminMuted">
                            {item.tier} • ${item.amount_due}/mo • {item.failed_attempts} failed attempts
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRetryPayment(item.id)}
                          className="px-3 py-1.5 rounded-lg bg-adminAccentStrong text-adminCtaText text-xs font-bold hover:bg-adminAccent cursor-pointer"
                        >
                          Clear & Retry
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>

            <div className="xl:col-span-5">
              <SectionCard
                title="Active & Expiring Subscriptions"
                subtitle="Workspace plans and renewal windows"
                actionLabel="Manage Plans"
                onAction={() => navigate("/admin/subscriptions")}
              >
                <div className="space-y-2">
                  {(data.subscriptions?.subscriptions || []).slice(0, 6).map((sub) => (
                    <div key={sub.id} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-adminText">{sub.company}</p>
                        <p className="text-[11px] text-adminMuted uppercase">{sub.tier}</p>
                      </div>
                      <StatusPill status={sub.status} />
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}

      {/* ROLES: SUPPORT MANAGER / SUPPORT L2 / SUPPORT L1 */}
      {["platform_support_manager", "platform_support_l2", "platform_support_l1"].includes(role) && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard
              label="Open Support Tickets"
              value={war.open_tickets ?? ticketList.length}
              sub={`${war.critical_tickets ?? 0} critical • ${war.escalated_tickets ?? 0} escalated`}
              tone="text-adminAccentStrong"
              onClick={() => navigate("/admin/support")}
            />
            <MetricCard
              label="SLA Breached"
              value={war.breached_tickets ?? 0}
              sub={war.avg_response_time_mins != null ? `Avg 1st reply: ${war.avg_response_time_mins}m` : "No first-response timestamps yet"}
              tone={(war.breached_tickets || 0) > 0 ? "text-adminDanger" : "text-adminSuccess"}
            />
            {role === "platform_support_manager" && (
              <MetricCard
                label="Team Active Workload"
                value={data.staffKpis?.kpis?.support_health?.value ?? `${war.active_agents ?? 0} Agents`}
                sub={data.staffKpis?.kpis?.support_health?.sub || "SLA oversight"}
                onClick={() => navigate("/admin/users")}
              />
            )}
            {role === "platform_support_l2" && (
              <MetricCard
                label="Platform Diagnostics (RO)"
                value={data.diagHealth?.global_status?.status || "Unknown"}
                sub={`${diagServices.length} dependencies checked`}
                onClick={() => navigate("/admin/diagnostics")}
              />
            )}
            {role === "platform_support_l1" && (
              <MetricCard
                label="Total Tenants Covered"
                value={dash.total_tenants ?? tenants.length}
                sub={`${dash.active_tenants ?? 0} active workspaces`}
                onClick={() => navigate("/admin/companies")}
              />
            )}
            <MetricCard
              label="Avg Resolution Time"
              value={war.avg_resolution_time_hrs != null ? `${war.avg_resolution_time_hrs}h` : "N/A"}
              sub={role === "platform_support_l1" ? "Escalate complex bugs to L2" : "Audited ticket resolution"}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7">
              <SectionCard
                title={role === "platform_support_l2" ? "Technical & Escalated Ticket Queue" : "Live Support Ticket Queue"}
                subtitle="Real support tickets from /api/support/tickets/"
                actionLabel="Open Support War Room"
                onAction={() => navigate("/admin/support")}
              >
                <div className="space-y-2.5">
                  {ticketList.slice(0, 8).map((tk) => (
                    <div
                      key={tk.id}
                      onClick={() => navigate("/admin/support")}
                      className="rounded-lg border border-adminBorder bg-adminInput/70 hover:border-adminAccentStrong/45 p-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-adminText truncate">
                          <span className="font-mono text-adminAccentStrong mr-2">{tk.ticket_number || `TCK-${tk.id}`}</span>
                          {tk.subject}
                        </p>
                        <p className="text-[11px] text-adminMuted">
                          {tk.tenant_name || "Tenant"} • Priority: {tk.priority} • {tk.assignee_name ? `Assigned: ${tk.assignee_name}` : "Unassigned"}
                        </p>
                      </div>
                      <StatusPill status={tk.status} />
                    </div>
                  ))}
                  {ticketList.length === 0 && (
                    <p className="text-xs text-adminMuted py-4">No support tickets queued right now.</p>
                  )}
                </div>
              </SectionCard>
            </div>

            <div className="xl:col-span-5">
              {role === "platform_support_manager" ? (
                <SectionCard
                  title="Support Team Allocation & SLA"
                  subtitle="Active platform support agents and open caseloads"
                  actionLabel="Open Staff Ops"
                  onAction={() => navigate("/admin/users")}
                >
                  <div className="space-y-2">
                    {(war.agents || []).map((ag) => (
                      <div key={ag.id} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-adminText">{ag.name}</p>
                          <p className="text-[10px] text-adminMuted uppercase">{ag.role}</p>
                        </div>
                        <div className="text-right text-xs">
                          <span className="font-mono text-adminAccentStrong">{ag.activeTickets} open</span>
                          {ag.slaScore != null && <span className="ml-2 text-adminSuccess">{ag.slaScore}% SLA</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              ) : role === "platform_support_l2" ? (
                <SectionCard
                  title="Live Dependency Diagnostics (Read-Only)"
                  subtitle="Check DB, Redis, API & worker health for escalations"
                  actionLabel="Open Diagnostics"
                  onAction={() => navigate("/admin/diagnostics")}
                >
                  <div className="space-y-2">
                    {diagServices.map((svc) => (
                      <div key={svc.name} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-adminText">{svc.name}</span>
                        <StatusPill status={svc.status} />
                      </div>
                    ))}
                  </div>
                </SectionCard>
              ) : (
                <SectionCard
                  title="Tenant Workspace Directory"
                  subtitle="Verify tenant company status before escalating to L2"
                  actionLabel="View Tenants"
                  onAction={() => navigate("/admin/companies")}
                >
                  <div className="space-y-2">
                    {tenants.slice(0, 6).map((t) => (
                      <div key={t.id} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-adminText">{t.name}</p>
                          <p className="text-[11px] font-mono text-adminMuted">@{t.slug}</p>
                        </div>
                        <StatusPill status={t.subscription_status} />
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </div>
          </div>
        </>
      )}

      {/* ROLES: CUSTOMER SUCCESS / SALES MANAGER / ONBOARDING */}
      {["platform_customer_success", "platform_sales_manager", "platform_onboarding"].includes(role) && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard label="Total Workspaces" value={growthKpis.total_tenants?.value ?? dash.total_tenants ?? 0} sub={growthKpis.total_tenants?.sub} tone="text-adminAccentStrong" />
            <MetricCard label="New Signups (30d)" value={growthKpis.new_signups?.value ?? dash.new_signups_this_month ?? 0} sub={growthKpis.new_signups?.sub} tone="text-adminSuccess" />
            <MetricCard
              label={role === "platform_sales_manager" ? "Paid Active Accounts" : "Churn Risk / Expiring"}
              value={role === "platform_sales_manager" ? growthKpis.active_paying?.value ?? 0 : growthKpis.churn_risk?.value ?? 0}
              sub={role === "platform_sales_manager" ? growthKpis.active_paying?.sub : growthKpis.churn_risk?.sub}
              tone={role === "platform_sales_manager" ? "text-adminText" : "text-adminWarning"}
            />
            <MetricCard
              label={role === "platform_onboarding" ? "Open Onboarding Tickets" : "Active Subscribers"}
              value={role === "platform_onboarding" ? ticketList.length : dash.active_tenants ?? 0}
              sub={`${dash.trial_tenants ?? 0} in trial`}
              onClick={() => navigate("/admin/growth")}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7">
              <SectionCard
                title={
                  role === "platform_sales_manager"
                    ? "Conversion Funnel & Plan Performance"
                    : role === "platform_onboarding"
                    ? "Workspaces & Onboarding Pipeline"
                    : "Tenant Health & Retention Watchlist"
                }
                subtitle="Live workspace & subscription pipeline data"
                actionLabel="Open Growth & Onboarding"
                onAction={() => navigate("/admin/growth")}
              >
                {role === "platform_sales_manager" ? (
                  <div className="space-y-3">
                    {(data.growthFunnel?.funnel || []).map((st) => (
                      <div key={st.stage} className="rounded-lg border border-adminBorder bg-adminInput/70 p-3 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-adminText">{st.stage}</p>
                          <p className="text-[11px] text-adminMuted">Stage conversion: {st.conversion}</p>
                        </div>
                        <span className="text-lg font-extrabold text-adminAccentStrong tabular-nums">{st.value}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {growthTenants.slice(0, 7).map((row) => (
                      <div key={row.id} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2.5 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-adminText">{row.name}</p>
                          <p className="text-[11px] text-adminMuted uppercase">
                            {row.plan} • {row.users} users
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusPill status={row.status} />
                          <StatusPill status={row.risk_level} />
                        </div>
                      </div>
                    ))}
                    {growthTenants.length === 0 && (
                      <p className="text-xs text-adminMuted py-3">No workspace onboarding records found.</p>
                    )}
                  </div>
                )}
              </SectionCard>
            </div>

            <div className="xl:col-span-5">
              <SectionCard
                title={
                  role === "platform_sales_manager"
                    ? "Plan Revenue Distribution"
                    : "Priority Follow-up Actions"
                }
                subtitle="Live recommendations and plan distribution"
                actionLabel="View Companies"
                onAction={() => navigate("/admin/companies")}
              >
                <div className="space-y-2.5">
                  {role === "platform_sales_manager"
                    ? (data.growthPlans?.results || []).map((pl) => (
                        <div key={pl.plan} className="rounded-lg border border-adminBorder bg-adminInput/70 px-3 py-2.5 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-bold text-adminText">{pl.plan}</p>
                            <p className="text-[11px] text-adminMuted">{pl.tenants} active tenants</p>
                          </div>
                          <span className="text-xs font-mono font-bold text-adminAccentStrong">{formatINR(pl.mrr || 0)}/mo</span>
                        </div>
                      ))
                    : (data.growthActions?.actions || []).map((act, i) => (
                        <div key={i} className="rounded-lg border border-adminBorder bg-adminInput/70 p-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-adminText">{act.title}</p>
                            <p className="text-[11px] text-adminMuted">{act.action}</p>
                          </div>
                          <StatusPill status={act.priority} />
                        </div>
                      ))}
                  {role === "platform_customer_success" && churnList.length > 0 && (
                    <div className="pt-2 border-t border-adminBorder space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-adminWarning">
                        At-Risk Renewal Signals ({churnList.length})
                      </p>
                      {churnList.slice(0, 3).map((ch) => (
                        <div key={ch.tenant_id} className="rounded-lg border border-adminWarning/25 bg-adminWarning/5 px-3 py-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-adminText">{ch.tenant_name}</span>
                          <span className="text-[11px] text-adminWarning">{ch.primary_reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}

      {impersonateOpen && (
        <ImpersonateModal
          tenants={tenants}
          onClose={() => setImpersonateOpen(false)}
          onToast={(msg, type = "success") => setBanner({ type, text: msg })}
        />
      )}
    </div>
  );
}
