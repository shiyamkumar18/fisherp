import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingCart, TrendingUp, Truck, DollarSign, ChevronRight, TrendingDown, Layers, Inbox, Package, Activity, Fish, PieChart, LineChart, LifeBuoy, CreditCard,
  Calendar, ShoppingBag, Mic, Search, ArrowUp, AlertTriangle
} from "lucide-react";
import Card from "@/components/ui/card";
import Skeleton from "@/components/ui/skeleton";
import Button from "@/components/ui/button";
import { usePermission } from "@/hooks/usePermission";
import { useAuthStore } from "@/store/authStore";
import { useVoiceStore } from "@/store/voiceStore";
import { useToast } from "@/components/shared/toast-provider";
import { KpiCard } from "../kpi/KpiCard";
import { DashboardSkeleton } from "../shared/DashboardSkeleton";
import { FishSalesTrendChart } from "../charts/FishSalesTrendChart";
import { PlatformTrafficChart } from "../charts/PlatformTrafficChart";
import { OutstandingCollectionsChart } from "../charts/OutstandingCollectionsChart";
import { InventoryHealthChart } from "../charts/InventoryHealthChart";
import { DailyPurchaseVsSalesChart } from "../charts/DailyPurchaseVsSalesChart";
import { PaymentCollectionTrendChart } from "../charts/PaymentCollectionTrendChart";
import { MarketPriceTrendChart } from "../charts/MarketPriceTrendChart";
import { fetchDashboardOverview, fetchDashboardChartsBundle } from "@/services/dashboardService";
import { safeObjectAccess, safeArrayAccess } from "@/utils/security/safeAccess";
import { sanitizeNavigationUrl } from "@/utils/security/safeNavigation";
import { formatINR as baseFormatINR, formatCurrencyPerKg } from "@/utils/currency";

const formatINR = (n) => baseFormatINR(n || 0, { maximumFractionDigits: 0 });

export const DELIVERY_CLS = {
  pending: "bg-amber-100 text-warning dark:bg-amber-950/40 dark:text-warning border border-warning/30/50 dark:border-amber-900/50",
  shipped: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200/50 dark:border-blue-900/50",
  delivered: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400 border border-green-200/50 dark:border-green-900/50",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 border border-red-200/50 dark:border-red-900/50",
};

