import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/shared/protected-route";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";
import Skeleton from "@/components/ui/skeleton";
import { adminRoutes } from "@/features/platform/admin/routes";

const AppLayout = lazy(() => import("@/layouts/app-layout"));

const LoginPage = lazy(() => import("@/features/platform/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/features/platform/auth/pages/RegisterPage"));
const AuthCallback = lazy(() => import("@/features/platform/auth/pages/AuthCallback"));
const AcceptInvitePage = lazy(() => import("@/features/platform/auth/pages/AcceptInvitePage"));
const LandingPage = lazy(() => import("@/features/core/landing/pages/LandingPage"));
const DashboardPage = lazy(() => import("@/features/business/dashboard/pages/DashboardPage"));
const HomePortal = lazy(() => import("@/features/business/dashboard/pages/HomePortal"));

function DashboardRoot() {
  const { user, impersonation } = useAuthStore();
  const isPlatformStaff =
    Boolean(user?.is_platform_user || isPlatformStaffRole(user?.role)) && !impersonation;
  if (isPlatformStaff) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  const isSimple = localStorage.getItem("is_simple_ux") === "true";
  return isSimple ? <HomePortal /> : <DashboardPage />;
}
const OrdersPage = lazy(() => import("@/features/business/orders/pages/OrdersPage"));
const ProductsPage = lazy(() => import("@/features/business/products/pages/ProductsPage"));
const SalesPage = lazy(() => import("@/features/business/sales/pages/SalesPage"));
const PurchasesPage = lazy(() => import("@/features/business/purchases/pages/PurchasesPage"));
const PurchaseDetailPage = lazy(() => import("@/features/business/purchases/pages/PurchaseDetailPage"));
const SaleDetailPage = lazy(() => import("@/features/business/sales/pages/SaleDetailPage"));
const InventoryPage = lazy(() => import("@/features/business/inventory/pages/InventoryPage"));
const SuppliersPage = lazy(() => import("@/features/business/suppliers/pages/SuppliersPage"));
const CustomersPage = lazy(() => import("@/features/business/customers/pages/CustomersPage"));
const PaymentsPage = lazy(() => import("@/features/business/payments/pages/PaymentsPage"));
const PaymentDetailPage = lazy(() => import("@/features/business/payments/pages/PaymentDetailPage"));
const ReportsPage = lazy(() => import("@/features/business/reports/pages/ReportsPage"));
const ProfilePage = lazy(() => import("@/features/platform/profile/pages/ProfilePage"));
const SettingsPage = lazy(() => import("@/features/platform/settings/pages/SettingsPage"));
const TenantSupportPage = lazy(() => import("@/features/platform/support/pages/TenantSupportPage"));
const NotFoundPage = lazy(() => import("@/features/core/errors/pages/NotFoundPage"));

function Fallback() {
  return (
    <div className="p-6">
      <Skeleton className="h-8 w-56" />
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[...Array(4)].map((_, idx) => <Skeleton key={idx} className="h-24" />)}
      </div>
    </div>
  );
}

export default function App() {
  const { hydrate } = useAuthStore();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const root = document.documentElement;
    let saved = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {
      saved = null;
    }

    const useLight =
      saved === "light" ||
      (saved === "system" &&
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-color-scheme: light)").matches);

    if (useLight) {
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    } else {
      root.classList.add("dark");
      root.style.colorScheme = "dark";
      if (!saved) {
        try {
          localStorage.setItem("theme", "dark");
        } catch {
          // Ignore storage restrictions.
        }
      }
    }
  }, []);

  return (
    <ToastProvider>
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <ErrorBoundary>
                  <AppLayout />
                </ErrorBoundary>
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardRoot />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="sales/new" element={<SaleDetailPage />} />
            <Route path="sales/:id" element={<SaleDetailPage />} />
            <Route path="purchases" element={<PurchasesPage />} />
            <Route path="purchases/new" element={<PurchaseDetailPage />} />
            <Route path="purchases/:id" element={<PurchaseDetailPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="suppliers" element={<SuppliersPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="payments/:id" element={<PaymentDetailPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="support" element={<TenantSupportPage />} />
          </Route>
          
          {/* Map Admin Routes */}
          {adminRoutes.map((route, i) => (
            <Route key={i} path={route.path} element={route.element}>
              {route.children?.map((child, j) => (
                <Route key={j} path={child.path} element={child.element}>
                  {child.children?.map((sub, k) => (
                    <Route key={k} path={sub.path} element={sub.element} />
                  ))}
                </Route>
              ))}
            </Route>
          ))}

          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes>
      </Suspense>
    </ToastProvider>
  );
}
