import React from "react";
import { Activity, ArrowUpRight, CheckCircle2, ShieldAlert } from "lucide-react";
import clsx from "clsx";

function severityStyle(sev) {
  const s = String(sev || "").toLowerCase();
  if (s === "critical" || s === "high") return "bg-adminDanger/15 text-adminDanger border-adminDanger/30";
  if (s === "warning" || s === "medium") return "bg-adminWarning/15 text-adminWarning border-adminWarning/30";
  return "bg-adminElevated text-adminMuted border-adminBorder";
}

export default function PlatformActivityAndAlerts({
  auditLogs = [],
  securityIncidents = [],
  infraIncidents = [],
  isOperator = false,
  onNavigate,
}) {
  const combinedAlerts = [
    ...infraIncidents.map((inc) => ({
      id: inc.id,
      title: inc.description || inc.service,
      target: inc.service,
      severity: inc.severity || "Warning",
      status: inc.status || "Investigating",
      detectedAt: inc.detected_at,
    })),
    ...securityIncidents.slice(0, 6).map((sec) => ({
      id: sec.id,
      title: sec.threat_type,
      target: `${sec.tenant} (${sec.user})`,
      severity: sec.risk_score >= 85 ? "Critical" : sec.risk_score >= 70 ? "High" : "Medium",
      status: sec.status || "Open",
      detectedAt: sec.timestamp,
    })),
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Recent Platform Activity Timeline */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-adminBorder pb-3.5">
          <div className="flex items-center gap-2.5">
            <Activity size={17} className="text-adminAccentStrong" />
            <div>
              <h2 className="text-sm font-bold text-adminText">Recent Platform Activity</h2>
              <p className="text-xs text-adminMuted">Audited cross-tenant events and operator actions.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.("/admin/security")}
            className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Audit Ledger <ArrowUpRight size={13} />
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-adminBorder p-6 text-center text-xs text-adminMuted">
            No recent platform audit events recorded.
          </div>
        ) : (
          <div className="space-y-2.5">
            {auditLogs.slice(0, 6).map((log, idx) => (
              <div
                key={log.id || idx}
                className="rounded-lg border border-adminBorder bg-adminInput/70 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold uppercase text-[10px] px-2 py-0.5 rounded bg-adminElevated text-adminAccentStrong">
                      {String(log.action || "event").replace(/_/g, " ")}
                    </span>
                    <span className="font-semibold text-adminText truncate">
                      {log.model_name || "Record"}
                    </span>
                    {log.tenant && (
                      <span className="text-adminMuted truncate">• {log.tenant}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-adminMuted mt-1">
                    Actor: <span className="text-adminText">{log.user || "System"}</span>
                    {log.ip_address ? ` • IP ${log.ip_address}` : ""}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-adminMuted shrink-0">
                  {log.timestamp ? new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Operational Alerts & Security Incidents */}
      <div className="rounded-xl border border-adminBorder bg-adminCard p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-adminBorder pb-3.5">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={17} className="text-adminDanger" />
            <div>
              <h2 className="text-sm font-bold text-adminText">Operational Alerts & Security Incidents</h2>
              <p className="text-xs text-adminMuted">
                Critical/high security triggers and infrastructure threshold alerts.
              </p>
            </div>
          </div>
          {isOperator && (
            <button
              type="button"
              onClick={() => onNavigate?.("/admin/alerts")}
              className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Alert Center <ArrowUpRight size={13} />
            </button>
          )}
        </div>

        {combinedAlerts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-adminBorder bg-adminInput/40 p-8 text-center space-y-1.5">
            <CheckCircle2 size={22} className="mx-auto text-adminSuccess" />
            <p className="text-xs font-bold text-adminText">No Active Incidents or Critical Alerts</p>
            <p className="text-[11px] text-adminMuted">
              Security feed and host thresholds report normal operation.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {combinedAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border border-adminBorder bg-adminInput/70 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={clsx(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase border",
                        severityStyle(alert.severity)
                      )}
                    >
                      {alert.severity}
                    </span>
                    <span className="font-bold text-adminText truncate">{alert.title}</span>
                  </div>
                  <p className="text-[11px] text-adminMuted mt-1 truncate">
                    {alert.target} • Status: {alert.status}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-adminMuted shrink-0">
                  {alert.detectedAt ? new Date(alert.detectedAt).toLocaleDateString() : "Active"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
