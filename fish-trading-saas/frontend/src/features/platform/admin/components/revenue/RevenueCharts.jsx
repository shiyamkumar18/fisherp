import React, { useState } from 'react';
import { BarChart2, CreditCard, Download, Globe, PieChart } from 'lucide-react';
import clsx from 'clsx';
import { formatINR as formatCur } from '@/utils/currency';

export function RevenueCharts({ charts = {} }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const mrrData = Array.isArray(charts.mrr_growth) ? charts.mrr_growth : [];
  const successData = Array.isArray(charts.payment_success) ? charts.payment_success : [];
  const planData = Array.isArray(charts.revenue_by_tier) ? charts.revenue_by_tier : [];
  const geoData = Array.isArray(charts.revenue_by_geography) ? charts.revenue_by_geography : [];

  const paymentSuccessCount = Number(successData.find((item) => item.name === 'Successful')?.value || 0);
  const paymentFailureCount = Number(successData.find((item) => item.name === 'Failed')?.value || 0);
  const paymentCount = paymentSuccessCount + paymentFailureCount;
  const paymentSuccessRate = paymentCount > 0 ? (paymentSuccessCount / paymentCount) * 100 : null;

  // Compute comparison only when prior recorded month has non-zero MRR
  const prevNonZero = mrrData.length >= 2 ? Number(mrrData[mrrData.length - 2]?.mrr || 0) : 0;
  const currMonthMrr = mrrData.length >= 1 ? Number(mrrData[mrrData.length - 1]?.mrr || 0) : 0;
  const mrrChange = prevNonZero > 0 ? ((currMonthMrr - prevNonZero) / prevNonZero) * 100 : null;
  const maxMrr = Math.max(...mrrData.map((item) => Number(item.mrr) || 0), 1);

  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const successDash = paymentSuccessRate != null ? (paymentSuccessRate / 100) * ringCircumference : 0;

  const totalPlanRevenue = planData.reduce((acc, curr) => acc + (Number(curr.revenue) || 0), 0);
  const totalGeoMrr = geoData.reduce((acc, g) => acc + (Number(g.active_mrr) || 0), 0);
  const totalGeoRev = geoData.reduce((acc, g) => acc + (Number(g.revenue) || 0), 0);

  const handleChartExport = (chartName, rows) => {
    if (!rows.length) return;
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const csvCell = (value) => {
      const raw = String(value ?? '');
      const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [
      headers.map(csvCell).join(','),
      ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${chartName}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* MRR Growth Trend */}
      <div className="lg:col-span-2 bg-adminCard border border-adminBorder rounded-xl p-5 flex flex-col justify-between">
        <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
          <div>
            <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
              <BarChart2 size={14} className="text-adminAccentStrong" /> MRR Growth Trend
            </h3>
            <span className="text-[11px] text-adminMuted">
              Actual 6-month active recurring revenue snapshots (no synthetic projections)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={clsx(
                'text-xs font-mono font-bold px-2 py-0.5 rounded border',
                mrrChange == null
                  ? 'text-adminMuted bg-adminElevated border-adminBorder'
                  : mrrChange >= 0
                  ? 'text-adminSuccess bg-adminSuccess/10 border-adminSuccess/25'
                  : 'text-adminDanger bg-adminDanger/10 border-adminDanger/25'
              )}
            >
              {mrrChange == null ? 'No prior baseline' : `${mrrChange >= 0 ? '+' : ''}${mrrChange.toFixed(1)}% MoM`}
            </span>
            <button
              type="button"
              disabled={!mrrData.length}
              onClick={() => handleChartExport('mrr-growth', mrrData)}
              className="p-1.5 text-adminMuted hover:text-adminText rounded-lg hover:bg-adminElevated border border-transparent hover:border-adminBorder cursor-pointer disabled:opacity-40"
              aria-label="Export MRR growth data as CSV"
            >
              <Download size={13} />
            </button>
          </div>
        </div>

        <div className="relative pt-10 pb-2 px-2">
          {/* Reference grid lines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-10 h-44 flex flex-col justify-between"
          >
            <div className="border-t border-dashed border-adminBorder/70 flex justify-end">
              <span className="text-[10px] font-mono text-adminMuted/70 -mt-2 bg-adminCard px-1">
                {formatCur(maxMrr)}
              </span>
            </div>
            <div className="border-t border-dashed border-adminBorder/50" />
            <div className="border-t border-adminBorder" />
          </div>

          <div className="flex items-end justify-between gap-2.5 sm:gap-4 relative z-10">
            {mrrData.length ? (
              mrrData.map((d, idx) => {
                const mrrVal = Number(d.mrr) || 0;
                const pct = mrrVal > 0 ? Math.max(12, Math.round((mrrVal / maxMrr) * 100)) : 4;
                const isHovered = hoveredIdx === idx;
                const isCurrent = idx === mrrData.length - 1;
                return (
                  <div
                    key={`${d.name}-${idx}`}
                    tabIndex={0}
                    role="img"
                    aria-label={`${d.name}: ${formatCur(mrrVal)}`}
                    className="flex-1 h-44 flex flex-col justify-end items-center relative group cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                  >
                    {isHovered && (
                      <div className="absolute bottom-full mb-2 bg-adminElevated border border-adminAccentStrong/40 px-2.5 py-1.5 rounded-lg shadow-lg text-center min-w-[96px] z-20">
                        <p className="text-[10px] font-bold text-adminMuted uppercase">
                          {d.name} {isCurrent ? '(Current)' : ''}
                        </p>
                        <p className="text-xs font-extrabold text-adminAccentStrong tabular-nums mt-0.5">
                          {formatCur(mrrVal)}
                        </p>
                      </div>
                    )}

                    <div
                      className={clsx(
                        'w-full max-w-[54px] rounded-t-md transition-all duration-200 border-t',
                        isHovered
                          ? 'bg-adminAccentStrong border-adminAccentStrong'
                          : isCurrent && mrrVal > 0
                          ? 'bg-adminAccentStrong/85 border-adminAccentStrong'
                          : mrrVal > 0
                          ? 'bg-adminAccent/50 hover:bg-adminAccent/70 border-adminAccentStrong/40'
                          : 'bg-adminElevated border-adminBorder'
                      )}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                );
              })
            ) : (
              <p className="m-auto text-xs text-adminMuted h-44 flex items-center">
                No MRR history available.
              </p>
            )}
          </div>

          {mrrData.length > 0 && (
            <div className="flex items-center justify-between gap-2.5 sm:gap-4 mt-2">
              {mrrData.map((d, idx) => (
                <div key={`lbl-${d.name}-${idx}`} className="flex-1 text-center">
                  <span className="text-[11px] font-mono text-adminMuted">{d.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Payment Success Rate (Proportional SVG Ring) */}
      <div className="bg-adminCard border border-adminBorder rounded-xl p-5 flex flex-col justify-between">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard size={14} className="text-adminAccentStrong" /> Payment Success Rate
            </h3>
            <span className="text-[11px] text-adminMuted">Recorded subscription collection ratio</span>
          </div>
          <button
            type="button"
            disabled={!successData.length}
            onClick={() => handleChartExport('payment-status', successData)}
            className="p-1.5 text-adminMuted hover:text-adminText rounded-lg hover:bg-adminElevated border border-transparent hover:border-adminBorder cursor-pointer disabled:opacity-40"
            aria-label="Export payment status data as CSV"
          >
            <Download size={13} />
          </button>
        </div>

        <div className="flex-1 flex items-center justify-center py-6">
          {paymentSuccessRate == null ? (
            <div className="text-center space-y-1 px-4 py-6 rounded-xl border border-dashed border-adminBorder w-full">
              <p className="text-xs font-semibold text-adminText">No payment attempts yet</p>
              <p className="text-[11px] text-adminMuted">
                Success rate appears once paid or failed subscription charges exist.
              </p>
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <svg width="136" height="136" viewBox="0 0 136 136" className="-rotate-90" aria-hidden="true">
                <circle
                  cx="68"
                  cy="68"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-adminDanger/35"
                />
                <circle
                  cx="68"
                  cy="68"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${successDash} ${ringCircumference}`}
                  className="text-adminSuccess transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold text-adminText tabular-nums">
                  {paymentSuccessRate.toFixed(1)}%
                </span>
                <span className="text-[10px] text-adminMuted uppercase tracking-wider font-bold">
                  Success
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-center gap-5 text-[11px] border-t border-adminBorder pt-3 font-mono">
          <span className="flex items-center gap-1.5 text-adminMuted">
            <span className="w-2.5 h-2.5 rounded-full bg-adminSuccess" />
            Successful ({paymentSuccessCount})
          </span>
          <span className="flex items-center gap-1.5 text-adminMuted">
            <span className="w-2.5 h-2.5 rounded-full bg-adminDanger" />
            Failed ({paymentFailureCount})
          </span>
        </div>
      </div>

      {/* Revenue by Plan */}
      <div className="bg-adminCard border border-adminBorder rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
              <PieChart size={14} className="text-adminAccentStrong" /> Revenue by Plan
            </h3>
            <span className="text-[11px] text-adminMuted">Collected totals by subscription tier</span>
          </div>
          <button
            type="button"
            disabled={!planData.length}
            onClick={() => handleChartExport('revenue-by-tier', planData)}
            className="p-1.5 text-adminMuted hover:text-adminText rounded-lg hover:bg-adminElevated border border-transparent hover:border-adminBorder cursor-pointer disabled:opacity-40"
            aria-label="Export revenue by tier data as CSV"
          >
            <Download size={13} />
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center gap-3.5">
          {planData.length ? (
            planData.map((p, i) => {
              const revenue = Number(p.revenue) || 0;
              const pct = totalPlanRevenue > 0 ? (revenue / totalPlanRevenue) * 100 : 0;
              const barColor =
                p.tier__name === 'enterprise'
                  ? 'bg-adminAccentStrong'
                  : p.tier__name === 'premium'
                  ? 'bg-adminInfo'
                  : p.tier__name === 'basic'
                  ? 'bg-adminSuccess'
                  : 'bg-adminMuted';
              return (
                <div key={`${p.tier__name}-${i}`} className="space-y-1.5">
                  <div className="flex justify-between items-baseline gap-2 text-xs">
                    <span className="font-bold text-adminText capitalize">
                      {p.tier__name || 'Unassigned'}
                      {p.count != null ? (
                        <span className="text-[10px] font-normal text-adminMuted ml-1.5">
                          ({p.count} sub{p.count === 1 ? '' : 's'})
                        </span>
                      ) : null}
                    </span>
                    <span className="font-mono text-adminMuted tabular-nums">
                      {pct.toFixed(1)}% · {formatCur(revenue)}
                    </span>
                  </div>
                  <div className="w-full bg-adminInput h-2 rounded-full overflow-hidden border border-adminBorder">
                    <div
                      className={clsx('h-full rounded-full transition-all duration-300', barColor)}
                      style={{ width: `${revenue > 0 ? Math.max(3, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-center text-xs text-adminMuted py-4">No subscription revenue by tier available.</p>
          )}
        </div>
      </div>

      {/* Geographic Allocation */}
      <div className="lg:col-span-2 bg-adminCard border border-adminBorder rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
              <Globe size={14} className="text-adminAccentStrong" /> Geographic Allocation
            </h3>
            <span className="text-[11px] text-adminMuted">
              Active MRR run-rate vs collected payments across tenant territories
            </span>
          </div>
          {geoData.length > 0 && (
            <button
              type="button"
              onClick={() => handleChartExport('revenue-by-geography', geoData)}
              className="p-1.5 text-adminMuted hover:text-adminText rounded-lg hover:bg-adminElevated border border-transparent hover:border-adminBorder cursor-pointer"
              aria-label="Export geographic revenue data as CSV"
            >
              <Download size={13} />
            </button>
          )}
        </div>

        {geoData.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 content-start">
            {geoData.map((geo) => {
              const mrr = Number(geo.active_mrr || 0);
              const collected = Number(geo.revenue || 0);
              const share =
                totalGeoMrr > 0
                  ? (mrr / totalGeoMrr) * 100
                  : totalGeoRev > 0
                  ? (collected / totalGeoRev) * 100
                  : 0;
              return (
                <div
                  key={geo.region}
                  className="rounded-xl border border-adminBorder bg-adminInput p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-adminText truncate">{geo.region}</span>
                    <span className="text-[11px] font-mono font-bold text-adminAccentStrong shrink-0 tabular-nums">
                      {formatCur(mrr)}/mo MRR
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-adminCard border border-adminBorder overflow-hidden">
                    <div
                      className="h-full rounded-full bg-adminAccentStrong"
                      style={{ width: `${share > 0 ? Math.max(4, share) : 0}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-adminMuted font-mono">
                    <span>
                      {geo.tenants} tenant{geo.tenants === 1 ? '' : 's'}
                    </span>
                    <span>Collected: {formatCur(collected)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-center border border-dashed border-adminBorder rounded-xl p-6 text-center text-xs text-adminMuted">
            No regional subscription records found yet.
          </div>
        )}
      </div>
    </div>
  );
}
