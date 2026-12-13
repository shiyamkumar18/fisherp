import React, { useEffect, useState } from "react";
import { api } from "@/services/core/apiClient";
import { Activity } from "lucide-react";
import { useToast } from "@/components/shared/toast-provider";

// Import Modular Subcomponents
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

  // Filters State
  const [planTier, setPlanTier] = useState("");
  const [revenueRange, setRevenueRange] = useState("");

  // Drawer State
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const [selectedTenantName, setSelectedTenantName] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { push: toast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [revRes, failedRes, tenantRes, churnRes] = await Promise.all([
        api.get("/platform/enterprise/revenue/"),
        api.get("/platform/enterprise/billing/failed/"),
        api.get("/platform/enterprise/revenue/tenants/"),
        api.get("/platform/enterprise/churn/prediction/")
      ]);
      setData(revRes.data);
      setFailedBilling(failedRes.data.results || []);
      setTenantRevenue(tenantRes.data.results || []);
      setChurnRisk(churnRes.data.results || []);
    } catch (error) {
      toast({ message: "Failed to sync finance analytics", variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Action Handlers
  const handleRetryPayment = async (subId) => {
    try {
      await api.post(`/platform/enterprise/billing/failed/`, { action: 'retry', subscription_id: subId });
      toast({ message: "Failed-payment status cleared. No charge was initiated." });
      loadData();
    } catch {
      toast({ message: "Retry operation failed", variant: "error" });
    }
  };

  const handleSendReminder = async (subId, tenantName, tenantId) => {
    try {
      await api.post('/platform/notifications/broadcast/', {
        title: "Billing Alert: Action Required",
        message: `Outstanding payment retry is scheduled for subscription reference: ${subId} (Tenant: ${tenantName}). Please check your billing information.`,
        priority: "high",
        alert_type: "billing",
        audience: tenantId ? `tenant_${tenantId}` : "all"
      });
      toast({ message: `Tenant notification sent to ${tenantName}`, variant: "success" });
    } catch {
      toast({ message: "Failed to dispatch dunning reminder notice", variant: "error" });
    }
  };

  const handleSuspendSubscription = async (subId, tenantName) => {
    try {
      await api.post('/platform/subscriptions/', { subscription_id: subId, action: 'suspend' });
      toast({ message: `Subscription suspended for ${tenantName}. Access revoked.`, variant: "info" });
      loadData();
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
      await api.post('/support/tickets/', {
        subject: `Billing Audit: Failed collections for ${tenantName}`,
        description: `Automated finance mitigation support ticket created due to recurring dunning card failures on subscription reference: ${subId}.`,
        priority: 'high',
        severity: 'high',
        category: 'billing',
        tenant_id: parseInt(tenantId, 10)
      });
      toast({ message: `Mitigation support ticket created for ${tenantName}. Assigned to Billing.`, variant: "success" });
    } catch {
      toast({ message: "Failed to create mitigation ticket", variant: "error" });
    }
  };

  const handleLedgerAction = async (actionType, tenantName, tenantId, subId) => {
    if (actionType === 'billing') {
      handleSelectTenant(tenantId, tenantName);
    } else if (actionType === 'suspend') {
      if (subId) {
        await handleSuspendSubscription(subId, tenantName);
      } else {
        toast({ message: "No active subscription reference found to suspend", variant: "warning" });
      }
    } else if (actionType === 'ticket') {
      await handleCreateFinanceTicket(subId || 'N/A', tenantName, tenantId);
    }
  };

  const handleRecoveryAction = async (actionKey, subId, tenantName, tenantId) => {
    if (actionKey === 'manual_retry') {
      await handleRetryPayment(subId);
    } else if (actionKey === 'email_reminder' || actionKey === 'sms_reminder') {
      await handleSendReminder(subId, tenantName, tenantId);
    } else if (actionKey === 'blacklist') {
      try {
        await api.post('/platform/subscriptions/', { subscription_id: subId, action: 'suspend' });
        toast({ message: `Risk mitigation: blacklist and suspend executed for ${tenantName}`, variant: "info" });
        loadData();
      } catch {
        toast({ message: "Failed to blacklist tenant", variant: "error" });
      }
    } else if (actionKey === 'mark_resolved') {
      try {
        await api.post(`/platform/enterprise/billing/failed/`, { action: 'retry', subscription_id: subId });
        toast({ message: `Dunning Recovery logs resolved for ${tenantName}`, variant: "success" });
        loadData();
      } catch {
        toast({ message: "Failed to resolve logs", variant: "error" });
      }
    } else {
      toast({ message: `Recovery action "${actionKey}" is not supported by the backend.`, variant: "warning" });
    }
  };

  const handleRetentionAction = async (actionKey, tenantName, tenantId) => {
    try {
      if (actionKey === 'notify') {
        await api.post('/platform/notifications/broadcast/', {
          title: "Subscription follow-up",
          message: "Please review your subscription renewal and payment settings.",
          priority: "medium",
          alert_type: "billing",
          audience: `tenant_${tenantId}`
        });
        toast({ message: `Subscription follow-up notification sent to ${tenantName}`, variant: "success" });
      } else if (actionKey === 'contact') {
        if (!tenantId) {
          toast({ message: "Cannot create a support ticket without a tenant ID.", variant: "error" });
          return;
        }
        await api.post('/support/tickets/', {
          subject: `Churn Prevention: Outbound Customer Success Contact - ${tenantName}`,
          description: `Outbound CSM ticket created for churn risk mitigation. Customer is flagged at risk. Please initiate contact call.`,
          priority: 'medium',
          severity: 'medium',
          category: 'technical',
          tenant_id: parseInt(tenantId, 10)
        });
        toast({ message: `Outbound Customer Success ticket created for ${tenantName}`, variant: "success" });
      }
    } catch {
      toast({ message: "Failed to process retention action", variant: "error" });
    }
  };

  const handleOpenLedger = (tenantIdVal) => {
    setSelectedTenantId(tenantIdVal);
    setSelectedTenantName("Selected Tenant");
    setDrawerOpen(true);
  };

  const handleSelectTenant = (id, name) => {
    setSelectedTenantId(id);
    setSelectedTenantName(name);
    setDrawerOpen(true);
  };

  const handleCardAction = (actionId) => {
    if (actionId === 'breakdown') {
      document.getElementById('revenue-charts')?.scrollIntoView({ behavior: 'smooth' });
    } else if (actionId === 'ledger') {
      document.getElementById('revenue-ledger')?.scrollIntoView({ behavior: 'smooth' });
    } else if (actionId === 'queue') {
      document.getElementById('billing-queue')?.scrollIntoView({ behavior: 'smooth' });
    } else if (actionId === 'churn_analysis') {
      document.getElementById('churn-prediction')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center h-[70vh]">
        <div className="flex flex-col items-center gap-3">
          <Activity className="animate-spin text-indigo-500 w-8 h-8" />
          <span className="text-xs text-slate-500 font-medium">Loading platform finance analytics...</span>
        </div>
      </div>
    );
  }

  // Frontend local filters
  const filteredLedger = tenantRevenue.filter(item => {
    if (planTier && item.tier !== planTier) return false;
    if (revenueRange) {
      if (revenueRange === 'under_25' && item.mrr >= 25000) return false;
      if (revenueRange === '25_50' && (item.mrr < 25000 || item.mrr > 50000)) return false;
      if (revenueRange === 'over_50' && item.mrr <= 50000) return false;
    }
    return true;
  });

  const handleExport = () => {
    if (!filteredLedger.length) {
      toast({ message: "There are no tenant revenue rows to export.", variant: "warning" });
      return;
    }
    const columns = [...new Set(filteredLedger.flatMap((item) => Object.keys(item)))];
    const cell = (value) => {
      const raw = String(value ?? "");
      const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [
      columns.map(cell).join(","),
      ...filteredLedger.map((item) => columns.map((column) => cell(item[column])).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tenant-revenue.csv";
    link.click();
    URL.revokeObjectURL(url);
    toast({ message: "Filtered tenant revenue exported as CSV." });
  };

  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto custom-scrollbar">
      
      {/* Top Filter and Export Bar */}
      <RevenueFilters
        planTier={planTier}
        setPlanTier={setPlanTier}
        revenueRange={revenueRange}
        setRevenueRange={setRevenueRange}
        onExport={handleExport}
      />

      {/* KPI Cards */}
      <RevenueKpiCards kpis={data?.executive_kpis} onCardAction={handleCardAction} />

      {/* Charts Grid */}
      <div id="revenue-charts">
        <RevenueCharts charts={data?.charts} mrr={data?.executive_kpis?.mrr} />
      </div>

      {/* Subscription Lifecycle Funnel */}
      <div id="subscription-lifecycle">
        <SubscriptionLifecycle
          lifecycle={data?.subscription_overview}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Actionable Billing Queue */}
        <div id="billing-queue" className="lg:col-span-2">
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

        {/* AI Churn Prediction */}
        <div id="churn-prediction">
          <ChurnPrediction churnRisk={churnRisk} onRetentionAction={handleRetentionAction} />
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Failed Payment Recovery Center */}
        <div id="failed-payments-recovery" className="lg:col-span-2">
          <FailedPaymentsRecovery failedBilling={failedBilling} onRecoveryAction={handleRecoveryAction} />
        </div>

        {/* Finance Alert Center */}
        <div id="finance-alerts">
          <FinanceAlerts />
        </div>

      </div>

      {/* Tenant Revenue Ledger Directory */}
      <div id="revenue-ledger">
        <RevenueLedger
          tenantRevenue={filteredLedger}
          onSelectTenant={handleSelectTenant}
          onActionTrigger={handleLedgerAction}
        />
      </div>

      {/* Tenant Financial Side Drawer */}
      <TenantFinanceDrawer
        tenantId={selectedTenantId}
        tenantName={selectedTenantName}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />

    </div>
  );
}
