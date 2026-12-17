import React, { useState } from "react";
import { ArrowUpRight, BarChart3, Lock } from "lucide-react";

import { formatINR as baseFormatINR } from "@/utils/currency";

function formatINR(value) {
  return baseFormatINR(value || 0, { maximumFractionDigits: 0 });
}

export default function RevenueInsightsPanel({
  revenue,
  stats,
  isOperator = false,
  onNavigate,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const mrrSeries = revenue?.charts?.mrr_growth || [];
  const tierBreakdown = stats?.tier_breakdown || [];
  const subOverview = revenue?.subscription_overview || {};
  const maxMrr = Math.max(1, ...mrrSeries.map((d) => Number(d.mrr || 0)));

  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard p-5 flex flex-col gap-5">
      <div className="flex items-center justify-between border-b border-adminBorder pb-3.5">
        <div className="flex items-center gap-2.5">
          <BarChart3 size={17} className="text-adminAccentStrong" />
          <div>
            <h2 className="text-sm font-bold text-adminText">Revenue & Subscription Insights</h2>
            <p className="text-xs text-adminMuted">
              Recurring billing trajectory, plan distribution, and renewal posture.
            </p>
          </div>
        </div>
        {isOperator && (
          <button
            type="button"
            onClick={() => onNavigate?.("/admin/revenue")}
            className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            Revenue Analytics <ArrowUpRight size={13} />
          </button>
        )}
      </div>

      {!isOperator ? (
        <div className="rounded-lg border border-adminBorder bg-adminElevated/40 p-4 flex items-center gap-2.5 text-xs text-adminMuted">
          <Lock size={14} className="text-adminAccentStrong shrink-0" />
          <span>Financial and subscription billing breakdowns are restricted to Platform Operators.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* 6-Month MRR Trend SVG Chart */}
          <div className="lg:col-span-7 rounded-lg border border-adminBorder bg-adminInput/70 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-adminMuted">
                6-Month MRR Trend
              </span>
              {hoveredIdx !== null && mrrSeries[hoveredIdx] ? (
                <span className="text-xs font-mono font-bold text-adminAccentStrong">
                  {mrrSeries[hoveredIdx].name}: {formatINR(mrrSeries[hoveredIdx].mrr)}
                </span>
              ) : (
                <span className="text-xs text-adminMuted">
                  Current MRR: <strong className="text-adminText">{formatINR(revenue?.executive_kpis?.mrr)}</strong>
                </span>
              )}
            </div>

            {mrrSeries.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-xs text-adminMuted">
                No billing history recorded yet.
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-2 items-end h-36 pt-3">
                {mrrSeries.map((pt, idx) => {
                  const pct = Math.max(8, Math.round((Number(pt.mrr || 0) / maxMrr) * 100));
                  return (
                    <div
                      key={`${pt.name}-${idx}`}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="flex flex-col items-center gap-1.5 h-full justify-end group cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full max-w-[34px] rounded-t-md bg-adminAccent/75 group-hover:bg-adminAccentStrong transition-all border-t border-adminAccentStrong"
                          title={`${pt.name}: ${formatINR(pt.mrr)}`}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-adminMuted">{pt.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subscription Distribution & Tier Breakdown */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-adminBorder bg-adminInput/70 p-3">
                <span className="text-adminMuted block text-[11px]">Active Subscriptions</span>
                <strong className="text-lg font-extrabold text-adminSuccess">
                  {subOverview.active ?? stats?.active_tenants ?? 0}
                </strong>
              </div>
              <div className="rounded-lg border border-adminBorder bg-adminInput/70 p-3">
                <span className="text-adminMuted block text-[11px]">Active Trials</span>
                <strong className="text-lg font-extrabold text-adminAccentStrong">
                  {subOverview.trials ?? stats?.trial_tenants ?? 0}
                </strong>
              </div>
              <div className="rounded-lg border border-adminBorder bg-adminInput/70 p-3">
                <span className="text-adminMuted block text-[11px]">Expiring (7d)</span>
                <strong className="text-lg font-extrabold text-adminWarning">
                  {subOverview.expiring_soon ?? stats?.expiring_soon ?? 0}
                </strong>
              </div>
              <div className="rounded-lg border border-adminBorder bg-adminInput/70 p-3">
                <span className="text-adminMuted block text-[11px]">Cancelled / Churned</span>
                <strong className="text-lg font-extrabold text-adminDanger">
                  {subOverview.cancelled ?? 0}
                </strong>
              </div>
            </div>

            <div className="rounded-lg border border-adminBorder bg-adminInput/70 p-3.5 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-adminMuted">
                Active Plan Distribution
              </p>
              {tierBreakdown.length === 0 ? (
                <p className="text-xs text-adminMuted">No active tier subscriptions found.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {tierBreakdown.map((t) => (
                    <div key={t.tier} className="flex items-center justify-between">
                      <span className="font-semibold text-adminText">{t.tier}</span>
                      <span className="text-adminMuted font-mono">
                        {t.count} tenant(s) • {formatINR(t.price_monthly)}/mo
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
