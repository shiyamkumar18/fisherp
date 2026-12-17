import React from 'react';
import {
  Activity,
  ArrowUpRight,
  CreditCard,
  DollarSign,
  Info,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import clsx from 'clsx';
import { formatINR } from '@/utils/currency';

const formatCurrency = (v) => formatINR(v, { fallback: '—' });

export function RevenueKpiCards({ kpis = {}, mrrGrowth = [], subscriptionOverview = null, onCardAction }) {
  // Compute MoM delta only when the previous month has valid non-zero historical MRR
  let mrrDelta = null;
  if (Array.isArray(mrrGrowth) && mrrGrowth.length >= 2) {
    const prev = Number(mrrGrowth[mrrGrowth.length - 2]?.mrr || 0);
    const curr = Number(mrrGrowth[mrrGrowth.length - 1]?.mrr || 0);
    if (prev > 0) {
      mrrDelta = ((curr - prev) / prev) * 100;
    }
  }

  const cardList = [
    {
      id: 'mrr',
      title: 'Current MRR',
      value: formatCurrency(kpis.mrr),
      icon: DollarSign,
      tone: 'accent',
      subtext: 'Active plan + add-on monthly rate',
      tooltip: 'Sum of monthly pricing across all active subscriptions and active add-ons.',
      delta: mrrDelta,
      action: { id: 'breakdown', label: 'View Trend' },
    },
    {
      id: 'arr',
      title: 'ARR Projection',
      value: formatCurrency(kpis.arr),
      icon: TrendingUp,
      tone: 'info',
      subtext: 'Annualized run-rate (MRR × 12)',
      tooltip: 'Computed by backend as Current MRR × 12 assuming current active subscriptions persist.',
    },
    {
      id: 'net_revenue',
      title: 'Net Revenue',
      value: formatCurrency(kpis.net_revenue),
      icon: Activity,
      tone: 'success',
      subtext: 'Recorded collected payments',
      tooltip: 'Aggregate total_paid_till_date recorded across all platform subscriptions.',
      action: { id: 'ledger', label: 'View Ledger' },
    },
    {
      id: 'active_subscriptions',
      title: 'Active Subscriptions',
      value: subscriptionOverview?.active ?? '—',
      icon: Users,
      tone: 'accent',
      subtext:
        subscriptionOverview != null
          ? `${subscriptionOverview.trials ?? 0} trial · ${subscriptionOverview.expiring_soon ?? 0} expiring`
          : 'Active tenant workspaces',
      tooltip: 'Count of active paid/active subscriptions returned by subscription_overview.active.',
      action: { id: 'lifecycle', label: 'Status Counts' },
    },
    {
      id: 'failed_payments',
      title: 'Failed Payments',
      value: kpis.failed_payments ?? '—',
      icon: CreditCard,
      tone: Number(kpis.failed_payments) > 0 ? 'danger' : 'success',
      alert: Number(kpis.failed_payments) > 0,
      subtext: 'Subscriptions with failed attempts',
      tooltip: 'Count of subscriptions with failed_payment_count > 0 requiring billing recovery.',
      action: { id: 'queue', label: 'Open Queue' },
    },
    {
      id: 'churn_rate',
      title: 'Churn Rate',
      value: kpis.churn_rate == null ? '—' : `${kpis.churn_rate}%`,
      icon: TrendingDown,
      tone: Number(kpis.churn_rate) > 5 ? 'warning' : 'neutral',
      subtext: 'Expired tenants / total tenants',
      tooltip: 'Percentage of registered tenants whose subscription is expired or past expiry date.',
      action: { id: 'churn_analysis', label: 'Risk Watch' },
    },
    {
      id: 'arpu',
      title: 'ARPU',
      value: formatCurrency(kpis.arpu),
      icon: Users,
      tone: 'info',
      subtext: 'Average MRR per active subscription',
      tooltip: 'Calculated as Current MRR divided by active subscription count (0 when none active).',
    },
    {
      id: 'ltv',
      title: 'Estimated Lifetime Value',
      value: formatCurrency(kpis.ltv),
      icon: Activity,
      tone: 'accent',
      subtext: '12-month annualized platform value',
      tooltip: 'Backend formula: Current MRR × 12 annualized platform benchmark (cohort retention LTV unavailable).',
    },
  ];

  const iconToneMap = {
    accent: 'text-adminAccentStrong bg-adminAccentSoft border-adminAccent/30',
    success: 'text-adminSuccess bg-adminSuccess/10 border-adminSuccess/25',
    warning: 'text-adminWarning bg-adminWarning/10 border-adminWarning/25',
    danger: 'text-adminDanger bg-adminDanger/10 border-adminDanger/25',
    info: 'text-adminInfo bg-adminInfo/10 border-adminInfo/25',
    neutral: 'text-adminMuted bg-adminElevated border-adminBorder',
  };

  const valueToneMap = {
    accent: 'text-adminAccentStrong',
    success: 'text-adminSuccess',
    warning: 'text-adminWarning',
    danger: 'text-adminDanger',
    info: 'text-adminText',
    neutral: 'text-adminText',
  };

  return (
    <section aria-label="Financial KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cardList.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className={clsx(
              'bg-adminCard border rounded-xl p-4 flex flex-col justify-between min-h-[146px] transition-colors hover:border-adminAccentStrong/35',
              card.alert ? 'border-adminDanger/40' : 'border-adminBorder'
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={clsx('p-2 rounded-lg border shrink-0', iconToneMap[card.tone])}>
                  <Icon size={15} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[11px] font-bold text-adminMuted uppercase tracking-wider truncate">
                      {card.title}
                    </h3>
                    <span
                      title={card.tooltip}
                      aria-label={card.tooltip}
                      className="text-adminMuted/75 hover:text-adminAccentStrong cursor-help shrink-0"
                    >
                      <Info size={12} />
                    </span>
                  </div>
                  <p className="text-[11px] text-adminMuted truncate">{card.subtext}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <p className={clsx('text-2xl font-extrabold tracking-tight tabular-nums', valueToneMap[card.tone])}>
                {card.value}
              </p>
              {card.delta !== null && card.delta !== undefined && (
                <span
                  className={clsx(
                    'text-[11px] font-mono font-bold px-1.5 py-0.5 rounded border',
                    card.delta >= 0
                      ? 'text-adminSuccess bg-adminSuccess/10 border-adminSuccess/25'
                      : 'text-adminDanger bg-adminDanger/10 border-adminDanger/25'
                  )}
                >
                  {card.delta >= 0 ? '+' : ''}
                  {card.delta.toFixed(1)}% MoM
                </span>
              )}
            </div>

            <div className="mt-3 pt-2.5 border-t border-adminBorder flex items-center justify-between min-h-[26px]">
              {card.action ? (
                <button
                  type="button"
                  onClick={() => onCardAction?.(card.action.id, card.id)}
                  className="text-[11px] font-semibold text-adminAccentStrong hover:text-adminText inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>{card.action.label}</span>
                  <ArrowUpRight size={12} />
                </button>
              ) : (
                <span className="text-[10px] text-adminMuted/70 font-mono">Backend verified</span>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
