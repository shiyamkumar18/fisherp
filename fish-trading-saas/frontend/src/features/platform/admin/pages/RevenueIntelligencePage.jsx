import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/services/core/apiClient";
import { Activity, AlertTriangle, RefreshCw } from "lucide-react";
import { useToast } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { PLATFORM_CAPABILITIES as C, hasPlatformCapability } from "../config/platformRbac";

import { RevenueFilters } from "../components/revenue/RevenueFilters";
import { RevenueKpiCards } from "../components/revenue/RevenueKpiCards";
import { RevenueCharts } from "../components/revenue/RevenueCharts";
import { BillingQueue } from "../components/revenue/BillingQueue";
import { SubscriptionLifecycle } from "../components/revenue/SubscriptionLifecycle";
import { ChurnPrediction } from "../components/revenue/ChurnPrediction";
import { RevenueLedger } from "../components/revenue/RevenueLedger";
import { TenantFinanceDrawer } from "../components/revenue/TenantFinanceDrawer";
import { FailedPaymentsRecovery } from "../components/revenue/FailedPaymentsRecovery";
import { FinanceAlerts } from "../components/revenue/FinanceAlerts";

export default function RevenueIntelligencePage() {
  const [data, setData] = useState(null);
  const [failedBilling, setFailedBilling] = useState([]);
  const [tenantRevenue, setTenantRevenue] = useState([]);
  const [churnRisk, setChurnRisk] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [apiError, setApiError] = useState("");

  // Filters State
  const [planTier, setPlanTier] = useState("");
  const [revenueRange, setRevenueRange] = useState("");

  // Drawer State
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const [selectedTenantName, setSelectedTenantName] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { push: toast } = useToast();
  const { user } = useAuthStore();

  const canViewFinance = hasPlatformCapability(user, C.FINANCE_READ);
  const canViewBilling = hasPlatformCapability(user, [C.BILLING_READ, C.BILLING_WRITE]);
  const canViewChurn = hasPlatformCapability(user, [C.FINANCE_READ, C.CUSTOMER_SUCCESS_READ]);

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setApiError("");

      try {
        const [revRes, failedRes, tenantRes, churnRes] = await Promise.allSettled([
          canViewFinance ? api.get("/platform/enterprise/revenue/") : Promise.resolve({ skipped: true }),
          canViewBilling ? api.get("/platform/enterprise/billing/failed/") : Promise.resolve({ skipped: true }),
          canViewFinance ? api.get("/platform/enterprise/revenue/tenants/") : Promise.resolve({ skipped: true }),
          canViewChurn ? api.get("/platform/enterprise/churn/prediction/") : Promise.resolve({ skipped: true }),
        ]);

        let succeeded = 0;
        let attempted = 0;

        if (canViewFinance) {
          attempted += 2;
          if (revRes.status === "fulfilled" && !revRes.value?.skipped) {
            setData(revRes.value.data);
            succeeded += 1;
          }
          if (tenantRes.status === "fulfilled" && !tenantRes.value?.skipped) {
            setTenantRevenue(tenantRes.value.data?.results || []);
            succeeded += 1;
          }
        }
        if (canViewBilling) {
          attempted += 1;
          if (failedRes.status === "fulfilled" && !failedRes.value?.skipped) {
            setFailedBilling(failedRes.value.data?.results || []);
            succeeded += 1;
          }
        }
        if (canViewChurn) {
          attempted += 1;
          if (churnRes.status === "fulfilled" && !churnRes.value?.skipped) {
            setChurnRisk(churnRes.value.data?.results || []);
            succeeded += 1;
          }
        }

        setLastRefreshed(Date.now());
        if (attempted > 0 && succeeded === 0) {
          const msg = "Unable to synchronize financial telemetry from the backend.";
          setApiError(msg);
          toast({ message: msg, variant: "error" });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canViewFinance, canViewBilling, canViewChurn, toast]
  );

  useEffect(() => {
    loadData({ silent: false });
  }, [loadData]);

  // Action Handlers
  const handleRetryPayment = async (subId) => {
    try {
      await api.post(`/platform/enterprise/billing/failed/`, { action: "retry", subscription_id: subId });
      toast({ message: "Failed-payment status cleared cleanly." });
      loadData({ silent: true });
    } catch {
      toast({ message: "Retry operation failed", variant: "error" });
    }
  };

  const handleSendReminder = async (subId, tenantName, tenantId) => {
    try {
      await api.post("/platform/notifications/broadcasts/", {
        title: "Billing Alert: Action Required",
        message: `Outstanding payment notice for subscription ${subId} (Tenant: ${tenantName}). Please review your billing details.`,
        priority: "high",
        alert_type: "billing",
        audience: tenantId ? `tenant_${tenantId}` : "all",
      });
      toast({ message: `Billing reminder sent to ${tenantName}`, variant: "success" });
    } catch {
      toast({ message: "Failed to dispatch billing reminder", variant: "error" });
    }
  };

  const handleSuspendSubscription = async (subId, tenantName, tenantId) => {
    try {
      if (tenantId) {
        await api.post(`/platform/tenants/${tenantId}/suspend/`, {
          action: "suspend",
          reason: `Suspended from Finance Command Center (sub ${subId})`,
        });
      } else {
        await api.post(`/platform/advanced-subscriptions/${subId}/suspend/`);
      }
      toast({ message: `Subscription suspended for ${tenantName}.`, variant: "info" });
      loadData({ silent: true });
    } catch {
      toast({ message: "Failed to suspend subscription", variant: "error" });
    }
  };

  const handleCreateFinanceTicket = async (subId, tenantName, tenantId) => {
    if (!tenantId) {
      toast({ message: "Cannot create a ticket without a tenant ID.", variant: "error" });
      return;
    }
    try {
      await api.post("/support/tickets/", {
        subject: `Billing Audit: Failed collections for ${tenantName}`,
        description: `Finance mitigation ticket created for subscription reference: ${subId}.`,
        priority: "high",
        severity: "high",
        category: "billing",
        tenant_id: parseInt(tenantId, 10),
      });
      toast({ message: `Mitigation support ticket created for ${tenantName}.`, variant: "success" });
    } catch {
      toast({ message: "Failed to create mitigation ticket", variant: "error" });
    }
  };

  const handleOpenLedger = (tenantIdVal) => {
    const match = tenantRevenue.find((t) => t.tenant_id === tenantIdVal);
    setSelectedTenantId(tenantIdVal);
    setSelectedTenantName(match?.tenant_name || "Selected Tenant");
    setDrawerOpen(true);
  };

  const handleSelectTenant = (id, name) => {
    setSelectedTenantId(id);
    setSelectedTenantName(name);
    setDrawerOpen(true);
  };

  const handleLedgerAction = async (actionType, tenantName, tenantId, subId) => {
    if (actionType === "billing") {
      handleSelectTenant(tenantId, tenantName);
    } else if (actionType === "suspend") {
      if (subId || tenantId) {
        await handleSuspendSubscription(subId, tenantName, tenantId);
      } else {
        toast({ message: "No active subscription reference found to suspend", variant: "warning" });
      }
    } else if (actionType === "ticket") {
      await handleCreateFinanceTicket(subId || "N/A", tenantName, tenantId);
    }
  };

  const handleRecoveryAction = async (actionKey, subId, tenantName, tenantId) => {
    if (actionKey === "manual_retry" || actionKey === "mark_resolved") {
      await handleRetryPayment(subId);
    } else if (actionKey === "email_reminder" || actionKey === "sms_reminder") {
      await handleSendReminder(subId, tenantName, tenantId);
    } else if (actionKey === "blacklist") {
      await handleSuspendSubscription(subId, tenantName, tenantId);
    } else {
      toast({ message: `Recovery action "${actionKey}" is not supported by the backend.`, variant: "warning" });
    }
  };

  const handleRetentionAction = async (actionKey, tenantName, tenantId) => {
    try {
      if (actionKey === "notify") {
        await api.post("/platform/notifications/broadcasts/", {
          title: "Subscription follow-up",
          message: "Please review your subscription renewal and payment settings.",
          priority: "medium",
          alert_type: "billing",
          audience: `tenant_${tenantId}`,
        });
        toast({ message: `Subscription follow-up sent to ${tenantName}`, variant: "success" });
      } else if (actionKey === "contact") {
        if (!tenantId) {
          toast({ message: "Cannot create a support ticket without a tenant ID.", variant: "error" });
          return;
        }
        await api.post("/support/tickets/", {
          subject: `Churn Prevention: Outbound Contact - ${tenantName}`,
          description: "Outbound retention ticket created for at-risk subscription.",
          priority: "medium",
          severity: "medium",
          category: "technical",
          tenant_id: parseInt(tenantId, 10),
        });
        toast({ message: `Retention support ticket created for ${tenantName}`, variant: "success" });
      }
    } catch {
      toast({ message: "Failed to process retention action", variant: "error" });
    }
  };

  const handleCardAction = (actionId) => {
    const targetMap = {
      breakdown: "revenue-charts",
      ledger: "revenue-ledger",
      lifecycle: "subscription-lifecycle",
      queue: "billing-queue",
      churn_analysis: "churn-prediction",
    };
    const elId = targetMap[actionId];
    if (elId) {
      document.getElementById(elId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center h-[70vh]">
        <div className="flex flex-col items-center gap-3">
          <Activity className="animate-spin text-adminAccentStrong w-8 h-8" />
          <span className="text-xs text-adminMuted font-medium">Loading platform finance analytics...</span>
        </div>
      </div>
    );
  }

  // Frontend local filters applied to Tenant Revenue Ledger & CSV export
  const filteredLedger = tenantRevenue.filter((item) => {
    if (planTier && String(item.tier || "").toLowerCase() !== planTier.toLowerCase()) return false;
    const mrr = Number(item.mrr) || 0;
    if (revenueRange) {
      if (revenueRange === "under_50" && mrr >= 50) return false;
      if (revenueRange === "50_150" && (mrr < 50 || mrr > 150)) return false;
      if (revenueRange === "over_150" && mrr <= 150) return false;
    }
    return true;
  });

  const handleClearFilters = () => {
    setPlanTier("");
    setRevenueRange("");
  };

  const handleExport = () => {
    if (!filteredLedger.length) {
      toast({ message: "No tenant revenue rows match current filters to export.", variant: "warning" });
      return;
    }
    try {
      const exportRows = filteredLedger.map((item) => ({
        ...item,
        currency: item.currency || "INR",
      }));
      const columns = [...new Set(exportRows.flatMap((item) => Object.keys(item)))];
      const cell = (value) => {
        const raw = String(value ?? "");
        const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csv = [
        columns.map(cell).join(","),
        ...exportRows.map((item) => columns.map((column) => cell(item[column])).join(",")),
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "tenant-revenue.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ message: `Exported ${filteredLedger.length} tenant revenue row(s) as CSV.` });
    } catch {
      toast({ message: "Failed to generate CSV export.", variant: "error" });
    }
  };

  return (
    <div className="space-y-6 pb-10 max-w-[1600px] mx-auto">
      {/* Header & Non-Sticky Filter Bar */}
      <RevenueFilters
        planTier={planTier}
        setPlanTier={setPlanTier}
        revenueRange={revenueRange}
        setRevenueRange={setRevenueRange}
        tiers={data?.tiers || []}
        onClearFilters={handleClearFilters}
        onExport={handleExport}
        onRefresh={() => loadData({ silent: true })}
        refreshing={refreshing}
        lastRefreshed={lastRefreshed}
        filteredCount={filteredLedger.length}
        totalCount={tenantRevenue.length}
      />

      {apiError && (
        <div
          role="alert"
          className="rounded-xl border border-adminDanger/35 bg-adminDanger/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-adminDanger"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={15} />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData({ silent: false })}
            className="px-3 py-1.5 rounded-lg bg-adminCard border border-adminBorder text-adminText font-semibold inline-flex items-center gap-1.5 hover:bg-adminElevated cursor-pointer"
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* KPI Cards & Charts (Finance Read Roles) */}
      {canViewFinance && (
        <>
          <RevenueKpiCards
            kpis={data?.executive_kpis}
            mrrGrowth={data?.charts?.mrr_growth}
            subscriptionOverview={data?.subscription_overview}
            onCardAction={handleCardAction}
          />

          <div id="revenue-charts" className="scroll-mt-4">
            <RevenueCharts charts={data?.charts} />
          </div>

          <div id="subscription-lifecycle" className="scroll-mt-4">
            <SubscriptionLifecycle lifecycle={data?.subscription_overview} />
          </div>

          {/* Tenant Revenue Ledger (placed above monitoring queues so real ledger rows are immediately accessible) */}
          <div id="revenue-ledger" className="scroll-mt-4">
            <RevenueLedger
              tenantRevenue={filteredLedger}
              hasActiveFilters={Boolean(planTier || revenueRange)}
              onSelectTenant={handleSelectTenant}
              onActionTrigger={handleLedgerAction}
            />
          </div>
        </>
      )}

      {/* Billing Queue, Risk Watch & Live Alerts */}
      {failedBilling.length > 0 ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <div id="billing-queue" className="lg:col-span-2 scroll-mt-4">
              <BillingQueue
                failedBilling={failedBilling}
                onRetryPayment={handleRetryPayment}
                onSendReminder={handleSendReminder}
                onSuspendSubscription={handleSuspendSubscription}
                onCreateFinanceTicket={handleCreateFinanceTicket}
                onOpenLedger={handleOpenLedger}
                onSelectTenant={handleSelectTenant}
              />
            </div>

            <div id="churn-prediction" className="scroll-mt-4">
              <ChurnPrediction churnRisk={churnRisk} onRetentionAction={handleRetentionAction} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <div id="failed-payments-recovery" className="lg:col-span-2 scroll-mt-4">
              <FailedPaymentsRecovery failedBilling={failedBilling} onRecoveryAction={handleRecoveryAction} />
            </div>

            <div id="finance-alerts" className="scroll-mt-4">
              <FinanceAlerts
                failedBilling={failedBilling}
                churnRisk={churnRisk}
                subscriptionOverview={data?.subscription_overview}
                onCreateTicket={handleCreateFinanceTicket}
              />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            <div id="billing-queue" className="scroll-mt-4">
              <BillingQueue
                failedBilling={failedBilling}
                onRetryPayment={handleRetryPayment}
                onSendReminder={handleSendReminder}
                onSuspendSubscription={handleSuspendSubscription}
                onCreateFinanceTicket={handleCreateFinanceTicket}
                onOpenLedger={handleOpenLedger}
                onSelectTenant={handleSelectTenant}
              />
            </div>

            <div id="churn-prediction" className="scroll-mt-4">
              <ChurnPrediction churnRisk={churnRisk} onRetentionAction={handleRetentionAction} />
            </div>

            <div id="finance-alerts" className="scroll-mt-4">
              <FinanceAlerts
                failedBilling={failedBilling}
                churnRisk={churnRisk}
                subscriptionOverview={data?.subscription_overview}
                onCreateTicket={handleCreateFinanceTicket}
              />
            </div>
          </div>

          <div id="failed-payments-recovery" className="scroll-mt-4">
            <FailedPaymentsRecovery failedBilling={failedBilling} onRecoveryAction={handleRecoveryAction} />
          </div>
        </>
      )}

      {/* Tenant Financial Side Drawer */}
      <TenantFinanceDrawer
        tenantId={selectedTenantId}
        tenantName={selectedTenantName}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onRefresh={() => loadData({ silent: true })}
      />
    </div>
  );
}
