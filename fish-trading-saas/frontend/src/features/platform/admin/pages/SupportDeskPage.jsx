import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Inbox,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import clsx from "clsx";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/shared/toast-provider";
import {
  PLATFORM_CAPABILITIES as C,
  hasPlatformCapability,
} from "../config/platformRbac";
import {
  addTicketMessage,
  closeTicket,
  escalateTicket,
  getSupportTickets,
  getWarRoomMetrics,
  impersonateTenantFromTicket,
  resolveTicket,
  updateTicketStatus,
} from "../service/adminService";
import { WarRoomHeader } from "../components/war_room/WarRoomHeader";
import { SmartFilterBar } from "../components/war_room/SmartFilterBar";
import { AgentWorkloadPanel } from "../components/war_room/AgentWorkloadPanel";
import { DenseTicketCard } from "../components/war_room/DenseTicketCard";
import { UnifiedSupportWorkspace } from "../components/war_room/UnifiedSupportWorkspace";
import { ActionConfirmModal } from "../components/war_room/ActionConfirmModal";
import { ImpersonationConfirmModal } from "../components/war_room/ImpersonationConfirmModal";

const WORKFLOW_COLUMNS = [
  {
    id: "new",
    label: "New",
    targetStatus: "new",
    accentCls: "border-t-adminInfo",
    badgeCls: "bg-adminInfo/15 text-adminInfo border-adminInfo/30",
    emptyText: "No unassigned intake tickets",
    matches: (t) => t.status === "new" && !t.is_escalated,
  },
  {
    id: "assigned",
    label: "Assigned",
    targetStatus: "assigned",
    accentCls: "border-t-adminAccentStrong",
    badgeCls: "bg-adminAccentSoft text-adminAccentStrong border-adminAccent/30",
    emptyText: "No tickets awaiting triage start",
    matches: (t) => t.status === "assigned" && !t.is_escalated,
  },
  {
    id: "in_progress",
    label: "In Progress",
    targetStatus: "in_progress",
    accentCls: "border-t-adminInfo",
    badgeCls: "bg-adminInfo/15 text-adminInfo border-adminInfo/30",
    emptyText: "No active investigations",
    matches: (t) => t.status === "in_progress" && !t.is_escalated,
  },
  {
    id: "waiting_for_customer",
    label: "Waiting for Customer",
    targetStatus: "waiting_for_customer",
    accentCls: "border-t-adminWarning",
    badgeCls: "bg-adminWarning/15 text-adminWarning border-adminWarning/30",
    emptyText: "No pending customer replies",
    matches: (t) => ["waiting_for_customer", "waiting_internal"].includes(t.status) && !t.is_escalated,
  },
  {
    id: "escalated",
    label: "Escalated",
    targetStatus: "escalated_l1",
    accentCls: "border-t-adminDanger",
    badgeCls: "bg-adminDanger/15 text-adminDanger border-adminDanger/30",
    emptyText: "No escalated incidents",
    matches: (t) =>
      ["escalated_l1", "escalated_l2", "escalated_l3"].includes(t.status) ||
      (Boolean(t.is_escalated) && !["resolved", "closed"].includes(t.status)),
  },
  {
    id: "resolved",
    label: "Resolved",
    targetStatus: "resolved",
    accentCls: "border-t-adminSuccess",
    badgeCls: "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30",
    emptyText: "No resolved tickets in view",
    matches: (t) => ["resolved", "closed"].includes(t.status),
  },
];

const INITIAL_FILTERS = {
  search: "",
  status: "",
  priority: "",
  category: "",
  assignee: "",
  is_escalated: "",
  sla_breached: "",
};

