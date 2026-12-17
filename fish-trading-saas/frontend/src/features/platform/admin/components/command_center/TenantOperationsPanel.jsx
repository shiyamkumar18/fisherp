import React, { useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Play, RefreshCw, Search, Users } from "lucide-react";
import clsx from "clsx";

export default function TenantOperationsPanel({
  tenants = [],
  canMutate = false,
  onNavigate,
  onImpersonateTenant,
  onExtendTenant,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tenants.filter((t) => {
      const subStatus = String(t.subscription_status || "").toLowerCase();
      const expiring = t.days_remaining !== null && t.days_remaining !== undefined && t.days_remaining <= 7 && t.days_remaining >= 0;
      const billingIssue = (t.failed_payment_count || 0) > 0 || subStatus === "payment_failed";

      if (statusFilter === "active" && !t.is_subscription_active) return false;
      if (statusFilter === "suspended" && subStatus !== "suspended" && t.is_active !== false) return false;
      if (statusFilter === "expired" && subStatus !== "expired" && !(t.days_remaining !== null && t.days_remaining < 0)) return false;
      if (statusFilter === "expiring" && !expiring) return false;
      if (statusFilter === "billing_risk" && !billingIssue) return false;

      if (!q) return true;
      return (
        String(t.name || "").toLowerCase().includes(q) ||
        String(t.slug || "").toLowerCase().includes(q) ||
        String(t.email || "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "users") return (b.user_count || 0) - (a.user_count || 0);
      if (sortBy === "name") return String(a.name || "").localeCompare(String(b.name || ""));
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }, [tenants, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  return (
    <div className="rounded-xl border border-adminBorder bg-adminCard p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-adminBorder pb-3.5">
        <div className="flex items-center gap-2.5">
          <Users size={17} className="text-adminAccentStrong" />
          <div>
            <h2 className="text-sm font-bold text-adminText">Tenant Operations & Directory</h2>
            <p className="text-xs text-adminMuted">
              Workspace subscriptions, user footprint, last activity, and billing posture.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate?.("/admin/companies")}
          className="text-xs font-semibold text-adminAccentStrong hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          Open Tenant Intelligence <ArrowUpRight size={13} />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-adminMuted pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter tenants by company, slug, or admin email..."
            aria-label="Filter tenant operations table"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-adminBorder bg-adminInput text-xs text-adminText placeholder:text-adminMuted/60 focus:outline-none focus:border-adminAccentStrong"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter tenants by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-adminBorder bg-adminInput text-xs text-adminText"
          >
            <option value="all">All Tenants ({tenants.length})</option>
            <option value="active">Active Subscriptions</option>
            <option value="expiring">Expiring Within 7d</option>
            <option value="billing_risk">Billing Issues</option>
            <option value="suspended">Suspended</option>
            <option value="expired">Expired</option>
          </select>

          <select
            aria-label="Sort tenants"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-9 px-3 rounded-lg border border-adminBorder bg-adminInput text-xs text-adminText"
          >
            <option value="recent">Sort: Newest</option>
            <option value="users">Sort: User Count</option>
            <option value="name">Sort: Name</option>
          </select>
        </div>
      </div>

      {paginated.length === 0 ? (
        <div className="rounded-lg border border-dashed border-adminBorder p-8 text-center text-xs text-adminMuted">
          No tenants match the current filter criteria.
        </div>
      ) : (
        <>
          <div className="hidden xl:block overflow-x-auto rounded-lg border border-adminBorder">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-adminElevated/80 border-b border-adminBorder text-[10px] uppercase tracking-wider text-adminMuted">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Company / Workspace</th>
                  <th className="py-2.5 px-3 font-bold">Plan</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 px-3 font-bold">Registered</th>
                  <th className="py-2.5 px-3 font-bold">Last Activity</th>
                  <th className="py-2.5 px-3 font-bold">Users / Sessions</th>
                  <th className="py-2.5 px-3 font-bold">Billing Posture</th>
                  <th className="py-2.5 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adminBorder bg-adminInput/40">
                {paginated.map((t) => {
                  const billingRisk = (t.failed_payment_count || 0) > 0 || t.subscription_status === "payment_failed";
                  const expiring = t.days_remaining !== null && t.days_remaining !== undefined && t.days_remaining <= 7 && t.days_remaining >= 0;
                  return (
                    <tr key={t.id} className="hover:bg-adminElevated/50 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-bold text-adminText">{t.name}</div>
                        <div className="text-[11px] font-mono text-adminMuted">@{t.slug}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-adminAccentStrong">{t.tier || "None"}</td>
                      <td className="py-3 px-3">
                        <span
                          className={clsx(
                            "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border",
                            t.is_subscription_active
                              ? "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30"
                              : t.subscription_status === "suspended"
                              ? "bg-adminDanger/15 text-adminDanger border-adminDanger/30"
                              : "bg-adminWarning/15 text-adminWarning border-adminWarning/30"
                          )}
                        >
                          {t.subscription_status || "none"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-adminMuted">
                        {t.created_at ? new Date(t.created_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="py-3 px-3 text-adminMuted">
                        {t.last_activity ? new Date(t.last_activity).toLocaleDateString() : "No logs"}
                      </td>
                      <td className="py-3 px-3 font-mono text-adminText">
                        {t.user_count ?? 0} users • {t.active_sessions ?? 0} sess
                      </td>
                      <td className="py-3 px-3">
                        {billingRisk ? (
                          <span className="text-adminDanger font-bold">
                            {t.failed_payment_count || 1} failed payment(s)
                          </span>
                        ) : expiring ? (
                          <span className="text-adminWarning font-bold">Expires in {t.days_remaining}d</span>
                        ) : t.days_remaining !== null && t.days_remaining !== undefined ? (
                          <span className="text-adminMuted">Healthy ({t.days_remaining}d left)</span>
                        ) : (
                          <span className="text-adminMuted">Unbilled</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onImpersonateTenant?.(t)}
                          title="Impersonate Tenant"
                          aria-label={`Impersonate ${t.name}`}
                          className="p-1.5 rounded-md border border-adminBorder text-adminMuted hover:text-adminAccentStrong hover:border-adminAccentStrong/40 transition-colors cursor-pointer"
                        >
                          <Play size={12} />
                        </button>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => onExtendTenant?.(t)}
                            title="Extend Subscription"
                            aria-label={`Extend subscription for ${t.name}`}
                            className="p-1.5 rounded-md border border-adminBorder text-adminMuted hover:text-adminSuccess hover:border-adminSuccess/40 transition-colors cursor-pointer"
                          >
                            <RefreshCw size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tablet & Mobile Card Layout */}
          <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
            {paginated.map((t) => (
              <div
                key={t.id}
                className="rounded-lg border border-adminBorder bg-adminInput/70 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-adminText">{t.name}</p>
                    <p className="text-[11px] font-mono text-adminMuted">
                      @{t.slug} • {t.tier || "No plan"}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-adminElevated text-adminAccentStrong">
                    {t.subscription_status || "none"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-adminMuted">
                  <span>{t.user_count ?? 0} users</span>
                  <span>
                    {t.days_remaining !== null && t.days_remaining !== undefined
                      ? `${t.days_remaining}d left`
                      : "No expiry"}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-adminBorder pt-2">
                  <button
                    type="button"
                    onClick={() => onImpersonateTenant?.(t)}
                    className="px-2.5 py-1 rounded border border-adminBorder text-adminAccentStrong font-semibold cursor-pointer"
                  >
                    Impersonate
                  </button>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-adminMuted pt-1">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-adminBorder disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-adminBorder disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
