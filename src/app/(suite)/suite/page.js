import Link from "next/link";
import {
  FiAlertTriangle,
  FiArrowRight,
  FiBox,
  FiClock,
  FiDollarSign,
  FiShoppingCart,
} from "react-icons/fi";
import { requireSession } from "@/lib/authz";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatCurrency,
  formatDateTime,
  MOVEMENT_ACTION_LABELS,
  ORDER_STATUS_VARIANT,
} from "@/lib/format";
import { ORDER_STATUS_VALUES } from "@/lib/order-constants";
import { serializeDoc } from "@/lib/serialize";
import { getDashboardData } from "@/services/dashboard";
import styles from "./suite-dashboard.module.scss";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Suite Home — Opervia",
};

const STATUS_BAR_CLASS = {
  Draft: styles.barDraft,
  Submitted: styles.barSubmitted,
  Approved: styles.barApproved,
  Packed: styles.barPacked,
  Dispatched: styles.barDispatched,
  Delivered: styles.barDelivered,
  Rejected: styles.barRejected,
  Cancelled: styles.barCancelled,
};

export default async function SuiteHomePage() {
  const ctx = await requireSession();
  const data = serializeDoc(await getDashboardData(ctx));
  const {
    kpis,
    statusBreakdown,
    warehouseSummary,
    topProducts,
    lowStockItems,
    recentOrders,
    recentMovements,
  } = data;

  const maxStatusCount = Math.max(
    1,
    ...ORDER_STATUS_VALUES.map((s) => statusBreakdown[s]?.count || 0)
  );
  const totalUnits = kpis.totalAvailableUnits + kpis.totalReservedUnits;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {ctx.name || ctx.email}
          </h2>
          <p className="text-sm text-slate-600">
            Live metrics for <strong>{ctx.companyName}</strong> · Role:{" "}
            <strong>{ctx.role}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(ctx.role === "Admin" || ctx.role === "Sales") && (
            <Link href="/orders/new">
              <Button variant="brand" size="sm">
                New Order
                <FiArrowRight size={14} />
              </Button>
            </Link>
          )}
          <Link href="/inventory">
            <Button variant="outline" size="sm">
              Inventory
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className={styles.kpiGrid}>
        <Card className={styles.kpiCard}>
          <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
            <div>
              <CardDescription>Total Order Value</CardDescription>
              <CardTitle className="text-2xl mt-1">
                {formatCurrency(kpis.totalOrderValue)}
              </CardTitle>
            </div>
            <span className={styles.kpiIcon}>
              <FiDollarSign size={18} />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Across {kpis.totalOrders.toLocaleString("en-IN")} orders (excl.
            rejected/cancelled)
          </CardContent>
        </Card>

        <Card className={styles.kpiCard}>
          <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
            <div>
              <CardDescription>Pending Orders</CardDescription>
              <CardTitle className="text-2xl mt-1">
                {kpis.pendingOrdersCount.toLocaleString("en-IN")}
              </CardTitle>
            </div>
            <span className={styles.kpiIcon}>
              <FiClock size={18} />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Value {formatCurrency(kpis.pendingOrdersValue)} ·{" "}
            <strong className="text-amber-700">
              {kpis.submittedAwaitingApproval} awaiting approval
            </strong>
          </CardContent>
        </Card>

        <Card className={styles.kpiCard}>
          <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
            <div>
              <CardDescription>Low-Stock Alerts</CardDescription>
              <CardTitle className="text-2xl mt-1">
                {kpis.lowStockCount.toLocaleString("en-IN")}
              </CardTitle>
            </div>
            <span className={`${styles.kpiIcon} ${styles.kpiIconWarn}`}>
              <FiAlertTriangle size={18} />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Warehouse SKUs at or below reorder threshold
          </CardContent>
        </Card>

        <Card className={styles.kpiCard}>
          <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
            <div>
              <CardDescription>Stock On Hand</CardDescription>
              <CardTitle className="text-2xl mt-1">
                {totalUnits.toLocaleString("en-IN")}
              </CardTitle>
            </div>
            <span className={styles.kpiIcon}>
              <FiBox size={18} />
            </span>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {kpis.totalAvailableUnits.toLocaleString("en-IN")} available ·{" "}
            <span className="text-[#0f766e] font-medium">
              {kpis.totalReservedUnits.toLocaleString("en-IN")} reserved
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Order Status Breakdown & Warehouse Summary */}
      <div className={styles.twoCol}>
        <Card>
          <CardHeader>
            <CardTitle>Order Pipeline Breakdown</CardTitle>
            <CardDescription>Live count and value by workflow status</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {ORDER_STATUS_VALUES.map((status) => {
              const bucket = statusBreakdown[status] || { count: 0, value: 0 };
              const pct = Math.round((bucket.count / maxStatusCount) * 100);
              return (
                <div key={status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant={ORDER_STATUS_VARIANT[status] || "secondary"}>
                        {status}
                      </Badge>
                      <span className="text-slate-600 font-medium">
                        {bucket.count}
                      </span>
                    </div>
                    <span className="font-medium text-slate-800">
                      {formatCurrency(bucket.value)}
                    </span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={`${styles.barFill} ${STATUS_BAR_CLASS[status] || ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Warehouse Stock Balance</CardTitle>
            <CardDescription>
              Available vs. reserved units across {warehouseSummary.length} hubs
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {warehouseSummary.map((wh) => {
              const availPct =
                wh.totalStock > 0
                  ? Math.round((wh.available / wh.totalStock) * 100)
                  : 0;
              const resPct = 100 - availPct;
              return (
                <div
                  key={wh._id}
                  className="rounded-lg border border-slate-200 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">
                        {wh.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono">{wh.code}</span> · {wh.city}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold text-slate-900">
                        {wh.totalStock.toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-slate-500">total units</div>
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={styles.barFill}
                      style={{ width: `${availPct}%` }}
                    />
                    <div
                      className={styles.barFillReserved}
                      style={{ width: `${resPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      Available:{" "}
                      <strong>{wh.available.toLocaleString("en-IN")}</strong>
                    </span>
                    <span>
                      Reserved:{" "}
                      <strong className="text-amber-700">
                        {wh.reserved.toLocaleString("en-IN")}
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Top Products & Low Stock Alerts */}
      <div className={styles.twoCol}>
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Top Selling Products</CardTitle>
              <CardDescription>Ranked by non-cancelled order revenue</CardDescription>
            </div>
            <Link href="/inventory">
              <Button variant="ghost" size="sm">
                View all
              </Button>
            </Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-50 border-y border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 px-4 font-semibold">Product</th>
                  <th className="py-2 px-4 font-semibold text-right">Units</th>
                  <th className="py-2 px-4 font-semibold text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topProducts.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <Link
                        href={`/inventory/${p._id}`}
                        className="font-medium text-slate-900 hover:text-[#0f766e]"
                      >
                        {p.name}
                      </Link>
                      <div className="text-xs font-mono text-slate-500">{p.sku}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700">
                      {p.unitsSold.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                      {formatCurrency(p.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Low-Stock Alerts</CardTitle>
              <CardDescription>Most urgent replenishment shortages</CardDescription>
            </div>
            <Link href="/inventory?lowStock=true">
              <Button variant="ghost" size="sm">
                See low stock
              </Button>
            </Link>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-50 border-y border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 px-4 font-semibold">Product</th>
                  <th className="py-2 px-4 font-semibold">Hub</th>
                  <th className="py-2 px-4 font-semibold text-right">Avail / Reorder</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500">
                      All warehouse stock levels are healthy.
                    </td>
                  </tr>
                ) : (
                  lowStockItems.map((item) => (
                    <tr
                      key={`${item.productId}-${item.warehouseId}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-2.5 px-4">
                        <Link
                          href={`/inventory/${item.productId}`}
                          className="font-medium text-slate-900 hover:text-[#0f766e]"
                        >
                          {item.name}
                        </Link>
                        <div className="text-xs font-mono text-slate-500">
                          {item.sku}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                        {item.warehouseCode}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs">
                        <strong className="text-red-700">{item.available}</strong>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-600">{item.reorderLevel}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Recent Orders & Stock Activity */}
      <div className={styles.twoCol}>
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2">
              <FiShoppingCart size={16} className="text-[#0f766e]" />
              Recent Orders
            </CardTitle>
            <Link href="/orders">
              <Button variant="ghost" size="sm">
                All orders
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentOrders.map((o) => (
              <Link
                key={o._id}
                href={`/orders/${o._id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {o.orderNumber}
                    </span>
                    <Badge variant={ORDER_STATUS_VARIANT[o.status] || "secondary"}>
                      {o.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {o.customerName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold text-slate-900">
                    {formatCurrency(o.totalAmount)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatDateTime(o.updatedAt)}
                  </div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle>Recent Stock Movements</CardTitle>
            <Link href="/inventory/movements">
              <Button variant="ghost" size="sm">
                Full ledger
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentMovements.map((m) => (
              <div
                key={m._id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      {MOVEMENT_ACTION_LABELS[m.action] || m.action}
                    </Badge>
                    <span className="font-mono font-semibold text-slate-800">
                      {m.sku}
                    </span>
                    <span className="font-mono text-slate-400">
                      {m.warehouseCode}
                    </span>
                  </div>
                  <div className="text-slate-500 truncate mt-1">
                    {m.reason} · {m.actorName}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div
                    className={
                      m.availableDelta > 0
                        ? "text-emerald-700 font-semibold"
                        : m.availableDelta < 0
                        ? "text-red-700 font-semibold"
                        : "text-slate-400"
                    }
                  >
                    A: {m.availableDelta > 0 ? `+${m.availableDelta}` : m.availableDelta}
                  </div>
                  <div
                    className={
                      m.reservedDelta > 0
                        ? "text-[#0f766e] font-semibold"
                        : m.reservedDelta < 0
                        ? "text-amber-700 font-semibold"
                        : "text-slate-400"
                    }
                  >
                    R: {m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
