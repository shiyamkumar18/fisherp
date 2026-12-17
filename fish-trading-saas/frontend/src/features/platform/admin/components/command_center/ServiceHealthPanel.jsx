import React from "react";
import { ArrowUpRight, CheckCircle2, Cpu, HelpCircle, ServerCrash, TriangleAlert } from "lucide-react";
import clsx from "clsx";

function StatusBadge({ status }) {
  if (status === "Operational") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-adminSuccess/15 text-adminSuccess border border-adminSuccess/30">
        <CheckCircle2 size={11} /> Operational
      </span>
    );
  }
  if (status === "Degraded") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-adminWarning/15 text-adminWarning border border-adminWarning/30">
        <TriangleAlert size={11} /> Degraded
      </span>
    );
  }
  if (status === "Unavailable") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-adminDanger/15 text-adminDanger border border-adminDanger/30">
        <ServerCrash size={11} /> Unavailable
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold bg-adminElevated text-adminMuted border border-adminBorder">
      <HelpCircle size={11} /> Unknown
    </span>
  );
}

export default function ServiceHealthPanel({
  healthData,
  loading = false,
  isOperator = false,
  onNavigate,
}) {
  const services = healthData?.services_health || [];

  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-adminBorder pb-3.5">
        <div className="flex items-center gap-2.5">
          <Cpu size={17} className="text-adminAccentStrong" />
          <div>
            <h2 className="text-sm font-bold text-adminText">Platform Infrastructure & Services</h2>
            <p className="text-xs text-adminMuted">
              Live dependency probes across API, database, cache, and background workers.
            </p>
          </div>
        </div>
        {isOperator && (
          <button
            type="button"
            onClick={() => onNavigate?.("/admin/diagnostics")}
            className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            Full Diagnostics <ArrowUpRight size={13} />
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-16 rounded-lg bg-adminElevated" />
          ))}
        </div>
      ) : !isOperator ? (
        <div className="rounded-lg border border-adminBorder bg-adminElevated/40 p-4 text-xs text-adminMuted">
          Detailed infrastructure probes require <strong className="text-adminText">Platform Operator</strong> privileges. Core API health is active.
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-lg border border-dashed border-adminBorder p-6 text-center text-xs text-adminMuted">
          Service probe telemetry is currently unavailable.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {services.map((svc) => (
            <div
              key={svc.name}
              className={clsx(
                "rounded-lg border px-3.5 py-3 flex flex-col justify-between gap-2 bg-adminInput/70",
                svc.status === "Unavailable" ? "border-adminDanger/35" : "border-adminBorder"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-adminText truncate">{svc.name}</span>
                <StatusBadge status={svc.status} />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-adminMuted">
                <span className="truncate">{svc.issue || "No active issues"}</span>
                <span className="font-mono shrink-0">
                  {svc.response_time_ms !== null && svc.response_time_ms !== undefined
                    ? `${svc.response_time_ms}ms`
                    : "—"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
