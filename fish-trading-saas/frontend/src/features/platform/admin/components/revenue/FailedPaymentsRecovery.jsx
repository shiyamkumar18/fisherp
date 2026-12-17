import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, RefreshCcw } from 'lucide-react';
import clsx from 'clsx';
import { formatINR as formatCur } from '@/utils/currency';

export function FailedPaymentsRecovery({ failedBilling = [], onRecoveryAction }) {
  const [selectedRecoveryId, setSelectedRecoveryId] = useState(failedBilling[0]?.id || null);
  const [actionLoading, setActionLoading] = useState(null);

  const selectedItem = failedBilling.find((b) => b.id === selectedRecoveryId) || failedBilling[0];

  const handleAction = async (actionKey) => {
    if (!selectedItem) return;
    setActionLoading(actionKey);
    try {
      await onRecoveryAction?.(actionKey, selectedItem.id, selectedItem.tenant_name, selectedItem.tenant_id);
    } finally {
      setActionLoading(null);
    }
  };

  if (!failedBilling.length) {
    return (
      <div className="bg-adminCard border border-adminBorder rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-adminSuccess/10 border border-adminSuccess/25 text-adminSuccess shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-adminText">Dunning Recovery Console</h3>
            <p className="text-xs text-adminMuted">
              No failed subscription charges currently queued for manual retry or outreach.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-adminSuccess/10 text-adminSuccess border border-adminSuccess/25">
          0 Queued
        </span>
      </div>
    );
  }

  return (
    <div className="bg-adminCard border border-adminBorder rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-3">
      {/* Left list of failed subscriptions */}
      <div className="md:col-span-1 border-b md:border-b-0 md:border-r border-adminBorder bg-adminElevated/50 p-4 flex flex-col gap-3">
        <div className="border-b border-adminBorder pb-2.5">
          <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={14} className="text-adminDanger" /> Dunning Queue
          </h3>
          <span className="text-[11px] text-adminMuted block mt-0.5">
            Select an overdue account to inspect recovery details
          </span>
        </div>

        <div className="space-y-2">
          {failedBilling.map((bill) => {
            const isSelected = selectedItem?.id === bill.id;
            if (!failedBilling.length) {
    return (
      <div className="bg-adminCard border border-adminBorder rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-adminSuccess/10 border border-adminSuccess/25 text-adminSuccess shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-adminText">Dunning Recovery Console</h3>
            <p className="text-xs text-adminMuted">
              No failed subscription charges currently queued for manual retry or outreach.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-adminSuccess/10 text-adminSuccess border border-adminSuccess/25">
          0 Queued
        </span>
      </div>
    );
  }

  return (
              <button
                type="button"
                key={bill.id}
                aria-pressed={isSelected}
                onClick={() => setSelectedRecoveryId(bill.id)}
                className={clsx(
                  'w-full p-3 rounded-lg border text-left cursor-pointer transition-colors space-y-1',
                  isSelected
                    ? 'bg-adminAccentSoft border-adminAccentStrong'
                    : 'bg-adminInput border-adminBorder hover:border-adminAccent/40'
                )}
              >
                <div className="flex justify-between items-center gap-2 text-xs">
                  <span className="font-bold text-adminText truncate">{bill.tenant_name}</span>
                  <span className="text-adminDanger font-mono font-bold tabular-nums shrink-0">
                    {formatCur(bill.amount_due)}
                  </span>
                </div>
                <p className="text-[11px] text-adminMuted font-mono truncate">
                  {bill.subscription_id || `SUB-${bill.id}`} · {bill.failed_attempts} attempt(s)
                </p>
              </button>
            );
          })}

          {failedBilling.length === 0 && (
            <div className="rounded-lg border border-dashed border-adminBorder p-4 text-center space-y-1">
              <CheckCircle2 size={20} className="mx-auto text-adminSuccess" />
              <p className="text-xs font-semibold text-adminText">No active dunning items</p>
              <p className="text-[11px] text-adminMuted">Failed subscription collections will appear here.</p>
            </div>
          )}
        </div>
      </div>

      {/* Right detail panel */}
      <div className="md:col-span-2 p-5 flex flex-col justify-between gap-5 bg-adminCard">
        {selectedItem ? (
          <>
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2 border-b border-adminBorder pb-3">
                <div>
                  <h4 className="text-sm font-bold text-adminText">{selectedItem.tenant_name} Payment Status</h4>
                  <span className="text-[11px] text-adminMuted font-mono">
                    Subscription: {selectedItem.subscription_id || `SUB-${selectedItem.id}`}
                  </span>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-adminDanger/10 text-adminDanger border border-adminDanger/25 uppercase tracking-wide">
                  Failed attempts: {selectedItem.failed_attempts}
                </span>
              </div>

              <div className="rounded-xl border border-adminBorder bg-adminInput p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-adminMuted">Amount Due</span>
                  <span className="font-mono font-bold text-adminDanger tabular-nums">
                    {formatCur(selectedItem.amount_due)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-adminMuted">Plan Tier</span>
                  <span className="font-semibold uppercase text-adminText">{selectedItem.tier || 'Unassigned'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-adminMuted">Risk Level</span>
                  <span className="font-semibold text-adminWarning">{selectedItem.risk_level || 'Medium'}</span>
                </div>
                <div className="pt-2 border-t border-adminBorder text-xs text-adminMuted">
                  {selectedItem.failure_reason || 'Payment failure flagged on subscription record.'}
                </div>
              </div>
            </div>

            <div className="border-t border-adminBorder pt-4 space-y-2.5 shrink-0">
              <span className="text-[10px] font-bold text-adminMuted uppercase tracking-wider block">
                Recovery Actions
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    id: 'manual_retry',
                    label: 'Clear Failed Status',
                    icon: <RefreshCcw size={12} />,
                    style: 'bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText font-bold',
                  },
                  {
                    id: 'email_reminder',
                    label: 'Send Tenant Notice',
                    icon: <Mail size={12} />,
                    style: 'bg-adminElevated hover:bg-adminHover text-adminText font-semibold border border-adminBorder',
                  },
                ].map((act) => {
                  const isCurrLoading = actionLoading === act.id;
                  if (!failedBilling.length) {
    return (
      <div className="bg-adminCard border border-adminBorder rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-adminSuccess/10 border border-adminSuccess/25 text-adminSuccess shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-adminText">Dunning Recovery Console</h3>
            <p className="text-xs text-adminMuted">
              No failed subscription charges currently queued for manual retry or outreach.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-adminSuccess/10 text-adminSuccess border border-adminSuccess/25">
          0 Queued
        </span>
      </div>
    );
  }

  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={actionLoading !== null}
                      onClick={() => handleAction(act.id)}
                      className={clsx(
                        'h-9 px-3 text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50',
                        act.style
                      )}
                    >
                      {isCurrLoading ? (
                        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        act.icon
                      )}
                      <span>{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 space-y-1.5">
            <CheckCircle2 size={24} className="text-adminSuccess" />
            <p className="text-sm font-semibold text-adminText">All subscription payments healthy</p>
            <p className="text-xs text-adminMuted max-w-sm">
              When a subscription enters <span className="font-mono">payment_failed</span> or records failed attempts, you can review and clear recovery holds here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
