import React, { useState } from 'react';
import {
  AlertOctagon,
  Bell,
  CheckCircle,
  CreditCard,
  HelpCircle,
  MoreHorizontal,
  RefreshCcw,
  Send,
} from 'lucide-react';
import clsx from 'clsx';
import { formatINR as formatCur } from '@/utils/currency';

export function BillingQueue({
  failedBilling = [],
  onRetryPayment,
  onSendReminder,
  onSuspendSubscription,
  onCreateFinanceTicket,
  onOpenLedger,
  onSelectTenant,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);

  return (
    <div className="bg-adminCard border border-adminBorder rounded-xl overflow-hidden h-full flex flex-col">
      <div className="p-5 border-b border-adminBorder bg-adminElevated/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-adminText flex items-center gap-2">
            <CreditCard size={16} className="text-adminDanger" /> Actionable Billing Operations Queue
          </h3>
          <p className="text-xs text-adminMuted mt-0.5">
            Monitor failed subscription charges, dispatch dunning reminders, and clear resolved holds.
          </p>
        </div>
        <span
          className={clsx(
            'text-[11px] font-bold px-2.5 py-1 rounded-full border w-fit shrink-0',
            failedBilling.length > 0
              ? 'bg-adminDanger/15 text-adminDanger border-adminDanger/30'
              : 'bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30'
          )}
        >
          {failedBilling.length} Overdue Account{failedBilling.length === 1 ? '' : 's'}
        </span>
      </div>

      {failedBilling.length === 0 ? (
        <div className="px-5 py-6 flex-1 flex flex-col items-center justify-center text-center space-y-1">
          <CheckCircle className="mx-auto text-adminSuccess" size={20} />
          <p className="text-sm font-semibold text-adminText">Billing queue is clear</p>
          <p className="text-xs text-adminMuted">
            No failed payments or overdue collection tasks require intervention.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-adminBorder">
            {failedBilling.map((bill) => (
              <div key={bill.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      disabled={!bill.tenant_id}
                      onClick={() => bill.tenant_id && onSelectTenant?.(bill.tenant_id, bill.tenant_name)}
                      className="font-bold text-adminText hover:text-adminAccentStrong text-left truncate block cursor-pointer"
                    >
                      {bill.tenant_name}
                    </button>
                    <span className="text-[11px] font-mono text-adminMuted block">
                      {bill.subscription_id || `SUB-${bill.id}`} · {bill.tier}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-adminDanger tabular-nums shrink-0">
                    {formatCur(bill.amount_due)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-adminInput border border-adminBorder text-adminMuted font-mono">
                    Attempts: {bill.failed_attempts}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-adminDanger/10 border border-adminDanger/25 text-adminDanger uppercase font-bold">
                    {(bill.status || 'unknown').replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onRetryPayment(bill.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-adminAccentStrong text-adminCtaText font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCcw size={11} /> Clear / Retry
                  </button>
                  <button
                    type="button"
                    disabled={!bill.tenant_id}
                    onClick={() => onSendReminder(bill.id, bill.tenant_name, bill.tenant_id)}
                    className="px-2.5 py-1.5 rounded-lg bg-adminElevated border border-adminBorder text-adminText font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Bell size={11} /> Notify
                  </button>
                  <button
                    type="button"
                    disabled={!bill.tenant_id}
                    onClick={() => onCreateFinanceTicket(bill.id, bill.tenant_name, bill.tenant_id)}
                    className="px-2.5 py-1.5 rounded-lg bg-adminInput border border-adminBorder text-adminMuted text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send size={11} /> Ticket
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] text-adminMuted uppercase bg-adminElevated/80 border-b border-adminBorder font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Tenant / Sub ID</th>
                  <th className="px-4 py-3.5">Plan</th>
                  <th className="px-4 py-3.5 text-right">Amount Due</th>
                  <th className="px-4 py-3.5 text-center">Retries</th>
                  <th className="px-4 py-3.5">Risk</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adminBorder">
                {failedBilling.map((bill) => {
                  const menuOpen = openMenuId === bill.id;
                  return (
                    <tr key={bill.id} className="hover:bg-adminElevated/45 transition-colors">
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          disabled={!bill.tenant_id}
                          onClick={() => bill.tenant_id && onSelectTenant?.(bill.tenant_id, bill.tenant_name)}
                          className="font-bold text-adminText hover:text-adminAccentStrong text-left hover:underline block truncate max-w-[180px] cursor-pointer"
                        >
                          {bill.tenant_name}
                        </button>
                        <span className="text-[11px] font-mono text-adminMuted block mt-0.5">
                          {bill.subscription_id || `SUB-${bill.id}`}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="uppercase text-[10px] font-bold tracking-wider text-adminAccentStrong bg-adminAccentSoft px-2 py-0.5 rounded border border-adminAccent/30">
                          {bill.tier}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-adminDanger tabular-nums">
                        {formatCur(bill.amount_due)}
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono font-bold text-adminText tabular-nums">
                        {bill.failed_attempts}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={clsx(
                            'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                            bill.risk_level === 'High'
                              ? 'bg-adminDanger/10 text-adminDanger border-adminDanger/25'
                              : bill.risk_level === 'Medium'
                              ? 'bg-adminWarning/10 text-adminWarning border-adminWarning/25'
                              : 'bg-adminElevated text-adminMuted border-adminBorder'
                          )}
                        >
                          {bill.risk_level || 'Low'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={clsx(
                            'text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider',
                            bill.status === 'payment_failed'
                              ? 'bg-adminDanger/10 text-adminDanger border-adminDanger/25'
                              : bill.status === 'grace_period'
                              ? 'bg-adminWarning/10 text-adminWarning border-adminWarning/25'
                              : 'bg-adminAccentSoft text-adminAccentStrong border-adminAccent/30'
                          )}
                        >
                          {(bill.status || 'unknown').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex justify-end items-center gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => onRetryPayment(bill.id)}
                            className="px-2.5 py-1.5 bg-adminAccentSoft hover:bg-adminAccentStrong text-adminAccentStrong hover:text-adminCtaText font-bold rounded-lg text-xs border border-adminAccent/30 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title="Clear failed status"
                          >
                            <RefreshCcw size={11} /> Retry
                          </button>

                          <button
                            type="button"
                            disabled={!bill.tenant_id}
                            onClick={() => onSendReminder(bill.id, bill.tenant_name, bill.tenant_id)}
                            className="p-1.5 bg-adminElevated text-adminText rounded-lg border border-adminBorder hover:bg-adminHover transition-colors cursor-pointer disabled:opacity-40"
                            title="Send reminder notice"
                            aria-label={`Send billing reminder to ${bill.tenant_name}`}
                          >
                            <Bell size={12} />
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              aria-expanded={menuOpen}
                              aria-label={`More actions for ${bill.tenant_name}`}
                              onClick={() => setOpenMenuId(menuOpen ? null : bill.id)}
                              className="p-1.5 bg-adminElevated text-adminMuted hover:text-adminText rounded-lg border border-adminBorder hover:bg-adminHover cursor-pointer"
                            >
                              <MoreHorizontal size={13} />
                            </button>
                            {menuOpen && (
                              <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-adminCard border border-adminBorder p-1.5 shadow-xl z-30 text-left space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onSuspendSubscription(bill.id, bill.tenant_name, bill.tenant_id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminDanger/10 text-adminDanger text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <AlertOctagon size={12} /> Suspend Sub
                                </button>
                                <button
                                  type="button"
                                  disabled={!bill.tenant_id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onCreateFinanceTicket(bill.id, bill.tenant_name, bill.tenant_id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminElevated text-adminText text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                                >
                                  <Send size={12} /> Open Ticket
                                </button>
                                <button
                                  type="button"
                                  disabled={!bill.tenant_id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    if (bill.tenant_id) onOpenLedger(bill.tenant_id);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-adminElevated text-adminText text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                                >
                                  <HelpCircle size={12} /> View Profile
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
