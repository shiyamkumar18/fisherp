import React from 'react';
import { ChevronDown, Download, Filter, RefreshCw, X } from 'lucide-react';
import clsx from 'clsx';

const DEFAULT_TIERS = [
  { name: 'free' },
  { name: 'basic' },
  { name: 'premium' },
  { name: 'enterprise' },
];

export function RevenueFilters({
  planTier,
  setPlanTier,
  revenueRange,
  setRevenueRange,
  tiers = [],
  onClearFilters,
  onExport,
  onRefresh,
  refreshing = false,
  lastRefreshed = null,
  filteredCount = 0,
  totalCount = 0,
}) {
  const tierOptions = tiers.length ? tiers : DEFAULT_TIERS;
  const hasActiveFilters = Boolean(planTier || revenueRange);

  return (
    <div className="flex flex-col gap-4 border-b border-adminBorder pb-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-adminText tracking-tight">
              Finance Command Center
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-adminAccentSoft text-adminAccentStrong uppercase tracking-wider border border-adminAccent/35">
              Live Telemetry
            </span>
          </div>
          <p className="text-adminMuted text-xs sm:text-sm">
            Platform recurring revenue, billing collection health, churn risk indicators, and tenant ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-adminMuted font-mono bg-adminCard border border-adminBorder px-2.5 py-1.5 rounded-lg h-9 inline-flex items-center">
            Updated{" "}
            {lastRefreshed
              ? new Date(lastRefreshed).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "—"}
          </span>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="h-9 px-3 rounded-lg border border-adminBorder bg-adminCard hover:bg-adminElevated text-xs font-semibold text-adminText inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin text-adminAccentStrong" : "text-adminMuted"} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Export Controls Bar (filters scope the Tenant Revenue Ledger & CSV export) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-adminBorder bg-adminCard p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-adminMuted px-1">
            Ledger Filters
          </span>

          {/* Plan Tier Filter */}
          <div className="relative">
            <select
              aria-label="Filter by plan tier"
              value={planTier}
              onChange={(e) => setPlanTier(e.target.value)}
              className={clsx(
                "bg-adminInput text-adminText border rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-adminElevated transition-colors cursor-pointer appearance-none pr-8 h-9 capitalize focus:outline-none focus:border-adminAccentStrong",
                planTier ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
              )}
            >
              <option value="" className="bg-adminCard text-adminText">All Plan Tiers</option>
              {tierOptions.map((t) => (
                <option key={t.name} value={t.name} className="bg-adminCard text-adminText capitalize">
                  {t.name.charAt(0).toUpperCase() + t.name.slice(1)}
                </option>
              ))}
            </select>
            <Filter className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-adminMuted pointer-events-none" />
          </div>

          {/* MRR Range Filter */}
          <div className="relative">
            <select
              aria-label="Filter by MRR range"
              value={revenueRange}
              onChange={(e) => setRevenueRange(e.target.value)}
              className={clsx(
                "bg-adminInput text-adminText border rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-adminElevated transition-colors cursor-pointer appearance-none pr-8 h-9 focus:outline-none focus:border-adminAccentStrong",
                revenueRange ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
              )}
            >
              <option value="" className="bg-adminCard text-adminText">All MRR Ranges</option>
              <option value="under_50" className="bg-adminCard text-adminText">&lt; ₹50 / mo</option>
              <option value="50_150" className="bg-adminCard text-adminText">₹50 – ₹150 / mo</option>
              <option value="over_150" className="bg-adminCard text-adminText">&gt; ₹150 / mo</option>
            </select>
            <ChevronDown className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-adminMuted pointer-events-none" />
          </div>

          {hasActiveFilters && onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="h-9 px-2.5 rounded-lg border border-adminBorder bg-adminElevated hover:bg-adminHover text-xs font-semibold text-adminMuted hover:text-adminText inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <X size={12} />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          {totalCount > 0 && (
            <span className="text-[11px] font-mono text-adminMuted">
              {filteredCount} of {totalCount} ledger row(s)
            </span>
          )}
          <button
            type="button"
            onClick={() => onExport('csv')}
            className="h-9 px-3 bg-adminElevated border border-adminBorder text-adminText rounded-lg text-xs font-bold hover:bg-adminHover hover:border-adminAccent/40 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            title="Export filtered tenant revenue ledger as CSV"
          >
            <Download size={13} className="text-adminAccentStrong" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>
    </div>
  );
}
