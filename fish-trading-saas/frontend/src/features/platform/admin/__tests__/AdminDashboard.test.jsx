import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PlatformAdminLayout from "@/features/platform/admin/components/PlatformAdminLayout";
import AdminDashboard from "@/features/platform/admin/pages/AdminDashboard";
import { useAuthStore } from "@/store/authStore";
import { apiClient } from "@/services/apiClient";
import { platformService } from "@/services/platformService";

vi.mock("@/services/apiClient", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/services/platformService", () => ({
  platformService: {
    startTenantImpersonation: vi.fn(),
    extendSubscription: vi.fn(),
  },
}));

const mockDashboard = {
  total_tenants: 4,
  active_tenants: 3,
  trial_tenants: 1,
  expired_tenants: 0,
  suspended_tenants: 0,
  mrr: 1999,
  yearly_projection: 23988,
  failed_payments: 1,
  expiring_soon: 1,
  new_signups_this_month: 2,
  new_signups_last_month: 1,
  tenant_growth_rate: 100.0,
  churn_rate: 0,
  active_incidents: 2,
  resolved_tickets: 5,
  breached_tickets: 1,
  sla_compliance_pct: 80.0,
  failed_logins_24h: 3,
  active_impersonations: 0,
  active_platform_admins: 2,
  tier_breakdown: [{ tier: "Enterprise", count: 3, price_monthly: "1999.00" }],
  recent_tickets: [
    { id: "TCK-42", tenant: "Blue Ocean Ltd", agent: "support_l1", priority: "High", status: "Open", timeRemaining: "3h" },
  ],
};

const mockTenants = [
  {
    id: 11,
    name: "Blue Ocean Ltd",
    slug: "blue-ocean",
    email: "owner@blueocean.test",
    tier: "Enterprise",
    subscription_status: "active",
    is_subscription_active: true,
    user_count: 5,
    active_sessions: 2,
    failed_payment_count: 0,
    days_remaining: 20,
    created_at: "2026-11-01T10:00:00Z",
    last_activity: "2026-12-14T08:00:00Z",
  },
  {
    id: 12,
    name: "Harbor Fresh Co",
    slug: "harbor-fresh",
    email: "admin@harborfresh.test",
    tier: "Starter",
    subscription_status: "suspended",
    is_subscription_active: false,
    user_count: 2,
    active_sessions: 0,
    failed_payment_count: 1,
    days_remaining: -2,
    created_at: "2026-10-15T10:00:00Z",
    last_activity: null,
  },
];

const mockHealth = {
  global_status: { status: "Degraded", incident_count: 1, environment: "Development" },
  services_health: [
    { name: "Django API", status: "Operational", response_time_ms: 0, issue: null },
    { name: "PostgreSQL", status: "Operational", response_time_ms: 4.5, issue: null },
    { name: "Redis", status: "Operational", response_time_ms: 2.1, issue: null },
    { name: "Celery Workers", status: "Unavailable", response_time_ms: 405, issue: "No active Celery workers responded" },
  ],
  kpis: { database: { query_time: "4.5ms" } },
};

const mockRevenue = {
  executive_kpis: { mrr: 1999, arr: 23988, failed_payments: 1, churn_rate: 0 },
  charts: {
    mrr_growth: [
      { name: "Jul", mrr: 999 },
      { name: "Aug", mrr: 1999 },
    ],
  },
  subscription_overview: { active: 3, trials: 1, expiring_soon: 1, cancelled: 0 },
};

function setupMockResponses() {
  apiClient.get.mockImplementation((url) => {
    if (url.startsWith("/platform/dashboard")) return Promise.resolve({ data: mockDashboard });
    if (url.startsWith("/platform/tenants")) return Promise.resolve({ data: { tenants: mockTenants } });
    if (url.startsWith("/platform/diagnostics/health")) return Promise.resolve({ data: mockHealth });
    if (url.startsWith("/platform/enterprise/revenue")) return Promise.resolve({ data: mockRevenue });
    if (url.startsWith("/platform/diagnostics/incidents")) return Promise.resolve({ data: { results: [] } });
    if (url.startsWith("/platform/security/kpi")) return Promise.resolve({ data: { metrics: { failed_logins_24h: 3 } } });
    if (url.startsWith("/platform/security/incidents")) return Promise.resolve({ data: { results: [] } });
    if (url.startsWith("/platform/audit")) {
      return Promise.resolve({
        data: {
          logs: [
            { id: 1, action: "login", user: "superadmin", tenant: "Blue Ocean Ltd", model_name: "Session", ip_address: "127.0.0.1", timestamp: "2026-12-14T10:00:00Z" },
          ],
        },
      });
    }
    if (url.startsWith("/support/tickets/war_room_metrics")) {
      return Promise.resolve({ data: { open_tickets: 2, critical_tickets: 1, escalated_tickets: 0, breached_tickets: 1 } });
    }
    if (url.startsWith("/platform/enterprise/search")) {
      return Promise.resolve({ data: { results: [{ type: "Tenant", id: 11, name: "Blue Ocean Ltd", subtitle: "@blue-ocean", url: "/admin/companies" }] } });
    }
    return Promise.resolve({ data: {} });
  });
}

