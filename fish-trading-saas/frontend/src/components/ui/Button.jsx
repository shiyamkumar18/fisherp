import React from "react";
import Loader from "./Loader";
import clsx from "clsx";

const variants = {
  primary:
    "bg-primary text-ctaText hover:bg-primaryHover border border-transparent shadow-sm",
  secondary:
    "bg-bgSecondary text-textPrimary hover:bg-hover border border-border shadow-sm",
  outline:
    "bg-transparent text-textPrimary border border-border hover:border-gold/60 hover:bg-hover shadow-sm",
  ghost:
    "bg-transparent text-textPrimary hover:bg-hover border border-transparent",
  gold:
    "bg-gold text-[#10243A] hover:opacity-90 border border-transparent shadow-sm",
  danger:
    "bg-danger text-white hover:bg-danger/90 border border-transparent shadow-sm",
  success:
    "bg-success text-white hover:bg-success/90 border border-transparent shadow-sm",
};

const sizes = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-10 px-4.5 py-2 text-sm",
  lg: "h-12 px-7 text-sm",
  icon: "h-10 w-10",
  iconSm: "h-8 w-8 p-0 shrink-0",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  className = "",
  disabled,
  ...props
}) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 hover:-translate-y-[1px] active:translate-y-0 cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/25",
        "disabled:pointer-events-none disabled:opacity-50 disabled:translate-y-0",
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        fullWidth && "w-full",
        className
      )}
      disabled={loading || disabled}
      aria-busy={loading}
      {...props}
    >
      {loading && <Loader inline className="w-4 h-4 shrink-0" />}
      {children}
    </button>
  );
}
