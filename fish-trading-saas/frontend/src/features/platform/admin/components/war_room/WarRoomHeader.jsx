import React from "react";
import clsx from "clsx";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Headphones,
  Info,
  Plus,
  RefreshCw,
  ShieldAlert,
  Timer,
  Ticket,
  Users,
} from "lucide-react";

function KpiCard({ icon: Icon, label, value, subtext, tooltip, tone = "text-adminText", loading }) {
  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard px-4 py-3.5 flex flex-col justify-between min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-adminMuted truncate flex items-center gap-1.5">
          <Icon size={13} className="text-adminAccentStrong shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        {tooltip && (
          <span className="group relative shrink-0 text-adminMuted hover:text-adminText cursor-help" aria-label={`${label}: ${tooltip}`}>
            <Info size={13} />
            <span
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute right-0 top-full mt-1.5 w-56 rounded-lg border border-adminBorder bg-adminBg px-2.5 py-2 text-[11px] font-normal normal-case tracking-normal text-adminText shadow-xl z-30"
            >
              {tooltip}
            </span>
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-2.5 space-y-1.5 animate-pulse">
          <div className="h-6 w-16 rounded bg-adminElevated" />
          <div className="h-3 w-24 rounded bg-adminElevated/70" />
        </div>
      ) : (
        <>
          <div className={clsx("mt-2 text-2xl font-bold tabular-nums leading-none", tone)}>
            {value}
          </div>
          <div className="mt-1.5 text-[11px] text-adminMuted truncate">{subtext}</div>
        </>
      )}
    </div>
  );
}

