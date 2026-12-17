import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Ban, CheckCircle2, EyeOff, Send, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/shared/toast-provider';
import clsx from 'clsx';
import { formatINR as formatCur } from '@/utils/currency';

export function FinanceAlerts({
  failedBilling = [],
  churnRisk = [],
  subscriptionOverview = null,
  onCreateTicket,
}) {
  const { push: toast } = useToast();
  const [dismissedIds, setDismissedIds] = useState([]);
  const [mutedIds, setMutedIds] = useState([]);

  const liveAlerts = useMemo(() => {
    const items = [];

    failedBilling.forEach((bill) => {
      items.push({
        id: `failed-${bill.id}`,
        type: 'critical',
        title: `Failed Billing: ${bill.tenant_name}`,
        desc: `${bill.failed_attempts || 1} failed attempt(s) on ${bill.tier || 'active'} plan (${formatCur(bill.amount_due)}/mo).`,
        category: 'DUNNING',
        tenantId: bill.tenant_id,
        tenantName: bill.tenant_name,
        subId: bill.id,
      });
    });

    churnRisk.forEach((risk) => {
      items.push({
        id: `churn-${risk.tenant_id}`,
        type: Number(risk.risk_score) >= 75 ? 'critical' : 'warning',
        title: `Renewal Risk: ${risk.tenant_name} (${risk.risk_score}/100)`,
        desc: risk.primary_reason || 'Subscription flagged for retention outreach.',
        category: 'CHURN RISK',
        tenantId: risk.tenant_id,
        tenantName: risk.tenant_name,
        subId: `CHURN-${risk.tenant_id}`,
      });
    });

    if (Number(subscriptionOverview?.expiring_soon || 0) > 0) {
      items.push({
        id: 'overview-expiring',
        type: 'info',
        title: `${subscriptionOverview.expiring_soon} Subscription(s) Expiring Within 7 Days`,
        desc: 'Review upcoming renewals in the Tenant Revenue Ledger.',
        category: 'RENEWAL',
      });
    }

    if (Number(subscriptionOverview?.cancelled || 0) > 0) {
      items.push({
        id: 'overview-cancelled',
        type: 'warning',
        title: `${subscriptionOverview.cancelled} Cancelled / Churned Subscription(s)`,
        desc: 'Cancelled or churned subscriptions detected in billing history.',
        category: 'RETENTION',
      });
    }

    return items.filter((item) => !dismissedIds.includes(item.id));
  }, [failedBilling, churnRisk, subscriptionOverview, dismissedIds]);

  const handleDismiss = (id, title) => {
    setDismissedIds((prev) => [...prev, id]);
    toast({ message: `Acknowledged: ${title}`, variant: 'success' });
  };

  const handleMute = (id, title) => {
    setMutedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    toast({ message: `Muted for this session: ${title}`, variant: 'info' });
  };

  return (
    <div className="bg-adminCard border border-adminBorder rounded-xl overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-adminBorder bg-adminElevated/60 flex justify-between items-center gap-3">
        <div>
          <h3 className="text-sm font-bold text-adminText flex items-center gap-2">
            <AlertCircle size={16} className="text-adminWarning" /> Live Finance & Renewal Alerts
          </h3>
          <p className="text-xs text-adminMuted mt-0.5">
            Derived directly from failed payments, churn signals, and expiry status.
          </p>
        </div>
        <span
          className={clsx(
            'text-[11px] font-bold px-2.5 py-0.5 rounded-full border shrink-0',
            liveAlerts.length > 0
              ? 'bg-adminWarning/10 text-adminWarning border-adminWarning/25'
              : 'bg-adminSuccess/10 text-adminSuccess border-adminSuccess/25'
          )}
        >
          {liveAlerts.length} Active
        </span>
      </div>

      <div className="p-5 divide-y divide-adminBorder space-y-4 flex-1 flex flex-col justify-center">
        {liveAlerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-6 px-4 space-y-1 rounded-xl border border-dashed border-adminBorder">
            <CheckCircle2 size={20} className="text-adminSuccess" />
            <p className="text-sm font-semibold text-adminText">All clear</p>
            <p className="text-xs text-adminMuted">
              No failed payments, expiring subscriptions, or churn alerts are flagged.
            </p>
          </div>
        ) : (
          liveAlerts.map((alt) => {
            const isMuted = mutedIds.includes(alt.id);
            return (
              <div
                key={alt.id}
                className={clsx(
                  'flex flex-col gap-3 pt-4 first:pt-0 pb-1 text-xs transition-opacity',
                  isMuted && 'opacity-45'
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={clsx(
                      'p-2 rounded-lg border flex items-center justify-center shrink-0 mt-0.5',
                      alt.type === 'critical'
                        ? 'bg-adminDanger/10 border-adminDanger/25 text-adminDanger'
                        : alt.type === 'warning'
                        ? 'bg-adminWarning/10 border-adminWarning/25 text-adminWarning'
                        : 'bg-adminInfo/10 border-adminInfo/25 text-adminInfo'
                    )}
                  >
                    {alt.type === 'critical' ? <Ban size={14} /> : <AlertTriangle size={14} />}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-adminText">{alt.title}</span>
                      <span className="text-[10px] bg-adminElevated text-adminMuted px-1.5 py-0.5 rounded font-mono font-bold tracking-wide uppercase border border-adminBorder">
                        {alt.category}
                      </span>
                    </div>
                    <p className="text-adminMuted leading-normal">{alt.desc}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-10">
                  <button
                    type="button"
                    onClick={() => handleDismiss(alt.id, alt.title)}
                    className="px-2.5 py-1 bg-adminSuccess/10 hover:bg-adminSuccess/20 text-adminSuccess border border-adminSuccess/25 text-[11px] font-bold rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldCheck size={11} /> Acknowledge
                  </button>
                  {alt.tenantId && onCreateTicket && (
                    <button
                      type="button"
                      onClick={() => onCreateTicket(alt.subId || 'N/A', alt.tenantName, alt.tenantId)}
                      className="px-2.5 py-1 bg-adminElevated hover:bg-adminHover text-adminText border border-adminBorder rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send size={11} /> Create Ticket
                    </button>
                  )}
                  {!isMuted && (
                    <button
                      type="button"
                      onClick={() => handleMute(alt.id, alt.title)}
                      className="px-2.5 py-1 bg-adminInput hover:bg-adminElevated text-adminMuted border border-adminBorder rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <EyeOff size={11} /> Mute
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
