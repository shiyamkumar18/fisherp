import { apiClient } from "@/services/apiClient";

// ---- Workspace / Company Profile & Policies ----
export const fetchCompanyDetails = async () => {
  const res = await apiClient.get("/companies/details/");
  return res.data;
};

export const updateCompanyDetails = async (payload, logoFile = null) => {
  if (logoFile) {
    const formData = new FormData();
    Object.entries(payload || {}).forEach(([key, val]) => {
      if (val === undefined || val === null) return;
      if (key === "settings" && typeof val === "object") {
        formData.append("settings", JSON.stringify(val));
      } else if (typeof val !== "object") {
        formData.append(key, String(val));
      }
    });
    formData.append("logo", logoFile);
    const res = await apiClient.put("/companies/details/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  }
  const res = await apiClient.put("/companies/details/", payload);
  return res.data;
};

// ---- Staff User Accounts ----
export const fetchTenantUsers = async () => {
  const res = await apiClient.get("/auth/tenant-users/");
  return res.data;
};

export const createTenantUser = async (payload) => {
  const res = await apiClient.post("/auth/tenant-users/", payload);
  return res.data;
};

export const updateTenantUser = async (payload) => {
  const res = await apiClient.put("/auth/tenant-users/", payload);
  return res.data;
};

// ---- Organization Staff Profiles (Branch / Dept / Role links) ----
export const fetchOrganizationStaff = async () => {
  const res = await apiClient.get("/organization/staff/");
  return res.data;
};

export const createOrganizationStaff = async (payload) => {
  const res = await apiClient.post("/organization/staff/", payload);
  return res.data;
};

export const updateOrganizationStaff = async (id, payload) => {
  const res = await apiClient.patch(`/organization/staff/${id}/`, payload);
  return res.data;
};

// ---- Departments ----
export const fetchDepartments = async () => {
  const res = await apiClient.get("/organization/departments/");
  return res.data;
};

export const createDepartment = async (payload) => {
  const res = await apiClient.post("/organization/departments/", payload);
  return res.data;
};

export const updateDepartment = async (id, payload) => {
  const res = await apiClient.patch(`/organization/departments/${id}/`, payload);
  return res.data;
};

export const deleteDepartment = async (id) => {
  const res = await apiClient.delete(`/organization/departments/${id}/`);
  return res.data;
};

// ---- Branches ----
export const fetchBranches = async () => {
  const res = await apiClient.get("/organization/branches/");
  return res.data;
};

export const createBranch = async (payload) => {
  const res = await apiClient.post("/organization/branches/", payload);
  return res.data;
};

export const updateBranch = async (id, payload) => {
  const res = await apiClient.patch(`/organization/branches/${id}/`, payload);
  return res.data;
};

export const deleteBranch = async (id) => {
  const res = await apiClient.delete(`/organization/branches/${id}/`);
  return res.data;
};

// ---- Custom Organization Roles & Default Role Matrices ----
export const fetchOrganizationRoles = async () => {
  const res = await apiClient.get("/organization/roles/");
  return res.data;
};

export const createOrganizationRole = async (payload) => {
  const res = await apiClient.post("/organization/roles/", payload);
  return res.data;
};

export const updateOrganizationRole = async (id, payload) => {
  const res = await apiClient.patch(`/organization/roles/${id}/`, payload);
  return res.data;
};

export const deleteOrganizationRole = async (id) => {
  const res = await apiClient.delete(`/organization/roles/${id}/`);
  return res.data;
};

export const fetchPermissionRoleDefaults = async (dbRoleName) => {
  const res = await apiClient.get(`/permissions/roles/${encodeURIComponent(dbRoleName)}/`);
  return res.data;
};

export const fetchPermissionRegistry = async () => {
  const res = await apiClient.get("/permissions/registry/");
  return res.data;
};

export const duplicateOrganizationRole = async (id, name = null) => {
  const res = await apiClient.post(`/organization/roles/${id}/duplicate/`, name ? { name } : {});
  return res.data;
};

export const toggleOrganizationRoleActive = async (id) => {
  const res = await apiClient.post(`/organization/roles/${id}/toggle_active/`);
  return res.data;
};

export const deleteOrganizationRoleWithReassign = async (id, reassignToRoleId = null) => {
  const suffix = reassignToRoleId ? `?reassign_to_role_id=${encodeURIComponent(reassignToRoleId)}` : "";
  const res = await apiClient.delete(`/organization/roles/${id}/${suffix}`);
  return res.data;
};

// ---- Tenant Staff Invites, Sessions & Ownership Transfer ----
export const fetchTenantInvites = async () => {
  const res = await apiClient.get("/auth/tenant-invites/");
  return res.data;
};

export const sendTenantInvite = async (payload) => {
  const res = await apiClient.post("/auth/tenant-invites/", payload);
  return res.data;
};

export const resendTenantInvite = async (inviteId) => {
  const res = await apiClient.post("/auth/tenant-invites/", { action: "resend", invite_id: inviteId });
  return res.data;
};

export const revokeTenantInvite = async (inviteId) => {
  const res = await apiClient.delete(`/auth/tenant-invites/?invite_id=${encodeURIComponent(inviteId)}`);
  return res.data;
};

export const acceptTenantInvite = async (payload) => {
  const res = await apiClient.post("/auth/tenant-invites/accept/", payload);
  return res.data;
};

export const transferOrganizationOwnership = async (targetUserId) => {
  const res = await apiClient.post("/auth/transfer-ownership/", { target_user_id: targetUserId });
  return res.data;
};

export const revokeTenantUserSessions = async (userId) => {
  const res = await apiClient.post("/auth/tenant-users/revoke-sessions/", { user_id: userId });
  return res.data;
};

// ---- Approval Workflows & Pending Records ----
export const fetchApprovalWorkflows = async () => {
  const res = await apiClient.get("/organization/approval-workflows/");
  return res.data;
};

export const createApprovalWorkflow = async (payload) => {
  const res = await apiClient.post("/organization/approval-workflows/", payload);
  return res.data;
};

export const updateApprovalWorkflow = async (id, payload) => {
  const res = await apiClient.patch(`/organization/approval-workflows/${id}/`, payload);
  return res.data;
};

export const deleteApprovalWorkflow = async (id) => {
  const res = await apiClient.delete(`/organization/approval-workflows/${id}/`);
  return res.data;
};

export const fetchApprovalRecords = async () => {
  const res = await apiClient.get("/organization/approval-records/");
  return res.data;
};

export const approveApprovalRecord = async (id, comments = "") => {
  const res = await apiClient.post(`/organization/approval-records/${id}/approve/`, { comments });
  return res.data;
};

export const rejectApprovalRecord = async (id, comments = "") => {
  const res = await apiClient.post(`/organization/approval-records/${id}/reject/`, { comments });
  return res.data;
};

// ---- Enterprise Audit Logs ----
export const fetchAuditTrail = async ({
  page = 1,
  action = "",
  module = "",
  user = "",
  search = "",
} = {}) => {
  const params = new URLSearchParams();
  params.set("page", String(page));
  if (action) params.set("action", action);
  if (module) params.set("module", module);
  if (user) params.set("user", String(user));
  if (search) params.set("search", search);
  const res = await apiClient.get(`/audit/timeline/?${params.toString()}`);
  return res.data;
};

export const unwrapResults = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};
