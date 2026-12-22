import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Search,
  Receipt,
  ShoppingCart,
  Boxes,
  ShieldCheck,
  FileText,
  ExternalLink,
} from 'lucide-react';

export const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const INITIAL_ACTIVITY_NOTIFICATIONS = [
  {
    id: 'n-1',
    type: 'sales',
    docNo: 'INV-2026-1084',
    title: 'Sales Invoice INV-2026-1084 created',
    detail: 'Billed to Apex Care Pharmacy · ₹24,800 (UPI)',
    createdBy: 'Rohan Kulkarni (Sales Desktop)',
    createdByRole: 'sales',
    time: '5m ago',
    read: false,
    to: '/admin/sales/sales-invoice',
  },
  {
    id: 'n-2',
    type: 'inventory',
    docNo: 'BATCH-PCM-500',
    title: 'Low stock alert: Paracetamol 500mg below reorder level',
    detail: 'Remaining 18 strips · Reorder level 40 strips',
    createdBy: 'System Stock Monitor',
    createdByRole: 'system',
    time: '24m ago',
    read: false,
    to: '/admin/inventory/products-category?filter=low_stock',
  },
  {
    id: 'n-3',
    type: 'purchase',
    docNo: 'PI-2026-0419',
    title: 'Purchase Invoice PI-2026-0419 recorded',
    detail: 'From MedLine Distributors · ₹68,400',
    createdBy: 'Admin (Nagpur HQ)',
    createdByRole: 'admin',
    time: '1h ago',
    read: false,
    to: '/admin/purchase/purchase-invoice',
  },
  {
    id: 'n-4',
    type: 'sales',
    docNo: 'INV-2026-1083',
    title: 'Credit invoice INV-2026-1083 marked overdue',
    detail: 'Customer outstanding: ₹14,500 · Due 2 days ago',
    createdBy: 'Sneha Deshmukh (Sales Desktop)',
    createdByRole: 'sales',
    time: '3h ago',
    read: false,
    to: '/admin/sales/credit-management',
  },
  {
    id: 'n-5',
    type: 'purchase',
    docNo: 'PR-2026-0052',
    title: 'Purchase Return PR-2026-0052 submitted',
    detail: 'Returned 3 damaged batches · ₹6,450',
    createdBy: 'Admin (Nagpur HQ)',
    createdByRole: 'admin',
    time: 'Yesterday',
    read: true,
    to: '/admin/purchase/purchase-return',
  },
  {
    id: 'n-6',
    type: 'inventory',
    docNo: 'EXP-BATCH-19',
    title: '3 batches entering near-expiry window',
    detail: 'Expiry within 30 days · Valuation ₹27,900',
    createdBy: 'System Expiry Guard',
    createdByRole: 'system',
    time: '2d ago',
    read: true,
    to: '/admin/inventory/expiry-management',
  },
  {
    id: 'n-7',
    type: 'admin',
    docNo: 'USR-SALES-04',
    title: 'Sales Desktop account created for Aniket Joshi',
    detail: 'Role: Sales Desktop · Capacity updated',
    createdBy: 'Admin (Nagpur HQ)',
    createdByRole: 'admin',
    time: '3d ago',
    read: true,
    to: '/admin/administration/user-management',
  },
];

function normalizeNotifications(list) {
  if (!Array.isArray(list) || !list.length) return INITIAL_ACTIVITY_NOTIFICATIONS;
  return list.map((item, idx) => {
    const fallback = INITIAL_ACTIVITY_NOTIFICATIONS[idx] || {};
    return {
      id: item.id || `n-${idx + 1}`,
      type: item.type || fallback.type || 'admin',
      docNo: item.docNo || extractDocNo(item.title) || `LOG-${idx + 1}`,
      title: item.title || 'IMS Activity',
      detail: item.detail || 'Recorded in local LAN activity log',
      createdBy: item.createdBy || 'Admin / Sales Desktop',
      createdByRole: item.createdByRole || 'admin',
      time: item.time || 'Just now',
      read: Boolean(item.read),
      to: item.to || '/admin/dashboard',
    };
  });
}

function extractDocNo(text = '') {
  const match = text.match(/\b(INV-[A-Z0-9-]+|PI-[A-Z0-9-]+|PO-[A-Z0-9-]+|PR-[A-Z0-9-]+|SR-[A-Z0-9-]+)\b/i);
  return match ? match[0].toUpperCase() : 'ACTIVITY';
}

export function loadActivityNotifications() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return INITIAL_ACTIVITY_NOTIFICATIONS;
    return normalizeNotifications(JSON.parse(raw));
  } catch {
    return INITIAL_ACTIVITY_NOTIFICATIONS;
  }
}

export function saveActivityNotifications(nextList) {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(nextList));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: nextList }));
  } catch {
    // Ignore storage quota errors
  }
}

