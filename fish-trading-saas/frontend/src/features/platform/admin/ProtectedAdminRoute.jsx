import React from "react";
import { Navigate, Outlet, Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import {
  getPlatformRoleMeta,
  hasPlatformCapability,
  isPlatformStaffRole,
} from "./config/platformRbac";

export function RequirePlatformCapability({ capability, children }) {
  const { user } = useAuthStore();
  if (hasPlatformCapability(user, capability)) {
    return children;
  }
  const roleMeta = getPlatformRoleMeta(user?.role);
  return (
    <div className="max-w-xl mx-auto mt-12 rounded-2xl border border-adminBorder bg-adminCard p-7 text-center shadow-xl">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-adminDanger/15 border border-adminDanger/30 text-adminDanger">
        <ShieldAlert size={22} />
      </div>
      <h2 className="text-lg font-bold text-adminText">Access Restricted</h2>
      <p className="mt-2 text-xs leading-relaxed text-adminMuted">
        Your active platform role (<span className="font-semibold text-adminAccentStrong">{roleMeta.label}</span>)
        does not include permission for this operational module. Direct URL navigation is enforced
        by RBAC.
      </p>
      <div className="mt-5">
        <Link
          to="/admin/dashboard"
          className="inline-flex items-center justify-center rounded-lg bg-adminAccentStrong px-4 py-2 text-xs font-bold text-adminCtaText hover:bg-adminAccent transition-colors"
        >
          Return to Authorized Workspace
        </Link>
      </div>
    </div>
  );
}

export default function ProtectedAdminRoute() {
  const { user, impersonation } = useAuthStore();

  const isPlatformStaff = Boolean(
    user?.is_platform_user || isPlatformStaffRole(user?.role)
  );

  // Allow access only if they are platform staff and NOT currently impersonating a tenant.
  // If they are impersonating, they should be in the tenant UI (/dashboard).
  if (!user || !isPlatformStaff || impersonation) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}