export function WarRoomHeader({
  metrics,
  loading,
  refreshing = false,
  apiError = "",
  canCreate = true,
  agentPanelOpen = false,
  onToggleAgentPanel,
  onRefresh,
  onOpenCreate,
}) {
  const hasMetrics = metrics !== null && metrics !== undefined;
  const openTickets = hasMetrics ? metrics.open_tickets ?? 0 : "—";
  const unassignedTickets = hasMetrics ? metrics.unassigned_tickets ?? 0 : 0;
  const breachedTickets = hasMetrics ? metrics.breached_tickets ?? 0 : "—";
  const approachingSla = hasMetrics ? metrics.approaching_sla_tickets ?? 0 : 0;
  const activeAgents = hasMetrics ? metrics.active_agents ?? 0 : "—";
  const availableAgents = hasMetrics ? metrics.available_agents ?? 0 : 0;
  const escalatedTickets = hasMetrics ? metrics.escalated_tickets ?? 0 : "—";
  const criticalTickets = hasMetrics ? metrics.critical_tickets ?? 0 : 0;

  const avgResponse =
    hasMetrics && metrics.avg_response_time_mins !== null && metrics.avg_response_time_mins !== undefined
      ? `${metrics.avg_response_time_mins}m`
      : "—";
  const avgResolution =
    hasMetrics && metrics.avg_resolution_time_hrs !== null && metrics.avg_resolution_time_hrs !== undefined
      ? `${metrics.avg_resolution_time_hrs}h`
      : "—";

  const slaCompliance =
    hasMetrics && metrics.sla_compliance_pct !== null && metrics.sla_compliance_pct !== undefined
      ? `${metrics.sla_compliance_pct}%`
      : null;

  const openCountNum = Number(metrics?.open_tickets || 0);
  const breachedNum = Number(metrics?.breached_tickets || 0);
  const approachingNum = Number(metrics?.approaching_sla_tickets || 0);
  const withinSlaCount = hasMetrics ? Math.max(0, openCountNum - breachedNum - approachingNum) : 0;

  const showSkeleton = loading && !hasMetrics;

  return (
    <section aria-label="Support Command Center Overview" className="space-y-4">
      {/* Top Header Strip */}
      <div className="rounded-xl border border-adminBorder bg-adminCard px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-adminAccentSoft border border-adminAccent/35 flex items-center justify-center">
            <Headphones size={19} className="text-adminAccentStrong" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg sm:text-xl font-bold text-adminText tracking-tight">
                Support Command Center
              </h1>
              <span
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  apiError
                    ? "border-adminDanger/35 bg-adminDanger/10 text-adminDanger"
                    : "border-adminSuccess/30 bg-adminSuccess/10 text-adminSuccess"
                )}
              >
                <span
                  className={clsx(
                    "h-1.5 w-1.5 rounded-full",
                    apiError ? "bg-adminDanger" : "bg-adminSuccess animate-pulse"
                  )}
                />
                {apiError ? "Telemetry Unavailable" : "Live Sync Active"}
              </span>
            </div>
            <p className="text-xs text-adminMuted mt-1">
              Centralized platform support, ticket management, SLA monitoring, and agent operations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onToggleAgentPanel && (
            <button
              type="button"
              onClick={onToggleAgentPanel}
              aria-expanded={agentPanelOpen}
              className={clsx(
                "h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer",
                agentPanelOpen
                  ? "border-adminAccentStrong bg-adminAccentSoft text-adminAccentStrong"
                  : "border-adminBorder bg-adminElevated hover:bg-adminHover text-adminText"
              )}
            >
              <Users size={14} />
              <span>Agent Ops</span>
              {hasMetrics && (
                <span className="rounded-full bg-adminBg/80 border border-adminBorder px-1.5 py-0.2 text-[10px] font-mono text-adminText">
                  {activeAgents}
                </span>
              )}
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh support queue"
              className="h-9 px-3 rounded-lg border border-adminBorder bg-adminElevated hover:bg-adminHover text-xs font-semibold text-adminText inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={clsx(refreshing && "animate-spin")} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={onOpenCreate}
              className="h-9 px-4 rounded-lg bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus size={14} />
              <span>Create Ticket</span>
            </button>
          )}
        </div>
      </div>

      {/* 6 Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          icon={Clock}
          label="Avg First Response"
          value={avgResponse}
          subtext={avgResponse === "—" ? "No initial replies recorded" : "Across responded tickets"}
          tooltip="Mean elapsed time between ticket creation and the first customer-visible support staff reply."
          loading={showSkeleton}
        />
        <KpiCard
          icon={Timer}
          label="Avg Resolution Time"
          value={avgResolution}
          subtext={avgResolution === "—" ? "No resolved tickets yet" : "Created to resolved"}
          tooltip="Mean elapsed hours from ticket creation until resolution timestamp."
          loading={showSkeleton}
        />
        <KpiCard
          icon={Ticket}
          label="Open Tickets"
          value={openTickets}
          subtext={hasMetrics ? `${unassignedTickets} unassigned in queue` : "Queue count"}
          tooltip="Total tickets in non-resolved, non-closed workflow stages across all tenants."
          loading={showSkeleton}
        />
        <KpiCard
          icon={AlertTriangle}
          label="SLA Breaches"
          value={breachedTickets}
          tone={hasMetrics ? (breachedNum > 0 ? "text-adminDanger" : "text-adminSuccess") : "text-adminMuted"}
          subtext={hasMetrics ? `${approachingSla} approaching deadline` : "Target adherence"}
          tooltip="Open tickets past their priority resolution deadline (4h Critical, 12h High, 48h Medium, 5d Low)."
          loading={showSkeleton}
        />
        <KpiCard
          icon={Users}
          label="Active Agents"
          value={activeAgents}
          subtext={hasMetrics ? `${availableAgents} available for triage` : "Support roster"}
          tooltip="Active, unsuspended platform support L1, L2, and Support Manager accounts."
          loading={showSkeleton}
        />
        <KpiCard
          icon={ShieldAlert}
          label="Escalated Tickets"
          value={escalatedTickets}
          tone={hasMetrics ? (Number(metrics.escalated_tickets || 0) > 0 ? "text-adminWarning" : "text-adminText") : "text-adminMuted"}
          subtext={hasMetrics ? `${criticalTickets} critical severity` : "L1–L3 escalations"}
          tooltip="Active open tickets flagged as escalated or in L1, L2, or L3 escalation tiers."
          loading={showSkeleton}
        />
      </div>

      {/* SLA Monitoring Summary Bar */}
      <div className="rounded-xl border border-adminBorder bg-adminCard px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Activity size={14} className="text-adminAccentStrong shrink-0" />
            <span className="font-semibold text-adminText">SLA Compliance:</span>
            <span
              className={clsx(
                "font-mono font-bold",
                slaCompliance == null
                  ? "text-adminMuted"
                  : Number(metrics.sla_compliance_pct) >= 90
                  ? "text-adminSuccess"
                  : Number(metrics.sla_compliance_pct) >= 75
                  ? "text-adminWarning"
                  : "text-adminDanger"
              )}
            >
              {slaCompliance ?? "No tracked SLA tickets"}
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-adminBorder" />

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-adminSuccess font-medium">
              <CheckCircle2 size={12} />
              Within SLA: <strong className="font-mono">{hasMetrics ? withinSlaCount : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-adminWarning font-medium">
              <Clock size={12} />
              Approaching: <strong className="font-mono">{hasMetrics ? approachingSla : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-adminDanger font-medium">
              <AlertTriangle size={12} />
              Breached: <strong className="font-mono">{breachedTickets}</strong>
            </span>
          </div>
        </div>

        <div className="text-[11px] text-adminMuted font-mono">
          SLA Targets: Critical 30m/4h · High 2h/12h · Medium 12h/48h · Low 24h/5d
        </div>
      </div>
    </section>
  );
}
