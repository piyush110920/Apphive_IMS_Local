import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Receipt,
  TrendingUp,
  AlertTriangle,
  Clock,
  RotateCcw,
  CreditCard,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import {
  filterNotificationsForSession,
  NOTIF_STORAGE_KEY,
  NOTIF_SYNC_EVENT,
  resolveNotificationPortalPath,
} from '../../utils/notificationScope';
import '../../styles/sales-dashboard.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';

function safeReadArray(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

function normalizeStr(v) {
  return String(v || '').trim().toLowerCase();
}

function withinPeriod(dateStr, period) {
  if (period === 'monthly') return true;
  const ts = Date.parse(dateStr || '');
  if (Number.isNaN(ts)) return true;
  const diffDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  if (period === 'today') return diffDays <= 1.2;
  if (period === 'weekly') return diffDays <= 7.5;
  return true;
}

export default function DashboardPage({ config, session, portal = 'sales' }) {
  const navigate = useNavigate();

  const [period, setPeriod] = useState('today'); // today | weekly | monthly
  const [invoices, setInvoices] = useState(() =>
    safeReadArray(SALES_INVOICES_KEY, [])
  );
  const [returnsList, setReturnsList] = useState(() =>
    safeReadArray(SALES_RETURNS_KEY, [])
  );
  const [catalog, setCatalog] = useState(() =>
    safeReadArray(CATALOG_STORAGE_KEY, [])
  );
  const [allNotifications, setAllNotifications] = useState(() =>
    safeReadArray(NOTIF_STORAGE_KEY, [])
  );

  const reloadStores = () => {
    setInvoices(safeReadArray(SALES_INVOICES_KEY, []));
    setReturnsList(safeReadArray(SALES_RETURNS_KEY, []));
    setCatalog(safeReadArray(CATALOG_STORAGE_KEY, []));
    setAllNotifications(safeReadArray(NOTIF_STORAGE_KEY, []));
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (
        !e?.key ||
        [
          SALES_INVOICES_KEY,
          SALES_RETURNS_KEY,
          CATALOG_STORAGE_KEY,
          NOTIF_STORAGE_KEY,
        ].includes(e.key)
      ) {
        reloadStores();
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(NOTIF_SYNC_EVENT, reloadStores);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(NOTIF_SYNC_EVENT, reloadStores);
    };
  }, []);

  const themeStyle = useMemo(() => {
    let local = {};
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (raw) local = JSON.parse(raw) || {};
    } catch {
      // Ignore
    }
    const merged = { ...local, ...(config || {}) };
    const primary = sanitizeHex(
      merged.primaryColor || merged.theme?.primaryColor,
      '#0f172a'
    );
    const accent = sanitizeHex(
      merged.accentColor || merged.theme?.accentColor,
      '#f59e0b'
    );
    const accentDark = sanitizeHex(
      merged.accentDarkColor || merged.theme?.accentDarkColor,
      accent
    );
    return {
      '--ims-primary': primary,
      '--ims-accent': accent,
      '--ims-accent-dark': accentDark,
    };
  }, [config]);

  const userIds = useMemo(
    () =>
      new Set(
        [
          session?.username,
          session?.salesLoginId,
          session?.empCode,
          session?.fullName,
        ]
          .map(normalizeStr)
          .filter(Boolean)
      ),
    [session]
  );

  const myInvoices = useMemo(() => {
    const scoped = invoices.filter((inv) => {
      if (!withinPeriod(inv.createdAt || inv.date, period)) return false;
      if (!userIds.size) return true;
      const creator = normalizeStr(inv.createdBy || inv.salesperson);
      return !creator || userIds.has(creator);
    });
    return scoped;
  }, [invoices, period, userIds]);

  const kpis = useMemo(() => {
    const salesTotal = myInvoices.reduce(
      (sum, inv) => sum + (Number(inv.totalAmount ?? inv.amount ?? 0) || 0),
      0
    );
    const receivables = myInvoices.reduce((sum, inv) => {
      const due = Number(inv.balanceDue ?? inv.dueAmount ?? 0) || 0;
      if (due > 0) return sum + due;
      if (normalizeStr(inv.paymentType) === 'credit') {
        return sum + (Number(inv.totalAmount ?? inv.amount ?? 0) || 0);
      }
      return sum;
    }, 0);

    const returnsTotal = returnsList
      .filter((r) => withinPeriod(r.createdAt || r.date, period))
      .reduce((sum, r) => sum + (Number(r.totalAmount ?? r.amount ?? 0) || 0), 0);

    const lowStockCount = catalog.filter((item) => {
      const qty = Number(item.stock ?? item.qty ?? 0);
      const reorder = Number(item.reorderLevel ?? item.minStock ?? 10);
      return qty <= reorder;
    }).length;

    const nearExpiryCount = catalog.filter((item) => {
      if (!item.expiryDate) return false;
      const days = (Date.parse(item.expiryDate) - Date.now()) / (1000 * 60 * 60 * 24);
      return days >= 0 && days <= 30;
    }).length;

    return {
      salesTotal,
      invoiceCount: myInvoices.length,
      receivables,
      returnsTotal,
      lowStockCount,
      nearExpiryCount,
    };
  }, [myInvoices, returnsList, catalog, period]);

  const scopedAlerts = useMemo(
    () =>
      filterNotificationsForSession(allNotifications, portal, session).slice(0, 5),
    [allNotifications, portal, session]
  );

  const displayUser = session?.fullName || session?.username || 'Sales Executive';

  return (
    <section className="ims-sd-page" style={themeStyle}>
      <div className="ims-sd-header">
        <div>
          <h1 className="ims-sd-title">Sales Dashboard</h1>
          <p className="ims-sd-subtitle">
            Welcome back, <strong>{displayUser}</strong> · Billing, stock alerts, and personal activity.
          </p>
        </div>

        <div className="ims-sd-controls">
          <div className="ims-sd-seg" role="group" aria-label="Period filter">
            {[
              { key: 'today', label: 'Today' },
              { key: 'weekly', label: 'Weekly' },
              { key: 'monthly', label: 'Monthly' },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`ims-sd-seg-btn ${period === p.key ? 'is-active' : ''}`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={reloadStores}
            className="ims-sd-btn-secondary"
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/sales/sales/billing')}
            className="ims-sd-btn-accent"
          >
            <PlusCircle size={14} />
            <span>New Bill</span>
          </button>
        </div>
      </div>

      <div className="ims-sd-kpis">
        <button
          type="button"
          onClick={() => navigate('/sales/sales/sales-invoice')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">My Sales</p>
            <span className="ims-sd-kpi-icon">
              <TrendingUp size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value">{formatINR(kpis.salesTotal)}</p>
          <p className="ims-sd-kpi-meta">{kpis.invoiceCount} invoice(s) in {period}</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/sales/credit-management')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">Receivables / Credit</p>
            <span className="ims-sd-kpi-icon">
              <CreditCard size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value">{formatINR(kpis.receivables)}</p>
          <p className="ims-sd-kpi-meta">Pending customer balance</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/sales/sales-return')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">Sales Returns</p>
            <span className="ims-sd-kpi-icon">
              <RotateCcw size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value">{formatINR(kpis.returnsTotal)}</p>
          <p className="ims-sd-kpi-meta">Credit notes in {period}</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/inventory/products-category?filter=low_stock')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">Low Stock Items</p>
            <span className="ims-sd-kpi-icon">
              <AlertTriangle size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value">{kpis.lowStockCount}</p>
          <p className="ims-sd-kpi-meta">At or below reorder level</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/inventory/expiry-management')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">Near Expiry (30d)</p>
            <span className="ims-sd-kpi-icon">
              <Clock size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value">{kpis.nearExpiryCount}</p>
          <p className="ims-sd-kpi-meta">Batches to clear first</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/sales/my-report')}
          className="ims-sd-kpi"
        >
          <div className="ims-sd-kpi-top">
            <p className="ims-sd-kpi-label">My Report &amp; Salary</p>
            <span className="ims-sd-kpi-icon">
              <Receipt size={17} />
            </span>
          </div>
          <p className="ims-sd-kpi-value" style={{ fontSize: '1.15rem' }}>
            View Ledger
          </p>
          <p className="ims-sd-kpi-meta">Attendance &amp; credit history</p>
        </button>
      </div>

      <div className="ims-sd-grid">
        <div className="ims-sd-card">
          <div className="ims-sd-card-head">
            <h2 className="ims-sd-card-title">Recent Invoices</h2>
            <button
              type="button"
              onClick={() => navigate('/sales/sales/sales-invoice')}
              className="ims-sd-link-btn"
            >
              View All
            </button>
          </div>

          <div className="ims-sd-table-wrap">
            <table className="ims-sd-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Mode</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {myInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-7 text-slate-500">
                      No invoices recorded for this period yet.
                    </td>
                  </tr>
                ) : (
                  myInvoices.slice(0, 6).map((inv, idx) => (
                    <tr key={inv.id || inv.invoiceNo || idx}>
                      <td className="ims-sd-mono">{inv.invoiceNo || `INV-${idx + 1}`}</td>
                      <td className="font-semibold">{inv.customerName || 'Walk-in'}</td>
                      <td className="uppercase text-xs text-slate-600">
                        {inv.paymentType || 'cash'}
                      </td>
                      <td className="ims-sd-mono">
                        {formatINR(inv.totalAmount ?? inv.amount ?? 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ims-sd-card">
          <div className="ims-sd-card-head">
            <h2 className="ims-sd-card-title">My Notifications</h2>
            <button
              type="button"
              onClick={() => navigate('/sales/notifications')}
              className="ims-sd-link-btn"
            >
              Open Feed
            </button>
          </div>

          <div className="ims-sd-alerts">
            {scopedAlerts.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-6">
                No scoped alerts for your account.
              </div>
            ) : (
              scopedAlerts.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() =>
                    navigate(
                      resolveNotificationPortalPath(n.to, portal, '/sales/notifications')
                    )
                  }
                  className={`ims-sd-alert-row ${!n.read ? 'is-unread' : ''}`}
                >
                  <span className="text-xs font-bold text-slate-900">{n.title}</span>
                  <span className="text-[11px] text-slate-500">{n.time || 'Just now'}</span>
                </button>
              ))
            )}
          </div>

          <div className="ims-sd-footer">Powered by apphivesolution.com</div>
        </div>
      </div>
    </section>
  );
}