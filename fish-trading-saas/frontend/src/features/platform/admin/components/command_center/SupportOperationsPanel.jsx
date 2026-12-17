import React from "react";
import { ArrowUpRight, LifeBuoy } from "lucide-react";
import clsx from "clsx";

export default function SupportOperationsPanel({
  stats,
  warRoomMetrics,
  onNavigate,
}) {
  const recentTickets = stats?.recent_tickets || [];
  const openTickets = warRoomMetrics?.open_tickets ?? stats?.active_incidents ?? 0;
  const criticalTickets = warRoomMetrics?.critical_tickets ?? 0;
  const escalatedTickets = warRoomMetrics?.escalated_tickets ?? 0;
  const breachedTickets = warRoomMetrics?.breached_tickets ?? stats?.breached_tickets ?? 0;
  const resolvedTickets = stats?.resolved_tickets ?? 0;

  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-adminBorder pb-3.5">
        <div className="flex items-center gap-2.5">
          <LifeBuoy size={17} className="text-adminAccentStrong" />
          <div>
            <h2 className="text-sm font-bold text-adminText">Support Operations</h2>
            <p className="text-xs text-adminMuted">
              Live ticket queue, SLA compliance, and recent tenant escalations.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate?.("/admin/support")}
          className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          Support Desk <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
        {[
          { label: "Open", val: openTickets, tone: "text-adminText" },
          { label: "Critical", val: criticalTickets, tone: criticalTickets > 0 ? "text-adminDanger" : "text-adminText" },
          { label: "Escalated", val: escalatedTickets, tone: escalatedTickets > 0 ? "text-adminWarning" : "text-adminText" },
          { label: "SLA Breach", val: breachedTickets, tone: breachedTickets > 0 ? "text-adminDanger" : "text-adminSuccess" },
          { label: "Resolved", val: resolvedTickets, tone: "text-adminSuccess" },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-adminBorder bg-adminInput/70 py-2.5 px-2">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-adminMuted">
              {item.label}
            </span>
            <strong className={`text-base font-extrabold ${item.tone}`}>{item.val}</strong>
          </div>
        ))}
      </div>

      {/* Recent Tickets */}
      {recentTickets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-adminBorder p-6 text-center text-xs text-adminMuted">
          No recent support tickets in queue.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-adminBorder">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-adminElevated/80 border-b border-adminBorder text-[10px] uppercase tracking-wider text-adminMuted">
              <tr>
                <th className="py-2 px-3 font-bold">Ticket</th>
                <th className="py-2 px-3 font-bold">Tenant</th>
                <th className="py-2 px-3 font-bold">Priority</th>
                <th className="py-2 px-3 font-bold">Assignee</th>
                <th className="py-2 px-3 font-bold text-right">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-adminBorder bg-adminInput/40">
              {recentTickets.map((tk) => (
                <tr
                  key={tk.id}
                  onClick={() => onNavigate?.("/admin/support")}
                  className="hover:bg-adminElevated/60 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-3 font-mono font-bold text-adminAccentStrong">{tk.id}</td>
                  <td className="py-2.5 px-3 text-adminText truncate max-w-[140px]">{tk.tenant}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={clsx(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                        tk.priority === "Critical" || tk.priority === "High"
                          ? "bg-adminDanger/15 text-adminDanger"
                          : "bg-adminElevated text-adminMuted"
                      )}
                    >
                      {tk.priority}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-adminMuted">{tk.agent}</td>
                  <td
                    className={clsx(
                      "py-2.5 px-3 text-right font-mono font-semibold",
                      tk.timeRemaining === "Breached" ? "text-adminDanger" : "text-adminMuted"
                    )}
                  >
                    {tk.timeRemaining}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