function getTypeBadge(type) {
  switch (type) {
    case 'sales':
      return { label: 'Sales / INV', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: Receipt };
    case 'purchase':
      return { label: 'Purchase', cls: 'bg-blue-50 text-blue-700 border-blue-200', Icon: ShoppingCart };
    case 'inventory':
      return { label: 'Inventory', cls: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Boxes };
    case 'admin':
      return { label: 'Admin', cls: 'bg-violet-50 text-violet-700 border-violet-200', Icon: ShieldCheck };
    default:
      return { label: 'Activity', cls: 'bg-slate-100 text-slate-700 border-slate-200', Icon: FileText };
  }
}

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function appendActivityNotification(entry) {
  const current = loadActivityNotifications();
  const next = [
    {
      id: entry.id || `n-${Date.now()}`,
      type: entry.type || 'sales',
      docNo: entry.docNo || `INV-${Date.now().toString().slice(-5)}`,
      title: entry.title,
      detail: entry.detail || '',
      createdBy: entry.createdBy || 'Sales Desktop',
      createdByRole: entry.createdByRole || 'sales',
      time: 'Just now',
      read: false,
      to: entry.to || '/admin/sales/sales-invoice',
    },
    ...current,
  ];
  saveActivityNotifications(next);
  return next;
}

export default function NotificationsCenter({ portal = 'admin', config }) {
  const navigate = useNavigate();
  const primaryColor = config?.primaryColor || '#0f172a';

  const [items, setItems] = useState(() => loadActivityNotifications());
  const [filterType, setFilterType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === NOTIF_STORAGE_KEY) setItems(loadActivityNotifications());
    };
    const onCustom = (e) => {
      if (Array.isArray(e.detail)) setItems(normalizeNotifications(e.detail));
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(NOTIF_SYNC_EVENT, onCustom);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(NOTIF_SYNC_EVENT, onCustom);
    };
  }, []);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);
  const invoiceCount = useMemo(
    () => items.filter((n) => n.docNo?.startsWith('INV-') || n.type === 'sales').length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (statusFilter === 'unread' && item.read) return false;
      if (statusFilter === 'read' && !item.read) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.createdBy.toLowerCase().includes(q) ||
        item.docNo.toLowerCase().includes(q)
      );
    });
  }, [items, filterType, statusFilter, query]);

  const markAsRead = (id) => {
    const next = items.map((n) => (n.id === id ? { ...n, read: true } : n));
    setItems(next);
    saveActivityNotifications(next);
  };

  const markAllRead = () => {
    const next = items.map((n) => ({ ...n, read: true }));
    setItems(next);
    saveActivityNotifications(next);
  };

  const openItem = (item) => {
    markAsRead(item.id);
    const target =
      portal === 'sales' && item.to.startsWith('/admin/')
        ? item.to.replace('/admin/', '/sales/')
        : item.to;
    navigate(target);
  };

  return (
    <section className="ims-dash" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-dash-header">
        <div className="flex items-center gap-3">
          <span className="ims-kpi-icon-3d bg-slate-900 text-white">
            <Bell className="h-4 w-4" />
          </span>
          <div>
            <h1 className="ims-dash-title">Notifications &amp; Activity Log</h1>
            <p className="ims-dash-subtitle">
              All created invoices (INV), purchases, stock alerts, and who created them.
            </p>
          </div>
        </div>

        <div className="ims-dash-controls">
          <button
            type="button"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="ims-refresh-btn"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read ({unreadCount})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ims-kpi-card">
          <p className="ims-kpi-label">Total Activities</p>
          <p className="ims-kpi-value">{items.length}</p>
          <p className="ims-kpi-sub">Recorded in local LAN feed</p>
        </div>
        <div className="ims-kpi-card is-alert">
          <p className="ims-kpi-label">Unread Alerts</p>
          <p className="ims-kpi-value">{unreadCount}</p>
          <p className="ims-kpi-sub">Auto-marked read on click</p>
        </div>
        <div className="ims-kpi-card">
          <p className="ims-kpi-label">INV &amp; Sales Events</p>
          <p className="ims-kpi-value">{invoiceCount}</p>
          <p className="ims-kpi-sub">Tracked with creator name</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all', label: 'All' },
              { key: 'sales', label: 'INV / Sales' },
              { key: 'purchase', label: 'Purchase' },
              { key: 'inventory', label: 'Inventory' },
              { key: 'admin', label: 'Admin' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterType(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                  filterType === tab.key
                    ? 'text-white border-transparent'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
                style={filterType === tab.key ? { backgroundColor: primaryColor } : undefined}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">All Status</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read Only</option>
            </select>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search INV, user, item..."
                className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 w-52"
              />
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No notifications match your current filter.
            </div>
          ) : (
            filteredItems.map((item) => {
              const badge = getTypeBadge(item.type);
              const Icon = badge.Icon;

              return (
                <div
                  key={item.id}
                  onClick={() => openItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') openItem(item);
                  }}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl cursor-pointer transition ${
                    !item.read ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`mt-0.5 rounded-lg border p-2 shrink-0 ${badge.cls}`}>
                      <Icon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                          {item.docNo}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {!item.read && (
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-600 text-white">
                            Unread
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-600">{item.detail}</p>
                      <p className="text-[11.5px] text-slate-500">
                        Created by: <strong className="text-slate-700">{item.createdBy}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0 text-right">
                    <span className="text-[11.5px] text-slate-500">{item.time}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                      Open <ExternalLink className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

export { formatINR };