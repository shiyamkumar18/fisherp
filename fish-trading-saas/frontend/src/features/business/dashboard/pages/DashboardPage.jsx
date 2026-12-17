import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { BusinessDashboard } from "@/components/dashboard/tenant/BusinessDashboard";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";

export default function DashboardPage() {
  const { user, impersonation } = useAuthStore();
  const isPlatformStaff =
    Boolean(user?.is_platform_user || isPlatformStaffRole(user?.role)) && !impersonation;

  if (isPlatformStaff) {
    // Redirect non-impersonating platform users to the Enterprise Platform Console
    return <Navigate to="/admin/dashboard" replace />;
  }

  return <BusinessDashboard />;
}
