import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Filter, History, Lock, Search } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import Skeleton from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchAuditTrail } from "@/services/settingsService";

const ACTION_OPTIONS = [
  { value: "", label: "All Actions" },
  { value: "CREATE", label: "Create" },
  { value: "UPDATE", label: "Update" },
  { value: "DELETE", label: "Delete" },
  { value: "LOGIN", label: "Login" },
  { value: "LOGOUT", label: "Logout" },
  { value: "FAILED_LOGIN", label: "Failed Login" },
  { value: "APPROVE", label: "Approve" },
  { value: "REJECT", label: "Reject" },
  { value: "SECURITY_EVENT", label: "Security Event" },
];

const MODULE_OPTIONS = [
  { value: "", label: "All Modules" },
  { value: "accounts", label: "Accounts" },
  { value: "sales", label: "Sales" },
  { value: "purchases", label: "Purchases" },
  { value: "inventory", label: "Inventory" },
  { value: "payments", label: "Payments" },
  { value: "settings", label: "Settings" },
];

function withinDateRange(tsStr, range) {
  if (!range || range === "all") return true;
  if (!tsStr) return false;
  const t = new Date(tsStr).getTime();
  if (Number.isNaN(t)) return false;
  const now = new Date();
  if (range === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return t >= start;
  }
  const days = range === "7d" ? 7 : 30;
  return t >= now.getTime() - days * 24 * 60 * 60 * 1000;
}

