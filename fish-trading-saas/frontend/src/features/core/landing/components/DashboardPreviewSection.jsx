import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, TrendingUp, PackageCheck, CreditCard } from "lucide-react";

const TABS = [
  { id: "overview", label: "Executive P&L", icon: TrendingUp },
  { id: "batches", label: "Active Lots & Stock", icon: PackageCheck },
  { id: "credit", label: "Buyer Receivables", icon: CreditCard },
];

const LOT_ROWS = [
  { lot: "B2026-0419", species: "Silver Pomfret (Grade A)", origin: "Veraval Pier", weight: "420 kg", landed: "₹512/kg", margin: "+14.8%", status: "In Stock" },
  { lot: "B2026-0418", species: "Kingfish / Vanjaram", origin: "Rameswaram", weight: "310 kg", landed: "₹645/kg", margin: "+11.2%", status: "Low Stock" },
  { lot: "B2026-0416", species: "Red Snapper Whole", origin: "Kochi Harbour", weight: "540 kg", landed: "₹368/kg", margin: "+16.4%", status: "In Stock" },
];

const CREDIT_ROWS = [
  { buyer: "Marina Bay Hotels & Kitchens", invoice: "INV-0842", due: "₹1,42,000", collected: "78%", aging: "2 days" },
  { buyer: "Deccan Seafood Distributors", invoice: "INV-0839", due: "₹84,500", collected: "55%", aging: "5 days" },
  { buyer: "Coastal Pearl Exports Pvt Ltd", invoice: "INV-0831", due: "₹2,15,000", collected: "90%", aging: "On Schedule" },
];

export default function DashboardPreviewSection() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <section id="preview" className="border-y border-border bg-bgSecondary py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
              Command Interface
            </span>
            <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl">
              Executive Visibility Across Every Lot &amp; Settlement
            </h2>
            <p className="mt-3 text-base text-textSecondary">
              Switch views below to preview how FisherP structures daily cash flow, cold-store stock, and buyer credit.
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5 shadow-sm">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? "bg-primary text-ctaText shadow-sm"
                      : "text-textSecondary hover:bg-hover hover:text-textPrimary"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Application Frame */}
        <div className="mt-10 overflow-hidden rounded-2xl border border-gold/30 bg-surface shadow-lg">
          {/* Window Chrome */}
          <div className="flex items-center justify-between border-b border-border bg-bgSecondary/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-gold/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-border" />
              <span className="h-2.5 w-2.5 rounded-full bg-border" />
              <span className="ml-3 text-xs font-semibold text-textSecondary">
                app.fisherp.com / dashboard
              </span>
            </div>
            <Link
              to="/register"
              className="inline-flex items-center gap-1 text-xs font-semibold text-gold hover:underline"
            >
              Launch Live Workspace
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="p-6 sm:p-8">
            {activeTab === "overview" ? (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Today's Revenue", val: "₹8,42,600", delta: "+12.4% vs 7d avg" },
                    { label: "True Net Margin", val: "₹1,18,450", delta: "14.1% after overheads" },
                    { label: "Cold-Store Stock", val: "1,890 kg", delta: "14 active morning lots" },
                    { label: "Receivables Due", val: "₹4,41,500", delta: "91.4% settled on time" },
                  ].map((kpi) => (
                    <div key={kpi.label} className="rounded-xl border border-border bg-bg p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                        {kpi.label}
                      </p>
                      <p className="font-display mt-2 text-2xl font-semibold text-textPrimary tabular-nums">
                        {kpi.val}
                      </p>
                      <p className="mt-1 text-xs font-medium text-gold">{kpi.delta}</p>
                    </div>
                  ))}
                </div>

                {/* Clean Comparative Revenue Bars */}
                <div className="rounded-xl border border-border bg-bg p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-textPrimary">
                        Weekly Procurement vs. Realized Sales
                      </p>
                      <p className="text-xs text-textSecondary">
                        Landed cost basis compared with net invoiced dispatch
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-semibold text-textSecondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-gold" /> Realized Sales
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-textPrimary/35" /> Landed Cost
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 grid grid-cols-7 items-end gap-3 h-40 pt-4">
                    {[
                      { day: "Mon", cost: 54, sale: 72 },
                      { day: "Tue", cost: 62, sale: 84 },
                      { day: "Wed", cost: 48, sale: 66 },
                      { day: "Thu", cost: 70, sale: 91 },
                      { day: "Fri", cost: 78, sale: 96 },
                      { day: "Sat", cost: 85, sale: 100 },
                      { day: "Sun", cost: 42, sale: 58 },
                    ].map((bar) => (
                      <div key={bar.day} className="flex h-full flex-col items-center justify-end gap-2">
                        <div className="flex w-full items-end justify-center gap-1.5 h-32">
                          <div
                            className="w-3 rounded-t bg-textPrimary/25 sm:w-4"
                            style={{ height: `${bar.cost}%` }}
                          />
                          <div
                            className="w-3 rounded-t bg-gold sm:w-4"
                            style={{ height: `${bar.sale}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-textSecondary">{bar.day}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "batches" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                      <th className="pb-3 pr-4">Batch ID</th>
                      <th className="pb-3 pr-4">Species &amp; Grade</th>
                      <th className="pb-3 pr-4">Origin</th>
                      <th className="pb-3 pr-4">Remaining</th>
                      <th className="pb-3 pr-4">Landed Cost</th>
                      <th className="pb-3 pr-4">Margin</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {LOT_ROWS.map((row) => (
                      <tr key={row.lot} className="text-textPrimary">
                        <td className="py-3.5 pr-4 font-semibold text-gold tabular-nums">{row.lot}</td>
                        <td className="py-3.5 pr-4 font-semibold">{row.species}</td>
                        <td className="py-3.5 pr-4 text-textSecondary">{row.origin}</td>
                        <td className="py-3.5 pr-4 tabular-nums">{row.weight}</td>
                        <td className="py-3.5 pr-4 tabular-nums">{row.landed}</td>
                        <td className="py-3.5 pr-4 font-semibold text-success tabular-nums">{row.margin}</td>
                        <td className="py-3.5">
                          <span className="rounded-full border border-gold/30 bg-goldSoft px-2.5 py-0.5 text-xs font-semibold text-gold">
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activeTab === "credit" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-textSecondary">
                      <th className="pb-3 pr-4">Buyer Account</th>
                      <th className="pb-3 pr-4">Invoice</th>
                      <th className="pb-3 pr-4">Outstanding</th>
                      <th className="pb-3 pr-4">Settlement Progress</th>
                      <th className="pb-3">Aging</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {CREDIT_ROWS.map((row) => (
                      <tr key={row.invoice} className="text-textPrimary">
                        <td className="py-3.5 pr-4 font-semibold">{row.buyer}</td>
                        <td className="py-3.5 pr-4 text-gold font-semibold tabular-nums">{row.invoice}</td>
                        <td className="py-3.5 pr-4 font-bold tabular-nums">{row.due}</td>
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-border">
                              <div className="h-full rounded-full bg-gold" style={{ width: row.collected }} />
                            </div>
                            <span className="text-xs font-semibold text-textSecondary tabular-nums">
                              {row.collected}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 text-xs font-semibold text-textSecondary">{row.aging}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
