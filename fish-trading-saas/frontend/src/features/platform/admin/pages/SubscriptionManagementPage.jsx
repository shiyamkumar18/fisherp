import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Filter } from "lucide-react";
import { getAdvancedSubscriptions } from "../service/subscriptionService";
import { useToast } from "@/components/shared/toast-provider";
import { useDebounce } from "@/hooks/useDebounce";
import { formatCurrency } from "@/utils/currency";
import {
  AdminButton,
  AdminCard,
  AdminInput,
  AdminPageHeader,
  AdminStatusPill,
} from "../components/AdminUi";

export default function SubscriptionManagementPage() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState("");
  const { push: toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const params = {};
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (statusFilter) params.status = statusFilter;

    getAdvancedSubscriptions(params)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSubscriptions(res.data?.results || res.data || []);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.code !== "ERR_CANCELED") {
          toast({ message: "Failed to load subscriptions", variant: "error" });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debouncedSearch, statusFilter, toast]);

  return (
    <div className="max-w-[1600px] mx-auto space-y-6 pb-10">
      <AdminPageHeader
        title="Subscription Management"
        badge="Billing Plans"
        subtitle="Manage tenant lifecycles, billing status, seat limits, and plan entitlements."
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-adminMuted pointer-events-none" />
          <AdminInput
            type="text"
            placeholder="Search by Tenant Name or SUB-FP ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-adminMuted hidden sm:block" />
          <select
            aria-label="Filter subscriptions by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-adminBorder bg-adminInput px-3 text-xs font-semibold text-adminText focus:outline-none focus:border-adminAccentStrong"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="grace_period">Grace Period</option>
            <option value="payment_failed">Payment Failed</option>
            <option value="suspended">Suspended</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      <AdminCard noPadding className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-adminBorder bg-adminElevated text-[11px] font-bold text-adminMuted uppercase tracking-wider">
                <th className="px-5 py-3.5">Tenant</th>
                <th className="px-5 py-3.5">Sub ID</th>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Price</th>
                <th className="px-5 py-3.5">Renewal</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-adminBorder text-xs">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-adminMuted">
                    Loading subscriptions...
                  </td>
                </tr>
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-adminMuted">
                    No subscriptions matched your filters.
                  </td>
                </tr>
              ) : (
                subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-adminElevated/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-adminText">{sub.tenant_name}</div>
                      <div className="text-[11px] text-adminMuted font-mono">{sub.tenant_slug}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-adminAccentStrong whitespace-nowrap">
                      {sub.subscription_id || `SUB-${sub.id}`}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-adminText capitalize">
                      {sub.tier_name}
                    </td>
                    <td className="px-5 py-3.5">
                      <AdminStatusPill status={sub.status} />
                    </td>
                    <td className="px-5 py-3.5 font-mono font-semibold text-adminText whitespace-nowrap">
                      {formatCurrency(sub.price || 0, {
                        currency: sub.currency || "INR",
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="px-5 py-3.5 text-adminMuted whitespace-nowrap">
                      {sub.next_invoice_date ? new Date(sub.next_invoice_date).toLocaleDateString() : "N/A"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <AdminButton
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/admin/subscriptions/${sub.id}`)}
                      >
                        Manage
                      </AdminButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </AdminCard>
    </div>
  );
}
