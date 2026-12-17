import React from "react";
import clsx from "clsx";
import { AlertTriangle, Building2, Clock, MessageSquare, ShieldAlert, User } from "lucide-react";

const PRIORITY_STYLES = {
  critical: {
    label: "Urgent",
    cls: "bg-adminDanger/15 text-adminDanger border-adminDanger/35",
  },
  high: {
    label: "High",
    cls: "bg-adminWarning/15 text-adminWarning border-adminWarning/35",
  },
  medium: {
    label: "Normal",
    cls: "bg-adminInfo/15 text-adminInfo border-adminInfo/30",
  },
  low: {
    label: "Low",
    cls: "bg-adminElevated text-adminMuted border-adminBorder",
  },
};

export function calculateTicketSLA(ticket) {
  const status = ticket?.status;
  if (status === "resolved" || status === "closed") {
    const refMs = new Date(ticket.resolved_at || ticket.closed_at || ticket.updated_at || Date.now()).getTime();
    const targetMs = ticket?.sla_resolution_at ? new Date(ticket.sla_resolution_at).getTime() : null;
    if (targetMs && refMs > targetMs) {
      return {
        state: "breached",
        percent: 100,
        label: "Resolved after SLA",
        barCls: "bg-adminDanger",
        badgeCls: "text-adminDanger",
      };
    }
    return {
      state: "resolved",
      percent: 100,
      label: status === "closed" ? "Closed" : "Resolved",
      barCls: "bg-adminSuccess",
      badgeCls: "text-adminSuccess",
    };
  }

  if (ticket?.sla_breach_at) {
    return {
      state: "breached",
      percent: 100,
      label: "SLA Breached",
      barCls: "bg-adminDanger",
      badgeCls: "text-adminDanger font-semibold",
    };
  }

  if (!ticket?.sla_resolution_at) {
    return {
      state: "none",
      percent: 0,
      label: "No SLA target",
      barCls: "bg-adminBorder",
      badgeCls: "text-adminMuted",
    };
  }

  const targetMs = new Date(ticket.sla_resolution_at).getTime();
  const createdMs = ticket.created_at ? new Date(ticket.created_at).getTime() : targetMs - 24 * 3600 * 1000;
  const nowMs = Date.now();
  const diffMs = targetMs - nowMs;

  if (diffMs < 0) {
    const absMs = Math.abs(diffMs);
    const hrs = Math.floor(absMs / 3600000);
    const mins = Math.floor((absMs % 3600000) / 60000);
    return {
      state: "breached",
      percent: 100,
      label: `Breached (-${hrs}h ${mins}m)`,
      barCls: "bg-adminDanger",
      badgeCls: "text-adminDanger font-semibold",
    };
  }

  const totalWindow = Math.max(60000, targetMs - createdMs);
  const elapsedPercent = Math.max(0, Math.min(100, ((nowMs - createdMs) / totalWindow) * 100));
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  const approaching = elapsedPercent >= 75 || diffMs <= 2 * 3600 * 1000;

  return {
    state: approaching ? "approaching" : "within",
    percent: elapsedPercent,
    label: approaching ? `Approaching (${hrs}h ${mins}m)` : `${hrs}h ${mins}m left`,
    barCls: approaching ? "bg-adminWarning" : "bg-adminSuccess",
    badgeCls: approaching ? "text-adminWarning font-semibold" : "text-adminSuccess",
  };
}

function formatShortDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function formatUpdatedRelative(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return formatShortDate(value);
}

