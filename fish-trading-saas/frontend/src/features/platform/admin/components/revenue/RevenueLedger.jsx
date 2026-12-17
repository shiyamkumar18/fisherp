import React, { useState } from 'react';
import { Eye, ExternalLink, MessageSquare, MoreVertical, Search, ShieldAlert, Users } from 'lucide-react';
import clsx from 'clsx';
import { formatINR as formatCur } from '@/utils/currency';

export function RevenueLedger({
  tenantRevenue = [],
  hasActiveFilters = false,
  onSelectTenant,
  onActionTrigger,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [openMenuKey, setOpenMenuKey] = useState(null);

  const filteredRevenue = tenantRevenue.filter((tenant) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      String(tenant.tenant_name || '').toLowerCase().includes(q) ||
      String(tenant.subscription_id || '').toLowerCase().includes(q) ||
      String(tenant.tier || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-adminCard border border-adminBorder rounded-xl overflow-hidden">
      <div className="p-5 border-b border-adminBorder bg-adminElevated/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-adminText flex items-center gap-2">
              <Users size={16} className="text-adminAccentStrong" /> Tenant Revenue Ledger
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-adminInput border border-adminBorder text-adminMuted">
              {filteredRevenue.length} {filteredRevenue.length === 1 ? 'record' : 'records'}
              {hasActiveFilters || searchTerm.trim() ? ' (filtered)' : ''}
            </span>
          </div>
          <p className="text-xs text-adminMuted mt-0.5">
            Subscription MRR/ARR commitments, collected totals, billing health, and renewal dates.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search tenant, sub ID, or tier..."
            aria-label="Search tenant revenue ledger"
            className="w-full bg-adminInput border border-adminBorder rounded-lg pl-9 pr-3 py-1.5 text-xs text-adminText placeholder:text-adminMuted/75 focus:outline-none focus:border-adminAccentStrong h-9 transition-colors"
          />
          <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-adminMuted pointer-events-none" />
        </div>
      </div>

      {filteredRevenue.length === 0 ? (
        <div className="px-5 py-12 text-center space-y-1">
          <p className="text-sm font-semibold text-adminText">No matching ledger records</p>
          <p className="text-xs text-adminMuted">
            {hasActiveFilters || searchTerm.trim()
              ? 'Try clearing active tier/MRR filters or refining your search query.'
              : 'No active or trial subscription ledger entries found.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-adminBorder">
            {filteredRevenue.map((tenant) => {
              const rowKey = tenant.id ?? tenant.tenant_id;
              return (
                <div key={rowKey} className="p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectTenant?.(tenant.tenant_id, tenant.tenant_name)}
                        className="font-bold text-adminText hover:text-adminAccentStrong text-left truncate block cursor-pointer"
                      >
                        {tenant.tenant_name}
                      </button>
                      <span className="text-[11px] font-mono text-adminMuted block">
                        ID: {tenant.tenant_id} · {tenant.subscription_id || `SUB-${tenant.id}`}
                      </span>
                    </div>
                    <span className="uppercase text-[10px] font-bold tracking-wider px-2 py-0.5 rounded border text-adminAccentStrong bg-adminAccentSoft border-adminAccent/30 shrink-0">
                      {tenant.tier}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] bg-adminInput border border-adminBorder rounded-lg p-2.5">
                    <div>
                      <span className="text-adminMuted block">MRR / ARR</span>
                      <span className="font-bold text-adminText tabular-nums">
                        {formatCur(tenant.mrr)}/mo
                      </span>
                      <span className="block text-[10px] text-adminMuted tabular-nums">
                        {formatCur(tenant.arr)}/yr
                      </span>
                    </div>
                    <div>
                      <span className="text-adminMuted block">Renewal</span>
                      <span className="font-semibold text-adminText">
                        {tenant.renewal_date ? new Date(tenant.renewal_date).toLocaleDateString() : 'Not set'}
                      </span>
                      <span className="block text-[10px] text-adminMuted">
                        Health: {tenant.health_score ?? '—'}/100
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTenant?.(tenant.tenant_id, tenant.tenant_name)}
                      className="px-2.5 py-1.5 rounded-lg bg-adminElevated border border-adminBorder text-adminText font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye size={12} /> View Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => onActionTrigger?.('ticket', tenant.tenant_name, tenant.tenant_id, tenant.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-adminInput border border-adminBorder text-adminMuted text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare size={12} /> Ticket
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] text-adminMuted uppercase bg-adminElevated/80 border-b border-adminBorder font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Tenant Name</th>
                  <th className="px-4 py-3.5">Sub ID</th>
                  <th className="px-4 py-3.5">Plan Tier</th>
                  <th className="px-4 py-3.5 text-right">MRR / ARR</th>
                  <th className="px-4 py-3.5 text-right">Total Paid</th>
                  <th className="px-4 py-3.5">Billing Health</th>
                  <th className="px-4 py-3.5">Renewal Date</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adminBorder">
                {filteredRevenue.map((tenant) => {
                  const rowKey = tenant.id ?? tenant.tenant_id;
                  const menuOpen = openMenuKey === rowKey;
                  const healthScore = Math.min(100, Math.max(0, Number(tenant.health_score) || 0));
                  return (
                    <tr
                      key={rowKey}
                      className="hover:bg-adminElevated/45 transition-colors cursor-pointer"
                      onClick={() => onSelectTenant?.(tenant.tenant_id, tenant.tenant_name)}
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-adminText hover:text-adminAccentStrong hover:underline">
                          {tenant.tenant_name}
                        </div>
                        <span className="text-[10px] text-adminMuted font-mono block mt-0.5">
                          Tenant ID: {tenant.tenant_id}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-adminMuted">
                        {tenant.subscription_id || `SUB-${tenant.id}`}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={clsx(
                            'uppercase text-[10px] font-bold tracking-wider px-2 py-0.5 rounded border',
                            tenant.tier === 'enterprise' || tenant.tier === 'premium'
                              ? 'text-adminAccentStrong bg-adminAccentSoft border-adminAccent/30'
                              : 'text-adminMuted bg-adminElevated border-adminBorder'
                          )}
                        >
                          {tenant.tier}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        <span className="text-adminText font-bold block">{formatCur(tenant.mrr)}/mo</span>
                        <span className="text-[10px] text-adminMuted block mt-0.5">{formatCur(tenant.arr)}/yr</span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-adminText tabular-nums">
                        {tenant.total_paid != null ? formatCur(tenant.total_paid) : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-adminInput border border-adminBorder rounded-full overflow-hidden shrink-0">
                            <div
                              className={clsx(
                                'h-full rounded-full transition-all',
                                healthScore > 80
                                  ? 'bg-adminSuccess'
                                  : healthScore > 50
                                  ? 'bg-adminWarning'
                                  : 'bg-adminDanger'
                              )}
                              style={{ width: `${healthScore}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono text-adminMuted tabular-nums">
                            {healthScore}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-adminMuted font-medium">
                        {tenant.renewal_date ? new Date(tenant.renewal_date).toLocaleDateString() : 'Not set'}
                      </td>
                      <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end items-center gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => onSelectTenant?.(tenant.tenant_id, tenant.tenant_name)}
                            className="px-2.5 py-1.5 bg-adminElevated text-adminText border border-adminBorder rounded-lg hover:bg-adminHover text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            title="View finance profile"
                          >
                            <Eye size={12} /> View
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              aria-expanded={menuOpen}
                              aria-label={`More actions for ${tenant.tenant_name}`}
                              onClick={() => setOpenMenuKey(menuOpen ? null : rowKey)}
                              className="p-1.5 bg-adminElevated text-adminMuted hover:text-adminText border border-adminBorder hover:bg-adminHover rounded-lg cursor-pointer"
                            >
                              <MoreVertical size={13} />
                            </button>
                            {menuOpen && (
                              <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-adminCard border border-adminBorder p-1.5 shadow-xl z-30 text-left space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    onActionTrigger?.('billing', tenant.tenant_name, tenant.tenant_id, tenant.id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminElevated text-adminText text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ExternalLink size={12} /> Open Billing Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    onActionTrigger?.('suspend', tenant.tenant_name, tenant.tenant_id, tenant.id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminDanger/10 text-adminDanger text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ShieldAlert size={12} /> Suspend Plan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    onActionTrigger?.('ticket', tenant.tenant_name, tenant.tenant_id, tenant.id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminElevated text-adminText text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <MessageSquare size={12} /> Create Ticket
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
