import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PlatformAdminLayout from "../components/PlatformAdminLayout";
import AdminDashboard from "../pages/AdminDashboard";
import DashboardPage from "@/features/business/dashboard/pages/DashboardPage";
import LoginPage from "@/features/platform/auth/pages/LoginPage";
import ProtectedRoute from "@/components/shared/protected-route";
import { RequirePlatformCapability } from "../ProtectedAdminRoute";
import { PLATFORM_CAPABILITIES as C } from "../config/platformRbac";
import { useAuthStore } from "@/store/authStore";
import { apiClient } from "@/services/apiClient";
import { loginUser } from "@/services/authService";
import { ToastProvider } from "@/components/shared/toast-provider";

vi.mock("@/services/apiClient", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("@/services/authService", () => ({
  logoutUser: vi.fn().mockResolvedValue({}),
  loginUser: vi.fn(),
  verifyTwoFactorLogin: vi.fn(),
  getGoogleLoginUrl: vi.fn(() => "/api/auth/google/"),
}));

const SPECIALIZED_ROLES = [
  { role: "platform_devops", heading: /Infrastructure & Reliability Operations/i, navPresent: "Diagnostics", navHidden: "Revenue Analytics" },
  { role: "platform_finance", heading: /Finance & Revenue Reconciliation/i, navPresent: "Revenue Analytics", navHidden: "Diagnostics" },
  { role: "platform_billing", heading: /Subscription Billing & Dunning Desk/i, navPresent: "Subscriptions", navHidden: "Staff Operations" },
  { role: "platform_support_manager", heading: /Support Operations & SLA Oversight/i, navPresent: "Staff Operations", navHidden: "Diagnostics" },
  { role: "platform_customer_success", heading: /Customer Health & Retention Workspace/i, navPresent: "Growth Funnel", navHidden: "Revenue Analytics" },
  { role: "platform_sales_manager", heading: /Acquisition Funnel & Plan Pipeline/i, navPresent: "Growth Funnel", navHidden: "Support Command" },
  { role: "platform_onboarding", heading: /Tenant Onboarding Command/i, navPresent: "Growth Funnel", navHidden: "Security & Audit" },
  { role: "platform_support_l2", heading: /Technical Escalations Desk \(L2\)/i, navPresent: "Diagnostics", navHidden: "Revenue Analytics" },
  { role: "platform_support_l1", heading: /First-Line Support Desk \(L1\)/i, navPresent: "Support Command", navHidden: "Diagnostics" },
];

describe("Platform Roles RBAC, Login Redirect & Role Dashboards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/platform/health/")) return Promise.resolve({ data: { status: "operational" } });
      if (url.includes("/platform/dashboard/")) return Promise.resolve({ data: { total_tenants: 4, active_tenants: 3, trial_tenants: 1, mrr: 499 } });
      if (url.includes("/platform/tenants/")) return Promise.resolve({ data: { tenants: [{ id: 1, name: "Ocean Demo", slug: "ocean-demo", subscription_status: "active" }] } });
      if (url.includes("/platform/diagnostics/health/")) {
        return Promise.resolve({
          data: {
            global_status: { status: "Operational", incident_count: 0 },
            kpis: { api_cpu_pct: 12, ram_usage_pct: 40, ram_detail: "4GB / 10GB" },
            services_health: [{ name: "PostgreSQL", status: "Operational", response_time_ms: 2.1 }],
          },
        });
      }
      if (url.includes("/platform/diagnostics/incidents/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/diagnostics/jobs/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/error-tracking/")) return Promise.resolve({ data: { error_rate_7_days: 0, total_errors_7_days: 0 } });
      if (url.includes("/platform/backup-status/")) return Promise.resolve({ data: { status: "healthy", retention_days: 30 } });
      if (url.includes("/platform/enterprise/revenue/tenants/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/enterprise/revenue/")) return Promise.resolve({ data: { executive_kpis: { mrr: 499, arr: 5988, net_revenue: 1500, churn_rate: 0, arpu: 166.3 }, subscription_overview: { active: 3, expiring_soon: 0 } } });
      if (url.includes("/platform/enterprise/billing/failed/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/enterprise/churn/prediction/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/billing-history/")) return Promise.resolve({ data: { billing_history: [] } });
      if (url.includes("/platform/subscriptions/")) return Promise.resolve({ data: { subscriptions: [] } });
      if (url.includes("/platform/tiers/")) return Promise.resolve({ data: { tiers: [] } });
      if (url.includes("/support/tickets/war_room_metrics/")) return Promise.resolve({ data: { open_tickets: 2, breached_tickets: 0, critical_tickets: 1, escalated_tickets: 0, active_agents: 3, agents: [] } });
      if (url.includes("/support/tickets/")) return Promise.resolve({ data: [{ id: 10, ticket_number: "TCK-10", subject: "Ice storage sync", priority: "high", status: "open", tenant_name: "Ocean Demo" }] });
      if (url.includes("/platform/staff/kpis/")) return Promise.resolve({ data: { kpis: { support_health: { value: "2 Open", sub: "100% SLA" } } } });
      if (url.includes("/platform/staff/directory/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/growth/kpis/")) return Promise.resolve({ data: { kpis: { total_tenants: { value: 4, sub: "1 new" }, new_signups: { value: 1, sub: "0 prior" }, active_paying: { value: 2, sub: "of 3" }, churn_risk: { value: 0, sub: "0 expiring" } } } });
      if (url.includes("/platform/growth/funnel/")) return Promise.resolve({ data: { funnel: [{ stage: "Registered", value: 4, conversion: "100%" }] } });
      if (url.includes("/platform/growth/plans/")) return Promise.resolve({ data: { results: [{ plan: "Pro", tenants: 2, mrr: 398 }] } });
      if (url.includes("/platform/growth/kanban/")) return Promise.resolve({ data: { board: { onboarding: [] } } });
      if (url.includes("/platform/growth/tenants/")) return Promise.resolve({ data: { results: [] } });
      if (url.includes("/platform/growth/actions/")) return Promise.resolve({ data: { actions: [] } });
      return Promise.resolve({ data: {} });
    });
  });

  it("allows LoginPage sign-in and routes specialized platform roles to /admin/dashboard", async () => {
    loginUser.mockResolvedValue({
      access: "jwt-devops",
      refresh: "ref-devops",
      user: { id: 3, username: "platform_devops_demo", email: "platform_devops_demo@demo.fisherp.invalid", role: "platform_devops", is_platform_user: true },
    });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin/dashboard" element={<div>Admin DevOps Route</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.change(screen.getByLabelText(/Email or username/i), {
      target: { value: "platform_devops_demo@demo.fisherp.invalid" },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: "demo-test-input" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(await screen.findByText("Admin DevOps Route")).toBeInTheDocument();
  });

  it.each(SPECIALIZED_ROLES)(
    "renders dedicated dashboard and capability-filtered navigation for $role",
    async ({ role, heading, navPresent, navHidden }) => {
      useAuthStore.setState({
        session: { access: `jwt-${role}` },
        user: { id: 99, username: `${role}_demo`, role, is_platform_user: true },
        token: `jwt-${role}`,
        impersonation: null,
        entitlements: [],
      });

      render(
        <ToastProvider>
          <MemoryRouter initialEntries={["/admin/dashboard"]}>
            <Routes>
              <Route path="/admin" element={<PlatformAdminLayout />}>
                <Route path="dashboard" element={<AdminDashboard />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      );

      await waitFor(() => expect(screen.getByText(heading)).toBeInTheDocument());
      expect(screen.getByText(navPresent)).toBeInTheDocument();
      expect(screen.queryByText(navHidden)).not.toBeInTheDocument();
    }
  );

  it("blocks unauthorized direct URL navigation via RequirePlatformCapability", () => {
    useAuthStore.setState({
      session: { access: "jwt-l1" },
      user: { id: 101, username: "platform_support_l1_demo", role: "platform_support_l1", is_platform_user: true },
      token: "jwt-l1",
      impersonation: null,
      entitlements: [],
    });

    render(
      <MemoryRouter initialEntries={["/admin/revenue"]}>
        <Routes>
          <Route
            path="/admin/revenue"
            element={
              <RequirePlatformCapability capability={[C.FINANCE_READ, C.BILLING_READ]}>
                <div>Secret Finance Ledger</div>
              </RequirePlatformCapability>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument();
    expect(screen.queryByText("Secret Finance Ledger")).not.toBeInTheDocument();
  });

  it("supports canonical 5 platform roles with composable permission groups", async () => {
    useAuthStore.setState({
      session: { access: "jwt-ops-billing" },
      user: {
        id: 201,
        username: "ops_billing_lead",
        role: "platform_finance",
        permission_groups: ["billing"],
        is_platform_user: true,
      },
      token: "jwt-ops-billing",
      impersonation: null,
      entitlements: [],
    });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <Routes>
            <Route path="/admin" element={<PlatformAdminLayout />}>
              <Route path="dashboard" element={<AdminDashboard />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    await waitFor(() => expect(screen.getByText(/Subscription Billing & Dunning Desk/i)).toBeInTheDocument());
    expect(screen.getByText("Subscriptions")).toBeInTheDocument();
    expect(screen.queryByText("Staff Operations")).not.toBeInTheDocument();
  });

  it.each(["platform_superadmin", "platform_operations", "platform_support", "platform_finance", "platform_devops"])(
    "redirects %s away from /dashboard via ProtectedRoute and DashboardPage to /admin/dashboard",
    async (role) => {
      useAuthStore.setState({
        session: { access: `jwt-${role}` },
        user: { id: 301, username: `${role}_user`, role, is_platform_user: true },
        token: `jwt-${role}`,
        impersonation: null,
        entitlements: [],
      });

      render(
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route path="/admin/dashboard" element={<div>Redirected Platform Console</div>} />
          </Routes>
        </MemoryRouter>
      );

      expect(await screen.findByText("Redirected Platform Console")).toBeInTheDocument();
    }
  );
});