export const DenseTicketCard = React.memo(function DenseTicketCard({
  ticket,
  onClick,
  onDragStart,
  canDrag = true,
}) {
  const sla = calculateTicketSLA(ticket);
  const pStyle = PRIORITY_STYLES[ticket.priority] || PRIORITY_STYLES.medium;
  const ticketIdText = ticket.ticket_number || `TKT-${ticket.id}`;
  const isEscalated = Boolean(ticket.is_escalated || String(ticket.status || "").startsWith("escalated_"));

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={canDrag}
      onDragStart={canDrag ? (e) => onDragStart(e, ticket.id) : undefined}
      onClick={() => onClick(ticket)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick(ticket);
        }
      }}
      aria-label={`Open ticket ${ticketIdText}: ${ticket.subject}`}
      className={clsx(
        "rounded-xl border border-adminBorder bg-adminCard p-3.5 hover:border-adminAccentStrong/70 hover:bg-adminElevated transition-colors cursor-pointer relative overflow-hidden flex flex-col gap-2.5 focus:outline-none focus:ring-1 focus:ring-adminAccentStrong",
        canDrag && "active:cursor-grabbing"
      )}
    >
      {/* Top Row: ID, Messages, Priority & Escalation */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-mono font-bold text-adminAccentStrong bg-adminAccentSoft px-2 py-0.5 rounded border border-adminAccent/30 shrink-0">
            {ticketIdText}
          </span>
          {ticket.unread_message_count > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-adminMuted bg-adminBg px-1.5 py-0.5 rounded border border-adminBorder">
              <MessageSquare size={10} />
              {ticket.unread_message_count}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isEscalated && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-adminDanger bg-adminDanger/15 border border-adminDanger/30 px-1.5 py-0.5 rounded">
              <ShieldAlert size={10} /> L{ticket.escalation_level || 1}
            </span>
          )}
          <span className={clsx("text-[10px] font-bold px-1.5 py-0.5 rounded border", pStyle.cls)}>
            {pStyle.label}
          </span>
        </div>
      </div>

      {/* Subject */}
      <h4 className="text-xs font-semibold text-adminText leading-snug line-clamp-2">
        {ticket.subject}
      </h4>

      {/* Tenant & Category */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-adminMuted">
        <span className="inline-flex items-center gap-1 truncate min-w-0">
          <Building2 size={11} className="shrink-0 text-adminAccentStrong/80" />
          <span className="truncate font-medium text-adminText/90">{ticket.tenant_name || "Platform"}</span>
        </span>
        {ticket.category && (
          <span className="shrink-0 capitalize rounded bg-adminBg border border-adminBorder px-1.5 py-0.5 text-[10px] text-adminMuted">
            {ticket.category}
          </span>
        )}
      </div>

      {/* Special sub-status pills for grouped columns */}
      {(ticket.status === "waiting_internal" || ticket.status === "closed") && (
        <div>
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border border-adminBorder bg-adminBg text-adminMuted">
            {ticket.status === "waiting_internal" ? "Waiting Internal" : "Closed"}
          </span>
        </div>
      )}

      {/* Agent & Dates */}
      <div className="pt-2 border-t border-adminBorder/80 flex items-center justify-between gap-2 text-[10px] text-adminMuted">
        <span className="inline-flex items-center gap-1 truncate min-w-0">
          <User size={10} className="shrink-0" />
          <span className={clsx("truncate", ticket.assignee_name ? "text-adminText font-medium" : "italic")}>
            {ticket.assignee_name || "Unassigned"}
          </span>
        </span>
        <span className="shrink-0 font-mono" title={`Created ${formatShortDate(ticket.created_at)}`}>
          {formatShortDate(ticket.created_at)} · {formatUpdatedRelative(ticket.updated_at)}
        </span>
      </div>

      {/* SLA Status Footer */}
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className={clsx("inline-flex items-center gap-1", sla.badgeCls)}>
          {sla.state === "breached" ? <AlertTriangle size={10} /> : <Clock size={10} />}
          <span>{sla.label}</span>
        </span>
      </div>

      {/* Bottom SLA bar */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-adminBg">
        <div
          className={clsx("h-full transition-all", sla.barCls)}
          style={{ width: `${Math.max(4, Math.min(100, sla.percent))}%` }}
        />
      </div>
    </div>
  );
});
