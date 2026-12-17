import React from "react";
import clsx from "clsx";

export default function Input({ className = "", ...props }) {
  return (
    <input
      className={clsx(
        "flex h-11 w-full rounded-xl border border-border bg-input px-3.5 py-2 text-sm text-textPrimary placeholder:text-textSecondary/60",
        "focus-visible:outline-none focus-visible:border-gold focus-visible:ring-4 focus-visible:ring-goldSoft",
        "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20",
        "disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200",
        className
      )}
      {...props}
    />
  );
}
