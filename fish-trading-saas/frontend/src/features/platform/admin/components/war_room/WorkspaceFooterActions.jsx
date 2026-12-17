import React, { useState } from 'react';
import { Loader2, Users, CheckCircle2, AlertCircle, ArrowUpRight, Check } from 'lucide-react';
import clsx from 'clsx';

export function WorkspaceFooterActions({
  mode, // 'create' | 'view' | 'edit'
  setMode,
  category,
  priority,
  severity,
  loading,
  actionType,
  canWrite = true,
  onClose,
  onSubmit, // Form submission handler
  onAssignSelf,
  onEscalate, // Ticket action callback
  onResolve, // Ticket action callback
  onCloseTicket, // Ticket action callback
  isDraftSaved,
  hasUnsavedChanges,
  ticket
}) {
  const [showEscalateForm, setShowEscalateForm] = useState(false);
  const [escalateReason, setEscalateReason] = useState("");
  const [escalatePriority, setEscalatePriority] = useState("high");

  const [showResolveForm, setShowResolveForm] = useState(false);
  const [resolveReason, setResolveReason] = useState("");

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!escalateReason.trim()) return;
    await onEscalate(ticket.id, escalateReason, escalatePriority);
    setShowEscalateForm(false);
    setEscalateReason("");
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!resolveReason.trim()) return;
    await onResolve(ticket.id, resolveReason);
    setShowResolveForm(false);
    setResolveReason("");
  };

  const getAutoAssignTarget = () => {
    if (category === 'billing') return "Billing Admin";
    if (category === 'technical') return "Support L2";
    if (priority === 'critical' || severity === 'critical') return "Support L3 Manager";
    return "Support L1";
  };

  // 1. ESCALATION FORM POPUP INLINE IN FOOTER
  if (showEscalateForm) {
    return (
      <div className="min-h-[76px] py-3 px-4 sm:px-6 border-t border-adminDanger/30 bg-adminBg shrink-0 flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <span className="text-xs font-bold text-adminDanger uppercase tracking-wider shrink-0">Escalate Ticket</span>
          <input
            type="text"
            aria-label="Escalation reason"
            value={escalateReason}
            onChange={(e) => setEscalateReason(e.target.value)}
            placeholder="Reason for escalation..."
            className="bg-adminInput border border-adminDanger/30 rounded-lg px-3 py-1.5 text-xs text-adminText focus:outline-none focus:border-adminDanger w-full sm:w-64"
          />
          <select
            aria-label="Escalation priority"
            value={escalatePriority}
            onChange={(e) => setEscalatePriority(e.target.value)}
            className="bg-adminInput border border-adminDanger/30 rounded-lg px-3 py-1.5 text-xs text-adminText focus:outline-none"
          >
            <option value="high">High Priority</option>
            <option value="critical">Critical (P1)</option>
          </select>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={() => setShowEscalateForm(false)} className="h-9 px-3 text-xs text-adminMuted hover:text-adminText cursor-pointer">Cancel</button>
          <button type="button" onClick={handleEscalateSubmit} className="h-9 px-4 text-xs font-bold bg-adminDanger text-white rounded-lg flex items-center gap-1.5 cursor-pointer">
            Confirm Escalation
          </button>
        </div>
      </div>
    );
  }

  // 2. RESOLUTION FORM POPUP INLINE IN FOOTER
  if (showResolveForm) {
    return (
      <div className="min-h-[76px] py-3 px-4 sm:px-6 border-t border-adminSuccess/30 bg-adminBg shrink-0 flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <span className="text-xs font-bold text-adminSuccess uppercase tracking-wider shrink-0">Resolve Ticket</span>
          <input
            type="text"
            aria-label="Resolution note"
            value={resolveReason}
            onChange={(e) => setResolveReason(e.target.value)}
            placeholder="Resolution notes / fix details..."
            className="bg-adminInput border border-adminSuccess/30 rounded-lg px-3 py-1.5 text-xs text-adminText focus:outline-none focus:border-adminSuccess w-full sm:w-80"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={() => setShowResolveForm(false)} className="h-9 px-3 text-xs text-adminMuted hover:text-adminText cursor-pointer">Cancel</button>
          <button type="button" onClick={handleResolveSubmit} className="h-9 px-4 text-xs font-bold bg-adminSuccess text-adminCtaText rounded-lg flex items-center gap-1.5 cursor-pointer">
            Mark Resolved
          </button>
        </div>
      </div>
    );
  }

  // 3. EDIT MODE FOOTER
  if (mode === 'edit') {
    return (
      <div className="min-h-[76px] py-3 px-4 sm:px-6 border-t border-adminBorder bg-adminElevated shrink-0 flex flex-wrap items-center justify-between gap-3 w-full">
        <span className="text-xs text-adminMuted">Modifying ticket details...</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('view')}
            className="h-11 px-4 text-xs font-semibold text-adminMuted hover:text-adminText transition-colors bg-transparent border border-adminBorder hover:border-adminBorder rounded-xl"
          >
            Cancel Edit
          </button>
          <button
            type="button"
            onClick={(e) => onSubmit(e, 'edit')}
            disabled={loading}
            className="h-11 px-5 text-xs font-bold bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText font-bold rounded-xl transition-all flex items-center gap-1.5"
          >
            {loading && <Loader2 size={13} className="animate-spin" />} Save Changes
          </button>
        </div>
      </div>
    );
  }

  // 4. VIEW MODE FOOTER
  if (mode === 'view' && ticket) {
    const isClosed = ticket.status === 'closed';
    const isResolved = ticket.status === 'resolved';

    return (
      <div className="min-h-[76px] py-3 px-4 sm:px-6 border-t border-adminBorder bg-adminElevated shrink-0 flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex items-center gap-4 text-[10px] text-adminMuted">
          <div className="space-y-0.5">
            <span className="text-[9px] text-adminMuted font-bold uppercase tracking-wider block">Assigned Agent</span>
            <span className="text-adminText font-mono font-medium">{ticket.assignee_name || "Unassigned Queue"}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 text-xs font-semibold text-adminMuted hover:text-adminText transition-colors bg-transparent border border-adminBorder rounded-xl cursor-pointer"
          >
            Close Workspace
          </button>

          {canWrite && !isClosed && !isResolved && (
            <>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className="h-10 px-3.5 text-xs font-semibold bg-adminCard text-adminText rounded-xl hover:bg-adminHover transition-colors border border-adminBorder cursor-pointer"
              >
                Edit Ticket
              </button>

              {!ticket.assignee && (
                <button
                  type="button"
                  onClick={onAssignSelf}
                  className="h-10 px-3.5 text-xs font-semibold bg-adminAccentSoft text-adminAccentStrong rounded-xl hover:bg-adminAccent/20 border border-adminAccent/35 transition-all cursor-pointer"
                >
                  Claim Ticket
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowEscalateForm(true)}
                className="h-10 px-3.5 text-xs font-bold bg-adminDanger/15 text-adminDanger rounded-xl hover:bg-adminDanger/25 border border-adminDanger/30 transition-all cursor-pointer"
              >
                Escalate
              </button>

              <button
                type="button"
                onClick={() => setShowResolveForm(true)}
                className="h-10 px-3.5 text-xs font-bold bg-adminSuccess/15 text-adminSuccess rounded-xl hover:bg-adminSuccess/25 border border-adminSuccess/30 transition-all cursor-pointer"
              >
                Mark Resolved
              </button>
            </>
          )}

          {canWrite && isResolved && (
            <button
              type="button"
              onClick={onCloseTicket}
              className="h-10 px-4 text-xs font-bold bg-adminCard border border-adminBorder text-adminText rounded-xl hover:bg-adminHover transition-all cursor-pointer"
            >
              Close Resolved Ticket
            </button>
          )}
        </div>
      </div>
    );
  }

  // 5. CREATE MODE FOOTER
  return (
    <div className="min-h-[76px] py-3 px-4 sm:px-6 border-t border-adminBorder bg-adminElevated shrink-0 flex flex-wrap items-center justify-between gap-3 w-full">
      <div className="flex items-center gap-6 text-[10px] text-adminMuted">
        <div className="space-y-1">
          <span className="text-[9px] text-adminMuted font-bold uppercase tracking-wider block">Auto assignment</span>
          <span className="flex items-center gap-1 text-adminAccentStrong font-mono font-medium">
            <Users size={11} /> {getAutoAssignTarget()}
          </span>
        </div>
      </div>

      <div className="hidden md:flex items-center justify-center gap-2">
        {isDraftSaved && (
          <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-md flex items-center gap-1 animate-fade-in font-medium">
            <CheckCircle2 size={12} /> Draft auto-saved
          </span>
        )}
        {!isDraftSaved && hasUnsavedChanges && (
          <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md flex items-center gap-1 font-medium">
            <AlertCircle size={12} /> Unsaved changes in composer
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="h-11 px-4 text-xs font-semibold text-adminMuted hover:text-adminText transition-colors bg-transparent border border-adminBorder hover:border-adminBorder rounded-xl"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={(e) => onSubmit(e, 'draft')}
          disabled={loading}
          className="h-11 px-4 text-xs font-semibold bg-adminElevated text-adminText rounded-xl hover:bg-adminHover transition-colors flex items-center gap-1.5 border border-adminBorder disabled:opacity-50"
        >
          {loading && actionType === 'draft' && <Loader2 size={13} className="animate-spin" />}
          Save Draft
        </button>

        <button
          type="button"
          onClick={(e) => onSubmit(e, 'create')}
          disabled={loading}
          className="h-11 px-4 text-xs font-bold bg-white/10 text-adminText rounded-xl hover:bg-white/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
        >
          {loading && actionType === 'create' && <Loader2 size={13} className="animate-spin" />}
          Create Ticket
        </button>

        <button
          type="button"
          onClick={(e) => onSubmit(e, 'assign')}
          disabled={loading}
          className="h-11 px-4.5 text-xs font-bold bg-adminAccentStrong text-adminCtaText font-bold rounded-xl hover:bg-adminAccent hover:shadow-indigo-500/10 hover:shadow-lg transition-all flex items-center gap-1.5 disabled:opacity-50"
        >
          {loading && actionType === 'assign' && <Loader2 size={13} className="animate-spin" />}
          Create & Assign
        </button>
      </div>
    </div>
  );
}
