import React, { useState } from "react";
import clsx from "clsx";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Circle,
  FileText,
  Loader2,
  Scale,
  ShieldAlert,
  User,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { assignTicket, rebalanceSupportQueue } from "../../service/adminService";
import { useToast } from "@/components/shared/toast-provider";

const TIER_GROUP_ORDER = [
  { key: "mgr", title: "Support Managers", match: (r) => r === "SUPPORT MGR" || r === "SUPERADMIN" },
  { key: "l2", title: "Tier 2 & Escalations (L2)", match: (r) => r === "SUPPORT L2" },
  { key: "l1", title: "Frontline Support (L1)", match: (r) => r === "SUPPORT L1" || r === "SUPPORT" },
];

export function AgentWorkloadPanel({
  isOpen,
  onClose,
  metrics,
  agents = [],
  tickets = [],
  canWrite = false,
  canManageQueue = false,
  onSelectTicket,
  onAssigned,
}) {
  const { push: toast } = useToast();
  const [expandedAgentId, setExpandedAgentId] = useState(null);

  // Queue Rebalance Preview & Confirmation Modal
  const [rebalanceModalOpen, setRebalanceModalOpen] = useState(false);
  const [rebalanceLoading, setRebalanceLoading] = useState(false);
  const [rebalancePreview, setRebalancePreview] = useState(null);
  const [rebalanceReason, setRebalanceReason] = useState("");
  const [rebalanceExecuting, setRebalanceExecuting] = useState(false);

  if (!isOpen) return null;

  const totalOnline = agents.filter((a) => a.status === "online").length;
  const availableCount = metrics?.available_agents ?? agents.filter((a) => a.availability === "available").length;
  const busyCount = metrics?.busy_agents ?? agents.filter((a) => (a.activeTickets || 0) > 0).length;
  const onShiftCount = agents.filter((a) => a.on_shift !== false).length;
  const unassignedCount = metrics?.unassigned_tickets ?? tickets.filter((t) => !t.assignee && !["resolved", "closed"].includes(t.status)).length;
  const escalatedCount = metrics?.escalated_tickets ?? 0;
  const dist = metrics?.queue_distribution || {};

  const handleDrop = async (e, agentId) => {
    e.preventDefault();
    if (!canWrite) return;
    const ticketId = e.dataTransfer.getData("ticketId");
    if (!ticketId || !agentId) return;

    try {
      await assignTicket(ticketId, agentId);
      toast({ message: "Ticket assigned to agent and audited." });
      onAssigned?.();
    } catch (err) {
      toast({ message: err?.response?.data?.error || "Failed to assign ticket.", variant: "error" });
    }
  };

  const openRebalancePreview = async () => {
    if (!canManageQueue) return;
    setRebalanceModalOpen(true);
    setRebalanceLoading(true);
    setRebalancePreview(null);
    setRebalanceReason("");
    try {
      const preview = await rebalanceSupportQueue({ preview: true });
      setRebalancePreview(preview);
    } catch (err) {
      toast({ message: err?.response?.data?.error || "Unable to compute queue balance preview.", variant: "error" });
      setRebalanceModalOpen(false);
    } finally {
      setRebalanceLoading(false);
    }
  };

  const handleConfirmRebalance = async () => {
    if (rebalanceReason.trim().length < 5) {
      toast({ message: "Provide an audit justification of at least 5 characters.", variant: "error" });
      return;
    }
    setRebalanceExecuting(true);
    try {
      const res = await rebalanceSupportQueue({ preview: false, reason: rebalanceReason.trim() });
      toast({ message: res?.message || "Queue rebalanced successfully." });
      setRebalanceModalOpen(false);
      onAssigned?.();
    } catch (err) {
      toast({ message: err?.response?.data?.error || "Failed to rebalance support queue.", variant: "error" });
    } finally {
      setRebalanceExecuting(false);
    }
  };

  return (
    <>
      <aside
        aria-label="Live Queue Operations"
        className="w-full xl:w-80 shrink-0 rounded-xl border border-adminBorder bg-adminCard flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-adminBorder bg-adminElevated/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity size={15} className="text-adminAccentStrong" />
            <h2 className="text-xs font-bold text-adminText uppercase tracking-wider">Live Queue Operations</h2>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Collapse Live Queue Operations"
              className="p-1 rounded-md text-adminMuted hover:text-adminText hover:bg-adminBg transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Summary Operational Stats Grid */}
        <div className="p-4 border-b border-adminBorder grid grid-cols-3 gap-2 text-center bg-adminBg/40">
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className="text-xs font-bold font-mono text-adminSuccess">{totalOnline}</div>
            <div className="text-[10px] text-adminMuted">Online</div>
          </div>
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className="text-xs font-bold font-mono text-adminText">{availableCount}</div>
            <div className="text-[10px] text-adminMuted">Available</div>
          </div>
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className="text-xs font-bold font-mono text-adminInfo">{busyCount}</div>
            <div className="text-[10px] text-adminMuted">Handling</div>
          </div>
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className="text-xs font-bold font-mono text-adminText">{onShiftCount}</div>
            <div className="text-[10px] text-adminMuted">On Shift</div>
          </div>
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className={clsx("text-xs font-bold font-mono", unassignedCount > 0 ? "text-adminWarning" : "text-adminText")}>
              {unassignedCount}
            </div>
            <div className="text-[10px] text-adminMuted">Unassigned</div>
          </div>
          <div className="rounded-lg border border-adminBorder bg-adminCard px-2 py-2">
            <div className={clsx("text-xs font-bold font-mono", escalatedCount > 0 ? "text-adminDanger" : "text-adminText")}>
              {escalatedCount}
            </div>
            <div className="text-[10px] text-adminMuted">Escalated</div>
          </div>
        </div>

        {/* Queue Distribution */}
        <div className="px-4 py-3 border-b border-adminBorder space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-adminMuted block">
            Queue Distribution
          </span>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {[
              { label: "New", count: dist.new ?? 0 },
              { label: "Assigned", count: dist.assigned ?? 0 },
              { label: "In Progress", count: dist.in_progress ?? 0 },
              { label: "Waiting", count: (dist.waiting_for_customer ?? 0) + (dist.waiting_internal ?? 0) },
              { label: "Escalated", count: dist.escalated ?? 0 },
              { label: "Resolved", count: (dist.resolved ?? 0) + (dist.closed ?? 0) },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between rounded bg-adminInput px-2 py-1 border border-adminBorder/70">
                <span className="text-adminMuted">{item.label}</span>
                <span className="font-mono font-bold text-adminText">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Agents Roster by Role Tier */}
        <div className="p-4 space-y-4 max-h-[420px] overflow-y-auto custom-scrollbar">
          {agents.length === 0 ? (
            <p className="text-xs text-adminMuted text-center py-4">No active support staff records available.</p>
          ) : (
            TIER_GROUP_ORDER.map((group) => {
              const groupAgents = agents.filter((a) => group.match(a.role));
              if (groupAgents.length === 0) return null;
              return (
                <div key={group.key} className="space-y-2">
                  <h3 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider">{group.title}</h3>
                  <div className="space-y-2">
                    {groupAgents.map((agent) => {
                      const agentTickets = tickets.filter(
                        (t) =>
                          !["resolved", "closed"].includes(t.status) &&
                          (t.assignee === agent.id ||
                            t.assignee_id === agent.id ||
                            (t.assignee_name && t.assignee_name === agent.name))
                      );
                      return (
                        <AgentRow
                          key={agent.id}
                          agent={agent}
                          tickets={agentTickets}
                          canDrop={canWrite}
                          onSelectTicket={onSelectTicket}
                          isExpanded={expandedAgentId === agent.id}
                          onToggleExpand={() => setExpandedAgentId((prev) => (prev === agent.id ? null : agent.id))}
                          onDrop={(e) => handleDrop(e, agent.id)}
                          onDragOver={(e) => canWrite && e.preventDefault()}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Permission-Gated Queue Rebalance Trigger */}
        <div className="mt-auto p-4 border-t border-adminBorder bg-adminElevated/40">
          {canManageQueue ? (
            <button
              type="button"
              onClick={openRebalancePreview}
              className="w-full py-2 px-3 rounded-lg bg-adminAccentSoft hover:bg-adminAccent/20 text-adminAccentStrong text-xs font-bold transition-colors border border-adminAccent/35 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Scale size={14} />
              <span>Reassign Queue Balances</span>
            </button>
          ) : (
            <p className="text-[11px] text-adminMuted text-center">
              Queue rebalancing requires Support Manager or Superadmin permissions.
            </p>
          )}
        </div>
      </aside>

      {/* Queue Rebalance Preview & Audit Confirmation Dialog */}
      <Dialog open={rebalanceModalOpen} onOpenChange={(open) => !open && !rebalanceExecuting && setRebalanceModalOpen(false)}>
        <DialogContent className="sm:max-w-lg bg-adminCard border-adminBorder text-adminText">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-adminText flex items-center gap-2">
              <Scale size={17} className="text-adminAccentStrong" />
              Reassign Queue Balances Preview
            </DialogTitle>
          </DialogHeader>

          {rebalanceLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-adminMuted">
              <Loader2 size={16} className="animate-spin text-adminAccentStrong" />
              <span>Calculating workload distribution across active support agents...</span>
            </div>
          ) : rebalancePreview ? (
            <div className="space-y-4 py-2">
              {rebalancePreview.proposed_count === 0 ? (
                <div className="rounded-lg border border-adminBorder bg-adminInput p-4 text-xs text-adminMuted text-center">
                  Active open tickets are already evenly balanced across support agents. No reassignments required.
                </div>
              ) : (
                <>
                  <p className="text-xs text-adminMuted">
                    Review the <strong className="text-adminText">{rebalancePreview.proposed_count}</strong> proposed ticket assignment change(s) before committing. All updates are recorded in the audit log.
                  </p>
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {rebalancePreview.proposed_moves.map((mv) => (
                      <div
                        key={mv.ticket_id}
                        className="rounded-lg border border-adminBorder bg-adminInput p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-adminAccentStrong">{mv.ticket_number}</span>
                          <span className="text-[10px] uppercase text-adminMuted">{mv.priority}</span>
                        </div>
                        <p className="text-adminText font-medium truncate">{mv.subject}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-adminMuted">
                          <span>{mv.from_assignee_name}</span>
                          <ArrowRight size={11} className="text-adminAccentStrong" />
                          <span className="text-adminSuccess font-semibold">{mv.to_assignee_name}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="rebalance-reason" className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
                      Audit Justification <span className="text-adminDanger">*</span>
                    </label>
                    <input
                      id="rebalance-reason"
                      type="text"
                      value={rebalanceReason}
                      onChange={(e) => setRebalanceReason(e.target.value)}
                      placeholder="e.g. Shift handover balancing across L1/L2 queue"
                      className="w-full h-9 rounded-lg border border-adminBorder bg-adminInput px-3 text-xs text-adminText placeholder:text-adminMuted focus:outline-none focus:border-adminAccentStrong"
                    />
                  </div>
                </>
              )}
            </div>
          ) : null}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setRebalanceModalOpen(false)}
              disabled={rebalanceExecuting}
              className="h-9 px-3.5 rounded-lg border border-adminBorder text-xs font-semibold text-adminMuted hover:text-adminText"
            >
              Cancel
            </button>
            {rebalancePreview?.proposed_count > 0 && (
              <button
                type="button"
                onClick={handleConfirmRebalance}
                disabled={rebalanceExecuting || rebalanceReason.trim().length < 5}
                className="h-9 px-4 rounded-lg bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {rebalanceExecuting && <Loader2 size={13} className="animate-spin" />}
                <span>Confirm Reassignment</span>
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AgentRow({ agent, tickets = [], canDrop, onSelectTicket, isExpanded, onToggleExpand, onDrop, onDragOver }) {
  const isHighWorkload = (agent.workload || 0) >= 80;

  return (
    <div
      onDrop={onDrop}
      onDragOver={onDragOver}
      onClick={onToggleExpand}
      className={clsx(
        "rounded-lg p-2.5 border transition-colors cursor-pointer",
        isExpanded ? "bg-adminElevated border-adminAccent/40" : "bg-adminInput/70 border-adminBorder hover:bg-adminElevated"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isExpanded ? <ChevronDown size={12} className="text-adminMuted shrink-0" /> : <ChevronRight size={12} className="text-adminMuted shrink-0" />}
          <div className="relative shrink-0">
            <div className="h-6 w-6 rounded-full bg-adminBg flex items-center justify-center border border-adminBorder">
              <User size={12} className="text-adminMuted" />
            </div>
            <Circle
              size={8}
              className={clsx(
                "absolute -bottom-0.5 -right-0.5 fill-current rounded-full",
                agent.status === "online" ? "text-adminSuccess" : "text-adminMuted"
              )}
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-adminText truncate">{agent.name}</div>
            <div className="text-[10px] text-adminMuted flex items-center gap-1.5">
              <span>{agent.role}</span>
              {(agent.escalatedTickets || 0) > 0 && (
                <span className="text-adminWarning font-mono inline-flex items-center gap-0.5">
                  <ShieldAlert size={9} /> {agent.escalatedTickets}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-xs font-mono font-bold text-adminText">
            {agent.activeTickets ?? 0} <span className="text-[9px] font-normal text-adminMuted">tkts</span>
          </div>
          {agent.slaScore != null && (
            <div className={clsx("text-[9px] font-mono", agent.slaScore < 80 ? "text-adminDanger" : "text-adminSuccess")}>
              {agent.slaScore}% SLA
            </div>
          )}
        </div>
      </div>

      <div className="w-full flex items-center gap-2 mt-2">
        <div className="flex-1 h-1.5 bg-adminBg rounded-full overflow-hidden">
          <div
            className={clsx("h-full rounded-full transition-all", isHighWorkload ? "bg-adminDanger" : "bg-adminAccentStrong")}
            style={{ width: `${Math.min(100, Math.max(0, agent.workload || 0))}%` }}
          />
        </div>
        <span className={clsx("text-[10px] font-mono", isHighWorkload ? "text-adminDanger" : "text-adminMuted")}>
          {agent.workload || 0}%
        </span>
      </div>
      {canDrop && !isExpanded && (
        <div className="mt-1 text-[9px] text-adminMuted/80">Drop ticket here to assign</div>
      )}

      {isExpanded && (
        <div className="mt-2.5 space-y-1.5 pl-2.5 border-l border-adminAccent/40">
          <div className="text-[10px] font-bold text-adminMuted uppercase tracking-wider flex items-center gap-1">
            <FileText size={10} /> Active Tickets ({tickets.length})
          </div>
          {tickets.length > 0 ? (
            tickets.map((ticket) => (
              <div
                key={ticket.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTicket(ticket);
                }}
                className="flex items-center justify-between p-1.5 rounded bg-adminBg hover:bg-adminCard border border-adminBorder text-[10px] text-adminText"
              >
                <span className="text-adminAccentStrong font-mono font-bold shrink-0">
                  {ticket.ticket_number || `TKT-${ticket.id}`}
                </span>
                <span className="truncate flex-1 ml-1.5">{ticket.subject}</span>
              </div>
            ))
          ) : (
            <span className="text-[10px] text-adminMuted italic block">No open tickets assigned</span>
          )}
        </div>
      )}
    </div>
  );
}
