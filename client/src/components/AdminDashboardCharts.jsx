import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

const DEFAULT_TREND = {
  today: [
    { label: '9 AM', sales: 1850, purchase: 900 },
    { label: '11 AM', sales: 3200, purchase: 1400 },
    { label: '1 PM', sales: 4100, purchase: 2200 },
    { label: '3 PM', sales: 2950, purchase: 1100 },
    { label: '5 PM', sales: 3600, purchase: 1900 },
    { label: '7 PM', sales: 2750, purchase: 800 },
  ],
  week: [
    { label: 'Mon', sales: 16400, purchase: 11200 },
    { label: 'Tue', sales: 18200, purchase: 9800 },
    { label: 'Wed', sales: 15900, purchase: 14100 },
    { label: 'Thu', sales: 21400, purchase: 12600 },
    { label: 'Fri', sales: 19800, purchase: 10900 },
    { label: 'Sat', sales: 22900, purchase: 15400 },
    { label: 'Sun', sales: 10200, purchase: 6300 },
  ],
  month: [
    { label: 'Wk 1', sales: 118500, purchase: 84200 },
    { label: 'Wk 2', sales: 142300, purchase: 96400 },
    { label: 'Wk 3', sales: 136900, purchase: 91800 },
    { label: 'Wk 4', sales: 145200, purchase: 96000 },
  ],
};

const DEFAULT_CATEGORIES = [
  { name: 'Tablets', value: 312000 },
  { name: 'Syrups', value: 198000 },
  { name: 'Injections', value: 164000 },
  { name: 'OTC', value: 142000 },
  { name: 'Devices', value: 96400 },
];

const STOCK_COLORS = ['#10b981', '#f59e0b', '#f97316', '#ef4444'];

function formatShortINR(val) {
  const num = Number(val || 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
  return `₹${num}`;
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: '#0f172a',
        color: '#f8fafc',
        padding: '8px 12px',
        borderRadius: 10,
        fontSize: 12,
        boxShadow: '0 10px 24px rgba(15,23,42,0.28)',
      }}
    >
      {label && <div style={{ fontWeight: 700, marginBottom: 4 }}>{label}</div>}
      {payload.map((entry) => (
        <div key={entry.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
          <span style={{ color: entry.color }}>{entry.name}</span>
          <strong>{formatINR(entry.value)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboardCharts({
  metrics,
  salesPeriod = 'today',
  primaryColor = '#0f172a',
  basePath = '/admin',
}) {
  const trendData = metrics?.trend?.[salesPeriod] || DEFAULT_TREND[salesPeriod] || DEFAULT_TREND.today;
  const categoryData = metrics?.categories || DEFAULT_CATEGORIES;

  const healthyCount = Math.max(
    0,
    (metrics?.totalProducts || 0) -
      (metrics?.lowStock?.count || 0) -
      (metrics?.nearExpiry?.count || 0) -
      (metrics?.expiredStock?.count || 0)
  );

  const stockHealth = [
    { name: 'Healthy', value: healthyCount },
    { name: 'Low Stock', value: metrics?.lowStock?.count || 0 },
    { name: 'Near Expiry', value: metrics?.nearExpiry?.count || 0 },
    { name: 'Expired', value: metrics?.expiredStock?.count || 0 },
  ];

  const cashFlowData = [
    { name: 'Receivables', amount: metrics?.receivables || 0 },
    { name: 'Payables', amount: metrics?.payables || 0 },
    { name: 'Gross Profit', amount: metrics?.grossProfit || 0 },
  ];

  return (
    <div className="ims-charts-grid">
      <div className="ims-chart-card ims-span-8">
        <div className="ims-chart-head">
          <div>
            <h2 className="ims-chart-title">Sales vs Purchase Trend</h2>
            <p className="ims-chart-sub">
              Showing {salesPeriod === 'today' ? "today's hourly" : salesPeriod === 'week' ? 'last 7 days' : 'monthly weekly'} comparison
            </p>
          </div>
          <Link to={`${basePath}/reports/sales-report`} className="ims-chart-link">
            Open Report
          </Link>
        </div>

        <div className="ims-chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="imsSalesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={primaryColor} stopOpacity={0.34} />
                  <stop offset="95%" stopColor={primaryColor} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="imsPurchaseFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={formatShortINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="sales"
                name="Sales"
                stroke={primaryColor}
                strokeWidth={2.5}
                fill="url(#imsSalesFill)"
              />
              <Area
                type="monotone"
                dataKey="purchase"
                name="Purchase"
                stroke="#10b981"
                strokeWidth={2.2}
                fill="url(#imsPurchaseFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ims-chart-card ims-span-4">
        <div className="ims-chart-head">
          <div>
            <h2 className="ims-chart-title">Stock Health</h2>
            <p className="ims-chart-sub">Active products by status</p>
          </div>
          <Link to={`${basePath}/inventory/expiry-management`} className="ims-chart-link">
            Inspect
          </Link>
        </div>

        <div className="ims-chart-body is-compact">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={stockHealth}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={56}
                outerRadius={82}
                paddingAngle={3}
              >
                {stockHealth.map((entry, idx) => (
                  <Cell key={entry.name} fill={STOCK_COLORS[idx % STOCK_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name) => [`${value} items`, name]}
                contentStyle={{
                  background: '#0f172a',
                  border: 0,
                  borderRadius: 10,
                  color: '#fff',
                  fontSize: 12,
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="ims-legend-row">
          {stockHealth.map((entry, idx) => (
            <span key={entry.name} className="ims-legend-item">
              <span className="ims-legend-dot" style={{ backgroundColor: STOCK_COLORS[idx] }} />
              {entry.name}: {entry.value}
            </span>
          ))}
        </div>
      </div>

      <div className="ims-chart-card ims-span-6">
        <div className="ims-chart-head">
          <div>
            <h2 className="ims-chart-title">Inventory Valuation by Category</h2>
            <p className="ims-chart-sub">Current stock value distribution</p>
          </div>
          <Link to={`${basePath}/inventory/products-category?view=valuation`} className="ims-chart-link">
            View Stock
          </Link>
        </div>

        <div className="ims-chart-body is-compact">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={formatShortINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" name="Valuation" fill={primaryColor} radius={[8, 8, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ims-chart-card ims-span-6">
        <div className="ims-chart-head">
          <div>
            <h2 className="ims-chart-title">Receivables, Payables & Gross Profit</h2>
            <p className="ims-chart-sub">Quick working-capital snapshot</p>
          </div>
          <Link to={`${basePath}/accounts-finance/profit-loss`} className="ims-chart-link">
            P&amp;L
          </Link>
        </div>

        <div className="ims-chart-body is-compact">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={cashFlowData}
              layout="vertical"
              margin={{ top: 8, right: 18, left: 16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tickFormatter={formatShortINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11.5, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} width={86} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="amount" name="Amount" radius={[0, 8, 8, 0]} maxBarSize={30}>
                <Cell fill="#0ea5e9" />
                <Cell fill="#d946ef" />
                <Cell fill="#10b981" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}