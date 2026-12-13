import React, { useState } from 'react';
import { CreditCard, RefreshCcw, Mail, MessageSquare, CheckCircle, Clock } from 'lucide-react';
import { useToast } from "@/components/shared/toast-provider";
import clsx from 'clsx';

export function FailedPaymentsRecovery({ failedBilling = [], onRecoveryAction }) {
  const { push: toast } = useToast();
  const [selectedRecoveryId, setSelectedRecoveryId] = useState(failedBilling[0]?.id || null);
  const [actionLoading, setActionLoading] = useState(null); // 'retry', 'email', 'sms' etc.

  const selectedItem = failedBilling.find(b => b.id === selectedRecoveryId) || failedBilling[0];

  const handleAction = async (actionKey) => {
    if (!selectedItem) return;
    setActionLoading(actionKey);
    try {
      await onRecoveryAction?.(actionKey, selectedItem.id, selectedItem.tenant_name, selectedItem.tenant_id);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="bg-[#121215] border border-white/10 rounded-2xl overflow-hidden shadow-2xl mt-6 grid grid-cols-1 md:grid-cols-3 min-h-[360px]">
      
      {/* Left side list of failed payments */}
      <div className="md:col-span-1 border-r border-white/5 bg-[#18181c] p-4 flex flex-col gap-3 overflow-y-auto max-h-[380px] custom-scrollbar">
        <div className="border-b border-white/5 pb-2">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={13} className="text-rose-400" /> Dunning Queue
          </h4>
          <span className="text-[10px] text-slate-500 block mt-0.5">Select a failed payment to view dunning parameters</span>
        </div>

        {failedBilling.map((bill) => {
          const isSelected = selectedRecoveryId === bill.id || (!selectedRecoveryId && failedBilling[0]?.id === bill.id);
          return (
            <button
              type="button"
              key={bill.id}
              onClick={() => setSelectedRecoveryId(bill.id)}
              className={clsx(
                "w-full p-3 rounded-lg border text-left cursor-pointer transition-all space-y-1.5 select-none",
                isSelected 
                  ? "bg-white/[0.04] border-indigo-500" 
                  : "bg-black/30 border-white/5 hover:border-white/10"
              )}
            >
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-200 truncate max-w-[100px]">{bill.tenant_name}</span>
                <span className="text-rose-400 font-mono font-bold">₹{Math.round(bill.amount_due).toLocaleString()}</span>
              </div>
              <p className="text-[9px] text-slate-500 font-mono truncate">{bill.subscription_id} | attempts: {bill.failed_attempts}</p>
            </button>
          );
        })}
        {failedBilling.length === 0 && (
          <span className="text-xs text-slate-500 italic p-4 text-center block">No failed payment statuses reported.</span>
        )}
      </div>

      {/* Center & Right side detailed recovery timeline */}
      <div className="md:col-span-2 p-6 flex flex-col justify-between gap-5 bg-black/20">
        {selectedItem ? (
          <>
            <div>
              <div className="flex justify-between items-start border-b border-white/5 pb-3 mb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-200">{selectedItem.tenant_name} Payment Status</h4>
                  <span className="text-[10px] text-slate-500 font-mono">Subscription: {selectedItem.subscription_id || "—"}</span>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 uppercase tracking-wide">
                  Failed attempts: {selectedItem.failed_attempts}
                </span>
              </div>

              <div className="flex min-h-24 items-center justify-center rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-slate-500">
                Retry history and failure reasons are not provided by the API.
              </div>
            </div>

            {/* Manual recovery toolbar actions */}
            <div className="border-t border-white/5 pt-4 space-y-3 shrink-0">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Manual Recovery Protocols</span>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
                {[
                  { id: 'manual_retry', label: 'Clear Failed Status', icon: <RefreshCcw size={11} />, style: 'bg-indigo-600 hover:bg-indigo-500 text-white' },
                  { id: 'email_reminder', label: 'Send Tenant Notice', icon: <Mail size={11} />, style: 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10' }
                ].map((act) => {
                  const isCurrLoading = actionLoading === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={actionLoading !== null}
                      onClick={() => handleAction(act.id)}
                      className={clsx(
                        "h-8 px-2 text-[9px] font-bold rounded-lg flex items-center justify-center gap-1 transition-all select-none",
                        act.style,
                        isCurrLoading && "opacity-50"
                      )}
                    >
                      {isCurrLoading ? (
                        <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        act.icon
                      )}
                      <span className="truncate">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center space-y-2 p-8">
            <CheckCircle className="w-10 h-10 text-emerald-500" />
            <p className="text-sm font-semibold">No failed payment statuses reported.</p>
          </div>
        )}
      </div>

    </div>
  );
}
