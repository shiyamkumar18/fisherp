import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Filter,
  KeyRound,
  LogIn,
  LogOut,
  Search,
  ShieldAlert,
  Trash2,
  UserCog,
} from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import Skeleton from "@/components/ui/skeleton";
import { fetchMyAuditTimeline } from "@/services/profileService";

const ACTION_OPTIONS = [
  { value: "", label: "All Activity Types" },
  { value: "LOGIN", label: "Sign-Ins" },
  { value: "LOGOUT", label: "Sign-Outs" },
  { value: "FAILED_LOGIN", label: "Failed Sign-Ins" },
  { value: "CREATE", label: "Created" },
  { value: "UPDATE", label: "Updated" },
  { value: "DELETE", label: "Deleted" },
  { value: "SECURITY_EVENT", label: "Security Events" },
];

const MODULE_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "accounts", label: "Account & Auth" },
  { value: "sales", label: "Sales" },
  { value: "purchases", label: "Purchases" },
  { value: "inventory", label: "Inventory" },
  { value: "payments", label: "Payments" },
  { value: "settings", label: "Settings" },
];

function getActionMeta(action) {
  const upper = String(action || "").toUpperCase();
  if (upper === "LOGIN") return { icon: LogIn, variant: "success" };
  if (upper === "LOGOUT") return { icon: LogOut, variant: "default" };
  if (upper === "FAILED_LOGIN" || upper === "SECURITY_EVENT" || upper === "PERMISSION_DENIED") {
    return { icon: ShieldAlert, variant: "danger" };
  }
  if (upper === "DELETE" || upper === "SOFT_DELETE") return { icon: Trash2, variant: "danger" };
  if (upper === "UPDATE") return { icon: UserCog, variant: "info" };
  if (upper === "CREATE") return { icon: KeyRound, variant: "primary" };
  return { icon: Activity, variant: "default" };
}

function matchesDateFilter(dateStr, range) {
  if (!range || range === "all") return true;
  if (!dateStr) return false;
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return false;
  const now = new Date();
  if (range === "today") {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return ts >= startOfToday;
  }
  const days = range === "7d" ? 7 : 30;
  return ts >= now.getTime() - days * 24 * 60 * 60 * 1000;
}

export default function ActivityHistoryTab({ initialLogs = [] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [count, setCount] = useState(initialLogs.length);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [dateRange, setDateRange] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadTimeline = useCallback(
    async ({ targetPage = 1, action = actionFilter, mod = moduleFilter, search = searchInput } = {}) => {
      setLoading(true);
      setError("");
      try {
        const res = await fetchMyAuditTimeline({
          page: targetPage,
          action,
          module: mod,
          search: search.trim(),
        });
        if (Array.isArray(res)) {
          setLogs(res);
          setCount(res.length);
          setHasNext(false);
          setHasPrev(false);
        } else {
          setLogs(Array.isArray(res?.results) ? res.results : []);
          setCount(typeof res?.count === "number" ? res.count : (res?.results?.length || 0));
          setHasNext(Boolean(res?.next));
          setHasPrev(Boolean(res?.previous));
        }
      } catch (err) {
        setError(err?.response?.data?.detail || err?.message || "Unable to load activity history.");
      } finally {
        setLoading(false);
      }
    },
    [actionFilter, moduleFilter, searchInput]
  );

  useEffect(() => {
    loadTimeline({ targetPage: page, action: actionFilter, mod: moduleFilter, search: searchInput });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, actionFilter, moduleFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    loadTimeline({ targetPage: 1, action: actionFilter, mod: moduleFilter, search: searchInput });
  };

  const handleClearFilters = () => {
    setActionFilter("");
    setModuleFilter("");
    setDateRange("all");
    setSearchInput("");
    setPage(1);
    loadTimeline({ targetPage: 1, action: "", mod: "", search: "" });
  };

  const visibleLogs = logs.filter((log) =>
    matchesDateFilter(log.performed_at || log.timestamp, dateRange)
  );

  return (
    <Card className="p-6 space-y-6" hoverEffect={false}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
            <Activity size={18} className="text-gold" />
            Activity & Audit Timeline
          </h3>
          <p className="text-xs text-textSecondary mt-1">
            Chronological log of authentication, profile, and operational actions in your workspace.
          </p>
        </div>
        <span className="text-xs font-semibold text-textSecondary">
          {count} {count === 1 ? "event" : "events"}
        </span>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none"
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search description or reason..."
            className="h-10 pl-9 text-xs"
            aria-label="Search activity logs"
          />
        </div>

        <select
          aria-label="Filter by activity type"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
          className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary focus-visible:outline-none focus-visible:border-gold"
        >
          {ACTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={moduleFilter}
          onChange={(e) => {
            setPage(1);
            setModuleFilter(e.target.value);
          }}
          className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary focus-visible:outline-none focus-visible:border-gold"
        >
          {MODULE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="h-10 flex-1 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary focus-visible:outline-none focus-visible:border-gold"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
          <Button type="submit" variant="outline" size="sm" className="h-10">
            <Filter size={13} />
          </Button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {/* Timeline Content */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : visibleLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-8 text-center space-y-2">
          <Activity size={24} className="mx-auto text-textSecondary/60" />
          <p className="text-sm font-semibold text-textPrimary">No activity events found</p>
          <p className="text-xs text-textSecondary">
            {actionFilter || moduleFilter || dateRange !== "all" || searchInput
              ? "Try clearing one or more filters to view earlier records."
              : "Audit events will appear here as actions are performed in this workspace."}
          </p>
          {(actionFilter || moduleFilter || dateRange !== "all" || searchInput) && (
            <div className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleLogs.map((log, idx) => {
            const ts = log.performed_at || log.timestamp;
            const formattedTime = ts ? new Date(ts).toLocaleString() : "Recent";
            const entityTitle = log.entity_type || log.model_name || log.module || "Record";
            const detailText = log.entity_label || log.object_repr || log.reason || "System event";
            const meta = getActionMeta(log.action);
            const IconComp = meta.icon;

            return (
              <div
                key={log.id || idx}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 p-4 border border-border rounded-xl bg-bgSecondary/30"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-surface border border-border flex items-center justify-center text-gold">
                    <IconComp size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge status={meta.variant}>
                        {String(log.action || "EVENT").replace(/_/g, " ")}
                      </Badge>
                      <span className="text-sm font-bold text-textPrimary capitalize">
                        {entityTitle}
                      </span>
                      {log.module && (
                        <span className="text-[11px] font-medium text-textSecondary bg-surface border border-border px-2 py-0.5 rounded-md capitalize">
                          {log.module}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-textSecondary mt-1.5 break-words">{detailText}</p>
                    <p className="text-[11px] text-textSecondary/80 mt-1.5">
                      {log.username ? `By ${log.username} • ` : ""}
                      {formattedTime}
                      {log.ip_address ? ` • IP: ${log.ip_address}` : ""}
                      {log.device ? ` • ${log.device}` : ""}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="text-xs text-textSecondary">Page {page}</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasPrev || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasNext || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
