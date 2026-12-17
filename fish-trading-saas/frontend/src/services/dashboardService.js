import { apiClient } from "@/services/apiClient";
import { config } from "@/config";
import { dashboardOverviewMock } from "@/services/mocks/dashboardMock";

const toNum = (v) => parseFloat(v) || 0;
const _inFlight = new Map();

function dedupeGet(key, fetcher) {
  if (_inFlight.has(key)) {
    return _inFlight.get(key);
  }
  const promise = fetcher().finally(() => {
    _inFlight.delete(key);
  });
  _inFlight.set(key, promise);
  return promise;
}

function normalizeRecentSale(s) {
  return {
    ...s,
    final_amount: toNum(s.final_amount),
    total_revenue: toNum(s.total_revenue),
    profit: toNum(s.profit),
    amount_received: toNum(s.amount_received),
    pending_amount: toNum(s.pending_amount),
  };
}

// Returns: { metrics, topFish, recentOrders, riskAlerts }
export const fetchDashboardOverview = async ({ signal } = {}) => {
  if (config.useMocks) return dashboardOverviewMock;
  if (signal?.aborted) {
    throw { message: "Request canceled", code: "ERR_CANCELED", status: 0, isCanceled: true };
  }

  return dedupeGet("workspace-bundle", async () => {
    const res = await apiClient.get("/dashboard/workspace-bundle/", { signal: undefined });
    const bundle = res.data || {};
    const fd = bundle.financial || {};
    const od = bundle.operational || {};

    return {
      metrics: {
        totalRevenue: toNum(fd.today_sales),
        totalPurchases: toNum(fd.today_purchases),
        todayProfit: toNum(fd.today_profit),
        outstandingReceivables: toNum(fd.outstanding_receivables),
        outstandingPayables: toNum(fd.outstanding_payables),
        netCashPosition: toNum(fd.net_cash_position),
        inventoryValue: toNum(fd.inventory_value),
        revenueTrend: fd.revenue_growth_percent != null ? toNum(fd.revenue_growth_percent) : null,
        activeOrders: od.active_orders ?? od.orders_to_deliver ?? 0,
        todayPurchasesCount: od.today_purchases_count ?? 0,
        pendingPurchases: od.pending_purchases ?? 0,
        openPurchaseBatches: od.open_purchase_batches ?? 0,
        salesWaitingPayment: od.sales_waiting_payment ?? 0,
        deliveredToday: od.delivered_today ?? 0,
        stockAlerts: od.low_stock_items ?? 0,
        expiringSoonItems: od.expiring_soon_items ?? 0,
        onTimeDeliveryRate: od.on_time_delivery_rate != null ? toNum(od.on_time_delivery_rate) : null,
        deliveryTrend: od.delivery_trend != null ? toNum(od.delivery_trend) : null,
        activeBuyers: fd.active_buyers_count ?? od.active_buyers_count ?? 0,
        activeSuppliers: fd.active_suppliers_count ?? od.active_suppliers_count ?? 0,
      },
      topFish: (bundle.top_fish || []).slice(0, 5).map((item) => ({
        name: item.fish_name || item.name || item["batch__fish__name"],
        revenue: toNum(item.total_revenue ?? item.revenue),
        profit: toNum(item.total_profit ?? item.profit),
        weightSold: toNum(item.weight_sold ?? item.weight_sold_kg),
      })),
      recentOrders: (bundle.recent_sales || []).slice(0, 10).map(normalizeRecentSale),
      riskAlerts: bundle.risk_alerts || [],
    };
  });
};

export const fetchDashboardChartsBundle = async (days = 14, { signal } = {}) => {
  if (config.useMocks) {
    return {
      fish_sales_trend: [],
      outstanding_collections: [],
      inventory_health: [],
      daily_purchase_vs_sales: [],
      payment_collection_trend: [],
      market_price_trend: [],
    };
  }
  if (signal?.aborted) {
    throw { message: "Request canceled", code: "ERR_CANCELED", status: 0, isCanceled: true };
  }
  return dedupeGet(`charts-bundle:${days}`, async () => {
    const res = await apiClient.get("/dashboard/charts-bundle/", {
      params: { days },
      signal: undefined,
    });
    return res.data || {};
  });
};