function renderCommandCenter() {
  return render(
    <MemoryRouter initialEntries={["/admin/dashboard"]}>
      <Routes>
        <Route path="/admin" element={<PlatformAdminLayout />}>
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="companies" element={<div>Tenant Intelligence View</div>} />
          <Route path="support" element={<div>Support Desk View</div>} />
        </Route>
        <Route path="/dashboard" element={<div>Tenant Dashboard</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Superadmin Platform Command Center & Layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "jwt-op" },
      user: { id: 1, username: "superadmin", email: "superadmin@demo.fisherp.invalid", role: "platform_operator", is_platform_user: true },
      token: "jwt-op",
      impersonation: null,
      entitlements: [],
    });
    setupMockResponses();
  });

  it("renders real telemetry, infrastructure health, revenue, tenant operations, support, and audit timeline without hardcoded fake stats", async () => {
    renderCommandCenter();

    await waitFor(() => expect(screen.getByText("Platform Command Center")).toBeInTheDocument());

    // Real metrics instead of hardcoded 99.2% or +12.4%
    expect(screen.queryByText(/99\.2%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+12\.4%/)).not.toBeInTheDocument();
    expect(screen.getByText(/SLA 80%/i)).toBeInTheDocument();
    expect(screen.getAllByText(/₹1,999/).length).toBeGreaterThan(0);

    // Live dependency health checks
    expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
    expect(screen.getByText("Celery Workers")).toBeInTheDocument();
    expect(screen.getByText(/No active Celery workers responded/i)).toBeInTheDocument();

    // Tenant table filtering works
    expect(screen.getAllByText("Blue Ocean Ltd").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Harbor Fresh Co").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(/Filter tenant operations table/i), { target: { value: "Blue" } });
    expect(screen.queryByText("Harbor Fresh Co")).not.toBeInTheDocument();

    // Support & Audit timeline
    expect(screen.getByText("TCK-42")).toBeInTheDocument();
    expect(screen.getByText(/superadmin/i, { selector: "span" })).toBeInTheDocument();
  });

  it("supports sidebar groups, Exit to App (/dashboard), global search navigation, and lockdown keyword safeguard", async () => {
    apiClient.post.mockResolvedValue({ data: { message: "Locked down cleanly" } });

    renderCommandCenter();
    await waitFor(() => expect(screen.getByText("Platform Command Center")).toBeInTheDocument());

    // Emergency Lockdown requires LOCKDOWN confirmation word
    fireEvent.click(screen.getByRole("button", { name: /Emergency Lockdown/i }));
    const execBtn = screen.getByRole("button", { name: /Execute Tenant Lockdown/i });
    expect(execBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Select tenant for emergency lockdown/i), { target: { value: "11" } });
    fireEvent.change(screen.getByPlaceholderText(/Incident ID or verified breach reason/i), {
      target: { value: "Suspicious bulk export detected" },
    });
    fireEvent.change(screen.getByPlaceholderText("LOCKDOWN"), { target: { value: "LOCKDOWN" } });
    expect(execBtn).not.toBeDisabled();
    fireEvent.click(execBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/platform/tenants/11/suspend/", {
        action: "suspend",
        reason: "Suspicious bulk export detected",
      });
      expect(apiClient.post).toHaveBeenCalledWith("/platform/tenants/11/force-logout/", {
        reason: "Emergency Lockdown: Suspicious bulk export detected",
      });
    });

    // Global Search navigates cleanly
    const searchInput = screen.getByLabelText(/Search tenants and support tickets/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Blue" } });
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith("/platform/enterprise/search/?q=Blue")
    );
    const resultBtn = await screen.findByRole("button", { name: /Blue Ocean Ltd.*@blue-ocean/i });
    fireEvent.click(resultBtn);
    expect(await screen.findByText("Tenant Intelligence View")).toBeInTheDocument();

    // Exit to App button navigates to /dashboard (not broken /app/dashboard)
    fireEvent.click(screen.getByRole("button", { name: /Exit to App/i }));
    expect(await screen.findByText("Tenant Dashboard")).toBeInTheDocument();
  });

  it("enforces read-only mode for platform_support and avoids firing operator-only APIs", async () => {
    useAuthStore.setState({
      session: { access: "jwt-sup" },
      user: { id: 2, username: "support_agent", role: "platform_support", is_platform_user: true },
      token: "jwt-sup",
      impersonation: null,
      entitlements: [],
    });

    renderCommandCenter();
    await waitFor(() => expect(screen.getByText("Platform Command Center")).toBeInTheDocument());

    expect(screen.getByText(/Support Read-Only Mode/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Emergency Lockdown/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Force Logout/i })).not.toBeInTheDocument();
    expect(apiClient.get).not.toHaveBeenCalledWith("/platform/enterprise/revenue/");
    expect(apiClient.get).not.toHaveBeenCalledWith("/platform/diagnostics/health/");
  });

  it("supports Light/Dark theme toggling, .admin-theme shell, sidebar collapse, and mobile drawer", async () => {
    document.documentElement.classList.add("dark");
    localStorage.setItem("theme", "dark");

    renderCommandCenter();
    await waitFor(() => expect(screen.getByText("Platform Command Center")).toBeInTheDocument());

    expect(document.querySelector(".admin-theme")).toBeInTheDocument();

    // Theme switching toggles root .dark and persists preference cleanly
    const lightBtn = screen.getByRole("button", { name: /Switch to light theme/i });
    fireEvent.click(lightBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("theme")).toBe("light");

    const darkBtn = screen.getByRole("button", { name: /Switch to dark theme/i });
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");

    // Sidebar collapse & expand
    fireEvent.click(screen.getByRole("button", { name: /Collapse sidebar/i }));
    expect(screen.getByRole("button", { name: /Expand sidebar/i })).toBeInTheDocument();

    // Mobile drawer toggle
    fireEvent.click(screen.getByRole("button", { name: /Open admin menu/i }));
    expect(screen.getByRole("button", { name: /Close admin menu/i })).toBeInTheDocument();
  });
});
