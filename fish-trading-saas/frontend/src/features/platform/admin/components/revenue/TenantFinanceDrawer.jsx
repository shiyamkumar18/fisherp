import React, { useEffect, useState } from 'react';
import { X, Building, Mail, Database, Receipt, Ban, RefreshCcw, MessageSquare, Users } from 'lucide-react';
import { api } from "@/services/core/apiClient";
import { useToast } from "@/components/shared/toast-provider";
import clsx from 'clsx';
import { formatINR } from '@/utils/currency';

export function TenantFinanceDrawer({ tenantId, tenantName, isOpen, onClose, onRefresh }) {
  const { push: toast } = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  useEffect(() => {
    if (isOpen && tenantId) {
      setLoading(true);
      api.get(`/platform/enterprise/tenant/${tenantId}/intelligence/`)
        .then((res) => {
          setProfile(res.data);
        })
        .catch(() => {
          toast({ message: "Failed to load tenant finance details", variant: "error" });
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [isOpen, tenantId]);

  if (!isOpen || !tenantId) return null;

  const sub = profile?.subscription;
  const metrics = profile?.metrics;
  const tenant = profile?.tenant;

  const handleAction = async (actionKey, label) => {
    setActionLoading(actionKey);
    try {
      if (actionKey === 'suspend') {
        await api.post(`/platform/tenants/${tenantId}/suspend/`, {
          action: 'suspend',
          reason: `Suspended from Tenant Finance Drawer (${sub?.subscription_id || tenantName})`,
        });
      } else if (actionKey === 'ticket') {
        await api.post('/support/tickets/', {
          subject: `Finance request: billing query for ${tenant?.name || tenantName}`,
          description: `Billing support ticket created from Tenant Finance Drawer (${sub?.subscription_id || `Tenant #${tenantId}`}).`,
          priority: 'medium',
          severity: 'medium',
          category: 'billing',
          tenant_id: parseInt(tenantId, 10)
        });
      } else if (actionKey === 'retry') {
        if (!sub?.id) throw new Error("No subscription record found.");
        await api.post('/platform/enterprise/billing/failed/', { action: 'retry', subscription_id: sub.id });
      }
      toast({ message: `Executed: ${label} for ${tenant?.name || tenantName}`, variant: "success" });
      onRefresh?.();
    } catch (e) {
      toast({ message: `Action failed: ${e.response?.data?.error || e.message || 'Operation error'}`, variant: "error" });
    } finally {
      setActionLoading(null);
    }
  };

  const planName = sub?.tier ? `${sub.tier.charAt(0).toUpperCase() + sub.tier.slice(1)} Plan` : "No Active Plan";
  const mrrVal = sub?.mrr ?? 0;
  const renewalDate = sub?.expiry
    ? new Date(sub.expiry).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : "Not set";
  const contract = tenant?.created_at
    ? `${(sub?.billing_cycle || 'monthly').toUpperCase()} (Since ${new Date(tenant.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })})`
    : "Not set";
  const seatsText =
    metrics?.staff != null
      ? metrics?.max_users
        ? `${metrics.staff} / ${metrics.max_users} seats`
        : `${metrics.staff} active`
      : "—";
  const storageText =
    metrics?.storage_usage
      ? metrics?.max_storage_gb
        ? `${metrics.storage_usage} / ${metrics.max_storage_gb} GB`
        : metrics.storage_usage
      : "0 MB";
  const contactEmail = sub?.billing_email || tenant?.email || null;
  const gstin = sub?.gstin || tenant?.gst_number || null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-md h-full bg-adminCard border-l border-adminBorder shadow-2xl flex flex-col">
        <div className="p-5 border-b border-adminBorder bg-adminCard flex justify-between items-center shrink-0">
          <div>
            <h3 className="text-sm font-bold text-adminText flex items-center gap-1.5">
              <Building size={14} className="text-adminAccentStrong" /> Tenant Finance Profile
            </h3>
            <span className="text-[10px] text-adminMuted font-mono mt-0.5">
              ID: {tenantId} | {tenant?.name || tenantName}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tenant finance drawer"
            className="w-8 h-8 rounded-full flex items-center justify-center text-adminMuted hover:text-adminText hover:bg-adminElevated transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar text-xs">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-28 bg-adminInput border border-adminBorder rounded-xl" />
              <div className="h-20 bg-adminInput border border-adminBorder rounded-xl" />
              <div className="h-28 bg-adminInput border border-adminBorder rounded-xl" />
            </div>
          ) : (
            <>
              {/* Subscription Context Card */}
              <div className="bg-adminInput border border-adminBorder rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[9px] text-adminMuted font-mono uppercase block">Subscription</span>
                    <span className="font-bold text-adminText text-sm">{planName}</span>
                    {sub?.subscription_id && (
                      <span className="block text-[10px] font-mono text-adminMuted mt-0.5">{sub.subscription_id}</span>
                    )}
                  </div>
                  <span
                    className={clsx(
                      "text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wide",
                      sub?.status === 'payment_failed'
                        ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    )}
                  >
                    {sub?.status || 'none'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-[11px] pt-2 border-t border-adminBorder font-mono">
                  <div>
                    <span className="text-adminMuted block">MRR Value</span>
                    <span className="text-adminText font-bold">{formatINR(mrrVal, { maximumFractionDigits: 0 })}</span>
                  </div>
                  <div>
                    <span className="text-adminMuted block">Renewal Date</span>
                    <span className="text-adminText font-semibold">{renewalDate}</span>
                  </div>
                  <div>
                    <span className="text-adminMuted block">Billing Cycle</span>
                    <span className="text-adminMuted block truncate" title={contract}>{contract}</span>
                  </div>
                  <div>
                    <span className="text-adminMuted block">Auto-Renewal</span>
                    <span className="text-adminText font-semibold">{sub?.auto_renewal ? 'Enabled' : 'Disabled'}</span>
                  </div>
                </div>
              </div>

              {/* Usage Footprint */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-adminMuted uppercase tracking-wider block">Usage Footprint</span>
                <div className="grid grid-cols-2 gap-3 text-[11px] bg-adminInput border border-adminBorder rounded-xl p-3 font-mono">
                  <div className="space-y-0.5">
                    <span className="text-adminMuted flex items-center gap-1"><Users size={11} /> Staff Profiles</span>
                    <span className="text-adminText font-bold">{seatsText}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-adminMuted flex items-center gap-1"><Database size={11} /> Storage Used</span>
                    <span className="text-adminText font-bold">{storageText}</span>
                  </div>
                </div>
              </div>

              {/* Billing Contact & Tax Details */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-adminMuted uppercase tracking-wider block">Billing Contact & Tax</span>
                <div className="bg-adminInput border border-adminBorder rounded-xl p-3.5 space-y-2.5">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-adminMuted flex items-center gap-1"><Mail size={11} /> Billing Email</span>
                    {contactEmail ? (
                      <a href={`mailto:${contactEmail}`} className="text-adminAccentStrong hover:underline truncate">
                        {contactEmail}
                      </a>
                    ) : (
                      <span className="text-adminMuted">Not provided</span>
                    )}
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-adminMuted">Phone Contact</span>
                    <span className="text-adminText font-mono">{tenant?.phone || 'Not provided'}</span>
                  </div>
                  <div className="flex justify-between items-center border-t border-adminBorder pt-2 text-[10px] font-mono">
                    <span className="text-adminMuted">GST / Tax ID</span>
                    <span className="text-adminText">{gstin || 'Not registered'}</span>
                  </div>
                </div>
              </div>

              {/* Recorded Payment Summary */}
              <div className="space-y-2.5">
                <span className="text-[10px] font-bold text-adminMuted uppercase tracking-wider block">Payment Ledger Summary</span>
                <div className="bg-adminInput border border-adminBorder p-3 rounded-xl space-y-2 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-adminMuted flex items-center gap-1.5"><Receipt size={12} /> Total Paid to Date</span>
                    <span className="text-adminText font-bold">{formatINR(sub?.total_paid_till_date || 0, { maximumFractionDigits: 0 })}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-adminMuted">Last Payment</span>
                    <span className="text-adminText">
                      {sub?.last_payment_date
                        ? `${formatINR(sub.last_payment_amount || 0, { maximumFractionDigits: 0 })} (${new Date(sub.last_payment_date).toLocaleDateString()})`
                        : 'No recorded payment'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-adminMuted">Failed Attempts</span>
                    <span className={Number(sub?.failed_payments) > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                      {sub?.failed_payments ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Verified Finance Actions */}
        <div className="p-4 border-t border-adminBorder bg-adminCard shrink-0 space-y-2">
          <span className="text-[9px] font-bold text-adminMuted uppercase tracking-wider block">Finance Operations</span>
          <div className="grid grid-cols-1 gap-2">
            {Number(sub?.failed_payments || 0) > 0 && (
              <button
                type="button"
                disabled={actionLoading !== null}
                onClick={() => handleAction('retry', 'Clear Failed Billing Status')}
                className="h-9 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText transition-all cursor-pointer"
              >
                <RefreshCcw size={12} /> Clear Failed Billing Status
              </button>
            )}
            <button
              type="button"
              disabled={actionLoading !== null}
              onClick={() => handleAction('ticket', 'Create Billing Support Ticket')}
              className="h-9 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 bg-adminElevated hover:bg-adminHover text-adminText border border-adminBorder transition-all cursor-pointer"
            >
              <MessageSquare size={12} /> Create Billing Support Ticket
            </button>
            {tenant?.is_active && (
              <button
                type="button"
                disabled={actionLoading !== null}
                onClick={() => handleAction('suspend', 'Suspend Tenant Access')}
                className="h-9 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 transition-all cursor-pointer"
              >
                <Ban size={12} /> Suspend Tenant Access
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
