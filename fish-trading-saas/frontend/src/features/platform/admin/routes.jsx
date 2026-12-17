// Platform admin routes (lazy-loaded so public/tenant bundles stay slim)
import { lazy } from "react";
import { Navigate } from "react-router-dom";
import ProtectedAdminRoute, { RequirePlatformCapability } from "./ProtectedAdminRoute";
import { PLATFORM_CAPABILITIES as C } from "./config/platformRbac";
const PlatformAdminLayout = lazy(() => import("./components/PlatformAdminLayout"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const CompaniesPage = lazy(() => import("./pages/CompaniesPage"));
const SubscriptionManagementPage = lazy(() => import("./pages/SubscriptionManagementPage"));
const SubscriptionDetailsPage = lazy(() => import("./pages/SubscriptionDetailsPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));
const SupportDeskPage = lazy(() => import("./pages/SupportDeskPage"));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage"));
const RevenueIntelligencePage = lazy(() => import("./pages/RevenueIntelligencePage"));
const DiagnosticsPage = lazy(() => import("./pages/DiagnosticsPage"));
const GrowthFunnelPage = lazy(() => import("./pages/GrowthFunnelPage"));
const AlertCenterPage = lazy(() => import("./pages/AlertCenterPage"));

const guard = (cap, element) => (
  <RequirePlatformCapability capability={cap}>{element}</RequirePlatformCapability>
);

export const adminRoutes = [
  {
    path: "/admin",
    element: <ProtectedAdminRoute />,
    children: [
      {
        path: "",
        element: <PlatformAdminLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: "dashboard", element: guard(C.COMMAND_OVERVIEW, <AdminDashboard />) },
          { path: "companies", element: guard(C.TENANT_READ, <CompaniesPage />) },
          {
            path: "subscriptions",
            element: guard([C.BILLING_READ, C.FINANCE_READ], <SubscriptionManagementPage />),
          },
          {
            path: "subscriptions/:id",
            element: guard([C.BILLING_READ, C.FINANCE_READ], <SubscriptionDetailsPage />),
          },
          { path: "users", element: guard([C.STAFF_MANAGE, C.SUPPORT_MANAGE], <UsersPage />) },
          { path: "support", element: guard(C.SUPPORT_READ, <SupportDeskPage />) },
          {
            path: "revenue",
            element: guard([C.FINANCE_READ, C.BILLING_READ], <RevenueIntelligencePage />),
          },
          {
            path: "security",
            element: guard([C.SECURITY_AUDIT_READ, C.AUDIT_READ], <AuditLogsPage />),
          },
          { path: "diagnostics", element: guard(C.DEVOPS_READ, <DiagnosticsPage />) },
          {
            path: "growth",
            element: guard([C.GROWTH_READ, C.CUSTOMER_SUCCESS_READ, C.ONBOARDING_READ], <GrowthFunnelPage />),
          },
          {
            path: "alerts",
            element: guard([C.NOTIFICATIONS_READ, C.DEVOPS_OPS], <AlertCenterPage />),
          },
        ],
      },
    ],
  },
];
