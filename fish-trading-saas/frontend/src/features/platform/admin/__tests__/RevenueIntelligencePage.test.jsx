import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RevenueIntelligencePage from "../pages/RevenueIntelligencePage";
import { useAuthStore } from "@/store/authStore";
import { api } from "@/services/core/apiClient";
import { ToastProvider } from "@/components/shared/toast-provider";

vi.mock("@/services/core/apiClient", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

function renderRevenuePage() {
  return render(
    <ToastProvider>
      <MemoryRouter>
        <RevenueIntelligencePage />
      </MemoryRouter>
    </ToastProvider>
  );
}

describe("RevenueIntelligencePage Analytics, Filters & Role Scoping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "jwt-finance" },
      user: {
        id: 4,
        username: "platform_superadmin",
        role: "platform_superadmin",
        is_platform_user: true,
      },
      token: "jwt-finance",
      impersonation: null,
      entitlements: [],
    });

    api.get.mockImplementation((url) => {
      if (url.includes("/platform/enterprise/revenue/tenants/")) {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 10,
                tenant_id: 1,
                tenant_name: "Blue Ocean Exports",
                subscription_id: null,
                tier: "enterprise",
                mrr: 199,
                arr: 2388,
                health_score: 100,
                risk_level: "Low",
                renewal_date: "2027-01-15T00:00:00Z",
              },
              {
                id: 11,
                tenant_id: 2,
                tenant_name: "Small Wharf Ltd",
                subscription_id: "SUB-11",
                tier: "basic",
                mrr: 29,
                arr: 348,
                health_score: 80,
                risk_level: "Medium",
                renewal_date: "2027-02-01T00:00:00Z",
              },
            ],
          },
        });
      }
      if (url.includes("/platform/enterprise/revenue/")) {
        return Promise.resolve({
          data: {
            executive_kpis: {
              mrr: 228,
              arr: 2736,
              net_revenue: 1850,
              churn_rate: 0,
              failed_payments: 1,
              arpu: 114,
              ltv: 2736,
            },
            charts: {
              mrr_growth: [
                { name: "Nov", mrr: 199 },
                { name: "Dec", mrr: 228 },
              ],
              revenue_by_tier: [
                { tier__name: "enterprise", revenue: 1500 },
                { tier__name: "basic", revenue: 350 },
              ],
              revenue_by_geography: [
                { region: "Tamil Nadu, India", tenants: 2, active_mrr: 228, revenue: 1850 },
              ],
              payment_success: [
                { name: "Successful", value: 4 },
                { name: "Failed", value: 1 },
              ],
            },
            subscription_overview: {
              active: 2,
              trials: 0,
              expiring_soon: 1,
              cancelled: 0,
            },
            tiers: [
              { name: "free", price_monthly: 0 },
              { name: "basic", price_monthly: 29 },
              { name: "enterprise", price_monthly: 199 },
            ],
          },
        });
      }
      if (url.includes("/platform/enterprise/billing/failed/")) {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 11,
                subscription_id: "SUB-11",
                tenant_id: 2,
                tenant_name: "Small Wharf Ltd",
                tier: "basic",
                amount_due: 29,
                failed_attempts: 2,
                failure_reason: "2 consecutive failed payment attempt(s)",
                risk_level: "Medium",
                status: "grace_period",
              },
            ],
          },
        });
      }
      if (url.includes("/platform/enterprise/churn/prediction/")) {
        return Promise.resolve({
          data: {
            results: [
              {
                tenant_id: 2,
                tenant_name: "Small Wharf Ltd",
                risk_score: 70,
                primary_reason: "2 Failed payments",
                all_reasons: ["2 Failed payments"],
              },
            ],
          },
        });
      }
      if (url.includes("/platform/enterprise/tenant/1/intelligence/")) {
        return Promise.resolve({
          data: {
            tenant: {
              id: 1,
              name: "Blue Ocean Exports",
              email: "finance@blueocean.test",
              phone: "9876543210",
              gst_number: null,
              created_at: "2026-01-10T00:00:00Z",
              is_active: true,
            },
            metrics: {
              staff: 4,
              max_users: 50,
              storage_usage: "120 MB",
              max_storage_gb: 100,
            },
            subscription: {
              id: 10,
              subscription_id: "SUB-10",
              tier: "enterprise",
              status: "active",
              billing_cycle: "monthly",
              auto_renewal: true,
              mrr: 199,
              expiry: "2027-01-15T00:00:00Z",
              failed_payments: 0,
              last_payment_amount: 199,
              last_payment_date: "2026-12-01T00:00:00Z",
              total_paid_till_date: 1500,
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it("renders real telemetry, dynamic tier filters, geographic allocation, and zero fake alerts or drawer placeholders", async () => {
    renderRevenuePage();

    await waitFor(() => expect(screen.getByText(/Finance Command Center/i)).toBeInTheDocument());

    // Real geographic allocation rendered instead of fake placeholder
    expect(screen.getByText("Tamil Nadu, India")).toBeInTheDocument();
    expect(screen.queryByText(/Geographic revenue breakdown is not provided/i)).not.toBeInTheDocument();

    // Fake alerts removed, real failed billing + churn alerts rendered
    expect(screen.queryByText(/SeaFoods Co/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Maris & Sons/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Failed Billing: Small Wharf Ltd/i)).toBeInTheDocument();

    // Dynamic tiers and MRR filters filter without crashing on null subscription_id
    fireEvent.change(screen.getByLabelText(/Filter by plan tier/i), { target: { value: "basic" } });
    expect(screen.queryByText("Blue Ocean Exports")).not.toBeInTheDocument();
    expect(screen.getAllByText("Small Wharf Ltd").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Filter by plan tier/i), { target: { value: "" } });
    fireEvent.change(screen.getByPlaceholderText(/Search tenant, sub ID, or tier/i), {
      target: { value: "blue" },
    });
    expect(screen.getAllByText("Blue Ocean Exports").length).toBeGreaterThan(0);

    // Open TenantFinanceDrawer and confirm real fields & no fake June 25, 2026 / GSTIN / 45,000 placeholders
    fireEvent.click(screen.getAllByText("Blue Ocean Exports")[0]);
    await waitFor(() => expect(screen.getByText(/finance@blueocean\.test/i)).toBeInTheDocument());
    expect(screen.queryByText(/June 25, 2026/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/33AAAAA1111A1Z1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FIRSTYEAR20/i)).not.toBeInTheDocument();
    expect(screen.getByText(/4 \/ 50 seats/i)).toBeInTheDocument();
  });

  it("loads billing recovery queue cleanly for platform_billing without firing finance-only APIs", async () => {
    useAuthStore.setState({
      session: { access: "jwt-billing" },
      user: {
        id: 5,
        username: "platform_billing_demo",
        role: "platform_finance",
        permission_groups: ["billing"],
        is_platform_user: true,
      },
      token: "jwt-billing",
      impersonation: null,
      entitlements: [],
    });

    renderRevenuePage();

    await waitFor(() => expect(screen.getByText(/Actionable Billing Operations Queue/i)).toBeInTheDocument());
    expect(screen.getAllByText("Small Wharf Ltd").length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith("/platform/enterprise/billing/failed/");
    expect(api.get).not.toHaveBeenCalledWith("/platform/enterprise/revenue/");
    expect(screen.queryByText(/Failed to sync finance analytics/i)).not.toBeInTheDocument();
  });

  it("handles MRR range filter, clear filters, CSV export, zero-payment empty state, and API error retry", async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-csv");
    URL.revokeObjectURL = vi.fn();

    renderRevenuePage();
    await waitFor(() => expect(screen.getByText(/Finance Command Center/i)).toBeInTheDocument());

    // MoM delta computed from Nov (199) -> Dec (228) = +14.6% MoM
    expect(screen.getAllByText(/\+14\.6% MoM/i).length).toBeGreaterThan(0);

    // MRR range filter: under_50 matches Small Wharf Ltd (29) and excludes Blue Ocean Exports (199)
    fireEvent.change(screen.getByLabelText(/Filter by MRR range/i), { target: { value: "under_50" } });
    expect(screen.queryByText("Blue Ocean Exports")).not.toBeInTheDocument();
    expect(screen.getAllByText("Small Wharf Ltd").length).toBeGreaterThan(0);

    // Export CSV exports filtered rows with INR currency metadata
    const origBlob = global.Blob;
    const blobPayloads = [];
    global.Blob = class MockBlob extends origBlob {
      constructor(parts, opts) {
        super(parts, opts);
        blobPayloads.push(parts.join(""));
      }
    };
    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(blobPayloads[0]).toContain('"currency"');
    expect(blobPayloads[0]).toContain('"INR"');
    global.Blob = origBlob;

    // Clear filters restores all rows
    fireEvent.click(screen.getByRole("button", { name: /^Clear$/i }));
    expect(screen.getAllByText("Blue Ocean Exports").length).toBeGreaterThan(0);

    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("renders honest zero-denominator payment state and retry banner on backend failure", async () => {
    api.get.mockImplementation((url) => {
      if (url.includes("/platform/enterprise/revenue/tenants/")) {
        return Promise.resolve({ data: { results: [] } });
      }
      if (url.includes("/platform/enterprise/revenue/")) {
        return Promise.resolve({
          data: {
            executive_kpis: { mrr: 0, arr: 0, net_revenue: 0, churn_rate: 0, failed_payments: 0, arpu: 0, ltv: 0 },
            charts: {
              mrr_growth: [{ name: "Dec", mrr: 0 }],
              revenue_by_tier: [],
              revenue_by_geography: [],
              payment_success: [{ name: "Successful", value: 0 }, { name: "Failed", value: 0 }],
            },
            subscription_overview: { active: 0, trials: 0, expiring_soon: 0, cancelled: 0 },
            tiers: [],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });

    renderRevenuePage();
    await waitFor(() => expect(screen.getByText(/No payment attempts yet/i)).toBeInTheDocument());
    expect(screen.queryByText(/100\.0%/i)).not.toBeInTheDocument();

    // Verify error banner + Retry on total failure
    api.get.mockRejectedValue(new Error("Network error"));
    fireEvent.click(screen.getByRole("button", { name: /^Refresh$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Unable to synchronize financial telemetry/i);
  });
});
