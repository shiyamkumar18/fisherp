import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ArrowRight } from "lucide-react";

const PLANS = [
  {
    name: "Starter",
    badge: "Pilot Desk",
    monthly: "₹0",
    annual: "₹0",
    period: "/ month",
    desc: "Ideal for single-owner coastal brokers evaluating digital batch logs.",
    items: [
      "1 Administrator workspace",
      "Up to 50 transactions per month",
      "Supplier & buyer directory",
      "Daily purchase & sales summary",
    ],
    cta: "Get Started Free",
    featured: false,
  },
  {
    name: "Professional",
    badge: "Recommended",
    monthly: "₹999",
    annual: "₹799",
    period: "/ month",
    desc: "Built for active fish wholesalers running morning procurement and buyer credit.",
    items: [
      "Up to 5 role-scoped team members",
      "Unlimited purchase batches & invoices",
      "Landed cost & margin analytics",
      "Cold-chain inventory & expiry alerts",
      "Priority WhatsApp & phone onboarding",
    ],
    cta: "Start 14-Day Free Trial",
    featured: true,
  },
  {
    name: "Enterprise",
    badge: "Multi-Port",
    monthly: "Custom",
    annual: "Custom",
    period: "",
    desc: "For high-volume seafood exporters, processing plants, and multi-branch fleets.",
    items: [
      "Unlimited team seats & branches",
      "Dedicated PostgreSQL tenant isolation",
      "Custom ERP, GST & weighbridge integrations",
      "Dedicated account engineering support",
    ],
    cta: "Create Enterprise Account",
    featured: false,
  },
];

export default function PricingSection() {
  const [annual, setAnnual] = useState(false);

  return (
    <section id="pricing" className="bg-bg py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Transparent Licensing
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl lg:text-[2.75rem]">
            Tailored to Your Daily Trading Volume
          </h2>
          <p className="mt-4 text-base text-textSecondary">
            Begin with a complimentary workspace. Scale as your fleet, cold rooms, and buyer desk expand.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="mt-7 inline-flex items-center gap-1 rounded-xl border border-border bg-bgSecondary/70 p-1">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                !annual ? "bg-surface text-textPrimary shadow-sm" : "text-textSecondary hover:text-textPrimary"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                annual ? "bg-surface text-textPrimary shadow-sm" : "text-textSecondary hover:text-textPrimary"
              }`}
            >
              Annual <span className="ml-1 text-gold">Save 20%</span>
            </button>
          </div>
        </div>

        <div className="mt-14 grid gap-7 lg:grid-cols-3">
          {PLANS.map((plan) => {
            const displayPrice = annual ? plan.annual : plan.monthly;
            return (
              <div
                key={plan.name}
                className={`relative flex flex-col justify-between rounded-2xl border bg-surface p-8 transition-all duration-300 ${
                  plan.featured
                    ? "border-gold shadow-lg ring-1 ring-gold/30"
                    : "border-border shadow-sm hover:border-gold/40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold uppercase tracking-wider text-textPrimary">
                      {plan.name}
                    </p>
                    <span
                      className={`rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        plan.featured
                          ? "bg-goldSoft text-gold border border-gold/30"
                          : "bg-bgSecondary text-textSecondary"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-semibold text-textPrimary sm:text-5xl tabular-nums">
                      {displayPrice}
                    </span>
                    {plan.period ? (
                      <span className="text-sm font-medium text-textSecondary">{plan.period}</span>
                    ) : null}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-textSecondary">{plan.desc}</p>

                  <ul className="mt-7 space-y-3 border-t border-border pt-6">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-textPrimary">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-goldSoft text-gold">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/register"
                  className={`mt-8 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                    plan.featured
                      ? "bg-primary text-ctaText shadow-sm hover:bg-primaryHover"
                      : "border border-border bg-bgSecondary/60 text-textPrimary hover:border-gold/60 hover:bg-hover"
                  }`}
                >
                  {plan.cta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