export default function AuditTrailTab({ initialLogs = [], staff = [] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [count, setCount] = useState(initialLogs.length);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [dateRange, setDateRange] = useState("all");
  const [loading, setLoading] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      try {
        const res = await fetchAuditTrail({
          page: targetPage,
          action,
          module: moduleFilter,
          user: userFilter,
          search: search.trim(),
        });
        if (Array.isArray(res)) {
          setLogs(res);
          setCount(res.length);
          setHasNext(false);
          setHasPrev(false);
        } else {
          setLogs(Array.isArray(res?.results) ? res.results : []);
          setCount(typeof res?.count === "number" ? res.count : res?.results?.length || 0);
          setHasNext(Boolean(res?.next));
          setHasPrev(Boolean(res?.previous));
        }
      } catch {
        // Preserve existing logs on transient error
      } finally {
        setLoading(false);
      }
    },
    [page, action, moduleFilter, userFilter, search]
  );

  useEffect(() => {
    loadLogs(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, action, moduleFilter, userFilter]);

  const visibleLogs = logs.filter((l) => withinDateRange(l.performed_at || l.timestamp, dateRange));

  const actionVariant = (act) => {
    const u = String(act || "").toUpperCase();
    if (u.includes("DELETE") || u === "FAILED_LOGIN" || u === "REJECT") return "danger";
    if (u === "CREATE" || u === "LOGIN" || u === "APPROVE") return "success";
    if (u === "UPDATE") return "info";
    return "default";
  };

  return (
    <Card className="p-6 space-y-5" hoverEffect={false}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <History size={18} className="text-gold" />
              Enterprise Audit Trail
            </h3>
            <Badge status="default">
              <Lock size={11} className="mr-1" /> Read-Only Ledger
            </Badge>
          </div>
          <p className="text-xs text-textSecondary mt-1">
            Immutable tenant-isolated log of user actions, security events, and record updates.
          </p>
        </div>
        <span className="text-xs font-semibold text-textSecondary">{count} recorded events</span>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          loadLogs(1);
        }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description or reason..."
            className="h-10 pl-9 text-xs"
            aria-label="Search audit trail"
          />
        </div>

        <select
          aria-label="Filter audit logs by user"
          value={userFilter}
          onChange={(e) => {
            setPage(1);
            setUserFilter(e.target.value);
          }}
          className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
        >
          <option value="">All Users</option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>@{u.username}</option>
          ))}
        </select>

        <select
          aria-label="Filter audit logs by module"
          value={moduleFilter}
          onChange={(e) => {
            setPage(1);
            setModuleFilter(e.target.value);
          }}
          className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
        >
          {MODULE_OPTIONS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>

        <select
          aria-label="Filter audit logs by action"
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
        >
          {ACTION_OPTIONS.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter audit logs by date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="h-10 flex-1 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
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

      {loading ? (
        <div className="space-y-2.5">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : visibleLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-10 text-center space-y-2">
          <History size={24} className="mx-auto text-textSecondary/60" />
          <p className="text-sm font-semibold text-textPrimary">No audit records match your filters</p>
          <p className="text-xs text-textSecondary">Adjust search or date filters to inspect earlier events.</p>
        </div>
      ) : (
        <>
          <div className="hidden lg:block overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                <tr>
                  <th className="py-3 px-4 font-bold">Timestamp</th>
                  <th className="py-3 px-4 font-bold">User</th>
                  <th className="py-3 px-4 font-bold">Action</th>
                  <th className="py-3 px-4 font-bold">Module & Record</th>
                  <th className="py-3 px-4 font-bold">Activity Description</th>
                  <th className="py-3 px-4 font-bold text-right">Status / Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleLogs.map((log, idx) => {
                  const ts = log.performed_at || log.timestamp;
                  return (
                    <tr key={log.id || idx} className="hover:bg-hover/40 transition-colors">
                      <td className="py-3 px-4 text-xs text-textSecondary whitespace-nowrap">
                        {ts ? new Date(ts).toLocaleString() : "—"}
                      </td>
                      <td className="py-3 px-4 text-xs font-bold text-textPrimary">
                        {log.username || "System"}
                      </td>
                      <td className="py-3 px-4">
                        <Badge status={actionVariant(log.action)}>
                          {String(log.action || "").replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="capitalize font-semibold text-textPrimary">
                          {log.entity_type || log.module || "Record"}
                        </span>
                        {log.entity_id && (
                          <span className="text-textSecondary ml-1 font-mono">#{log.entity_id}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-textSecondary max-w-xs truncate">
                        {log.entity_label || log.reason || "—"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          aria-label="Inspect audit event"
                          className="p-1.5 rounded-lg text-textSecondary hover:text-gold hover:bg-goldSoft transition-colors"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lg:hidden space-y-3">
            {visibleLogs.map((log, idx) => {
              const ts = log.performed_at || log.timestamp;
              return (
                <div key={log.id || idx} className="rounded-xl border border-border bg-bgSecondary/30 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge status={actionVariant(log.action)}>
                      {String(log.action || "").replace(/_/g, " ")}
                    </Badge>
                    <span className="text-textSecondary">
                      {ts ? new Date(ts).toLocaleString() : "—"}
                    </span>
                  </div>
                  <p className="font-bold text-textPrimary">
                    {log.entity_type || log.module || "Record"}: {log.entity_label || log.reason || "Event"}
                  </p>
                  <div className="flex items-center justify-between text-textSecondary">
                    <span>By {log.username || "System"}</span>
                    <button type="button" onClick={() => setSelectedLog(log)} className="text-gold font-semibold">
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-textSecondary">
          <span>Page {page}</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasPrev || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasNext || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* Read-Only Forensic Detail Modal */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={() => setSelectedLog(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Audit Event Detail</DialogTitle>
            <DialogDescription>
              {selectedLog?.action} on {selectedLog?.entity_type || selectedLog?.module}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-bgSecondary/30 p-3">
                <div>
                  <span className="text-textSecondary block">User</span>
                  <strong className="text-textPrimary">{selectedLog.username || "System"}</strong>
                </div>
                <div>
                  <span className="text-textSecondary block">Timestamp</span>
                  <strong className="text-textPrimary">
                    {selectedLog.performed_at ? new Date(selectedLog.performed_at).toLocaleString() : "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-textSecondary block">IP Address</span>
                  <strong className="text-textPrimary font-mono">{selectedLog.ip_address || "—"}</strong>
                </div>
                <div>
                  <span className="text-textSecondary block">Status</span>
                  <strong className="text-textPrimary">{selectedLog.status || "success"}</strong>
                </div>
              </div>
              {selectedLog.reason && (
                <div>
                  <span className="text-textSecondary font-bold uppercase">Reason</span>
                  <p className="mt-1 text-textPrimary">{selectedLog.reason}</p>
                </div>
              )}
              {Array.isArray(selectedLog.changed_fields) && selectedLog.changed_fields.length > 0 && (
                <div>
                  <span className="text-textSecondary font-bold uppercase">Changed Fields</span>
                  <p className="mt-1 font-mono text-textPrimary">{selectedLog.changed_fields.join(", ")}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setSelectedLog(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
