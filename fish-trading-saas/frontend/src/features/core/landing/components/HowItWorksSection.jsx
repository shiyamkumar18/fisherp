import { motion } from "framer-motion";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Register Your Trading House",
    desc: "Provision an isolated multi-tenant workspace with your company details, GST registration, and administrator credentials.",
  },
  {
    step: "02",
    title: "Configure Team & Catalogue",
    desc: "Invite floor traders, storekeepers, and accountants while setting up your fish species, crate weights, suppliers, and buyers.",
  },
  {
    step: "03",
    title: "Log Morning Procurement",
    desc: "Record direct or auction batches with actual crate weights, buying rate, ice, harbour labour, and transport costs.",
  },
  {
    step: "04",
    title: "Dispatch, Collect & Reconcile",
    desc: "Issue wholesale invoices, collect split cash/UPI/bank settlements, and monitor daily net margins in real time.",
  },
];

export default function HowItWorksSection() {
  return (
    <section id="workflow" className="border-y border-border bg-bgSecondary py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Operational Workflow
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl lg:text-[2.75rem]">
            From Harbor Landing to Clean Books in Four Steps
          </h2>
          <p className="mt-4 text-base leading-relaxed text-textSecondary">
            Designed to replace fragmented paper chits and spreadsheet reconciliation with one coherent daily cadence.
          </p>
        </div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item, idx) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
              className="relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-7 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-semibold text-gold">{item.step}</span>
                  <span className="h-px w-12 bg-border" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-textPrimary">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{item.desc}</p>
              </div>
              <div className="mt-6 h-0.5 w-10 rounded-full bg-gold/50" />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
