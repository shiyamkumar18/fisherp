import React from "react";
import clsx from "clsx";

/**
 * Shared FisherP Superadmin UI primitives bound to semantic `--admin-*` CSS variables
 * so all Superadmin screens stay consistent across both Dark and Light themes.
 */

export function AdminPageHeader({ title, subtitle, badge, badgeTone = "accent", actions, className }) {
  const badgeTones = {
    accent: "bg-adminAccentSoft text-adminAccentStrong border-adminAccent/35",
    success: "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30",
    warning: "bg-adminWarning/15 text-adminWarning border-adminWarning/30",
    danger: "bg-adminDanger/15 text-adminDanger border-adminDanger/30",
    info: "bg-adminInfo/15 text-adminInfo border-adminInfo/30",
  };

  return (
    <div
      className={clsx(
        "flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-adminBorder pb-5",
        className
      )}
    >
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-adminText tracking-tight">
            {title}
          </h1>
          {badge && (
            <span
              className={clsx(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border",
                badgeTones[badgeTone] || badgeTones.accent
              )}
            >
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="text-sm text-adminMuted leading-relaxed">{subtitle}</p>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function AdminCard({ title, subtitle, action, children, className, noPadding = false }) {
  return (
    <section
      className={clsx(
        "rounded-xl border border-adminBorder bg-adminCard shadow-sm min-w-0",
        !noPadding && "p-5",
        className
      )}
    >
      {(title || subtitle || action) && (
        <div
          className={clsx(
            "flex flex-wrap items-start justify-between gap-3 border-b border-adminBorder pb-3.5 mb-4",
            noPadding && "px-5 pt-5"
          )}
        >
          <div className="min-w-0">
            {title && <h2 className="text-sm font-bold text-adminText">{title}</h2>}
            {subtitle && <p className="text-xs text-adminMuted mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function AdminButton({
  variant = "secondary",
  size = "md",
  className,
  children,
  type = "button",
  ...props
}) {
  const variants = {
    primary:
      "bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText font-bold shadow-sm border border-transparent",
    secondary:
      "bg-adminElevated hover:bg-adminHover text-adminText font-semibold border border-adminBorder",
    danger:
      "bg-adminDanger/15 hover:bg-adminDanger/25 text-adminDanger font-semibold border border-adminDanger/35",
    ghost:
      "bg-transparent hover:bg-adminHover text-adminMuted hover:text-adminText font-semibold border border-transparent",
  };
  const sizes = {
    sm: "h-8 px-2.5 text-xs rounded-lg gap-1.5",
    md: "h-9 px-3.5 text-xs rounded-lg gap-2",
    lg: "h-10 px-4 text-sm rounded-lg gap-2",
  };

  return (
    <button
      type={type}
      className={clsx(
        "inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-adminAccentStrong disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap",
        variants[variant] || variants.secondary,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function AdminInput({ className, ...props }) {
  return (
    <input
      className={clsx(
        "h-9 w-full rounded-lg border border-adminBorder bg-adminInput px-3 text-xs text-adminText placeholder:text-adminMuted focus:outline-none focus:border-adminAccentStrong focus:ring-1 focus:ring-adminAccentStrong/40 transition-colors",
        className
      )}
      {...props}
    />
  );
}

export function AdminSelect({ className, children, ...props }) {
  return (
    <select
      className={clsx(
        "h-9 rounded-lg border border-adminBorder bg-adminInput px-3 text-xs font-medium text-adminText focus:outline-none focus:border-adminAccentStrong focus:ring-1 focus:ring-adminAccentStrong/40 transition-colors",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function AdminStatusPill({ status, label }) {
  const s = String(status || "unknown").toLowerCase();
  const tone =
    ["operational", "healthy", "active", "resolved", "closed", "low", "delivered"].includes(s)
      ? "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30"
      : ["degraded", "warning", "trial", "in_progress", "assigned", "medium", "grace_period", "pending"].includes(s)
      ? "bg-adminWarning/15 text-adminWarning border-adminWarning/30"
      : ["unavailable", "critical", "payment_failed", "suspended", "escalated_l3", "breached", "high", "expired"].includes(s)
      ? "bg-adminDanger/15 text-adminDanger border-adminDanger/30"
      : ["info"].includes(s)
      ? "bg-adminInfo/15 text-adminInfo border-adminInfo/30"
      : "bg-adminElevated text-adminMuted border-adminBorder";

  return (
    <span
      className={clsx(
        "inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap",
        tone
      )}
    >
      {label || String(status || "Unknown").replace(/_/g, " ")}
    </span>
  );
}

export function AdminPageSkeleton({ label = "Loading Superadmin workspace" }) {
  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-pulse" aria-busy="true" aria-label={label}>
      <div className="h-16 rounded-xl bg-adminCard border border-adminBorder" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-adminCard border border-adminBorder" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 h-64 rounded-xl bg-adminCard border border-adminBorder" />
        <div className="xl:col-span-5 h-64 rounded-xl bg-adminCard border border-adminBorder" />
      </div>
    </div>
  );
}
