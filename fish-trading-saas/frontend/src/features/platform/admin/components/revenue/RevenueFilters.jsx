import React from 'react';
import { Filter, ChevronDown } from 'lucide-react';

export function RevenueFilters({
  planTier, setPlanTier,
  revenueRange, setRevenueRange,
  onExport
}) {
  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 py-4 border-b border-white/5 bg-[#0a0a0c]/90 sticky top-0 z-20 backdrop-blur-md">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          Finance Command Center
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-400 uppercase tracking-wider border border-indigo-500/20">
            Live API Data
          </span>
        </h1>
        <p className="text-slate-400 text-xs mt-1">Platform financial telemetry, ledger audits, and subscription health monitoring.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Plan Tier Filter */}
        <div className="relative">
          <select
            value={planTier}
            onChange={(e) => setPlanTier(e.target.value)}
            className="bg-white/5 text-slate-300 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-white/10 transition-all cursor-pointer appearance-none pr-8 h-9"
          >
            <option value="" className="bg-[#0b0c0e]">All Plan Tiers</option>
            <option value="free" className="bg-[#0b0c0e]">Free</option>
            <option value="starter" className="bg-[#0b0c0e]">Starter</option>
            <option value="growth" className="bg-[#0b0c0e]">Growth</option>
            <option value="pro" className="bg-[#0b0c0e]">Pro</option>
            <option value="enterprise" className="bg-[#0b0c0e]">Enterprise</option>
          </select>
          <Filter className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>

        {/* Revenue Range Filter */}
        <div className="relative">
          <select
            value={revenueRange}
            onChange={(e) => setRevenueRange(e.target.value)}
            className="bg-white/5 text-slate-300 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-white/10 transition-all cursor-pointer appearance-none pr-8 h-9"
          >
            <option value="" className="bg-[#0b0c0e]">All Revenue Ranges</option>
            <option value="under_25" className="bg-[#0b0c0e]">&lt; ₹25,000</option>
            <option value="25_50" className="bg-[#0b0c0e]">₹25,000 - ₹50,000</option>
            <option value="over_50" className="bg-[#0b0c0e]">&gt; ₹50,000</option>
          </select>
          <ChevronDown className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>

        {/* Export Dropdown options */}
        <div className="flex items-center gap-1 border-l border-white/10 pl-2">
          <button
            type="button"
            onClick={() => onExport('csv')}
            className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-300 hover:text-white rounded-lg text-xs font-bold hover:bg-white/10 transition-colors h-9"
            title="Export filtered tenant revenue as CSV"
          >
            CSV
          </button>
        </div>
      </div>
    </div>
  );
}
