/**
 * Authentication API service for FisherP (credentials, 2FA, and Google OAuth 2.0).
 */

import { apiClient } from "@/services/apiClient";
import { config } from "@/config";

export const toSession = (data) => {
  const rawRole = data.role || data.user?.role || "customer";
  const normalizedRole =
    rawRole === "platform_operator" || rawRole === "platform_maintainer" || rawRole === "platform_super_admin"
      ? "platform_superadmin"
      : rawRole;
  const platformCaps = Array.isArray(data.platform_capabilities)
    ? data.platform_capabilities
    : Array.isArray(data.user?.platform_capabilities)
    ? data.user.platform_capabilities
    : undefined;
  const permissionGroups = Array.isArray(data.permission_groups)
    ? data.permission_groups
    : Array.isArray(data.user?.permission_groups)
    ? data.user.permission_groups
    : [];
  const modulePermissions =
    data.module_permissions || data.user?.module_permissions || undefined;
  const scopeType = data.scope_type || data.user?.scope_type || undefined;
  const assignedBranchIds = Array.isArray(data.assigned_branch_ids)
    ? data.assigned_branch_ids
    : Array.isArray(data.user?.assigned_branch_ids)
    ? data.user.assigned_branch_ids
    : [];

  return {
    access: data.access,
    refresh: data.refresh,
    user: {
      id: data.user_id || data.user?.id,
      email: data.email || data.user?.email,
      username: data.username || data.user?.username,
      role: normalizedRole,
      permission_groups: permissionGroups,
      ...(scopeType ? { scope_type: scopeType } : {}),
      assigned_branch_ids: assignedBranchIds,
      ...(modulePermissions ? { module_permissions: modulePermissions } : {}),
      is_owner: Boolean(data.is_owner ?? data.user?.is_owner ?? normalizedRole === "owner"),
      is_tenant_admin: Boolean(
        data.is_tenant_admin ??
          data.user?.is_tenant_admin ??
          (normalizedRole === "owner" || normalizedRole === "organization_admin" || normalizedRole === "tenant_admin")
      ),
      is_platform_user: Boolean(
        data.is_platform_user ?? data.user?.is_platform_user ?? String(normalizedRole).startsWith("platform_")
      ),
      ...(platformCaps ? { platform_capabilities: platformCaps } : {}),
      company_name: data.company_name || data.user?.company?.name || null,
      tenant_slug: data.tenant_slug || data.user?.company?.slug || null,
    },
  };
};

export const normalizeGoogleAuthOutcome = (data) => {
  if (data.requires_2fa) {
    return {
      requiresTwoFactor: true,
      challengeToken: data.challenge_token,
      message: data.message,
    };
  }
  if (data.requires_tenant_selection) {
    return {
      requiresTenantSelection: true,
      tenantSelectionToken: data.tenant_selection_token,
      tenants: data.tenants || [],
      message: data.message,
    };
  }
  if (data.requires_account_link) {
    return {
      requiresAccountLink: true,
      linkToken: data.link_token,
      email: data.email,
      message: data.message,
    };
  }
  if (data.no_tenant_membership) {
    return {
      noTenantMembership: true,
      email: data.email,
      firstName: data.first_name || "",
      lastName: data.last_name || "",
      message: data.message,
    };
  }
  return {
    authenticated: true,
    session: toSession(data),
  };
};

export const getGoogleLoginUrl = ({ companyName = "", redirectUri } = {}) => {
  const params = new URLSearchParams();
  const targetCallback =
    redirectUri ||
    (typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : "/auth/callback");
  params.set("redirect_uri", targetCallback);
  if (companyName && companyName.trim()) {
    params.set("company_name", companyName.trim());
  }
  const baseUrl = String(config.apiBaseUrl || "/api").replace(/\/$/, "");
  return `${baseUrl}/auth/google/?${params.toString()}`;
};

export const loginUser = async ({ email, password, company_name }) => {
  const body = { email, password };
  if (company_name) {
    body.company_name = company_name;
  }

  const response = await apiClient.post("/auth/login/", body);
  const data = response.data;

  if (data.requires_2fa) {
    return {
      requiresTwoFactor: true,
      challengeToken: data.challenge_token,
    };
  }

  return toSession(data);
};

export const verifyTwoFactorLogin = async (challengeToken, code) => {
  const response = await apiClient.post("/auth/2fa/login/verify/", {
    challenge_token: challengeToken,
    code,
  });
  return toSession(response.data);
};

export const exchangeGoogleOAuthCode = async (oauthCode) => {
  const response = await apiClient.post("/auth/google/exchange/", {
    oauth_code: oauthCode,
  });
  return normalizeGoogleAuthOutcome(response.data);
};

export const selectGoogleTenant = async ({ tenantSelectionToken, companyId }) => {
  const response = await apiClient.post("/auth/google/select-tenant/", {
    tenant_selection_token: tenantSelectionToken,
    company_id: companyId,
  });
  return normalizeGoogleAuthOutcome(response.data);
};

export const linkGoogleAccount = async ({ linkToken, password }) => {
  const response = await apiClient.post("/auth/google/link/", {
    link_token: linkToken,
    password,
  });
  return normalizeGoogleAuthOutcome(response.data);
};

export const logoutUser = async (refresh) => {
  if (!refresh) return;

  try {
    await apiClient.post("/auth/logout/", { refresh });
  } catch {
    // Ignore logout API failures and clear local session regardless.
  }
};
