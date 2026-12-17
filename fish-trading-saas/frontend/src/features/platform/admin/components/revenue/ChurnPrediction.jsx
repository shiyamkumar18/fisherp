import React, { useState } from 'react';
import { AlertTriangle, MessageSquare, Send, ShieldCheck, Sparkles } from 'lucide-react';
import clsx from 'clsx';

export function ChurnPrediction({ churnRisk = [], onRetentionAction }) {
  const [actionLoading, setActionLoading] = useState(null);

  const handleAction = async (actionName, tenantName, tenantId) => {
    setActionLoading(`${tenantName}-${actionName}`);
    try {
      if (onRetentionAction) {
        await onRetentionAction(actionName, tenantName, tenantId);
      }
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="bg-adminCard border border-adminBorder rounded-xl overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-adminBorder bg-adminElevated/60 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-adminText flex items-center gap-2">
            <Sparkles size={16} className="text-adminAccentStrong" /> Subscription Risk Indicators
          </h3>
          <p className="text-xs text-adminMuted mt-0.5">
            At-risk accounts flagged from failed charges and expiry proximity.
          </p>
        </div>
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border border-adminBorder bg-adminInput text-adminMuted shrink-0">
          {churnRisk.length} Flagged
        </span>
      </div>

      <div className="p-5 space-y-4">
        {churnRisk.map((risk, idx) => {
          const score = Math.min(100, Math.max(0, Number(risk.risk_score) || 0));
          const isHighRisk = score >= 80;
          const riskReasons = Array.isArray(risk.all_reasons)
            ? risk.all_reasons
            : [risk.primary_reason].filter(Boolean);

          return (
            <div
              key={risk.tenant_id ?? idx}
              className="bg-adminInput border border-adminBorder rounded-xl p-4 space-y-3"
            >
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <h4 className="font-bold text-adminText text-sm truncate">{risk.tenant_name}</h4>
                  <span className="text-[11px] text-adminMuted font-mono">Tenant ID: {risk.tenant_id}</span>
                </div>
                <span
                  className={clsx(
                    'text-[11px] font-bold px-2 py-0.5 rounded border uppercase tracking-wide shrink-0 tabular-nums',
                    isHighRisk
                      ? 'bg-adminDanger/10 text-adminDanger border-adminDanger/25'
                      : 'bg-adminWarning/10 text-adminWarning border-adminWarning/25'
                  )}
                >
                  {score}/100 Risk
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-adminCard border border-adminBorder overflow-hidden">
                <div
                  className={clsx('h-full rounded-full', isHighRisk ? 'bg-adminDanger' : 'bg-adminWarning')}
                  style={{ width: `${score}%` }}
                />
              </div>

              <div className="text-xs bg-adminCard p-3 rounded-lg border border-adminBorder space-y-1.5">
                <span className="text-[10px] font-bold text-adminMuted uppercase tracking-wider block">
                  Risk Diagnostic Factors
                </span>
                <div className="space-y-1 font-mono text-[11px] text-adminMuted">
                  {riskReasons.map((reason, i) => (
                    <div key={i} className="flex items-start gap-1.5 leading-snug">
                      <AlertTriangle size={11} className="text-adminWarning shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  {
                    id: 'notify',
                    label: 'Notify Tenant',
                    icon: <MessageSquare size={12} />,
                    style: 'bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText font-bold',
                  },
                  {
                    id: 'contact',
                    label: 'Open Support Ticket',
                    icon: <Send size={12} />,
                    style: 'bg-adminElevated hover:bg-adminHover text-adminText border border-adminBorder font-semibold',
                  },
                ].map((action) => {
                  const key = `${risk.tenant_name}-${action.id}`;
                  const isCurrentLoading = actionLoading === key;
                  return (
                    <button
                      key={action.id}
                      type="button"
                      disabled={actionLoading !== null}
                      onClick={() => handleAction(action.id, risk.tenant_name, risk.tenant_id)}
                      className={clsx(
                        'h-8 px-2.5 text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50',
                        action.style
                      )}
                    >
                      {isCurrentLoading ? (
                        <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        action.icon
                      )}
                      <span className="truncate">{action.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {churnRisk.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center py-6 px-4 space-y-1 rounded-xl border border-dashed border-adminBorder">
            <ShieldCheck size={20} className="text-adminSuccess" />
            <p className="text-sm font-semibold text-adminText">No at-risk accounts detected</p>
            <p className="text-xs text-adminMuted">
              All active subscriptions meet healthy renewal and payment criteria.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