// ERP Command Center — role-aware parallel fetch
// Uses Promise.allSettled so individual API failures don't crash the dashboard
const settle = (p) => p.then((r) => ({ ok: true, data: r.data })).catch(() => ({ ok: false, data: null }));

export const fetchFishSalesTrend = async (days = 14) => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/fish-sales-trend/", { params: { days, limit: 5 } });
  return res.data || [];
};

export const fetchOutstandingCollections = async (limit = 10) => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/outstanding-collections/", { params: { limit } });
  return res.data || [];
};

export const fetchInventoryHealth = async () => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/inventory-health/");
  return res.data || [];
};

export const fetchDailyPurchaseVsSales = async (days = 14) => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/daily-purchase-vs-sales/", { params: { days } });
  return res.data || [];
};

export const fetchPaymentCollectionTrend = async (days = 30) => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/payment-collection-trend/", { params: { days } });
  return res.data || [];
};

export const fetchMarketPriceTrend = async (days = 14) => {
  if (config.useMocks) return [];
  const res = await apiClient.get("/dashboard/market-price-trend/", { params: { days } });
  return res.data || [];
};

export const fetchERPDashboard = async () => {
  const [financial, operational, alerts, topFish, recentSales, inventory, creditCustomers] =
    await Promise.allSettled([
      apiClient.get("/dashboard/financial-overview/"),
      apiClient.get("/dashboard/operational/"),
      apiClient.get("/dashboard/risk-alerts/"),
      apiClient.get("/dashboard/top-fish/?limit=5"),
      apiClient.get("/sales/", { params: { page: 1, page_size: 10, ordering: "-created_at" } }),
      apiClient.get("/dashboard/inventory-overview/"),
      apiClient.get("/dashboard/credit-customers/?limit=5"),
    ]);

  const fd = financial.status === "fulfilled" ? (financial.value?.data || {}) : {};
  const od = operational.status === "fulfilled" ? (operational.value?.data || {}) : {};
  const rawAlerts = alerts.status === "fulfilled" ? (alerts.value?.data || []) : [];
  const rawTopFish = topFish.status === "fulfilled" ? (topFish.value?.data || []) : [];
  const rawSales = recentSales.status === "fulfilled"
    ? (recentSales.value?.data?.results || recentSales.value?.data || [])
    : [];
  const invData = inventory.status === "fulfilled" ? (inventory.value?.data || {}) : {};
  const creditData = creditCustomers.status === "fulfilled" ? (creditCustomers.value?.data || []) : [];

  return {
    financial: {
      todaySales: toNum(fd.today_sales || fd.total_sales_amount),
      todayPurchases: toNum(fd.today_purchases || fd.total_purchase_amount),
      todayProfit: toNum(fd.today_profit),
      outstandingReceivables: toNum(fd.outstanding_receivables),
      outstandingPayables: toNum(fd.outstanding_payables),
      netCashPosition: toNum(fd.net_cash_position),
      inventoryValue: toNum(fd.inventory_value),
      pendingSalesAmount: toNum(fd.pending_sales_amount),
      saleCount: fd.sale_count || 0,
      purchaseCount: fd.purchase_count || 0,
    },
    operational: {
      activeOrders: od.active_orders || 0,
      lowStockItems: od.low_stock_items || 0,
      activeBuyers: od.active_buyers_count || 0,
      activeSuppliers: od.active_suppliers_count || 0,
      onTimeDeliveryRate: toNum(od.on_time_delivery_rate),
    },
    alerts: rawAlerts,
    topFish: rawTopFish.slice(0, 5).map((f) => ({
      name: f.fish_name || f.name,
      revenue: toNum(f.total_revenue ?? f.revenue),
    })),
    recentSales: rawSales.map((s) => ({
      ...s,
      final_amount: toNum(s.final_amount),
      total_revenue: toNum(s.total_revenue),
      profit: toNum(s.profit),
      amount_received: toNum(s.amount_received),
      pending_amount: toNum(s.pending_amount),
    })),
    inventory: invData,
    creditCustomers: Array.isArray(creditData) ? creditData : [],
  };
};
