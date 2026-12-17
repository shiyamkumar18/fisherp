import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldAlert, CheckCircle, Users, Settings, Database, Mic } from "lucide-react";
import {
  getAdvancedSubscription,
  suspendSubscription,
  reactivateSubscription,
  overrideSubscriptionLimits,
} from "../service/subscriptionService";
import { useToast } from "@/components/shared/toast-provider";
import { formatCurrency } from "@/utils/currency";
import {
  AdminButton,
  AdminCard,
  AdminPageSkeleton,
  AdminStatusPill,
} from "../components/AdminUi";

export default function SubscriptionDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { push: toast } = useToast();

  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = () => {
    setLoading(true);
    getAdvancedSubscription(id)
      .then((res) => setSub(res.data))
      .catch(() => toast({ message: "Failed to load subscription details", variant: "error" }))
      .finally(() => setLoading(false));
  };

  const handleSuspend = async () => {
    if (!confirm("Are you sure you want to suspend this tenant?")) return;
    try {
      await suspendSubscription(id);
      toast({ message: "Tenant suspended" });
      fetchData();
    } catch {
      toast({ message: "Failed to suspend", variant: "error" });
    }
  };

  const handleReactivate = async () => {
    try {
      await reactivateSubscription(id);
      toast({ message: "Tenant reactivated" });
      fetchData();
    } catch {
      toast({ message: "Failed to reactivate", variant: "error" });
    }
  };

  const handleOverrideLimits = async () => {
    const seatLimit = prompt("Enter new seat limit:", sub.seat_limit || "");
    if (seatLimit === null) return;
    const parsed = parseInt(seatLimit, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      toast({ message: "Enter a valid positive integer seat limit.", variant: "error" });
      return;
    }
    try {
      await overrideSubscriptionLimits(id, { seat_limit: parsed });
      toast({ message: "Limits updated" });
      fetchData();
    } catch {
      toast({ message: "Failed to update limits", variant: "error" });
    }
  };

  if (loading) return <AdminPageSkeleton label="Loading subscription details" />;
  if (!sub) {
    return (
      <AdminCard className="max-w-lg mx-auto text-center py-8">
        <p className="text-sm font-semibold text-adminText">Subscription record not found.</p>
        <div className="mt-4">
          <AdminButton variant="secondary" onClick={() => navigate("/admin/subscriptions")}>
            <ArrowLeft size={14} /> Back to Subscriptions
          </AdminButton>
        </div>
      </AdminCard>
    );
  }

  const storagePct = Math.min(100, (Number(sub.storage_used_mb || 0) / ((Number(sub.storage_limit) || 5) * 1024)) * 100);

  return (
    <div className="max-w-[1600px] mx-auto space-y-6 pb-10">
      <button
        type="button"
        onClick={() => navigate("/admin/subscriptions")}
        className="inline-flex items-center gap-2 text-adminMuted hover:text-adminText transition-colors text-xs font-semibold cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Subscriptions
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-adminBorder pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-adminText tracking-tight">
              {sub.tenant_name}
            </h1>
            <AdminStatusPill status={sub.status} />
          </div>
          <p className="text-adminMuted font-mono mt-1 text-xs">
            {sub.subscription_id} • {sub.tenant_slug}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {sub.status === "suspended" ? (
            <AdminButton variant="primary" onClick={handleReactivate}>
              Reactivate Tenant
            </AdminButton>
          ) : (
            <AdminButton variant="danger" onClick={handleSuspend}>
              Suspend Tenant
            </AdminButton>
          )}
          <AdminButton variant="secondary" onClick={handleOverrideLimits}>
            <Settings className="w-4 h-4" /> Override Limits
          </AdminButton>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <AdminCard title="Subscription Overview">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-4">
              <div>
                <div className="text-[11px] text-adminMuted uppercase tracking-wider font-bold">Plan Tier</div>
                <div className="text-base font-bold text-adminText mt-1 capitalize">{sub.tier_name}</div>
              </div>
              <div>
                <div className="text-[11px] text-adminMuted uppercase tracking-wider font-bold">Monthly Rate</div>
                <div className="text-base font-mono font-bold text-adminAccentStrong mt-1">
                  {formatCurrency(sub.price || 0, {
                    currency: sub.currency || "INR",
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  <span className="text-xs font-semibold text-adminMuted">{sub.currency || "INR"}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-adminMuted uppercase tracking-wider font-bold">Billing Cycle</div>
                <div className="text-sm font-semibold text-adminText mt-1 capitalize">{sub.billing_cycle}</div>
              </div>
              <div>
                <div className="text-[11px] text-adminMuted uppercase tracking-wider font-bold">Renewal Date</div>
                <div className="text-sm font-semibold text-adminText mt-1">
                  {sub.next_invoice_date ? new Date(sub.next_invoice_date).toLocaleDateString() : "Auto-renew disabled"}
                </div>
              </div>
            </div>
          </AdminCard>

          <AdminCard
            title="Usage & Limits"
            action={
              <button
                type="button"
                onClick={handleOverrideLimits}
                className="text-xs font-semibold text-adminAccentStrong hover:underline cursor-pointer"
              >
                Override Limits
              </button>
            }
          >
            <div className="space-y-5">
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <div className="flex items-center gap-2 text-adminText font-semibold">
                    <Database className="w-4 h-4 text-adminMuted" /> Storage Used
                  </div>
                  <div className="text-adminMuted font-mono">
                    <span className="text-adminText">{sub.storage_used_mb} MB</span> / {sub.storage_limit || "Unlimited"} GB
                  </div>
                </div>
                <div className="h-2 w-full bg-adminInput border border-adminBorder rounded-full overflow-hidden">
                  <div className="h-full bg-adminAccentStrong rounded-full" style={{ width: `${storagePct}%` }} />
                </div>
              </div>

              <div className="flex justify-between text-xs pt-2 border-t border-adminBorder">
                <div className="flex items-center gap-2 text-adminText font-semibold">
                  <Users className="w-4 h-4 text-adminMuted" /> Seat Limit
                </div>
                <div className="text-adminMuted font-mono">
                  <span className="text-adminText">{sub.seat_limit || "Unlimited"}</span> Users
                </div>
              </div>

              <div className="flex justify-between text-xs pt-2 border-t border-adminBorder">
                <div className="flex items-center gap-2 text-adminText font-semibold">
                  <Mic className="w-4 h-4 text-adminMuted" /> Voice Assistant Calls
                </div>
                <div className="text-adminMuted font-mono">
                  <span className="text-adminText">{sub.voice_used}</span> / {sub.voice_limit || "Disabled"}
                </div>
              </div>
            </div>
          </AdminCard>
        </div>

        <div className="space-y-6">
          <AdminCard title="Billing Health">
            {sub.failed_payment_count > 0 ? (
              <div className="bg-adminDanger/15 border border-adminDanger/30 rounded-lg p-3.5 mb-4">
                <div className="flex items-center gap-2 text-adminDanger font-bold mb-1 text-xs">
                  <ShieldAlert className="w-4 h-4" /> Payment Failing
                </div>
                <p className="text-xs text-adminMuted">{sub.failed_payment_count} consecutive failed attempts.</p>
              </div>
            ) : (
              <div className="bg-adminSuccess/15 border border-adminSuccess/30 rounded-lg p-3.5 mb-4">
                <div className="flex items-center gap-2 text-adminSuccess font-bold mb-1 text-xs">
                  <CheckCircle className="w-4 h-4" /> Healthy
                </div>
                <p className="text-xs text-adminMuted">No current billing issues.</p>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-adminMuted">Payment Method</span>
                <span className="text-adminText font-semibold">{sub.payment_method || "Invoice"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-adminMuted">Provider ID</span>
                <span className="text-adminMuted font-mono">{sub.provider_customer_id || "N/A"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-adminMuted">Total LTV</span>
                <span className="text-adminAccentStrong font-mono font-bold">
                  {formatCurrency(sub.total_paid_till_date || 0, {
                    currency: sub.currency || "INR",
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </AdminCard>

          <AdminCard title="Support SLA">
            <div className="flex justify-between items-center text-xs mb-2">
              <span className="text-adminMuted">Support Tier</span>
              <span className="text-adminAccentStrong font-bold">{sub.support_tier || "Standard L1"}</span>
            </div>
            <p className="text-xs text-adminMuted leading-relaxed">
              This tier governs SLA response expectations during operational hours.
            </p>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}
