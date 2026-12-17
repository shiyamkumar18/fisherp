import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Boxes, Receipt, TrendingUp, ShieldCheck } from "lucide-react";
import BrandMark from "@/components/shared/BrandMark";

const CORE_BENEFITS = [
  {
    icon: Receipt,
    title: "Manage purchases and sales.",
    detail: "Capture auction lots, landed expenses, and wholesale invoices in one flow.",
  },
  {
    icon: Boxes,
    title: "Track inventory and trading batches.",
    detail: "Monitor crate counts, catch weights, and cold-storage lots in real time.",
  },
  {
    icon: TrendingUp,
    title: "Monitor payments and profitability.",
    detail: "Reconcile buyer credit, partial receipts, and batch-level net margins.",
  },
];

export default function AuthSplitShell({
  mode = "login",
  showcaseEyebrow,
  showcaseTitle,
  showcaseDescription,
  imageSrc,
  imageAlt,
  snapshotLabel,
  snapshotMetrics = [],
  mobileEyebrow,
  footerNote,
  maxFormWidth = "max-w-[440px]",
  children,
}) {
  const isLogin = mode === "login";
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="min-h-screen flex flex-col bg-bg text-textPrimary">
      {/* Unified Top Bar */}
      <header className="sticky top-0 z-40 border-b border-border bg-headerBg/95 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold/75 to-transparent"
        />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <BrandMark to="/" subtitle="Seafood Trading Suite" />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              to={isLogin ? "/register" : "/login"}
              className="hidden sm:inline-flex items-center rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              {isLogin ? "Create workspace" : "Sign in"}
            </Link>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-textSecondary transition hover:text-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Home</span>
              <span className="sm:hidden">Home</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Split-Screen Composition */}
      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-12">
        {/* Left Brand & Product Presentation Panel (Desktop) */}
        <aside
          aria-label="FisherP platform overview"
          className="relative hidden flex-col justify-between overflow-hidden border-r border-[#D4B477]/20 bg-[#10243A] px-10 py-10 text-[#F8F6F0] lg:col-span-5 lg:flex xl:col-span-6 xl:px-14 xl:py-12 dark:bg-[#0D1B2A]"
        >
          {/* Subtle architectural hairline grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.045]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #D4B477 1px, transparent 1px), linear-gradient(to bottom, #D4B477 1px, transparent 1px)",
              backgroundSize: "56px 56px",
            }}
          />

          {/* Top Narrative */}
          <div className="relative space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D4B477]/35 bg-[#142438] px-3.5 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D4B477]" />
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4B477]">
                {showcaseEyebrow}
              </span>
            </div>

            <h2 className="font-display max-w-xl text-3xl font-semibold leading-[1.12] tracking-tight text-[#F8F6F0] xl:text-[2.5rem]">
              {showcaseTitle}
            </h2>

            <p className="max-w-lg text-sm leading-relaxed text-[#B3BFCC] xl:text-[15px]">
              {showcaseDescription}
            </p>
          </div>

          {/* Framed Photography & Operational Telemetry Strip */}
          <div className="relative my-7 rounded-xl border border-[#D4B477]/25 bg-[#0B1725]/90 p-3 shadow-lg">
            <div className="relative overflow-hidden rounded-lg">
              <img
                src={imageSrc}
                alt={imageAlt}
                className="aspect-[16/9] w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1725]/80 via-[#0B1725]/15 to-transparent"
              />
              {snapshotLabel ? (
                <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4B477]">
                    {snapshotLabel}
                  </span>
                  <span className="rounded-md border border-white/15 bg-[#101E2E]/85 px-2 py-0.5 text-[11px] font-medium text-[#F8F6F0]">
                    Live Multi-Tenant Suite
                  </span>
                </div>
              ) : null}
            </div>

            {snapshotMetrics.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/10 pt-3">
                {snapshotMetrics.map((metric) => (
                  <div key={metric.label} className="px-1">
                    <p className="text-[11px] font-medium text-[#B3BFCC]">{metric.label}</p>
                    <p className="mt-0.5 font-display text-lg font-semibold text-[#F8F6F0] tabular-nums">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Core Product Benefits */}
          <div className="relative space-y-3.5">
            <ul className="space-y-3">
              {CORE_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <li key={benefit.title} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4B477]/30 bg-[#142438] text-[#D4B477]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#F8F6F0]">{benefit.title}</p>
                      <p className="text-xs leading-relaxed text-[#B3BFCC]">{benefit.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Right Authentication Form Panel */}
        <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8 lg:col-span-7 lg:px-10 lg:py-10 xl:col-span-6 xl:px-14">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className={`w-full ${maxFormWidth} space-y-5`}
          >
            {mobileEyebrow ? (
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-2.5 lg:hidden">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
                  {mobileEyebrow}
                </span>
                <span className="text-xs font-medium text-textSecondary">Seafood Trading Suite</span>
              </div>
            ) : null}

            <div className="rounded-xl border border-border bg-surface p-6 shadow-md sm:p-8">
              {children}
            </div>

            {footerNote ? (
              <p className="flex items-center justify-center gap-2 text-center text-xs text-textSecondary">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-gold" />
                <span>{footerNote}</span>
              </p>
            ) : null}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