export function BusinessDashboard() {
  const { user, impersonation } = useAuthStore();
  const { push } = useToast();
  const role = impersonation?.role || (impersonation ? "tenant_admin" : (user?.role || "tenant_admin"));
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");
  const { canViewFinancial } = usePermission();
  const navigate = useNavigate();
  const [orderSearch, setOrderSearch] = useState("");
  const [orderPage, setOrderPage] = useState(1);
  const ordersPerPage = 10;
  const [salesDays, setSalesDays] = useState(14);
  const [fishSalesTrend, setFishSalesTrend] = useState([]);
  const [outstandingCollections, setOutstandingCollections] = useState([]);
  const [inventoryHealth, setInventoryHealth] = useState([]);
  const [purchaseVsSales, setPurchaseVsSales] = useState([]);
  const [paymentCollectionTrend, setPaymentCollectionTrend] = useState([]);
  const [marketPriceTrend, setMarketPriceTrend] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboardOverview({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setOverview(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted && e?.name !== "CanceledError" && e?.code !== "ERR_CANCELED") {
          setError(e.message);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboardChartsBundle(salesDays, { signal: controller.signal })
      .then((charts) => {
        if (controller.signal.aborted) return;
        setFishSalesTrend(charts.fish_sales_trend || []);
        setOutstandingCollections(charts.outstanding_collections || []);
        setInventoryHealth(charts.inventory_health || []);
        setPurchaseVsSales(charts.daily_purchase_vs_sales || []);
        setPaymentCollectionTrend(charts.payment_collection_trend || []);
        setMarketPriceTrend(charts.market_price_trend || []);
      })
      .catch((e) => {
        if (e?.name !== "CanceledError" && e?.code !== "ERR_CANCELED") {
          console.error(e);
        }
      });
    return () => controller.abort();
  }, [salesDays]);

  const safeCollections = useMemo(
    () => (Array.isArray(outstandingCollections) ? outstandingCollections : []),
    [outstandingCollections]
  );
  const { overdueAmt, overdueCount } = useMemo(() => {
    const overdueRow = (b) =>
      (b["31_60_days"] || 0) + (b["61_90_days"] || 0) + (b["90_plus_days"] || 0);
    const amt = safeCollections.reduce((s, b) => s + overdueRow(b), 0);
    const cnt = safeCollections.filter((b) => overdueRow(b) > 0).length;
    return { overdueAmt: amt, overdueCount: cnt };
  }, [safeCollections]);
  const expiringStock = useMemo(
    () => inventoryHealth.find((s) => s.status === "Expiring Soon"),
    [inventoryHealth]
  );
  const lowStockBucket = useMemo(
    () => inventoryHealth.find((s) => s.status === "Low Stock"),
    [inventoryHealth]
  );
  const criticalStockBucket = useMemo(
    () => inventoryHealth.find((s) => s.status === "Critical"),
    [inventoryHealth]
  );
  const healthyStockBucket = useMemo(
    () => inventoryHealth.find((s) => s.status === "Healthy"),
    [inventoryHealth]
  );
  const metrics = overview?.metrics || {};
  const topFish = overview?.topFish || [];
  const recentOrders = overview?.recentOrders || [];
  const riskAlerts = overview?.riskAlerts || [];

  const computedStockAlerts = useMemo(() => {
    const bucketAlerts = (lowStockBucket?.count || 0) + (expiringStock?.count || 0) + (criticalStockBucket?.count || 0);
    return Math.max(metrics?.stockAlerts || 0, bucketAlerts);
  }, [metrics?.stockAlerts, lowStockBucket, expiringStock, criticalStockBucket]);

  const marketPrices = useMemo(() => {
    const latestRate = marketPriceTrend.length > 0 ? marketPriceTrend[marketPriceTrend.length - 1]?.avg_price : null;
    const prevRate = marketPriceTrend.length > 1 ? marketPriceTrend[marketPriceTrend.length - 2]?.avg_price : null;
    const rateDelta = latestRate != null && prevRate != null ? Math.round(latestRate - prevRate) : 0;

    if (topFish.length > 0) {
      return topFish.map((item) => {
        const avgKgRate = item.weightSold > 0 ? Math.round(item.revenue / item.weightSold) : 0;
        const marginPct = item.revenue > 0 ? ((item.profit / item.revenue) * 100).toFixed(1) : "0.0";
        return {
          name: item.name,
          subtitle: `${item.weightSold.toLocaleString()} KG sold`,
          price: avgKgRate,
          trend: Number(marginPct) >= 0 ? "up" : "down",
          delta: `${marginPct}% margin`,
        };
      });
    }
    if (latestRate != null) {
      return [{
        name: "Market Index Avg",
        subtitle: "Harbor Composite",
        price: Math.round(latestRate),
        trend: rateDelta >= 0 ? "up" : "down",
        delta: `${rateDelta >= 0 ? "+" : ""}${formatINR(rateDelta)}`,
      }];
    }
    return [];
  }, [topFish, marketPriceTrend]);

  const aiSuggestions = useMemo(() => {
    const list = [];
    if (topFish[0]) {
      const topMargin = topFish[0].revenue > 0 ? ((topFish[0].profit / topFish[0].revenue) * 100).toFixed(1) : "0.0";
      list.push({
        icon: "🔥",
        msg: `${topFish[0].name} leads volume with ${topFish[0].weightSold.toLocaleString()} KG sold at ${topMargin}% gross margin.`,
      });
    }
    list.push({
      icon: "⚠️",
      msg: metrics.outstandingReceivables > 0
        ? `${formatINR(metrics.outstandingReceivables)} in open buyer receivables (${safeCollections.length} active accounts). Follow up on overdue credit.`
        : "All buyer invoices are settled — zero pending receivables.",
    });
    if ((expiringStock?.count || 0) > 0) {
      list.push({
        icon: "📦",
        msg: `${expiringStock.count} inventory batch${expiringStock.count > 1 ? "es" : ""} (${Math.round(expiringStock.kg || 0)} kg) nearing expiry — prioritize clearance sales.`,
      });
    }
    if (metrics.outstandingPayables > 0) {
      list.push({
        icon: "💳",
        msg: `${formatINR(metrics.outstandingPayables)} pending to suppliers across ${metrics.pendingPurchases} open batches.`,
      });
    }
    return list;
  }, [topFish, metrics, safeCollections.length, expiringStock]);

  if (error) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl">Dashboard</h2>
        <Card className="flex items-center gap-3 text-danger border-danger/20 bg-danger/5">
          <AlertTriangle size={18} />
          <p className="font-bold">{error}</p>
        </Card>
      </div>
    );
  }

  if (!overview) return <DashboardSkeleton />;

  const maxRevenue = topFish[0]?.revenue || 1;

  // Header Greeting
  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 ? "Good Morning" : currentHour < 18 ? "Good Afternoon" : "Good Evening";
  const firstName = user?.username ? user.username.split(" ")[0] : "User";
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const isMarketOpen = currentHour >= 6 && currentHour < 20;

  // Role flags
  const isAdmin  = role === "tenant_admin";
  const isAcct   = role === "accountant";
  const isTrader = role === "trader";
  const isStore  = role === "store";

  const actionAlerts = [
    overdueAmt > 0 && {
      id: "overdue", color: "danger", icon: "🔴",
      title: "Overdue Collections",
      body: `${formatINR(overdueAmt)} overdue • ${overdueCount} buyers pending`,
      cta: "Collect Now", route: "/dashboard/payments",
      show: isAdmin || isAcct || isTrader,
    },
    (expiringStock?.count > 0) && {
      id: "expiry", color: "warning", icon: "🟠",
      title: "Stock Expiring Soon",
      body: `${expiringStock.count} batch${expiringStock.count > 1 ? "es" : ""} expire within 3 days`,
      cta: "Check Inventory", route: "/dashboard/inventory",
      show: isAdmin || isStore,
    },
    (metrics.outstandingPayables > 0 || (lowStockBucket?.count || 0) > 0) && {
      id: "stock", color: "amber", icon: "🟡",
      title: metrics.outstandingPayables > 0 ? "Supplier Payments Due" : "Low Stock Batches",
      body: metrics.outstandingPayables > 0
        ? `${formatINR(metrics.outstandingPayables)} payable across pending batches`
        : `${lowStockBucket.count} batch${lowStockBucket.count > 1 ? "es" : ""} below reorder threshold`,
      cta: metrics.outstandingPayables > 0 ? "Pay Supplier" : "View Stock",
      route: metrics.outstandingPayables > 0 ? "/dashboard/payments" : "/dashboard/inventory",
      show: isAdmin || isAcct || isStore,
    },
    {
      id: "delay", color: "info", icon: "🔵",
      title: "Delivery Tracking",
      body: `${metrics.activeOrders || 0} active order${metrics.activeOrders === 1 ? "" : "s"} awaiting delivery`,
      cta: "View Orders", route: "/dashboard/orders",
      show: isAdmin || isTrader || isStore,
    },
  ].filter(Boolean).filter(a => a.show !== false);

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-6">

      {/* ── HEADER: Market Status Cockpit ── */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-textPrimary flex items-center gap-2">
            {greeting}, {firstName} <span className="animate-wave origin-bottom-right inline-block">👋</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="flex items-center gap-1.5 bg-surface border border-border px-2.5 py-1 rounded-lg shadow-sm text-xs font-bold text-textSecondary">
              <Calendar size={12} className="text-primary" /> {today}
            </span>
            <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg shadow-sm text-xs font-bold border ${isMarketOpen ? "bg-success/10 border-success/30 text-success" : "bg-border/30 border-border text-textSecondary"}`}>
              <span className="relative flex h-2 w-2">
                {isMarketOpen && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${isMarketOpen ? "bg-success" : "bg-textSecondary"}`} />
              </span>
              Market {isMarketOpen ? "Open" : "Closed"}
            </span>
            <span className="flex items-center gap-1.5 bg-primary/10 border border-primary/25 px-2.5 py-1 rounded-lg shadow-sm text-xs font-bold text-primary">
              Stock Value: {formatINR(metrics.inventoryValue)}
            </span>
            <span className="flex items-center gap-1.5 bg-info/10 border border-info/30 px-2.5 py-1 rounded-lg shadow-sm text-xs font-bold text-info">
              {metrics.activeBuyers} Active Buyers • {metrics.activeSuppliers} Suppliers
            </span>
          </div>
        </div>
        <Button
          onClick={() => navigate("/dashboard/sales/new")}
          className="flex items-center gap-2 bg-primary text-ctaText hover:bg-primaryHover font-bold shadow-sm transition-all rounded-xl shrink-0"
        >
          + New Sale Invoice
        </Button>
      </div>

      {/* ── QUICK ACTIONS ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <button onClick={() => navigate("/dashboard/purchases")}
          className="group relative flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-gradient-to-br from-primary to-primaryHover text-ctaText shadow-lg shadow-primary/20 hover:shadow-xl hover:-translate-y-1 active:scale-95 transition-all duration-200 cursor-pointer min-h-[104px] overflow-hidden">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 h-16 w-16 rounded-full bg-white opacity-10 blur-xl group-hover:scale-150 transition-transform duration-500" />
          <ShoppingBag size={28} className="drop-shadow-sm transition-transform group-hover:scale-110" />
          <div className="flex flex-col items-center">
            <span className="font-bold text-sm tracking-wide">Buy Fish</span>
            <span className="text-[10px] font-semibold opacity-85 mt-0.5">{metrics.todayPurchasesCount} batches today</span>
            <span className="text-[9px] font-bold opacity-75 mt-0.5">{metrics.outstandingPayables > 0 ? `${formatINR(metrics.outstandingPayables)} payables due` : "All payables clear"}</span>
          </div>
        </button>

        <button onClick={() => navigate("/dashboard/sales")}
          className="group relative flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-surface border border-border shadow-sm hover:border-primary/50 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-1 active:scale-95 transition-all duration-200 cursor-pointer min-h-[104px] overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-primary/20 opacity-0 group-hover:opacity-100 transition-opacity" />
          <TrendingUp size={28} className="text-primary transition-transform group-hover:scale-110" />
          <div className="flex flex-col items-center">
            <span className="font-bold text-sm tracking-wide text-textPrimary">Sell Fish</span>
            <span className="text-[10px] font-medium text-textSecondary mt-0.5">{metrics.activeOrders} pending deliveries</span>
            <span className="text-[9px] font-bold text-primary mt-0.5">{topFish[0] ? `Top: ${topFish[0].name}` : "Create invoice"}</span>
          </div>
        </button>

        <button onClick={() => navigate("/dashboard/payments")}
          className="group relative flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-surface border border-border shadow-sm hover:border-success/50 hover:shadow-md hover:shadow-success/5 hover:-translate-y-1 active:scale-95 transition-all duration-200 cursor-pointer min-h-[104px] overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-success/20 opacity-0 group-hover:opacity-100 transition-opacity" />
          <DollarSign size={28} className="text-success transition-transform group-hover:scale-110" />
          <div className="flex flex-col items-center">
            <span className="font-bold text-sm tracking-wide text-textPrimary">Payments</span>
            <span className="text-[10px] font-bold text-success mt-0.5">{formatINR(safeCollections.reduce((s, b) => s + (b.total_pending || 0), 0))} incoming</span>
            <span className="text-[9px] font-bold text-warning mt-0.5">Check supplier ledger</span>
          </div>
        </button>

        <button onClick={() => {
            const { setIsOpen } = useVoiceStore.getState();
            setIsOpen(true);
          }}
          className="group relative flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-surface border border-border shadow-sm hover:border-info/50 hover:shadow-md hover:shadow-info/5 hover:-translate-y-1 active:scale-95 transition-all duration-200 cursor-pointer min-h-[104px] overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-info/20 opacity-0 group-hover:opacity-100 transition-opacity" />
          <div className="relative">
            <Mic size={28} className="text-info transition-transform group-hover:scale-110 relative z-10" />
            <div className="absolute inset-0 bg-info/20 blur-md rounded-full scale-0 group-hover:scale-125 transition-transform duration-300" />
          </div>
          <div className="flex flex-col items-center">
            <span className="font-bold text-sm tracking-wide text-textPrimary">Voice Entry</span>
            <span className="text-[10px] font-bold text-info mt-0.5">Tamil Voice ON</span>
            <span className="text-[9px] font-medium text-textSecondary mt-0.5">Tap to speak</span>
          </div>
        </button>
      </div>

      {/* ── ACTION REQUIRED PANEL ── */}
      {actionAlerts.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="h-4 w-1 rounded-full bg-danger" />
            <h3 className="text-xs font-black text-textSecondary uppercase tracking-widest">Action Required</h3>
            <span className="text-[10px] font-black text-white bg-danger px-2 py-0.5 rounded-full">{actionAlerts.length}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {actionAlerts.map(a => {
              const colorMap = {
                danger: "bg-red-500/10 border-red-500/20 text-red-600 hover:bg-red-500/20",
                warning: "bg-orange-500/10 border-orange-500/20 text-orange-600 hover:bg-orange-500/20",
                info: "bg-blue-500/10 border-blue-500/20 text-blue-600 hover:bg-blue-500/20"
              };
              const ctaCls = {
                danger: "bg-danger/10 text-danger hover:bg-danger/20", 
                warning: "bg-warning/10 text-warning hover:bg-warning/20", 
                amber: "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20", 
                info: "bg-info/10 text-info hover:bg-info/20"
              };
              
              const safeColor = safeObjectAccess(colorMap, a.color, colorMap.info);
              const safeCtaClass = safeObjectAccess(ctaCls, a.color, ctaCls.info);
              
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-4 flex flex-col gap-3 transition-all cursor-pointer ${safeColor}`}
                  onClick={() => navigate(sanitizeNavigationUrl(a.route))}
                >
                  <div className="flex items-start gap-2">
                    <span className="text-xl">{a.icon}</span>
                    <div>
                      <p className="text-sm font-black text-textPrimary">{a.title}</p>
                      <p className="text-xs text-textSecondary font-semibold mt-0.5">{a.body}</p>
                    </div>
                  </div>
                  <button className={`mt-auto w-full py-1.5 rounded-lg text-xs font-black uppercase tracking-wide transition-colors ${safeCtaClass}`}>{a.cta} →</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── KPI CARDS ── */}
      <div className="flex flex-nowrap overflow-x-auto snap-x md:grid gap-4 md:grid-cols-2 xl:grid-cols-4 pb-2 md:pb-0 scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0">
        {canViewFinancial() && !isStore && (
          <div className="flex-none w-[220px] md:w-auto snap-start">
            <KpiCard label="Today's Sales" value={formatINR(metrics.totalRevenue)} icon={TrendingUp}
              trend={metrics.revenueTrend} accent="blue" subtext={`Profit today: ${formatINR(metrics.todayProfit)}`} />
          </div>
        )}
        {!isAcct && (
          <div className="flex-none w-[220px] md:w-auto snap-start">
            <KpiCard label="Active Orders" value={metrics.activeOrders} icon={ShoppingCart} accent="cyan"
              subtext={`Unpaid invoices: ${metrics.salesWaitingPayment} • Open batches: ${metrics.openPurchaseBatches}`} />
          </div>
        )}
        {(isAdmin || isStore) && (
          <div className="flex-none w-[220px] md:w-auto snap-start">
            <KpiCard label="Stock Alerts" value={computedStockAlerts} icon={AlertTriangle} accent="amber"
              subtext={`Expiring: ${expiringStock?.count || 0} • Low: ${lowStockBucket?.count || 0} • Healthy: ${healthyStockBucket?.count || 0}`} />
          </div>
        )}
        <div className="flex-none w-[220px] md:w-auto snap-start">
          <KpiCard label="Delivery Completion" value={metrics.onTimeDeliveryRate != null ? `${metrics.onTimeDeliveryRate.toFixed(0)}%` : "—"} icon={Truck} accent="green"
            subtext={`Delivered today: ${metrics.deliveredToday} • Pending: ${metrics.activeOrders}`} />
        </div>
      </div>

      {/* ── CHARTS GRID ── */}
      {(canViewFinancial() || isTrader) && !isStore && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="min-w-0 lg:col-span-2 flex flex-col justify-between">
            <div className="flex flex-col gap-3 mb-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-textPrimary">🐟 Fish Sales Trend</h3>
                <p className="text-xs text-textSecondary">Volume and revenue by top fish species.</p>
              </div>
              <div className="flex flex-wrap max-w-full bg-surface border border-border rounded-xl p-1 shadow-sm text-[11px] font-bold">
                {[{d:1,l:"Today"},{d:7,l:"7 Days"},{d:30,l:"30 Days"},{d:90,l:"90 Days"}].map(({d,l}) => (
                  <span key={d} onClick={() => setSalesDays(d)} className={`cursor-pointer px-3 py-1.5 rounded-lg transition-all ${salesDays===d?"text-primary bg-primary/10 shadow-sm":"text-textSecondary hover:text-textPrimary hover:bg-border/30"}`}>{l}</span>
                ))}
              </div>
            </div>
            <FishSalesTrendChart data={fishSalesTrend} />
          </Card>

          <Card className="min-w-0 flex flex-col justify-between overflow-hidden">
            <div>
              <h3 className="text-base font-bold text-textPrimary">📊 Outstanding Collections</h3>
              <p className="text-xs text-textSecondary mb-1">Aging buckets by buyer.</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {[{label:"0–30d",color:"#3b82f6"},{label:"31–60d",color:"#f59e0b"},{label:"61–90d",color:"#f97316"},{label:"90+d",color:"#ef4444"}].map(b => (
                  <span key={b.label} className="flex items-center gap-1 text-[9px] font-bold text-textSecondary">
                    <span className="w-2 h-2 rounded-sm" style={{background:b.color}} />{b.label}
                  </span>
                ))}
              </div>
            </div>
            <OutstandingCollectionsChart data={outstandingCollections} />
          </Card>

          <Card className="min-w-0 lg:col-span-2 flex flex-col justify-between">
            <div className="mb-4">
              <h3 className="text-base font-bold text-textPrimary">⚖️ Purchase vs Sales</h3>
              <p className="text-xs text-textSecondary">Daily KG acquired vs sold — gross margin overlay.</p>
            </div>
            <DailyPurchaseVsSalesChart data={purchaseVsSales} />
          </Card>

          <Card className="min-w-0 lg:col-span-1 flex flex-col justify-between">
            <div className="mb-4">
              <h3 className="text-base font-bold text-textPrimary">💸 Cash Flow Trend</h3>
              <p className="text-xs text-textSecondary">Collections over 30 days.</p>
            </div>
            <PaymentCollectionTrendChart data={paymentCollectionTrend} />
          </Card>

          <Card className="min-w-0 lg:col-span-3 flex flex-col justify-between">
            <div className="mb-4">
              <h3 className="text-base font-bold text-textPrimary">📈 Market Price Trend</h3>
              <p className="text-xs text-textSecondary">Daily avg. market price / KG across species.</p>
            </div>
            <MarketPriceTrendChart data={marketPriceTrend} />
          </Card>
        </div>
      )}

      {/* ── LOWER ROW: Orders + Products + Inventory ── */}
      <div className="grid gap-4 lg:grid-cols-3">
        {(isAdmin || isTrader || isAcct) && (
          <Card className="lg:col-span-2 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-textPrimary">🧾 Recent Orders</h3>
                <p className="text-xs text-textSecondary">Live order status with quick actions.</p>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary" size={14} />
                <input type="text" placeholder="Search invoice or buyer..." value={orderSearch}
                  onChange={(e) => { setOrderSearch(e.target.value); setOrderPage(1); }}
                  className="pl-9 pr-3 py-1.5 text-xs bg-surface border border-border/50 rounded-lg focus:outline-none focus:border-primary w-full sm:w-48" />
              </div>
            </div>
            {(() => {
              const filtered = recentOrders
                .filter(o =>
                  String(o.invoice_number || "").toLowerCase().includes(orderSearch.toLowerCase()) ||
                  String(o.buyer_name || "").toLowerCase().includes(orderSearch.toLowerCase())
                )
                .slice(0, 10);
              const totalPages = Math.ceil(filtered.length / ordersPerPage) || 1;
              const paginated  = filtered.slice((orderPage - 1) * ordersPerPage, orderPage * ordersPerPage);

              if (recentOrders.length === 0) {
                return (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-border/50 rounded-2xl bg-surface/50 m-2">
                    <div className="bg-primary/10 text-primary p-4 rounded-full mb-4"><Inbox className="h-8 w-8" /></div>
                    <h4 className="text-sm font-extrabold text-textPrimary mb-1">No Recent Orders</h4>
                    <p className="text-xs text-textSecondary font-semibold mb-4 max-w-[200px]">No pending or recent trading actions to display.</p>
                    <button onClick={() => navigate("/dashboard/sales/new")} className="text-xs font-bold bg-primary text-ctaText px-4 py-2 rounded-lg hover:bg-primaryHover transition-colors shadow-sm">Create Sale Entry</button>
                  </div>
                );
              }

              return (
                <div className="flex flex-col h-full justify-between">
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/60 text-left text-[11px] font-extrabold uppercase tracking-widest text-textSecondary bg-border/10">
                          <th className="py-3 px-4">Invoice</th>
                          <th className="py-3 px-4">Buyer</th>
                          <th className="py-3 px-4">Amount</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {paginated.map((order) => {
                          const key = (order.delivery_status || "pending").toLowerCase();
                          const cls = DELIVERY_CLS[key] || DELIVERY_CLS.pending;
                          return (
                            <tr key={order.id} className="hover:bg-hover transition-colors group">
                              <td className="py-3 px-4 font-bold text-primary text-xs">{order.invoice_number}</td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-black text-primary shrink-0">
                                    {(order.buyer_name || "?")[0].toUpperCase()}
                                  </div>
                                  <span className="font-semibold text-textPrimary text-xs">{order.buyer_name}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-bold text-textPrimary text-xs">{formatINR(order.final_amount ?? order.total_revenue)}</td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide border ${cls}`}>
                                  <span className={`h-1.5 w-1.5 rounded-full ${key==="pending"?"bg-warning animate-pulse":key==="delivered"?"bg-success":"bg-current"}`} />
                                  {order.delivery_status_display || order.delivery_status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button onClick={() => navigate("/dashboard/orders")} className="text-[10px] font-bold text-textSecondary hover:text-primary px-2.5 py-1.5 rounded-lg bg-border/30 hover:bg-primary/10 border border-transparent hover:border-primary/20 transition-colors">View</button>
                                  {key==="pending" && <button onClick={() => navigate("/dashboard/payments")} className="text-[10px] font-bold text-white px-2.5 py-1.5 rounded-lg bg-success hover:bg-success/90 shadow-sm transition-colors border border-success">Collect</button>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {paginated.length === 0 && (
                          <tr><td colSpan={5} className="py-6 text-center text-xs text-textSecondary">No orders match your search.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between pt-4 mt-2 border-t border-border/40">
                    <p className="text-[10px] text-textSecondary font-semibold">Page {orderPage} of {totalPages}</p>
                    <div className="flex gap-1">
                      <button disabled={orderPage===1} onClick={() => setOrderPage(p=>p-1)} className="px-2.5 py-1 text-[11px] font-bold bg-border/20 text-textSecondary rounded hover:bg-border/40 disabled:opacity-30">Prev</button>
                      <button disabled={orderPage===totalPages} onClick={() => setOrderPage(p=>p+1)} className="px-2.5 py-1 text-[11px] font-bold bg-border/20 text-textSecondary rounded hover:bg-border/40 disabled:opacity-30">Next</button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </Card>
        )}

        <div className={`space-y-4 flex flex-col ${(isAdmin || isTrader || isAcct) ? "" : "lg:col-span-3"}`}>
          {/* Top Products */}
          {canViewFinancial() && !isStore && (
            <Card>
              <h3 className="text-base font-bold text-textPrimary">🏆 Top Products</h3>
              <p className="text-xs text-textSecondary mb-4">Revenue, weight sold, and profit from sales.</p>
              <div className="space-y-3.5">
                {topFish.map((item, idx) => {
                  const pct = Math.round((item.revenue / maxRevenue) * 100);
                  const profitMargin = item.revenue ? (item.profit / item.revenue) * 100 : 0;
                  return (
                    <div key={item.name || idx} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <div className="flex items-center gap-2">
                          <span className="text-textSecondary font-extrabold opacity-40 w-4 text-sm">{idx+1}.</span>
                          <div className="bg-primary/10 text-primary p-2 rounded-xl border border-primary/20 shadow-sm"><Fish size={16} /></div>
                          <div>
                            <span className="text-textPrimary block leading-none mb-0.5">{item.name}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-textSecondary font-semibold">{item.weightSold.toLocaleString()} KG</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-textPrimary block leading-none mb-0.5">{formatINR(item.revenue)}</span>
                          <span className="text-[10px] text-success flex items-center justify-end gap-0.5"><ArrowUp size={10} />{profitMargin.toFixed(1)}% Profit</span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/20">
                        <div className="h-full rounded-full bg-gradient-to-r from-primary to-cyan-400 transition-all duration-500" style={{width:`${pct}%`}} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Inventory Health */}
          {(isAdmin || isStore) && (
            <Card className={`min-w-0 ${isStore ? "border-primary border-2" : ""}`}>
              <h3 className="text-base font-bold text-textPrimary">🧊 Inventory Health</h3>
              <p className="text-xs text-textSecondary mb-1">Cold storage status by weight and batches.</p>
              {inventoryHealth.length > 0 && (() => {
                const exp  = inventoryHealth.find(s => s.status === "Expiring Soon");
                const crit = inventoryHealth.find(s => s.status === "Critical");
                const risk = ((exp?.count || 0) * 2 + (crit?.count || 0) * 3);
                const lvl  = risk >= 6 ? "Critical" : risk >= 3 ? "Warning" : "Healthy";
                const cls  = lvl === "Critical" ? "text-danger bg-danger/10 border-danger/20" : lvl === "Warning" ? "text-warning bg-warning/10 border-warning/20" : "text-success bg-success/10 border-success/20";
                return (
                  <div className={`mb-3 flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold ${cls}`}>
                    <span>Cold Storage Risk</span>
                    <span>{lvl} {lvl==="Critical"?"⚠":lvl==="Warning"?"△":"✓"}</span>
                  </div>
                );
              })()}
              <InventoryHealthChart data={inventoryHealth} />
            </Card>
          )}

          {/* System Alerts */}
          {riskAlerts.length > 0 && (
            <Card>
              <h3 className="text-base font-bold text-textPrimary mb-3">⚡ System Alerts</h3>
              <div className="space-y-2">
                {riskAlerts.slice(0, 4).map((alert, idx) => {
                  const msg       = String(alert?.message || alert || "");
                  const isCrit    = msg.toLowerCase().includes("expir") || msg.toLowerCase().includes("critical");
                  const isWarn    = msg.toLowerCase().includes("low");
                  const borderCls = isCrit ? "border-danger/30 bg-danger/5" : isWarn ? "border-warning/30 bg-warning/5" : "border-info/30 bg-info/5";
                  const textCls   = isCrit ? "text-danger" : isWarn ? "text-warning" : "text-info";
                  return (
                    <div key={idx} className={`group relative flex items-start gap-3 rounded-xl border ${borderCls} p-3.5 text-xs hover:shadow-md transition-all cursor-pointer overflow-hidden`}>
                      <div className={`absolute top-0 left-0 w-1 h-full ${isCrit?"bg-danger":isWarn?"bg-warning":"bg-info"}`} />
                      <div className={`shrink-0 p-1.5 rounded-lg bg-surface border border-border/50 shadow-sm ${textCls}`}><AlertTriangle size={16} /></div>
                      <div className="flex-1 pt-0.5">
                        <span className="text-textPrimary font-bold leading-relaxed block pr-4">{msg}</span>
                        <span className={`text-[10px] font-semibold mt-1 block ${textCls} opacity-80 uppercase tracking-widest`}>
                          {isCrit?"Immediate Action Required":isWarn?"Review Needed":"System Notice"}
                        </span>
                      </div>
                      <div className={`absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity ${textCls}`}><ChevronRight size={14} /></div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* ── MARKET INTELLIGENCE + AI SUGGESTIONS ── */}
      {(isAdmin || isTrader) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-textPrimary">🌊 Today's Market Intelligence</h3>
                <p className="text-xs text-textSecondary">Live harbor price signals — Chennai market.</p>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${isMarketOpen ? "text-success bg-success/10 border-success/20" : "text-textSecondary bg-border/20 border-border"}`}>
                {isMarketOpen ? "🟢 Market Open" : "🔴 Market Closed"}
              </span>
            </div>
            <div className="space-y-2">
              {marketPrices.length > 0 ? marketPrices.map((m) => (
                <div key={m.name} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-bg border border-border hover:border-primary/30 transition-colors">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🐟</span>
                    <div>
                      <p className="text-sm font-black text-textPrimary">{m.name}</p>
                      <p className="text-[10px] font-bold text-textSecondary">{m.subtitle}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-textPrimary">{formatCurrencyPerKg(m.price, { maximumFractionDigits: 0 })}</p>
                    <p className={`text-[10px] font-black flex items-center justify-end gap-0.5 ${m.trend==="up"?"text-success":"text-danger"}`}>
                      {m.trend==="up" ? <TrendingUp size={10} /> : <TrendingDown size={10} />} {m.delta}
                    </p>
                  </div>
                </div>
              )) : (
                <p className="text-xs text-textSecondary py-4 text-center">Record sales or market prices to view live harbor signals.</p>
              )}
            </div>
            <div className="mt-3 pt-3 border-t border-border flex justify-between text-[10px] font-bold text-textSecondary">
              <span>Net Cash: <span className={metrics.netCashPosition >= 0 ? "text-success" : "text-danger"}>{formatINR(metrics.netCashPosition)}</span></span>
              <span>Top Margin: <span className="text-primary">{topFish[0] ? `${topFish[0].name}` : "—"}</span></span>
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 mb-4">
              <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0"><Activity size={18} /></div>
              <div>
                <h3 className="text-base font-bold text-textPrimary">🤖 AI Trade Suggestions</h3>
                <p className="text-xs text-textSecondary">Powered by 14-day trading pattern analysis.</p>
              </div>
            </div>
            <div className="space-y-3">
              {aiSuggestions.map((s, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-bg border border-border hover:border-primary/30 transition-colors">
                  <span className="text-xl shrink-0">{s.icon}</span>
                  <p className="text-xs font-semibold text-textPrimary leading-relaxed">{s.msg}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-border">
              <p className="text-[10px] font-bold text-textSecondary text-center">Suggestions updated hourly based on live market data</p>
            </div>
          </Card>
        </div>
      )}

    </div>
  );
}

// ---- Dashboard Page Dispatcher ----