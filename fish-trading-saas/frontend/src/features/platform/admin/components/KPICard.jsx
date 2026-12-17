import React from "react";
import clsx from "clsx";
import { safeObjectAccess } from "@/utils/security/safeAccess";

export function KPICard({ title, value, label, sub, subIcon: SubIcon, icon: Icon, color, alert }) {
  const colorMap = {
    emerald: "text-adminSuccess bg-adminSuccess/15 border-adminSuccess/30",
    indigo: "text-adminAccentStrong bg-adminAccentSoft border-adminAccent/35",
    amber: "text-adminWarning bg-adminWarning/15 border-adminWarning/30",
    purple: "text-adminAccentStrong bg-adminAccentSoft border-adminAccent/35",
    blue: "text-adminInfo bg-adminInfo/15 border-adminInfo/30",
    rose: "text-adminDanger bg-adminDanger/15 border-adminDanger/30",
    gold: "text-adminAccentStrong bg-adminAccentSoft border-adminAccent/35",
  };

  const textColorMap = {
    emerald: "text-adminSuccess",
    indigo: "text-adminAccentStrong",
    amber: "text-adminWarning",
    purple: "text-adminAccentStrong",
    blue: "text-adminInfo",
    rose: "text-adminDanger",
    gold: "text-adminAccentStrong",
  };

  const safeColorClass = safeObjectAccess(colorMap, color, "text-adminMuted bg-adminElevated border-adminBorder");
  const textColor = safeObjectAccess(textColorMap, color, "text-adminText");

  return (
    <div
      className={clsx(
        "rounded-xl border border-adminBorder bg-adminCard p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden shadow-sm transition-colors hover:border-adminAccent/40 min-w-0",
        alert && "border-adminDanger/50"
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-[11px] font-bold text-adminMuted uppercase tracking-wider truncate">{title}</h3>
        {Icon && (
          <div className={clsx("p-1.5 rounded-lg flex items-center justify-center border shrink-0", safeColorClass)}>
            <Icon size={14} />
          </div>
        )}
      </div>
      <div className="mt-auto min-w-0">
        {label && <div className="text-[10px] text-adminMuted uppercase font-semibold mb-0.5 truncate">{label}</div>}
        <p className={clsx("text-2xl font-extrabold tracking-tight tabular-nums truncate", textColor)}>
          {value ?? "—"}
        </p>
        {sub && (
          <div className="flex items-center gap-1.5 text-[11px] text-adminMuted pt-2.5 border-t border-adminBorder mt-2.5 truncate">
            {SubIcon && <SubIcon size={12} className="text-adminMuted shrink-0" />}
            <span className="truncate">{sub}</span>
          </div>
        )}
      </div>
    </div>
  );
}
