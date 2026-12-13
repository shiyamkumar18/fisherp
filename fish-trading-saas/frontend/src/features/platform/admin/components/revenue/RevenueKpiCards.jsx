import React from 'react';
import { DollarSign, TrendingUp, TrendingDown, CreditCard, Activity, Users } from 'lucide-react';
import clsx from 'clsx';

export function RevenueKpiCards({ kpis = {}, onCardAction }) {
  const formatCur = (v) => v == null ? '—' : `₹${Math.round(v).toLocaleString()}`;

  const cardList = [
    {
      id: 'mrr',
      title: 'Current MRR',
      value: formatCur(kpis.mrr),
      icon: DollarSign,
      color: 'emerald',
      subtext: 'Monthly Recurring Revenue',
      actions: [{ id: 'breakdown', label: 'View Breakdown' }]
    },
    {
      id: 'arr',
      title: 'ARR Projection',
      value: formatCur(kpis.arr),
      icon: TrendingUp,
      color: 'indigo',
      subtext: 'Annualized revenue run-rate',
      actions: []
    },
    {
      id: 'net_revenue',
      title: 'Net Revenue',
      value: formatCur(kpis.net_revenue),
      icon: Activity,
      color: 'purple',
      subtext: 'Lifetime subscription payments',
      actions: [{ id: 'ledger', label: 'View Ledger' }]
    },
    {
      id: 'failed_payments',
      title: 'Failed Payments',
      value: kpis.failed_payments ?? '—',
      icon: CreditCard,
      color: 'rose',
      alert: kpis.failed_payments > 0,
      subtext: 'Failed payment count',
      actions: [{ id: 'queue', label: 'Open Queue' }]
    },
    {
      id: 'churn_rate',
      title: 'Churn Rate',
      value: kpis.churn_rate == null ? '—' : `${kpis.churn_rate}%`,
      icon: TrendingDown,
      color: 'orange',
      subtext: 'Expired subscriptions / tenants',
      actions: [
        { id: 'churn_analysis', label: 'Churn Analysis' }
      ],
    },
    {
      id: 'arpu',
      title: 'ARPU',
      value: formatCur(kpis.arpu),
      icon: Users,
      color: 'blue',
      subtext: 'Average revenue per active tenant',
      actions: []
    },
    {
      id: 'ltv',
      title: 'Estimated Lifetime Value',
      value: formatCur(kpis.ltv),
      icon: Activity,
      color: 'emerald',
      subtext: 'Estimated by the backend as MRR × 12',
      actions: []
    }
  ];

  const colorStyles = {
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    indigo: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
    purple: "text-purple-400 bg-purple-500/10 border-purple-500/20",
    orange: "text-orange-400 bg-orange-500/10 border-orange-500/20",
    blue: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  };

  const textColors = {
    emerald: "text-emerald-400", indigo: "text-indigo-400",
    rose: "text-rose-400", purple: "text-purple-400",
    orange: "text-orange-400", blue: "text-blue-400",
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cardList.map((card) => {
        const Icon = card.icon;
        return (
          <div 
            key={card.id}
            className={clsx(
              "bg-white/[0.02] border rounded-2xl p-5 flex flex-col justify-between relative overflow-hidden group hover:border-white/10 hover:bg-white/[0.03] transition-all min-h-[140px]",
              card.alert ? "border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.05)]" : "border-white/5"
            )}
          >
            {card.alert && (
              <div className="absolute top-0 right-0 w-16 h-16 bg-rose-500/5 rounded-bl-full border-b border-l border-rose-500/10 -mr-2 -mt-2"></div>
            )}
            
            <div className="flex items-start justify-between mb-3 z-10">
              <div className="flex items-center gap-2.5">
                <div className={clsx("p-2 rounded-xl flex items-center justify-center border", colorStyles[card.color])}>
                  <Icon size={14} />
                </div>
                <div>
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{card.title}</h3>
                  <span className="text-[9px] text-slate-600 block">{card.subtext}</span>
                </div>
              </div>
            </div>

            <div className="flex items-end justify-between mt-1 z-10">
              <p className={clsx("text-xl font-black tracking-tight", textColors[card.color])}>{card.value}</p>
            </div>

            {/* Explicit Actions Footer Block */}
            {card.actions && card.actions.length > 0 && (
              <div className="mt-3.5 pt-2.5 border-t border-white/5 flex flex-wrap gap-1.5 z-10 relative">
                {card.actions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCardAction?.(act.id, card.id);
                    }}
                    className="text-[9px] font-bold text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/10 transition-colors uppercase tracking-wider"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
