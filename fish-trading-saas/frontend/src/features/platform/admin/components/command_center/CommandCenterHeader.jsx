import React from "react";
import { AlertTriangle, Lock, RefreshCw, ShieldAlert, UserPlus } from "lucide-react";
import clsx from "clsx";

export default function CommandCenterHeader({
  overallStatus = "Operational",
  lastRefreshed,
  refreshing = false,
  onRefresh,
  timeRange = "30d",
  onTimeRangeChange,
  criticalAlertCount = 0,
  onOpenAlerts,
  canMutate = false,
  onOpenLockdown,
  onOpenInvite,
}) {
  const formattedTime = lastRefreshed
    ? new Date(lastRefreshed).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";

  const statusColors =
    overallStatus === "Unavailable" || overallStatus === "Critical"
      ? "bg-adminDanger/15 text-adminDanger border-adminDanger/30"
      : overallStatus === "Degraded" || overallStatus === "Warning"
      ? "bg-adminWarning/15 text-adminWarning border-adminWarning/30"
      : "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30";

  return (
    <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-adminBorder pb-5">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-adminText tracking-tight">
            Platform Command Center
          </h1>
          <span
            className={clsx(
              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold border",
              statusColors
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {overallStatus}
          </span>
          {criticalAlertCount > 0 && (
            <button
              type="button"
              onClick={onOpenAlerts}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-adminDanger/15 text-adminDanger border border-adminDanger/35 hover:bg-adminDanger/25 transition-colors cursor-pointer"
            >
              <ShieldAlert size={13} />
              {criticalAlertCount} Critical {criticalAlertCount === 1 ? "Alert" : "Alerts"}
            </button>
          )}
        </div>
        <p className="text-sm text-adminMuted">
          Monitor platform health, tenant activity, revenue and operational performance across FisherP.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-[11px] text-adminMuted font-mono bg-adminCard border border-adminBorder px-2.5 py-1.5 rounded-lg">
          Live telemetry • Refreshed {formattedTime}
        </span>

        <select
          aria-label="Dashboard time range"
          value={timeRange}
          onChange={(e) => onTimeRangeChange?.(e.target.value)}
          className="h-9 px-3 rounded-lg border border-adminBorder bg-adminCard text-xs font-semibold text-adminText focus:outline-none focus:border-adminAccentStrong"
        >
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
        </select>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh platform telemetry"
          className="h-9 px-3 rounded-lg border border-adminBorder bg-adminCard hover:bg-adminElevated text-xs font-semibold text-adminText inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw size={13} className={refreshing ? "animate-spin text-adminAccentStrong" : "text-adminMuted"} />
          <span>Refresh</span>
        </button>

        {canMutate ? (
          <>
            <button
              type="button"
              onClick={onOpenLockdown}
              className="h-9 px-3.5 rounded-lg bg-adminDanger/15 hover:bg-adminDanger/25 text-adminDanger border border-adminDanger/35 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock size={13} />
              Emergency Lockdown
            </button>
            <button
              type="button"
              onClick={onOpenInvite}
              className="h-9 px-3.5 rounded-lg bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus size={13} />
              Invite Tenant
            </button>
          </>
        ) : (
          <span className="h-9 px-3 rounded-lg border border-adminBorder bg-adminCard text-[11px] font-semibold text-adminMuted inline-flex items-center gap-1.5">
            <AlertTriangle size={13} className="text-adminWarning" />
            Support Read-Only Mode
          </span>
        )}
      </div>
    </div>
  );
}
