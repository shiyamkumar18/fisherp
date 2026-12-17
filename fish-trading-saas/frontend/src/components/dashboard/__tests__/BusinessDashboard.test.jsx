import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BusinessDashboard } from "@/components/dashboard/tenant/BusinessDashboard";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import {
  fetchDashboardOverview,
  fetchDashboardChartsBundle,
} from "@/services/dashboardService";

vi.mock("@/services/dashboardService", () => ({
  fetchDashboardOverview: vi.fn(),
  fetchDashboardChartsBundle: vi.fn(),
}));

function renderDashboard() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <BusinessDashboard />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("BusinessDashboard KPIs, Market Signals & Chart Interactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "test-token" },
      user: { username: "shiyamk032", role: "tenant_admin" },
      token: "test-token",
      impersonation: null,
      entitlements: [],
    });

    fetchDashboardOverview.mockResolvedValue({
      metrics: {
        totalRevenue: 63100,
        totalPurchases: 144750,
        todayProfit: 11227,
        outstandingReceivables: 109350.1,
        outstandingPayables: 281480,
        netCashPosition: 17907.2,
        inventoryValue: 316415.46,
        revenueTrend: null,
        activeOrders: 3,
        todayPurchasesCount: 2,
        pendingPurchases: 5,
        openPurchaseBatches: 8,
        salesWaitingPayment: 4,
        deliveredToday: 1,
        stockAlerts: 2,
        expiringSoonItems: 1,
        onTimeDeliveryRate: 62.5,
        deliveryTrend: null,
        activeBuyers: 5,
        activeSuppliers: 5,
      },
      topFish: [
        { name: "Seer Fish (Vanjaram)", revenue: 162800, profit: 29141.8, weightSold: 300 },
      ],
      recentOrders: [
        {
          id: 16,
          invoice_number: "INV-ODOO-20261214-008",
          buyer_name: "Blue Crest Wholesale Foods",
          final_amount: 44864.4,
          delivery_status: "pending",
          delivery_status_display: "Pending",
        },
      ],
      riskAlerts: [
        { title: "Expiring Batch", message: "Indian Mackerel expires in 1 day" },
      ],
    });

    fetchDashboardChartsBundle.mockResolvedValue({
      fish_sales_trend: [
        { date: "2026-12-14", product: "Seer Fish (Vanjaram)", kg_sold: 80, revenue: 44864.4, avg_price: 545 },
      ],
      outstanding_collections: [
        { buyer_name: "Marina Bay Exports", "0_30_days": 47333.95, "31_60_days": 0, "61_90_days": 0, "90_plus_days": 0, total_pending: 47333.95 },
      ],
      inventory_health: [
        { status: "Healthy", count: 5, kg: 783, value: 231205 },
        { status: "Low Stock", count: 1, kg: 150, value: 27300 },
        { status: "Expiring Soon", count: 1, kg: 150, value: 27300 },
        { status: "Critical", count: 0, kg: 0, value: 0 },
      ],
      daily_purchase_vs_sales: [
        { date: "2026-12-14", purchase_kg: 320, sales_kg: 180 },
      ],
      payment_collection_trend: [
        { date: "2026-12-14", collected: 63100 },
      ],
      market_price_trend: [
        { date: "2026-12-14", avg_price: 485 },
      ],
    });
  });

  it("renders real operational KPIs without fake fallback counts or dead Simple Mode button", async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText(/Good .*shiyamk032/i)).toBeInTheDocument();
    });

    expect(screen.queryByRole("button", { name: /simple mode/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\+ new sale invoice/i })).toBeInTheDocument();
    expect(screen.getByText("2 batches today")).toBeInTheDocument();
    expect(screen.getByText("3 pending deliveries")).toBeInTheDocument();
    expect(screen.getByText("63%")).toBeInTheDocument();
    expect(screen.getByText("Delivered today: 1 • Pending: 3")).toBeInTheDocument();
    expect(screen.getByText("Expiring: 1 • Low: 1 • Healthy: 5")).toBeInTheDocument();
    expect(screen.getByText("INV-ODOO-20261214-008")).toBeInTheDocument();
  }, 15000);

  it("renders chart hover tooltips cleanly without formatINR ReferenceError", async () => {
    const { container } = renderDashboard();

    await waitFor(() => {
      expect(screen.getByText("🐟 Fish Sales Trend")).toBeInTheDocument();
      expect(screen.getByText("📊 Outstanding Collections")).toBeInTheDocument();
      expect(screen.getByText("💸 Cash Flow Trend")).toBeInTheDocument();
      expect(screen.getByText("📈 Market Price Trend")).toBeInTheDocument();
    });

    // Click interactive SVG <g class="cursor-pointer"> nodes across all charts to trigger hover tooltips
    const clickableChartNodes = container.querySelectorAll("svg g.cursor-pointer");
    expect(clickableChartNodes.length).toBeGreaterThan(0);

    clickableChartNodes.forEach((node) => {
      fireEvent.click(node);
    });

    expect(screen.getByText("Marina Bay Exports")).toBeInTheDocument();
    expect(screen.getByText("Collected")).toBeInTheDocument();
    expect(screen.getAllByText("Avg Price")).toHaveLength(2);
    expect(screen.getByText("₹545/kg")).toBeInTheDocument();
    expect(screen.getByText("₹485/kg")).toBeInTheDocument();
  });

  it("caps Recent Orders dashboard list view at a maximum of 10 records", async () => {
    const twelveOrders = Array.from({ length: 12 }, (_, idx) => ({
      id: idx + 1,
      invoice_number: `INV-CAP-${String(idx + 1).padStart(3, "0")}`,
      buyer_name: `Buyer ${idx + 1}`,
      final_amount: 1000 * (idx + 1),
      delivery_status: "pending",
      delivery_status_display: "Pending",
    }));

    fetchDashboardOverview.mockResolvedValueOnce({
      metrics: {
        totalRevenue: 63100,
        todayProfit: 11227,
        outstandingReceivables: 109350,
        outstandingPayables: 281480,
        netCashPosition: 17907,
        inventoryValue: 316415,
        activeOrders: 12,
        todayPurchasesCount: 2,
        openPurchaseBatches: 8,
        salesWaitingPayment: 4,
        deliveredToday: 1,
        stockAlerts: 0,
        onTimeDeliveryRate: 100,
        activeBuyers: 5,
        activeSuppliers: 5,
      },
      topFish: [],
      recentOrders: twelveOrders,
      riskAlerts: [],
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText("INV-CAP-001")).toBeInTheDocument();
    });

    expect(screen.getByText("INV-CAP-010")).toBeInTheDocument();
    expect(screen.queryByText("INV-CAP-011")).not.toBeInTheDocument();
    expect(screen.queryByText("INV-CAP-012")).not.toBeInTheDocument();
  });
});
