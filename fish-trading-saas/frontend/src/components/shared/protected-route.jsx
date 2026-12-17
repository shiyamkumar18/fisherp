import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { canAccessRoute } from "@/utils/permissions";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";

export default function ProtectedRoute({ children }) {
  const { user, token, impersonation } = useAuthStore();
  const location = useLocation();
  const session = token ? { user } : null;

  if (!session) return <Navigate to="/login" replace />;

  const isRawPlatformStaff =
    !impersonation && Boolean(session.user?.is_platform_user || isPlatformStaffRole(session.user?.role));
  if (isRawPlatformStaff && !location.pathname.startsWith("/dashboard/profile")) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const role = impersonation?.role || (impersonation ? "tenant_admin" : (session.user?.role || "customer"));
  if (!canAccessRoute(role, location.pathname, impersonation ? null : session.user)) {
    // If they have an invalid role (e.g. from a previous caching bug), force logout to self-heal
    if (role === "customer") {
      useAuthStore.getState().logout();
      return <Navigate to="/login" replace />;
    }
    return <Navigate to={isRawPlatformStaff ? "/admin/dashboard" : "/dashboard"} replace />;
  }

  return children;
}
