import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  ShoppingBag,
  BadgeIndianRupee,
  Boxes,
  Package,
  AlertTriangle,
  Skull,
  Clock,
  Users,
  Truck,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import AdminDashboardCharts from './AdminDashboardCharts';
import '../styles/dashboard.css';

const DEFAULT_METRICS = {
  sales: { today: 18450, week: 124800, month: 542900 },
  totalPurchase: 368400,
  grossProfit: 174500,
  stockValuation: 912400,
  totalProducts: 418,
  lowStock: { count: 14, value: 38200 },
  expiredStock: { count: 3, value: 6450 },
  nearExpiry: { count: 9, value: 27900 },
  totalCustomers: 162,
  totalSuppliers: 29,
  receivables: 84300,
  payables: 61750,
};

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export default function DashboardKpis({
  role = 'admin',
  config = {},
  metrics = DEFAULT_METRICS,
  onRefresh,
  isSyncing = false,
}) {
  const [salesPeriod, setSalesPeriod] = useState('today');
  const primaryColor = config.primaryColor || '#0f172a';
  const basePath = role === 'sales' ? '/sales' : '/admin';

  const cards = useMemo(() => {
    const periodLabel =
      salesPeriod === 'today' ? "Today's" : salesPeriod === 'week' ? 'Weekly' : 'Monthly';

    return [
      {
        id: 'total-sales',
        title: 'Total Sales',
        value: formatINR(metrics.sales?.[salesPeriod]),
        subtext: `${periodLabel} · T ${formatINR(metrics.sales?.today)} · W ${formatINR(metrics.sales?.week)} · M ${formatINR(metrics.sales?.month)}`,
        to: `${basePath}/sales/sales-invoice?period=${salesPeriod}`,
        icon: TrendingUp,
        tone: 'text-emerald-700 bg-emerald-100/80',
      },
      {
        id: 'total-purchase',
        title: 'Total Purchase',
        value: formatINR(metrics.totalPurchase),
        subtext: 'Purchase amount',
        to: `${basePath}/purchase/purchase-invoice`,
        icon: ShoppingBag,
        tone: 'text-blue-700 bg-blue-100/80',
      },
      {
        id: 'gross-profit',
        title: 'Gross Profit',
        value: formatINR(metrics.grossProfit),
        subtext: 'Sales minus cost of goods sold',
        to: role === 'sales' ? `${basePath}/my-report?tab=margin` : `${basePath}/accounts-finance/profit-loss`,
        icon: BadgeIndianRupee,
        tone: 'text-indigo-700 bg-indigo-100/80',
      },
      {
        id: 'stock-valuation',
        title: 'Stock Valuation',
        value: formatINR(metrics.stockValuation),
        subtext: 'Total inventory value',
        to: `${basePath}/inventory/products-category?view=valuation`,
        icon: Boxes,
        tone: 'text-slate-800 bg-slate-200/80',
      },
      {
        id: 'total-products',
        title: 'Total Products',
        value: String(metrics.totalProducts ?? 0),
        subtext: 'Active product count',
        to: `${basePath}/inventory/products-category?filter=active`,
        icon: Package,
        tone: 'text-cyan-700 bg-cyan-100/80',
      },
      {
        id: 'low-stock',
        title: 'Low Stock',
        value: String(metrics.lowStock?.count ?? 0),
        subtext: `Below reorder level · ${formatINR(metrics.lowStock?.value)}`,
        to: `${basePath}/inventory/products-category?filter=low_stock`,
        icon: AlertTriangle,
        tone: 'text-amber-700 bg-amber-100/90',
        alert: (metrics.lowStock?.count ?? 0) > 0,
      },
      {
        id: 'expired-stock',
        title: 'Expired Stock',
        value: `${metrics.expiredStock?.count ?? 0} qty`,
        subtext: `Expired value · ${formatINR(metrics.expiredStock?.value)}`,
        to: `${basePath}/inventory/expiry-management?filter=expired`,
        icon: Skull,
        tone: 'text-rose-700 bg-rose-100/80',
        alert: (metrics.expiredStock?.count ?? 0) > 0,
      },
      {
        id: 'near-expiry',
        title: 'Near Expiry',
        value: `${metrics.nearExpiry?.count ?? 0} batches`,
        subtext: `Approaching expiry · ${formatINR(metrics.nearExpiry?.value)}`,
        to: `${basePath}/inventory/expiry-management?filter=near_expiry`,
        icon: Clock,
        tone: 'text-orange-700 bg-orange-100/80',
        alert: (metrics.nearExpiry?.count ?? 0) > 0,
      },
      {
        id: 'total-customers',
        title: 'Total Customers',
        value: String(metrics.totalCustomers ?? 0),
        subtext: 'Active customer count',
        to: `${basePath}/sales/customer?status=active`,
        icon: Users,
        tone: 'text-violet-700 bg-violet-100/80',
      },
      {
        id: 'total-suppliers',
        title: 'Total Suppliers',
        value: String(metrics.totalSuppliers ?? 0),
        subtext: 'Active supplier count',
        to: `${basePath}/purchase/suppliers?status=active`,
        icon: Truck,
        tone: 'text-teal-700 bg-teal-100/80',
      },
      {
        id: 'receivables',
        title: 'Receivables',
        value: formatINR(metrics.receivables),
        subtext: 'Customer outstanding',
        to: `${basePath}/sales/credit-management?filter=receivables`,
        icon: ArrowDownLeft,
        tone: 'text-sky-700 bg-sky-100/80',
      },
      {
        id: 'payables',
        title: 'Payables',
        value: formatINR(metrics.payables),
        subtext: 'Supplier outstanding',
        to: `${basePath}/purchase/supplier-payments?filter=payables`,
        icon: ArrowUpRight,
        tone: 'text-fuchsia-700 bg-fuchsia-100/80',
      },
    ];
  }, [metrics, salesPeriod, basePath, role]);

  return (
    <section className="ims-dash" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-dash-header">
        <div>
          <h1 className="ims-dash-title">
            {role === 'sales' ? 'Sales Desktop Dashboard' : 'Admin Dashboard'}
          </h1>
          <p className="ims-dash-subtitle">
            Click any KPI card to open the matching module with filters applied.
          </p>
        </div>

        <div className="ims-dash-controls">
          <div className="ims-segment-3d" role="group" aria-label="Sales period">
            {[
              { key: 'today', label: 'Today' },
              { key: 'week', label: 'Weekly' },
              { key: 'month', label: 'Monthly' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSalesPeriod(tab.key)}
                className={`ims-segment-btn ${salesPeriod === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isSyncing}
              className="ims-refresh-btn"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      <div className="ims-kpi-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.id}
              to={card.to}
              className={`ims-kpi-card ${card.alert ? 'is-alert' : ''}`}
            >
              <div className="ims-kpi-top">
                <div className="min-w-0">
                  <p className="ims-kpi-label">{card.title}</p>
                  <p className="ims-kpi-value">{card.value}</p>
                </div>
                <span className={`ims-kpi-icon-3d ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="ims-kpi-sub">{card.subtext}</p>
            </Link>
          );
        })}
      </div>

      <AdminDashboardCharts
        metrics={metrics}
        salesPeriod={salesPeriod}
        primaryColor={primaryColor}
        basePath={basePath}
      />
    </section>
  );
}