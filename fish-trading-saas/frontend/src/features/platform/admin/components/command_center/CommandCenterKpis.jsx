import React from "react";
import { Activity, ArrowUpRight, LifeBuoy, ShieldAlert, TrendingUp, Users } from "lucide-react";

import { formatINR as baseFormatINR } from "@/utils/currency";

function formatINR(value) {
  return baseFormatINR(value, { maximumFractionDigits: 0, fallback: "—" });
}

export default function CommandCenterKpis({
  stats,
  revenue,
  healthData,
  securityKpi,
  isOperator = false,
  onNavigate,
}) {
  const overallHealth = healthData?.global_status?.status || (stats ? "Operational" : "Unknown");
  const incidentCount = healthData?.global_status?.incident_count ?? 0;
  const dbQueryTime = healthData?.kpis?.database?.query_time || "—";

  const totalTenants = stats?.total_tenants ?? 0;
  const activeTenants = stats?.active_tenants ?? 0;
  const trialTenants = stats?.trial_tenants ?? 0;
  const suspendedTenants = stats?.suspended_tenants ?? 0;
  const newSignups = stats?.new_signups_this_month ?? 0;
  const growthRate = stats?.tenant_growth_rate;

  const mrr = revenue?.executive_kpis?.mrr ?? stats?.mrr;
  const arr = revenue?.executive_kpis?.arr ?? stats?.yearly_projection;
  const failedPayments = revenue?.executive_kpis?.failed_payments ?? stats?.failed_payments ?? 0;
  const expiringSoon = revenue?.subscription_overview?.expiring_soon ?? stats?.expiring_soon ?? 0;
  const churnRate = revenue?.executive_kpis?.churn_rate ?? stats?.churn_rate ?? 0;

  const openTickets = stats?.active_incidents ?? 0;
  const resolvedTickets = stats?.resolved_tickets ?? 0;
  const breachedTickets = stats?.breached_tickets ?? 0;
  const slaCompliance = stats?.sla_compliance_pct;
  const failedLogins = securityKpi?.metrics?.failed_logins_24h ?? stats?.failed_logins_24h ?? 0;
  const activeAdmins = stats?.active_platform_admins ?? 0;

  const healthColor =
    overallHealth === "Unavailable" || overallHealth === "Critical"
      ? "text-adminDanger"
      : overallHealth === "Degraded" || overallHealth === "Warning"
      ? "text-adminWarning"
      : "text-adminSuccess";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* 1. Platform Health */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-4 flex flex-col justify-between gap-3 hover:border-adminAccentStrong/35 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
              Platform Health
            </p>
            <p className={`mt-1 text-2xl font-extrabold ${healthColor}`}>{overallHealth}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-adminElevated border border-adminBorder flex items-center justify-center text-adminAccentStrong">
            <Activity size={17} />
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-adminMuted border-t border-adminBorder pt-2.5">
          <span>DB: {dbQueryTime} • Issues: {incidentCount}</span>
          {isOperator && (
            <button
              type="button"
              onClick={() => onNavigate?.("/admin/diagnostics")}
              className="text-adminAccentStrong hover:underline inline-flex items-center gap-0.5 font-semibold cursor-pointer"
            >
              Inspect <ArrowUpRight size={12} />
            </button>
          )}
        </div>
      </div>

      {/* 2. Tenants Overview */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-4 flex flex-col justify-between gap-3 hover:border-adminAccentStrong/35 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
              Active Tenants
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-adminText">{activeTenants}</span>
              <span className="text-xs text-adminMuted">of {totalTenants} total</span>
            </div>
          </div>
          <div className="h-9 w-9 rounded-lg bg-adminElevated border border-adminBorder flex items-center justify-center text-adminAccentStrong">
            <Users size={17} />
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-adminMuted border-t border-adminBorder pt-2.5">
          <span>
            {trialTenants} trial • {suspendedTenants} suspended • +{newSignups} (30d)
            {growthRate !== null && growthRate !== undefined ? ` (${growthRate >= 0 ? "+" : ""}${growthRate}%)` : ""}
          </span>
          <button
            type="button"
            onClick={() => onNavigate?.("/admin/companies")}
            className="text-adminAccentStrong hover:underline inline-flex items-center gap-0.5 font-semibold shrink-0 cursor-pointer"
          >
            Directory <ArrowUpRight size={12} />
          </button>
        </div>
      </div>

      {/* 3. Monthly Recurring Revenue */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-4 flex flex-col justify-between gap-3 hover:border-adminAccentStrong/35 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
              Monthly Recurring Revenue
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-adminText">{formatINR(mrr)}</span>
              <span className="text-xs text-adminMuted">ARR {formatINR(arr)}</span>
            </div>
          </div>
          <div className="h-9 w-9 rounded-lg bg-adminElevated border border-adminBorder flex items-center justify-center text-adminSuccess">
            <TrendingUp size={17} />
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-adminMuted border-t border-adminBorder pt-2.5">
          <span>
            <span className={failedPayments > 0 ? "text-adminDanger font-bold" : "text-adminText"}>
              {failedPayments} failed
            </span>
            {" • "}{expiringSoon} expiring • {churnRate}% churn
          </span>
          {isOperator && (
            <button
              type="button"
              onClick={() => onNavigate?.("/admin/revenue")}
              className="text-adminAccentStrong hover:underline inline-flex items-center gap-0.5 font-semibold shrink-0 cursor-pointer"
            >
              Ledger <ArrowUpRight size={12} />
            </button>
          )}
        </div>
      </div>

      {/* 4. Support SLA & Security Signals */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-4 flex flex-col justify-between gap-3 hover:border-adminAccentStrong/35 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
              Support & Security Alerts
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-adminText">{openTickets}</span>
              <span className="text-xs text-adminMuted">
                open • SLA{" "}
                {slaCompliance !== null && slaCompliance !== undefined ? `${slaCompliance}%` : "N/A"}
              </span>
            </div>
          </div>
          <div className="h-9 w-9 rounded-lg bg-adminElevated border border-adminBorder flex items-center justify-center text-adminWarning">
            {failedLogins > 0 || breachedTickets > 0 ? <ShieldAlert size={17} className="text-adminDanger" /> : <LifeBuoy size={17} />}
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-adminMuted border-t border-adminBorder pt-2.5">
          <span>
            {breachedTickets} breached • {resolvedTickets} resolved • {failedLogins} failed logins (24h) • {activeAdmins} admins
          </span>
          <button
            type="button"
            onClick={() => onNavigate?.("/admin/support")}
            className="text-adminAccentStrong hover:underline inline-flex items-center gap-0.5 font-semibold shrink-0 cursor-pointer"
          >
            Queue <ArrowUpRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}
