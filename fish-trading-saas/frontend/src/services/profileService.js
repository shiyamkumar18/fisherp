import { apiClient } from "@/services/apiClient";
import { config } from "@/config";

const profileMock = {
  id: 1,
  username: "john_trader",
  email: "john@fisherp.com",
  role: "trader",
  role_display: "Trader",
  company: "Sunrise Seafood Co.",
  schema_name: "sunrise-seafood",
  two_factor_enabled: false,
  is_platform_user: false,
};

export const fetchProfile = async () => {
  if (config.useMocks) return profileMock;
  const response = await apiClient.get("/auth/profile/");
  return response.data;
};

export const updateProfile = async (patch) => {
  if (config.useMocks) return { ...profileMock, ...patch };
  const response = await apiClient.patch("/auth/profile/", patch);
  return response.data;
};

export const changePassword = async ({ old_password, new_password }) => {
  const response = await apiClient.post("/auth/change-password/", {
    old_password,
    new_password,
  });
  return response.data;
};

export const setupTwoFactor = async () => {
  const response = await apiClient.post("/auth/2fa/setup/");
  return response.data;
};

export const verifyTwoFactor = async (code) => {
  const response = await apiClient.post("/auth/2fa/verify/", { code });
  return response.data;
};

export const disableTwoFactor = async (password) => {
  const response = await apiClient.post("/auth/2fa/disable/", { password });
  return response.data;
};

export const fetchSessions = async () => {
  const response = await apiClient.get("/auth/sessions/");
  return response.data;
};

export const revokeSession = async (sessionId) => {
  const response = await apiClient.delete("/auth/sessions/", {
    data: { session_id: sessionId },
  });
  return response.data;
};

export const fetchMyAuditTimeline = async ({
  page = 1,
  action = "",
  module = "",
  search = "",
  user = "",
  pageSize = "",
} = {}) => {
  const params = new URLSearchParams();
  if (page) params.set("page", String(page));
  if (pageSize) params.set("page_size", String(pageSize));
  if (action) params.set("action", action);
  if (module) params.set("module", module);
  if (search) params.set("search", search);
  if (user) params.set("user", String(user));
  const response = await apiClient.get(`/audit/timeline/?${params.toString()}`);
  return response.data;
};

export const fetchPermissionsRoles = async () => {
  const response = await apiClient.get("/permissions/roles/");
  return response.data;
};
