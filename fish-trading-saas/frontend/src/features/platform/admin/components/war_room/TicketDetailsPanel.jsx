import React from 'react';
import { Building, Globe, Layers, AlertCircle, HelpCircle, User, Zap, Info, ShieldAlert, Check } from 'lucide-react';
import clsx from 'clsx';

export function TicketDetailsPanel({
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
  intelligence
}) {
  const isOverdue = intelligence?.subscription?.outstanding_dues > 0;

  return (
    <div className="col-span-12 lg:col-span-4 bg-adminCard border border-adminBorder rounded-2xl p-6 overflow-y-auto custom-scrollbar space-y-6 flex flex-col max-h-[calc(92vh-178px)]">
      <div>
        <h3 className="text-sm font-bold text-adminText tracking-wide flex items-center gap-2">
          <ShieldAlert size={16} className="text-adminAccentStrong" /> Ticket Details
        </h3>
        <p className="text-[11px] text-adminMuted mt-0.5">Classification, routing & issue metadata</p>
      </div>

      {/* GROUP 1: Tenant Context */}
      <div className="space-y-4">
        <h4 className="text-[10px] font-bold text-adminMuted uppercase tracking-wider border-b border-adminBorder pb-1 flex items-center gap-1.5">
          <Building size={12} className="text-adminMuted" /> Group 1 — Tenant Context
        </h4>
        
        {/* Target Tenant */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-adminText flex items-center gap-1">
            Target Tenant
            <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className={clsx(
                "w-full bg-adminCard border rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 focus:ring-1 focus:ring-adminAccentStrong/40/80 h-11 transition-all appearance-none cursor-pointer pr-8",
                isOverdue ? "border-rose-500/50" : "border-adminBorder"
              )}
              disabled={fetchingTenants}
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
              <AlertCircle size={10} /> Tenant has outstanding payment ($ {intelligence.subscription.outstanding_dues})
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Branch */}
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

          {/* Subscription ID */}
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
          {/* Environment */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Environment</label>
            <div className="relative">
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11 appearance-none cursor-pointer pr-8"
              >
                <option value="Production" className="bg-adminBg">Production</option>
                <option value="Staging" className="bg-adminBg">Staging</option>
                <option value="Testing" className="bg-adminBg">Testing</option>
              </select>
              <div className="absolute right-3 top-3.5 pointer-events-none w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[4px] border-t-slate-400"></div>
            </div>
          </div>

          {/* Affected Module */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-adminText">Affected Module</label>
            <div className="relative">
              <select
                value={affectedModule}
                onChange={(e) => setAffectedModule(e.target.value)}
                className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 h-11 appearance-none cursor-pointer pr-8"
              >
                <option value="" className="bg-adminBg">-- Select --</option>
                <option value="Dashboard" className="bg-adminBg">Dashboard</option>
                <option value="Payments" className="bg-adminBg">Payments</option>
                <option value="Inventory" className="bg-adminBg">Inventory</option>
                <option value="Cold Storage" className="bg-adminBg">Cold Storage</option>
                <option value="API" className="bg-adminBg">API</option>
                <option value="Permissions" className="bg-adminBg">Permissions</option>
              </select>
              <div className="absolute right-3 top-3.5 pointer-events-none w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[4px] border-t-slate-400"></div>
            </div>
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
            <label className="text-[11px] font-semibold text-adminText flex items-center gap-1">
              Auto Assignment
              <span className="group relative cursor-help text-adminAccentStrong">
                <Info size={11} />
                <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-44 rounded bg-slate-900 border border-adminBorder p-1.5 text-[9px] font-normal text-adminText opacity-0 transition-opacity group-hover:opacity-100 shadow-xl z-20 text-center">
                  Predictive support tier routing based on issue category.
                </span>
              </span>
            </label>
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

      {/* GROUP 4: Impact Analysis */}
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
