import { motion } from "framer-motion";
import { Compass, Layers, ShieldAlert, FileSpreadsheet } from "lucide-react";
import harborFleetImg from "@/assets/images/harbor-fleet-catch.jpg";

const BENEFITS = [
  {
    icon: Compass,
    title: "True Landed Cost Protection",
    desc: "Wholesale seafood margins live in the single digits. FisherP automatically accounts for ice, crate handling, agent commission, and haulage before calculating sale profitability.",
  },
  {
    icon: Layers,
    title: "Zero Blind Spots Between Pier & Desk",
    desc: "When your store team receives 40 crates at 5:30 AM, sales and finance immediately see graded weight, previous purchase benchmarks, and remaining lot availability.",
  },
  {
    icon: ShieldAlert,
    title: "Disciplined Buyer Credit Control",
    desc: "Identify slow-paying wholesale accounts early with outstanding credit balances, overdue alerts, and partial settlement logs across every invoice.",
  },
  {
    icon: FileSpreadsheet,
    title: "Role Isolation & Audit Accountability",
    desc: "Floor traders manage dispatch without seeing sensitive supplier margins or company profit sheets, while every edit is captured in an immutable audit trail.",
  },
];

export default function WholesalerBenefitsSection() {
  return (
    <section id="benefits" className="bg-bg py-20 sm:py-24 lg:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16">
        {/* Editorial Photography Column */}
        <motion.div
          className="lg:col-span-5"
          initial={{ opacity: 0, x: -16 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
        >
          <div className="overflow-hidden rounded-2xl border border-gold/30 bg-surface p-2 shadow-md">
            <img
              src={harborFleetImg}
              alt="Commercial fishing trawlers unloading iced seafood crates onto a stone pier at sunrise"
              loading="lazy"
              decoding="async"
              className="aspect-[4/5] w-full rounded-xl object-cover"
            />
          </div>
          <p className="mt-3 text-xs font-medium text-textSecondary">
            Built for coastal wholesalers, auction agents, and multi-port seafood distributors.
          </p>
        </motion.div>

        {/* Benefits Copy Column */}
        <div className="lg:col-span-7">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Why Fish Wholesalers Switch
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl">
            Built for the Real Economics of Perishable Trade
          </h2>
          <p className="mt-4 text-base leading-relaxed text-textSecondary">
            Generic accounting tools treat fish like static warehouse hardware. FisherP understands auction timing,
            landed ice costs, variable crate weights, and rapid credit settlement.
          </p>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {BENEFITS.map((benefit, idx) => {
              const Icon = benefit.icon;
              return (
                <motion.div
                  key={benefit.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className="rounded-2xl border border-border bg-surface p-6 shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/25 bg-goldSoft text-gold">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-textPrimary">{benefit.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-textSecondary">{benefit.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
