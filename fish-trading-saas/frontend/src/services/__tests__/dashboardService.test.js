import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchDashboardOverview, fetchDashboardChartsBundle } from "@/services/dashboardService";
import { apiClient } from "@/services/apiClient";

vi.mock("@/services/apiClient", () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

describe("dashboardService optimization & deduplication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches workspace overview via /dashboard/workspace-bundle/ and deduplicates concurrent calls", async () => {
    let resolveReq;
    apiClient.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReq = resolve;
        })
    );

    const p1 = fetchDashboardOverview();
    const p2 = fetchDashboardOverview();

    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith("/dashboard/workspace-bundle/", { signal: undefined });

    resolveReq({
      data: {
        financial: { today_sales: "12500.00", today_profit: "2400.00" },
        operational: { orders_to_deliver: 3 },
        top_fish: [{ batch__fish__name: "Seer Fish", total_revenue: "8000", total_profit: "1500", weight_sold: "20" }],
        recent_sales: [{ id: 1, final_amount: "4500.00", total_revenue: "4500.00", profit: "900.00", amount_received: "4500.00", pending_amount: "0.00" }],
        risk_alerts: [],
      },
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(r1.metrics.totalRevenue).toBe(12500);
    expect(r1.metrics.activeOrders).toBe(3);
    expect(r1.topFish[0].name).toBe("Seer Fish");
    expect(r1.recentOrders[0].final_amount).toBe(4500);
  });

  it("fetches charts bundle via /dashboard/charts-bundle/ and deduplicates concurrent calls", async () => {
    apiClient.get.mockResolvedValueOnce({
      data: {
        fish_sales_trend: [{ date: "2026-12-13", product: "Rohu", kg_sold: 40 }],
        outstanding_collections: [],
        inventory_health: [{ status: "Healthy", count: 5 }],
        daily_purchase_vs_sales: [],
        payment_collection_trend: [],
        market_price_trend: [],
      },
    });

    const [c1, c2] = await Promise.all([
      fetchDashboardChartsBundle(14),
      fetchDashboardChartsBundle(14),
    ]);

    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith("/dashboard/charts-bundle/", {
      params: { days: 14 },
      signal: undefined,
    });
    expect(c1.inventory_health[0].status).toBe("Healthy");
    expect(c2).toEqual(c1);
  });

  it("keeps shared in-flight request alive when first StrictMode mount aborts its signal", async () => {
    let resolveReq;
    apiClient.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReq = resolve;
        })
    );

    const c1 = new AbortController();
    const c2 = new AbortController();

    const p1 = fetchDashboardOverview({ signal: c1.signal });
    c1.abort(); // Simulates React StrictMode unmount #1
    const p2 = fetchDashboardOverview({ signal: c2.signal });

    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith("/dashboard/workspace-bundle/", { signal: undefined });

    resolveReq({
      data: {
        financial: { today_sales: "5000.00" },
        operational: {},
        top_fish: [],
        recent_sales: [],
        risk_alerts: [],
      },
    });

    const data = await p2;
    await expect(p1).resolves.toEqual(data);
    expect(data.metrics.totalRevenue).toBe(5000);
  });
});
