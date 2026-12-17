import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, Check, Lock, Play, RefreshCw, UserPlus } from "lucide-react";
import clsx from "clsx";
import { apiClient as api } from "@/services/apiClient";
import { useAuthStore } from "@/store/authStore";
import CommandCenterHeader from "../components/command_center/CommandCenterHeader";
import CommandCenterKpis from "../components/command_center/CommandCenterKpis";
import ServiceHealthPanel from "../components/command_center/ServiceHealthPanel";
import RevenueInsightsPanel from "../components/command_center/RevenueInsightsPanel";
import TenantOperationsPanel from "../components/command_center/TenantOperationsPanel";
import SupportOperationsPanel from "../components/command_center/SupportOperationsPanel";
import PlatformActivityAndAlerts from "../components/command_center/PlatformActivityAndAlerts";
import RoleCommandWorkspace from "../components/command_center/RoleCommandWorkspace";
import { normalizePlatformRole } from "../config/platformRbac";
import {
  BroadcastModal,
  EmergencyLockdownModal,
  ForceLogoutModal,
  ImpersonateModal,
  InviteTenantModal,
  ResetSubscriptionModal,
} from "../components/command_center/CommandActionModals";

function Toast({ message, type = "success", onDismiss }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 3500);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <div
      role="status"
      className={clsx(
        "fixed bottom-6 right-6 z-[100] flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl text-xs font-semibold",
        type === "success"
          ? "bg-adminCard border-adminSuccess/40 text-adminSuccess"
          : "bg-adminCard border-adminDanger/40 text-adminDanger"
      )}
    >
      {type === "success" ? <Check size={15} /> : <AlertTriangle size={15} />}
      <span>{message}</span>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const normalizedRole = normalizePlatformRole(user?.role);
  const groups = Array.isArray(user?.permission_groups) ? user.permission_groups : [];
  const rawRole = String(user?.legacy_role || user?.role || "").toLowerCase();
  const isOperator = normalizedRole === "platform_superadmin";
  const isLegacyFullSupport =
    normalizedRole === "platform_support" &&
    !["platform_support_l1", "platform_support_l2"].includes(rawRole) &&
    !groups.includes("support_l1") &&
    !groups.includes("support_l2");
  const isGenericOperations =
    normalizedRole === "platform_operations" &&
    !["platform_support_manager", "platform_customer_success", "platform_sales_manager", "platform_onboarding"].includes(rawRole) &&
    !groups.some((g) => ["support_management", "customer_success", "sales", "onboarding"].includes(g));
  const isFullCommandView = isOperator || isLegacyFullSupport || isGenericOperations;

  const [timeRange, setTimeRange] = useState("30d");
  const [loadingCritical, setLoadingCritical] = useState(true);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);

  const [stats, setStats] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [revenue, setRevenue] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [warRoomMetrics, setWarRoomMetrics] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [securityKpi, setSecurityKpi] = useState(null);
  const [securityIncidents, setSecurityIncidents] = useState([]);
  const [infraIncidents, setInfraIncidents] = useState([]);

  const [activeModal, setActiveModal] = useState(null); // { type, tenantId? }
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const loadCommandCenter = useCallback(
    async ({ silent = false } = {}) => {
      if (!isFullCommandView) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoadingCritical(true);
        setLoadingHealth(true);
      }

      try {
        // Stage 1: Critical core telemetry (accessible by both operators & read-only support)
        const [dashRes, tenantsRes] = await Promise.allSettled([
          api.get(`/platform/dashboard/?range=${encodeURIComponent(timeRange)}`),
          api.get("/platform/tenants/?page_size=50"),
        ]);

        if (dashRes.status === "fulfilled") setStats(dashRes.value.data);
        if (tenantsRes.status === "fulfilled") setTenants(tenantsRes.value.data?.tenants || []);
        setLoadingCritical(false);

        // Stage 2: Secondary operational feeds (role-scoped to avoid 403s for support staff)
        const secondaryCalls = [
          api.get("/support/tickets/war_room_metrics/"),
          api.get("/platform/audit/?page_size=10"),
          ...(isOperator
            ? [
                api.get("/platform/diagnostics/health/"),
                api.get("/platform/enterprise/revenue/"),
                api.get("/platform/diagnostics/incidents/"),
                api.get("/platform/security/kpi/"),
                api.get("/platform/security/incidents/"),
              ]
            : []),
        ];

        const secResults = await Promise.allSettled(secondaryCalls);
        const [warRes, auditRes, healthRes, revRes, infraRes, secKpiRes, secIncRes] = secResults;

        if (warRes?.status === "fulfilled") setWarRoomMetrics(warRes.value.data);
        if (auditRes?.status === "fulfilled") setAuditLogs(auditRes.value.data?.logs || []);
        if (isOperator) {
          if (healthRes?.status === "fulfilled") setHealthData(healthRes.value.data);
          if (revRes?.status === "fulfilled") setRevenue(revRes.value.data);
          if (infraRes?.status === "fulfilled") setInfraIncidents(infraRes.value.data?.results || []);
          if (secKpiRes?.status === "fulfilled") setSecurityKpi(secKpiRes.value.data);
          if (secIncRes?.status === "fulfilled") setSecurityIncidents(secIncRes.value.data?.results || []);
        }
        setLastRefreshed(Date.now());
      } finally {
        setLoadingCritical(false);
        setLoadingHealth(false);
        setRefreshing(false);
      }
    },
    [isOperator, isFullCommandView, timeRange]
  );

  useEffect(() => {
    if (!isFullCommandView) return;
    loadCommandCenter({ silent: false });
  }, [isFullCommandView, loadCommandCenter]);

  if (!isFullCommandView) {
    return <RoleCommandWorkspace user={user} />;
  }

  const criticalAlertsCount =
    (healthData?.global_status?.incident_count ?? 0) +
    securityIncidents.filter((s) => Number(s.risk_score || 0) >= 85).length;

  const overallStatus =
    healthData?.global_status?.status || (stats ? "Operational" : "Unknown");

  const quickActions = [
    {
      id: "impersonate",
      label: "Impersonate Tenant",
      desc: "Audited tenant access",
      icon: Play,
      tone: "text-adminAccentStrong",
      visible: true,
    },
    {
      id: "broadcast",
      label: "Broadcast Alert",
      desc: "Notify tenant admins",
      icon: Bell,
      tone: "text-adminWarning",
      visible: isOperator,
    },
    {
      id: "reset",
      label: "Extend Subscription",
      desc: "Adjust plan expiry",
      icon: RefreshCw,
      tone: "text-adminSuccess",
      visible: isOperator,
    },
    {
      id: "logout",
      label: "Force Logout",
      desc: "Revoke tenant sessions",
      icon: Lock,
      tone: "text-adminDanger",
      visible: isOperator,
    },
    {
      id: "invite",
      label: "Invite Tenant",
      desc: "Provision workspace",
      icon: UserPlus,
      tone: "text-adminAccentStrong",
      visible: isOperator,
    },
  ].filter((a) => a.visible);

  if (loadingCritical) {
    return (
      <div className="space-y-6 max-w-[1600px] mx-auto animate-pulse" aria-busy="true" aria-label="Loading Platform Command Center">
        <div className="h-16 rounded-xl bg-adminCard border border-adminBorder" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-adminCard border border-adminBorder" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 h-64 rounded-xl bg-adminCard border border-adminBorder" />
          <div className="xl:col-span-5 h-64 rounded-xl bg-adminCard border border-adminBorder" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-10">
      {/* 1. Header & Live Telemetry Controls */}
      <CommandCenterHeader
        overallStatus={overallStatus}
        lastRefreshed={lastRefreshed}
        refreshing={refreshing}
        onRefresh={() => loadCommandCenter({ silent: true })}
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        criticalAlertCount={criticalAlertsCount}
        onOpenAlerts={() => navigate("/admin/alerts")}
        canMutate={isOperator}
        onOpenLockdown={() => setActiveModal({ type: "lockdown" })}
        onOpenInvite={() => setActiveModal({ type: "invite" })}
      />

      {/* 2. Primary Executive KPIs */}
      <CommandCenterKpis
        stats={stats}
        revenue={revenue}
        healthData={healthData}
        securityKpi={securityKpi}
        isOperator={isOperator}
        onNavigate={navigate}
      />

      {/* 3. Revenue Analytics & Live Service Health */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <RevenueInsightsPanel
            revenue={revenue}
            stats={stats}
            isOperator={isOperator}
            onNavigate={navigate}
          />
        </div>
        <div className="xl:col-span-5">
          <ServiceHealthPanel
            healthData={healthData}
            loading={loadingHealth}
            isOperator={isOperator}
            onNavigate={navigate}
          />
        </div>
      </div>

      {/* 4. Tenant Operations Table */}
      <TenantOperationsPanel
        tenants={tenants}
        canMutate={isOperator}
        onNavigate={navigate}
        onImpersonateTenant={(t) => setActiveModal({ type: "impersonate", tenantId: t.id })}
        onExtendTenant={(t) => setActiveModal({ type: "reset", tenantId: t.id })}
      />

      {/* 5. Support Operations + Administrative Quick Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <SupportOperationsPanel
            stats={stats}
            warRoomMetrics={warRoomMetrics}
            onNavigate={navigate}
          />
        </div>

        <div className="xl:col-span-5 rounded-xl border border-adminBorder bg-adminCard p-5 space-y-4">
          <div className="border-b border-adminBorder pb-3.5">
            <h2 className="text-sm font-bold text-adminText">Operator Quick Actions</h2>
            <p className="text-xs text-adminMuted">
              Guarded administrative controls — sensitive actions require explicit confirmation and audit reason.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {quickActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => setActiveModal({ type: act.id })}
                className="group rounded-lg border border-adminBorder bg-adminInput/70 hover:bg-adminElevated hover:border-adminAccentStrong/45 p-3 text-left flex items-start gap-3 transition-all cursor-pointer"
              >
                <div className="h-8 w-8 shrink-0 rounded-lg bg-adminCard border border-adminBorder flex items-center justify-center">
                  <act.icon size={15} className={act.tone} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-adminText truncate">{act.label}</p>
                  <p className="text-[11px] text-adminMuted truncate">{act.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Recent Platform Activity & Alerts/Incidents */}
      <PlatformActivityAndAlerts
        auditLogs={auditLogs}
        securityIncidents={securityIncidents}
        infraIncidents={infraIncidents}
        isOperator={isOperator}
        onNavigate={navigate}
      />

      {/* Guarded Action Modals */}
      {activeModal?.type === "impersonate" && (
        <ImpersonateModal
          tenants={tenants}
          initialTenantId={activeModal.tenantId}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
        />
      )}
      {activeModal?.type === "broadcast" && (
        <BroadcastModal
          tenants={tenants}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
        />
      )}
      {activeModal?.type === "reset" && (
        <ResetSubscriptionModal
          tenants={tenants}
          initialTenantId={activeModal.tenantId}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
          onSuccess={() => loadCommandCenter({ silent: true })}
        />
      )}
      {activeModal?.type === "logout" && (
        <ForceLogoutModal
          tenants={tenants}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
          onSuccess={() => loadCommandCenter({ silent: true })}
        />
      )}
      {activeModal?.type === "lockdown" && (
        <EmergencyLockdownModal
          tenants={tenants}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
          onSuccess={() => loadCommandCenter({ silent: true })}
        />
      )}
      {activeModal?.type === "invite" && (
        <InviteTenantModal
          onClose={() => setActiveModal(null)}
          onToast={showToast}
          onSuccess={() => loadCommandCenter({ silent: true })}
        />
      )}

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}
