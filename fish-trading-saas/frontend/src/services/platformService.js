import { apiClient } from "@/services/apiClient";
import { useAuthStore } from "@/store/authStore";

export const platformService = {
  // Fetch SaaS KPIs and stats
  getDashboardOverview: async () => {
    const res = await apiClient.get("/platform/dashboard/");
    return res.data;
  },

  // Fetch all tenants with search, status filter, and pagination
  getTenants: async (params = {}) => {
    const res = await apiClient.get("/platform/tenants/", { params });
    return res.data;
  },

  // Suspend or activate a tenant
  suspendTenant: async (tenantId, action, reason) => {
    const res = await apiClient.post(`/platform/tenants/${tenantId}/suspend/`, {
      action,
      reason,
    });
    return res.data;
  },

  // Extend a tenant's subscription duration
  extendSubscription: async (tenantId, days, reason) => {
    const res = await apiClient.post(`/platform/subscriptions/${tenantId}/extend/`, {
      days,
      reason,
    });
    return res.data;
  },

  // Start impersonation and persist the session for tenant routes and the exit banner.
  startTenantImpersonation: async (tenantId, reason) => {
    let data;
    try {
      const res = await apiClient.post(`/platform/impersonate/${tenantId}/start/`, {
        reason,
      });
      data = res.data;
    } catch (error) {
      if (error?.status !== 400) throw error;

      const status = await apiClient.get("/platform/impersonate/status/");
      if (
        !status.data?.is_impersonating ||
        String(status.data.tenant?.id) !== String(tenantId)
      ) {
        throw error;
      }
      data = status.data;
    }

    const tenant = data.tenant || {};
    useAuthStore.getState().setImpersonation({
      ...data,
      log_id: data.impersonation_id || data.log_id || null,
      tenant_id: tenant.id || data.tenant_id,
      tenant_name: tenant.name || data.tenant_name,
      tenant_slug: tenant.slug || data.tenant_slug,
      role: data.role || "tenant_admin",
    });
    return data;
  },

  // Fetch platform-wide audit logs
  getAuditLogs: async (params = {}) => {
    const res = await apiClient.get("/platform/audit/", { params });
    return res.data;
  },
};