export default function SupportDeskPage() {
  const { user } = useAuthStore();
  const { push: toast } = useToast();

  const canRead = hasPlatformCapability(user, C.SUPPORT_READ);
  const canWrite = hasPlatformCapability(user, C.SUPPORT_WRITE);
  const canManageQueue = hasPlatformCapability(user, C.SUPPORT_MANAGE);

  const [tickets, setTickets] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState("");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);

  // Modals / Drawers
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [confirmActionData, setConfirmActionData] = useState(null);
  const [impersonationTarget, setImpersonationTarget] = useState(null);
  const [activeImpersonation, setActiveImpersonation] = useState(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState("create");
  const [actionLoading, setActionLoading] = useState(false);

  const timerRef = useRef(null);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        filters.search ||
          filters.status ||
          filters.priority ||
          filters.category ||
          filters.assignee ||
          filters.is_escalated === "true" ||
          filters.sla_breached === "true"
      ),
    [filters]
  );

  const fetchBoardData = useCallback(
    async ({ silent = false } = {}) => {
      if (!canRead) {
        setLoading(false);
        setPermissionDenied(true);
        return;
      }

      if (!silent) {
        setLoading((prev) => (tickets.length === 0 ? true : prev));
        setRefreshing(true);
      }

      try {
        const params = {};
        if (filters.search?.trim()) params.search = filters.search.trim();
        if (filters.status) params.status = filters.status;
        if (filters.priority) params.priority = filters.priority;
        if (filters.category) params.category = filters.category;
        if (filters.assignee) params.assignee = filters.assignee;
        if (filters.is_escalated === "true") params.is_escalated = "true";
        if (filters.sla_breached === "true") params.sla_breached = "true";

        const [tktRes, metricsRes] = await Promise.all([
          getSupportTickets(params),
          getWarRoomMetrics(),
        ]);

        const fetchedTickets = Array.isArray(tktRes?.data)
          ? tktRes.data
          : tktRes?.data?.results || [];
        setTickets(fetchedTickets);
        setMetrics(metricsRes);
        setApiError("");
        setPermissionDenied(false);
      } catch (err) {
        const httpStatus = err?.response?.status;
        if (httpStatus === 403) {
          setPermissionDenied(true);
          setApiError("You do not have permission to view platform support tickets.");
        } else {
          setApiError(
            err?.response?.data?.error ||
              err?.message ||
              "Support service unavailable. Unable to load tickets."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canRead, filters]
  );

  useEffect(() => {
    fetchBoardData({ silent: false });
  }, [fetchBoardData]);

  // Keep live sync aligned with active filters so filtered views are never overwritten
  useEffect(() => {
    timerRef.current = setInterval(() => {
      fetchBoardData({ silent: true });
    }, 20000);
    return () => clearInterval(timerRef.current);
  }, [fetchBoardData]);

  const handleDragStart = (e, ticketId) => {
    if (!canWrite) return;
    e.dataTransfer.setData("ticketId", String(ticketId));
  };

  const handleDragOver = (e) => {
    if (canWrite) e.preventDefault();
  };

  const handleDrop = (e, targetStatus, targetColumnLabel) => {
    e.preventDefault();
    if (!canWrite) {
      toast({ message: "Read-only permission: cannot modify ticket workflow status.", variant: "warning" });
      return;
    }
    const ticketId = e.dataTransfer.getData("ticketId");
    if (!ticketId) return;

    const ticket = tickets.find((t) => String(t.id) === String(ticketId));
    if (!ticket || ticket.status === targetStatus) return;

    setConfirmActionData({
      ticket,
      targetStatus,
      targetColumnLabel,
    });
  };

  const executeActionConfirm = async (ticketId, targetStatus, payload) => {
    setActionLoading(true);
    try {
      if (targetStatus === "resolved") {
        await resolveTicket(ticketId, payload.reason);
      } else if (targetStatus === "closed") {
        await closeTicket(ticketId);
        if (payload.note && payload.note.trim().length > 0) {
          await addTicketMessage(ticketId, payload.note, true);
        }
      } else if (String(targetStatus).startsWith("escalated")) {
        await escalateTicket(ticketId, { reason: payload.reason, priority: payload.priority });
      } else {
        await updateTicketStatus(ticketId, { status: targetStatus });
        if (payload.note && payload.note.trim().length > 0) {
          await addTicketMessage(ticketId, payload.note, true);
        }
      }

      toast({ message: `Ticket moved to ${targetStatus.replace(/_/g, " ")}.` });
      setConfirmActionData(null);
      fetchBoardData({ silent: true });
    } catch (err) {
      toast({
        message: err?.response?.data?.error || err?.response?.data?.status?.[0] || "Failed to update ticket status.",
        variant: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleImpersonateConfirm = async (ticket, reason) => {
    setActionLoading(true);
    try {
      const res = await impersonateTenantFromTicket(ticket.id, reason);
      setActiveImpersonation({
        tenantName: ticket.tenant_name,
        sessionId: res.impersonation_id,
      });
      toast({ message: "Impersonation session started and audit logged." });
      setSelectedTicket(null);
      setImpersonationTarget(null);
    } catch (err) {
      toast({ message: err?.response?.data?.error || "Impersonation failed.", variant: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const openTicketDetail = (t) => {
    setSelectedTicket(t);
    setWorkspaceMode("view");
    setWorkspaceOpen(true);
  };

  if (permissionDenied) {
    return (
      <div className="max-w-2xl mx-auto mt-10 rounded-xl border border-adminDanger/35 bg-adminCard p-8 text-center space-y-3">
        <div className="mx-auto h-11 w-11 rounded-full bg-adminDanger/15 border border-adminDanger/30 flex items-center justify-center text-adminDanger">
          <Lock size={20} />
        </div>
        <h2 className="text-lg font-bold text-adminText">Support Access Restricted</h2>
        <p className="text-xs text-adminMuted">
          Your account lacks the required platform support authorization (`support_read`). Contact a Platform Superadmin if you need queue access.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 pb-6 text-adminText font-sans">
      {activeImpersonation && (
        <div className="rounded-xl bg-adminDanger/15 border border-adminDanger/40 text-adminText px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={15} className="text-adminDanger" />
            <span>Currently Impersonating: {activeImpersonation.tenantName}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveImpersonation(null)}
            className="bg-adminBg/80 hover:bg-adminElevated border border-adminBorder px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
          >
            <X size={12} /> Exit Session
          </button>
        </div>
      )}

      {/* Command Center Header + KPIs + SLA Strip */}
      <WarRoomHeader
        metrics={metrics}
        loading={loading}
        refreshing={refreshing}
        apiError={apiError}
        canCreate={canWrite}
        agentPanelOpen={agentPanelOpen}
        onToggleAgentPanel={() => setAgentPanelOpen((prev) => !prev)}
        onRefresh={() => fetchBoardData({ silent: false })}
        onOpenCreate={() => {
          setWorkspaceMode("create");
          setSelectedTicket(null);
          setWorkspaceOpen(true);
        }}
      />

      {/* Dedicated Unified Filter Toolbar */}
      <SmartFilterBar
        filters={filters}
        setFilters={setFilters}
        agents={metrics?.agents || []}
        totalShown={tickets.length}
        totalLoaded={metrics?.total_tickets ?? tickets.length}
      />

      {/* API Error Alert — Never Masquerades as an Empty Queue */}
      {apiError && (
        <div
          role="alert"
          className="rounded-xl border border-adminDanger/40 bg-adminDanger/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 text-adminDanger font-semibold">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchBoardData({ silent: false })}
            className="h-8 px-3 rounded-lg bg-adminCard border border-adminBorder hover:bg-adminElevated text-adminText font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Content Area: Kanban + Optional Collapsible Agent Operations Panel */}
      <div className="flex flex-col xl:flex-row items-start gap-4 min-w-0 w-full">
        {/* Kanban Board Wrapper (Internal Horizontal Scroll Only; Never Clips Last Column) */}
        <div className="flex-1 min-w-0 w-full">
          {!loading && !apiError && tickets.length === 0 ? (
            <div className="rounded-xl border border-adminBorder bg-adminCard px-6 py-12 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-xl bg-adminElevated border border-adminBorder flex items-center justify-center text-adminAccentStrong">
                {hasActiveFilters ? <Filter size={22} /> : <Inbox size={22} />}
              </div>
              <h3 className="text-sm font-bold text-adminText">
                {hasActiveFilters ? "No tickets match your current filters" : "Support queue is clear"}
              </h3>
              <p className="text-xs text-adminMuted max-w-md mx-auto">
                {hasActiveFilters
                  ? "Adjust your search terms, priority, category, or assignment filters to inspect additional support tickets."
                  : "There are currently no open or historical support tickets recorded in this workspace."}
              </p>
              <div className="pt-1 flex items-center justify-center gap-2.5">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => setFilters(INITIAL_FILTERS)}
                    className="h-9 px-4 rounded-lg border border-adminBorder bg-adminElevated hover:bg-adminHover text-xs font-semibold text-adminText cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                ) : (
                  canWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceMode("create");
                        setSelectedTicket(null);
                        setWorkspaceOpen(true);
                      }}
                      className="h-9 px-4 rounded-lg bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Create Ticket</span>
                    </button>
                  )
                )}
              </div>
            </div>
          ) : (
            <div
              data-testid="kanban-scroll-track"
              className="w-full overflow-x-auto custom-scrollbar pb-2 rounded-xl border border-adminBorder bg-adminBg/50 p-3"
            >
              <div className="flex items-stretch gap-3.5 min-w-max pr-2">
                {WORKFLOW_COLUMNS.map((col) => {
                  const colTickets = tickets.filter(col.matches);
                  return (
                    <section
                      key={col.id}
                      aria-label={`${col.label} queue column`}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, col.targetStatus, col.label)}
                      className={clsx(
                        "w-[264px] sm:w-[274px] shrink-0 rounded-xl border border-adminBorder border-t-2 bg-adminCard/65 flex flex-col",
                        col.accentCls
                      )}
                    >
                      <header className="px-3.5 py-2.5 border-b border-adminBorder bg-adminCard rounded-t-xl flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-adminText tracking-wide">{col.label}</span>
                        <span
                          className={clsx(
                            "text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border",
                            col.badgeCls
                          )}
                        >
                          {loading && !tickets.length ? "—" : colTickets.length}
                        </span>
                      </header>

                      <div className="p-2.5 space-y-2.5 min-h-[160px] max-h-[620px] overflow-y-auto custom-scrollbar">
                        {loading && tickets.length === 0 ? (
                          <div className="space-y-2.5 animate-pulse">
                            <div className="h-28 rounded-xl bg-adminElevated/80 border border-adminBorder" />
                            <div className="h-24 rounded-xl bg-adminElevated/50 border border-adminBorder" />
                          </div>
                        ) : colTickets.length > 0 ? (
                          colTickets.map((ticket) => (
                            <DenseTicketCard
                              key={ticket.id}
                              ticket={ticket}
                              canDrag={canWrite}
                              onDragStart={handleDragStart}
                              onClick={openTicketDetail}
                            />
                          ))
                        ) : (
                          <div className="py-8 px-3 text-center flex flex-col items-center justify-center gap-1.5 text-adminMuted">
                            <CheckCircle2 size={20} className="opacity-50" />
                            <p className="text-[11px] font-medium">{col.emptyText}</p>
                          </div>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Live Queue Operations Panel */}
        <AgentWorkloadPanel
          isOpen={agentPanelOpen}
          onClose={() => setAgentPanelOpen(false)}
          metrics={metrics}
          agents={metrics?.agents || []}
          tickets={tickets}
          canWrite={canWrite}
          canManageQueue={canManageQueue}
          onSelectTicket={openTicketDetail}
          onAssigned={() => fetchBoardData({ silent: true })}
        />
      </div>

      {/* Overlays */}
      <UnifiedSupportWorkspace
        isOpen={workspaceOpen}
        mode={workspaceMode}
        ticket={selectedTicket}
        agents={metrics?.agents || []}
        onClose={() => {
          setWorkspaceOpen(false);
          setSelectedTicket(null);
        }}
        onSuccess={() => fetchBoardData({ silent: true })}
      />

      <ActionConfirmModal
        isOpen={!!confirmActionData}
        onClose={() => setConfirmActionData(null)}
        actionData={confirmActionData}
        onConfirm={executeActionConfirm}
        loading={actionLoading}
      />

      <ImpersonationConfirmModal
        isOpen={!!impersonationTarget}
        onClose={() => setImpersonationTarget(null)}
        ticket={impersonationTarget}
        onConfirm={handleImpersonateConfirm}
        loading={actionLoading}
      />
    </div>
  );
}
