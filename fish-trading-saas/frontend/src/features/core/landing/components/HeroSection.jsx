import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, Anchor, Clock, CheckCircle2 } from "lucide-react";
import heroSeafoodImg from "@/assets/images/hero-seafood-auction.jpg";

const HIGHLIGHTS = [
  { icon: Anchor, value: "500+", label: "Seafood Wholesalers" },
  { icon: Clock, value: "24/7", label: "Harbor & Cloud Sync" },
  { icon: ShieldCheck, value: "99.9%", label: "Ledger Reliability" },
];

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-border bg-heroBg py-16 sm:py-20 lg:py-28">
      {/* Subtle architectural hairline grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.035] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14">
        {/* Left Editorial Column */}
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/35 bg-goldSoft px-3.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" />
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold">
              Seafood Trading Intelligence
            </span>
          </div>

          <h1 className="font-display mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-textPrimary sm:text-5xl lg:text-[3.65rem]">
            Command Every Morning Auction, Crate &amp; Margin.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-textSecondary sm:text-lg">
            FisherP unifies coastal procurement, cold-chain inventory, wholesale invoicing, and buyer credit
            ledgers in one disciplined platform engineered for modern fish trading houses.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-ctaText shadow-md transition hover:-translate-y-0.5 hover:bg-primaryHover"
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-6 py-3.5 text-sm font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover"
            >
              Sign In to Workspace
            </Link>
            <a
              href="#preview"
              className="px-2 py-2 text-sm font-semibold text-textSecondary underline-offset-4 transition hover:text-gold hover:underline"
            >
              Preview Dashboard
            </a>
          </div>

          {/* Metrics Row */}
          <div className="mt-12 grid grid-cols-3 gap-4 border-t border-border pt-7 sm:gap-6">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center gap-2 text-gold">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="font-display text-2xl font-semibold text-textPrimary sm:text-3xl tabular-nums">
                      {item.value}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-textSecondary">{item.label}</p>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Right Editorial Seafood Photography */}
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.1, ease: "easeOut" }}
        >
          <div className="relative">
            <div className="overflow-hidden rounded-2xl border border-gold/30 bg-surface p-2 shadow-lg">
              <div className="relative overflow-hidden rounded-xl">
                <img
                  src={heroSeafoodImg}
                  alt="Fresh wild-caught silver pomfret, kingfish, and red snapper graded on crushed ice in stainless wholesale trays at a coastal harbor"
                  className="aspect-[16/11] w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1725]/55 via-transparent to-transparent"
                />
              </div>
            </div>

            {/* Restrained Floating Batch Card */}
            <div className="mt-4 rounded-2xl border border-border bg-surface/95 p-4 shadow-lg backdrop-blur-md sm:absolute sm:-bottom-6 sm:left-6 sm:right-6 sm:mt-0">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gold">
                      Lot #B2026-0419 · Veraval Pier
                    </p>
                    <p className="text-sm font-semibold text-textPrimary">
                      Silver Pomfret &amp; Red Snapper · 680 kg Graded
                    </p>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-textSecondary">
                    Landed Cost Basis
                  </p>
                  <p className="text-sm font-bold text-textPrimary tabular-nums">
                    ₹418.50 / kg <span className="text-gold">· Verified</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
