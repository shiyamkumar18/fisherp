import { motion } from "framer-motion";
import {
  ShoppingBag,
  Scale,
  Warehouse,
  ReceiptText,
  TrendingUp,
  Users2,
  Check,
} from "lucide-react";
import coldChainImg from "@/assets/images/cold-chain-facility.jpg";

const SOLUTIONS = [
  {
    icon: ShoppingBag,
    title: "Auction & Lot Procurement",
    desc: "Capture multi-species morning purchases in seconds with fisherman origin, auction commission, ice, and harbour labour included.",
  },
  {
    icon: Scale,
    title: "Variable Weight & Crate Precision",
    desc: "Manage boxes, insulated crates, buckets, and exact kilogram weights across partial and full-lot wholesale dispatches.",
  },
  {
    icon: Warehouse,
    title: "Cold-Chain Inventory Control",
    desc: "Monitor live remaining packages, warehouse storage bins, temperature check timestamps, and perishable expiry alerts.",
  },
  {
    icon: ReceiptText,
    title: "Wholesale Invoicing & Credit",
    desc: "Generate clean customer invoices, enforce credit ceilings, and track split settlements across Cash, UPI, and Bank Transfer.",
  },
  {
    icon: TrendingUp,
    title: "True Margin Intelligence",
    desc: "Measure batch-level profitability against landed cost per kg—so ice, freight, and shrinkage never hide in your margins.",
  },
  {
    icon: Users2,
    title: "Role-Scoped Team Access",
    desc: "Dedicated access controls for Tenant Admins, Accountants, Floor Traders, and Store Managers inside isolated company vaults.",
  },
];

export default function FeaturesSection() {
  return (
    <section id="features" className="bg-bg py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Section Heading */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Solutions &amp; Capabilities
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl lg:text-[2.75rem]">
            Engineered for High-Velocity Seafood Trade
          </h2>
          <p className="mt-4 text-base leading-relaxed text-textSecondary">
            Every workflow is built around the real cadence of coastal auctions, cold rooms, and wholesale credit desks.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className="group rounded-2xl border border-border bg-surface p-7 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/25 bg-goldSoft text-gold transition-colors group-hover:border-gold/50">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-textPrimary">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{item.desc}</p>
              </motion.div>
            );
          })}
        </div>

        {/* Editorial Cold-Chain Highlight */}
        <div className="mt-16 grid items-center gap-10 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-10 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-border lg:col-span-6">
            <img
              src={coldChainImg}
              alt="Modern temperature-controlled seafood wholesale warehouse with insulated export boxes on stainless pallets"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
          <div className="lg:col-span-6">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold">
              Cold-Chain &amp; Traceability
            </span>
            <h3 className="font-display mt-3 text-2xl font-semibold text-textPrimary sm:text-3xl">
              From Pier Landing to Export Pallet Without Blind Spots
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-textSecondary sm:text-base">
              Keep every insulated lot tagged with quality grade, freshness inspection scores, storage bin
              coordinates, and expiry thresholds before perishable stock loses value.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                "Batch-level freshness & quality inspection scoring",
                "Storage temperature timestamps and bin/rack mapping",
                "Automated low-stock and expiry horizon alerts",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm font-medium text-textPrimary">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-goldSoft text-gold">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
