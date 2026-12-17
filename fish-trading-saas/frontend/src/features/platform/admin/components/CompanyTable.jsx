import React from "react";
import { useCompanies } from "../hooks/useAdmin";
import { ChevronRight, Activity } from "lucide-react";
import clsx from "clsx";
import { AdminButton, AdminStatusPill } from "./AdminUi";

export default function CompanyTable({ onSelectTenant }) {
  const { data, isLoading, isError } = useCompanies();
  const companies = Array.isArray(data) ? data : data?.tenants || data?.companies || data?.data || [];

  if (isLoading) {
    return (
      <div className="p-8 space-y-3 animate-pulse">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-adminElevated" />
        ))}
      </div>
    );
  }
  if (isError) {
    return <div className="p-8 text-center text-sm font-medium text-adminDanger">Failed to load tenant data.</div>;
  }
  if (companies.length === 0) {
    return <div className="p-8 text-center text-sm text-adminMuted">No tenant workspaces found.</div>;
  }

  return (
    <table className="w-full text-sm text-left">
      <thead className="text-[11px] font-bold text-adminMuted uppercase tracking-wider bg-adminElevated border-b border-adminBorder">
        <tr>
          <th className="px-5 py-3.5">Tenant</th>
          <th className="px-5 py-3.5">Plan & Sub ID</th>
          <th className="px-5 py-3.5">Status</th>
          <th className="px-5 py-3.5 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-adminBorder bg-adminCard">
        {companies.map((c) => (
          <tr
            key={c.id}
            onClick={() => onSelectTenant(c.id)}
            className="hover:bg-adminElevated/60 transition-colors cursor-pointer group"
          >
            <td className="px-5 py-3.5 whitespace-nowrap">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-adminAccentSoft border border-adminAccent/35 flex items-center justify-center shrink-0">
                  <span className="text-adminAccentStrong font-bold text-xs">
                    {c.name ? c.name.charAt(0).toUpperCase() : "?"}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-adminText group-hover:text-adminAccentStrong transition-colors">
                    {c.name}
                  </div>
                  <div className="text-[11px] text-adminMuted font-mono">
                    {c.slug ? `@${c.slug}` : `ID: ${c.id}`}
                  </div>
                </div>
              </div>
            </td>
            <td className="px-5 py-3.5 whitespace-nowrap">
              <div className="flex flex-col gap-1">
                <span className="inline-flex w-fit items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-adminElevated text-adminText border border-adminBorder capitalize">
                  {c.tier || "Free Tier"}
                </span>
                {c.subscription_id && (
                  <span className="text-[10px] text-adminMuted font-mono">SUB-{c.subscription_id}</span>
                )}
              </div>
            </td>
            <td className="px-5 py-3.5 whitespace-nowrap">
              <span
                className={clsx(
                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border",
                  c.is_active
                    ? "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30"
                    : "bg-adminElevated text-adminMuted border-adminBorder"
                )}
              >
                <Activity size={11} className={clsx(c.is_active && "animate-pulse")} />
                {c.is_active ? "Operational" : "Inactive"}
              </span>
            </td>
            <td className="px-5 py-3.5 whitespace-nowrap text-right">
              <AdminButton
                variant="primary"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTenant(c.id);
                }}
              >
                Manage <ChevronRight size={13} />
              </AdminButton>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
