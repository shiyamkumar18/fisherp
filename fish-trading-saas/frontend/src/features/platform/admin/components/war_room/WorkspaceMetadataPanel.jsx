import React, { useEffect, useState } from 'react';
import { Building, Globe, Layers, AlertCircle, HelpCircle, User, Zap, Info, ShieldAlert, Check, Calendar, Tag, ShieldCheck, Clock, ArrowRightLeft } from 'lucide-react';
import clsx from 'clsx';
import { formatINR } from '@/utils/currency';
import { calculateTicketSLA } from './DenseTicketCard';

export function WorkspaceMetadataPanel({
  mode, // 'create' | 'view' | 'edit' | 'escalate' | 'resolve'
  tenantId,
  setTenantId,
  tenants,
  fetchingTenants,
  category,
  setCategory,
  issueType,
  setIssueType,
  affectedModule,
  setAffectedModule,
  environment,
  setEnvironment,
  priority,
  setPriority,
  severity,
  setSeverity,
  source,
  setSource,
  channel,
  setChannel,
  flags,
  toggleFlag,
  branch,
  setBranch,
  subscriptionId,
  setSubscriptionId,
  department,
  setDepartment,
  escalationLevel,
  setEscalationLevel,
  estimatedSLA,
  intelligence,
  ticket, // Original ticket details when in view mode
  agents = [],
  canWrite = false,
  onAssignAgent,
  onStatusChange,
}) {
  const isOverdue = intelligence?.subscription?.outstanding_dues > 0;
  const isEditOrCreate = mode === 'create' || mode === 'edit';
  const [selectedAssigneeId, setSelectedAssigneeId] = useState(ticket?.assignee ? String(ticket.assignee) : "");

  useEffect(() => {
    setSelectedAssigneeId(ticket?.assignee ? String(ticket.assignee) : "");
  }, [ticket?.id, ticket?.assignee]);

  if (!isEditOrCreate && ticket) {
    const sla = calculateTicketSLA(ticket);
    const assignmentHistory = (ticket.messages || []).filter(
      (m) => m.is_internal && /assigned|rebalance/i.test(m.content || "")
    );
    // VIEW / DISPLAY MODE
    return (
      <div className="col-span-12 lg:col-span-4 bg-adminCard border border-adminBorder rounded-2xl p-5 overflow-y-auto custom-scrollbar space-y-5 flex flex-col lg:max-h-[calc(92vh-178px)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-adminText tracking-wide flex items-center gap-2">
              <ShieldAlert size={16} className="text-adminAccentStrong" /> Ticket Details
            </h3>
            <p className="text-[11px] text-adminMuted mt-0.5 font-mono">
              ID: {ticket.ticket_number || `TKT-${ticket.id}`} · Status: {(ticket.status || 'new').replace(/_/g, ' ').toUpperCase()}
            </p>
          </div>
          {canWrite && onStatusChange && ticket.status !== 'closed' && (
            <select
              aria-label="Change ticket status"
              value={ticket.status || 'new'}
              onChange={(e) => onStatusChange(e.target.value)}
              className="h-8 rounded-lg border border-adminBorder bg-adminInput px-2 text-[11px] font-semibold text-adminText focus:outline-none focus:border-adminAccentStrong"
            >
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_for_customer">Waiting Customer</option>
              <option value="waiting_internal">Waiting Internal</option>
              <option value="escalated_l1">Escalated L1</option>
              <option value="escalated_l2">Escalated L2</option>
              <option value="escalated_l3">Escalated L3</option>
              <option value="resolved">Resolved</option>
            </select>
          )}
        </div>

        {/* Tenant Context Details */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
            <Building size={12} className="text-adminMuted" /> Tenant Context
          </h4>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Tenant</span>
              <span className="text-adminText font-semibold">{ticket.tenant_name || "Internal Platform"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Branch</span>
              <span className="text-adminText font-medium">{ticket.branch || "N/A"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Subscription ID</span>
              <span className="text-adminText font-mono">{ticket.linked_subscription || "N/A"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Environment</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-adminBorder text-[10px] font-semibold text-adminAccentStrong">
                {ticket.tenant_environment?.environment || "Production"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Affected Module</span>
              <span className="text-adminText">{ticket.affected_module || "None"}</span>
            </div>
          </div>
        </div>

        {/* Classification Details */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
            <Globe size={12} className="text-adminMuted" /> Classification
          </h4>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Category</span>
              <span className="text-adminText capitalize font-medium">{ticket.category || "technical"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Issue Type</span>
              <span className="text-adminText capitalize">{ticket.issue_type || "bug"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Priority</span>
              <span className={clsx(
                "text-[10px] font-bold px-2 py-0.5 rounded border uppercase",
                ticket.priority === 'critical' ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
                ticket.priority === 'high' ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
                "bg-adminAccentSoft text-adminAccentStrong border-adminAccent/30"
              )}>
                {ticket.priority || "medium"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Severity</span>
              <span className="text-adminText capitalize font-medium">{ticket.severity || "medium"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Source / Channel</span>
              <span className="text-adminText">
                {ticket.tenant_environment?.source || "Web Portal"} / {ticket.tenant_environment?.channel || "Support UI"}
              </span>
            </div>
          </div>
        </div>

        {/* Routing Details */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
            <User size={12} className="text-adminMuted" /> Routing & SLA
          </h4>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Assignee</span>
              <span className="text-adminAccentStrong font-semibold">{ticket.assignee_name || "Unassigned"}</span>
            </div>

            {canWrite && onAssignAgent && agents.length > 0 && ticket.status !== 'closed' && (
              <div className="pt-1 flex items-center gap-2">
                <select
                  aria-label="Reassign support agent"
                  value={selectedAssigneeId}
                  onChange={(e) => setSelectedAssigneeId(e.target.value)}
                  className="flex-1 h-8 rounded-lg border border-adminBorder bg-adminInput px-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong"
                >
                  <option value="">Select agent to assign...</option>
                  {agents.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.name} ({a.role}) · {a.activeTickets ?? 0} open
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedAssigneeId || String(selectedAssigneeId) === String(ticket.assignee || "")}
                  onClick={() => onAssignAgent(selectedAssigneeId)}
                  className="h-8 px-2.5 rounded-lg bg-adminAccentSoft hover:bg-adminAccent/20 border border-adminAccent/35 text-adminAccentStrong text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowRightLeft size={11} /> Reassign
                </button>
              </div>
            )}

            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Department</span>
              <span className="text-adminText">{ticket.department || "N/A"}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Escalation Level</span>
              <span className={clsx(
                "px-2 py-0.5 rounded border text-[10px] font-bold",
                ticket.is_escalated ? "bg-adminDanger/15 border-adminDanger/30 text-adminDanger" : "bg-adminInput border-adminBorder text-adminMuted"
              )}>
                {ticket.is_escalated ? `Escalated · L${ticket.escalation_level || 1}` : "None (L0)"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">SLA Health</span>
              <span className={clsx("font-mono text-[11px] inline-flex items-center gap-1", sla.badgeCls)}>
                <Clock size={11} /> {sla.label}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Response Deadline</span>
              <span className="text-adminText font-mono text-[11px]">
                {ticket.sla_response_at ? new Date(ticket.sla_response_at).toLocaleString() : "—"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-adminMuted">Resolution Deadline</span>
              <span className="text-adminText font-mono text-[11px]">
                {ticket.sla_resolution_at ? new Date(ticket.sla_resolution_at).toLocaleString() : "—"}
              </span>
            </div>

            {assignmentHistory.length > 0 && (
              <div className="pt-2 border-t border-adminBorder/60 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-adminMuted block">
                  Assignment History
                </span>
                {assignmentHistory.slice(-3).map((entry) => (
                  <p key={entry.id} className="text-[11px] text-adminMuted leading-snug">
                    • {entry.content}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Auditing Details */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
            <Calendar size={12} className="text-adminMuted" /> Audit Log
          </h4>
          <div className="space-y-2.5 text-[11px] font-mono text-adminMuted">
            <div className="flex justify-between">
              <span className="text-adminMuted">Created By</span>
              <span className="text-adminText">{ticket.creator_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-adminMuted">Created Time</span>
              <span className="text-adminText">{new Date(ticket.created_at).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-adminMuted">Last Updated</span>
              <span className="text-adminText">{new Date(ticket.updated_at).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Active Impact Toggles */}
        <div className="space-y-3 shrink-0">
          <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
            <Zap size={12} className="text-adminMuted" /> Active Impacts
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Production Down', key: 'production_impact' },
              { label: 'Billing Outage', key: 'financial_impact' },
              { label: 'Inventory Issue', key: 'inventory_impact' },
              { label: 'Order Blocking', key: 'order_impact' },
              { label: 'Voice Outage', key: 'voice_failure' },
              { label: 'Customer Affected', key: 'bug_reproducible' },
            ].map(({ label, key }) => {
              const isActive = ticket.tenant_environment?.[key] || ticket[key];
              return (
                <span
                  key={key}
                  className={clsx(
                    "text-[9px] font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1",
                    isActive 
                      ? "bg-rose-500/10 border-rose-500/20 text-rose-300" 
                      : "bg-white/[0.01] border-adminBorder text-adminMuted"
                  )}
                >
                  <div className={clsx("w-1.5 h-1.5 rounded-full", isActive ? "bg-rose-500" : "bg-slate-600")} />
                  {label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        {ticket.tags && ticket.tags.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider flex items-center gap-1"><Tag size={11} /> Tags</h4>
            <div className="flex flex-wrap gap-1.5">
              {ticket.tags.map(t => (
                <span key={t} className="text-[9px] font-mono px-2 py-0.5 bg-adminAccentSoft border border-adminAccent/30 text-indigo-300 rounded">
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // CREATE OR EDIT FORM MODE
  return (
    <div className="col-span-12 lg:col-span-4 bg-adminCard border border-adminBorder rounded-2xl p-5 overflow-y-auto custom-scrollbar space-y-5 flex flex-col lg:max-h-[calc(92vh-178px)]">
      <div>
        <h3 className="text-sm font-bold text-adminText tracking-wide flex items-center gap-2">
          <ShieldAlert size={16} className="text-adminAccentStrong" /> {mode === 'edit' ? "Edit Details" : "Ticket Details"}
        </h3>
        <p className="text-[11px] text-adminMuted mt-0.5">Classification, routing & issue metadata</p>
      </div>

      {/* GROUP 1: Tenant Context */}
      <div className="space-y-4">
        <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
          <Building size={12} className="text-adminMuted" /> Group 1 — Tenant Context
        </h4>
        
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-adminText flex items-center gap-1">
            Target Tenant <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className={clsx(
                "w-full bg-adminCard border rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 focus:ring-1 focus:ring-adminAccentStrong/40/80 h-11 transition-all appearance-none cursor-pointer pr-8",
                isOverdue ? "border-rose-500/50" : "border-adminBorder"
              )}
              disabled={fetchingTenants || mode === 'edit'} // Lock tenant on Edit
            >
              <option value="" className="bg-adminBg">-- Internal Platform Ticket --</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id} className="bg-adminBg">{t.name}</option>
              ))}
            </select>
            <div className="absolute right-3 top-3.5 pointer-events-none w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[4px] border-t-slate-400"></div>
          </div>
          {isOverdue && (
            <p className="text-[10px] text-rose-400 flex items-center gap-1 mt-1">
              <AlertCircle size={10} /> Tenant has outstanding payment ({formatINR(intelligence.subscription.outstanding_dues)})
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Branch</label>
            <input
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="e.g. BR-001"
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11 transition-all"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText flex items-center justify-between">
              Subscription ID
              <span className="group relative cursor-help text-adminMuted hover:text-adminText">
                <HelpCircle size={11} />
                <span className="pointer-events-none absolute bottom-full right-0 mb-1 w-40 rounded bg-slate-900 border border-adminBorder p-1.5 text-[9px] font-normal text-adminText opacity-0 transition-opacity group-hover:opacity-100 shadow-xl z-20">
                  Subscription identifier synchronized from billing service metadata.
                </span>
              </span>
            </label>
            <input
              type="text"
              value={subscriptionId}
              onChange={(e) => setSubscriptionId(e.target.value)}
              placeholder="e.g. SUB-9021"
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11 transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Environment</label>
            <select
              value={environment}
              onChange={(e) => setEnvironment(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="Production" className="bg-adminBg">Production</option>
              <option value="Staging" className="bg-adminBg">Staging</option>
              <option value="Testing" className="bg-adminBg">Testing</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Affected Module</label>
            <select
              value={affectedModule}
              onChange={(e) => setAffectedModule(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="" className="bg-adminBg">-- Select --</option>
              <option value="Dashboard" className="bg-adminBg">Dashboard</option>
              <option value="Payments" className="bg-adminBg">Payments</option>
              <option value="Inventory" className="bg-adminBg">Inventory</option>
              <option value="Cold Storage" className="bg-adminBg">Cold Storage</option>
              <option value="API" className="bg-adminBg">API</option>
              <option value="Permissions" className="bg-adminBg">Permissions</option>
            </select>
          </div>
        </div>
      </div>

      {/* GROUP 2: Issue Classification */}
      <div className="space-y-4">
        <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
          <Globe size={12} className="text-adminMuted" /> Group 2 — Classification
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="technical" className="bg-adminBg">Technical Issue</option>
              <option value="billing" className="bg-adminBg">Billing</option>
              <option value="trading" className="bg-adminBg">Trading</option>
              <option value="voice" className="bg-adminBg">Voice Assistant</option>
              <option value="staff" className="bg-adminBg">Staff & Permissions</option>
              <option value="security" className="bg-adminBg">Security</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Issue Type</label>
            <select
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="bug" className="bg-adminBg">Bug</option>
              <option value="incident" className="bg-adminBg">Incident</option>
              <option value="billing" className="bg-adminBg">Billing</option>
              <option value="feature_request" className="bg-adminBg">Feature Request</option>
              <option value="performance" className="bg-adminBg">Performance</option>
              <option value="access_problem" className="bg-adminBg">Access Problem</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText flex justify-between">
              Priority
              {priority === 'critical' && <span className="text-rose-400 text-[9px] font-bold uppercase animate-pulse">Critical</span>}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="low" className="bg-adminBg">Low</option>
              <option value="medium" className="bg-adminBg">Medium</option>
              <option value="high" className="bg-adminBg">High</option>
              <option value="critical" className="bg-adminBg">Critical</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="low" className="bg-adminBg">Low Impact</option>
              <option value="medium" className="bg-adminBg">Medium Impact</option>
              <option value="high" className="bg-adminBg">High Impact</option>
              <option value="critical" className="bg-adminBg">Critical (Down)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="Web Portal" className="bg-adminBg">Web Portal</option>
              <option value="Mobile App" className="bg-adminBg">Mobile App</option>
              <option value="API" className="bg-adminBg">API</option>
              <option value="System Alert" className="bg-adminBg">System Alert</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Channel</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="Support UI" className="bg-adminBg">Support UI</option>
              <option value="Email" className="bg-adminBg">Email</option>
              <option value="Phone" className="bg-adminBg">Phone</option>
              <option value="Chat" className="bg-adminBg">Chat</option>
            </select>
          </div>
        </div>
      </div>

      {/* GROUP 3: Routing */}
      <div className="space-y-4">
        <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
          <User size={12} className="text-adminMuted" /> Group 3 — Routing
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Auto Assignment</label>
            <input
              type="text"
              readOnly
              value={
                category === 'billing' ? "Billing Admin" :
                category === 'technical' ? "Support L2" :
                priority === 'critical' ? "Support L3 Manager" : "Support L1"
              }
              className="w-full bg-adminAccentStrong/5 border border-adminAccent/30 text-indigo-300 rounded-lg px-3 py-2 text-xs font-medium h-11"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Engineering"
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11 transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Escalation Level</label>
            <select
              value={escalationLevel}
              onChange={(e) => setEscalationLevel(e.target.value)}
              className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11"
            >
              <option value="L1" className="bg-adminBg">L1 Support</option>
              <option value="L2" className="bg-adminBg">L2 Operations</option>
              <option value="L3" className="bg-adminBg">L3 Engineering</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Estimated SLA</label>
            <div className="w-full bg-white/[0.01] border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminMuted h-11 flex items-center font-mono">
              {estimatedSLA.replace('SLA: ', '')}
            </div>
          </div>
        </div>
      </div>

      {/* GROUP 4: Impact Analysis Flags */}
      <div className="space-y-3 shrink-0">
        <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
          <Zap size={12} className="text-adminMuted" /> Group 4 — Impact Flags
        </h4>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          {[
            { label: 'Production Impact', key: 'production_impact' },
            { label: 'Billing Impact', key: 'financial_impact' },
            { label: 'Inventory Impact', key: 'inventory_impact' },
            { label: 'Order Impact', key: 'order_impact' },
            { label: 'Voice Impact', key: 'voice_failure' },
            { label: 'Customer Impact', key: 'bug_reproducible' },
          ].map(({ label, key }) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleFlag(key)}
              className={clsx(
                "flex items-center gap-2 px-3 py-2 border rounded-lg text-left transition-all h-9 select-none",
                flags[key] 
                  ? "bg-adminAccentSoft border-adminAccentStrong text-indigo-200" 
                  : "bg-white/[0.01] border-adminBorder text-adminMuted hover:border-adminBorder hover:text-adminText"
              )}
            >
              <div className={clsx(
                "w-3.5 h-3.5 rounded flex items-center justify-center border transition-all shrink-0",
                flags[key] ? "bg-adminAccentStrong border-indigo-500 text-adminCtaText font-bold" : "border-slate-600 bg-black/20"
              )}>
                {flags[key] && <Check size={10} strokeWidth={3} />}
              </div>
              <span className="text-[10px] font-medium tracking-tight truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
