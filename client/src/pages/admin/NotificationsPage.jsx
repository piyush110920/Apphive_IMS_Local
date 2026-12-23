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
  ExternalLink,
} from 'lucide-react';
import {
  filterNotificationsForSession,
  NOTIF_STORAGE_KEY,
  NOTIF_SYNC_EVENT,
  resolveNotificationPortalPath,
} from '../../utils/notificationScope';
import '../../styles/notifications.css';

const DEFAULT_NOTIFICATIONS = [
  {
    id: 'n-1',
    type: 'sales',
    docNo: 'INV-2026-1084',
    title: 'Sales Invoice INV-2026-1084 created',
    detail: 'Billed to Apex Care Pharmacy · ₹24,800 (UPI)',
    createdBy: 'rohan.pos',
    targetRole: 'sales',
    targetUsers: ['rohan.pos', 'EMP-1001'],
    scope: 'personal',
    includeAdmin: true,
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
    targetRole: 'all',
    scope: 'global',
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
    targetRole: 'admin',
    adminOnly: true,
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
    createdBy: 'sneha.crm',
    targetRole: 'sales',
    targetUsers: ['sneha.crm', 'EMP-1002'],
    scope: 'personal',
    includeAdmin: true,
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
    targetRole: 'admin',
    adminOnly: true,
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
    targetRole: 'all',
    scope: 'global',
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
    targetRole: 'admin',
    adminOnly: true,
    time: '3d ago',
    read: true,
    to: '/admin/administration/user-management',
  },
];

function extractDocNo(text = '') {
  const match = text.match(
    /\b(INV-[A-Z0-9-]+|PI-[A-Z0-9-]+|PO-[A-Z0-9-]+|PR-[A-Z0-9-]+|SR-[A-Z0-9-]+)\b/i
  );
  return match ? match[0].toUpperCase() : 'ACTIVITY';
}

function normalizeList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item, idx) => ({
    ...item,
    id: item.id || `n-${idx + 1}`,
    type: item.type || 'sales',
    docNo: item.docNo || extractDocNo(item.title) || `LOG-${idx + 1}`,
    title: item.title || 'IMS Activity',
    detail: item.detail || 'Recorded in local LAN activity feed',
    createdBy: item.createdBy || 'Admin / Sales Desktop',
    time: item.time || 'Just now',
    read: Boolean(item.read),
    to: item.to || '/admin/dashboard',
  }));
}

function loadAllNotifications() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (raw === null) {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(DEFAULT_NOTIFICATIONS));
      return DEFAULT_NOTIFICATIONS;
    }
    return normalizeList(JSON.parse(raw));
  } catch {
    return DEFAULT_NOTIFICATIONS;
  }
}

function saveAllNotifications(nextList) {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(nextList));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: nextList }));
  } catch {
    // Ignore storage quota issues
  }
}

function getTypeMeta(type) {
  switch (type) {
    case 'purchase':
      return { label: 'Purchase', cls: 'is-purchase', Icon: ShoppingCart };
    case 'inventory':
      return { label: 'Inventory', cls: 'is-inventory', Icon: Boxes };
    case 'admin':
      return { label: 'Admin', cls: 'is-admin', Icon: ShieldCheck };
    case 'sales':
    default:
      return { label: 'INV / Sales', cls: 'is-sales', Icon: Receipt };
  }
}

export default function NotificationsPage({ config, portal = 'admin', session }) {
  const navigate = useNavigate();
  const primaryColor = config?.primaryColor || '#0f172a';
  const activePortal = session?.role === 'sales' ? 'sales' : portal;

  const [allItems, setAllItems] = useState(() => loadAllNotifications());
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === NOTIF_STORAGE_KEY) {
        setAllItems(loadAllNotifications());
      }
    };
    const onCustom = (event) => {
      if (Array.isArray(event.detail)) {
        setAllItems(normalizeList(event.detail));
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(NOTIF_SYNC_EVENT, onCustom);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(NOTIF_SYNC_EVENT, onCustom);
    };
  }, []);

  const scopedItems = useMemo(
    () => filterNotificationsForSession(allItems, activePortal, session),
    [allItems, activePortal, session]
  );

  const scopedIdSet = useMemo(
    () => new Set(scopedItems.map((n) => n.id)),
    [scopedItems]
  );

  const unreadCount = useMemo(
    () => scopedItems.filter((n) => !n.read).length,
    [scopedItems]
  );

  const invCount = useMemo(
    () =>
      scopedItems.filter(
        (n) => n.docNo?.startsWith('INV-') || n.type === 'sales'
      ).length,
    [scopedItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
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
  }, [scopedItems, typeFilter, statusFilter, search]);

  const handleMarkAllRead = () => {
    const next = allItems.map((n) =>
      scopedIdSet.has(n.id) ? { ...n, read: true } : n
    );
    setAllItems(next);
    saveAllNotifications(next);
  };

  const handleOpenItem = (item) => {
    const next = allItems.map((n) =>
      n.id === item.id ? { ...n, read: true } : n
    );
    setAllItems(next);
    saveAllNotifications(next);
    const fallback =
      activePortal === 'sales' ? '/sales/dashboard' : '/admin/dashboard';
    navigate(resolveNotificationPortalPath(item.to, activePortal, fallback));
  };

  return (
    <section className="ims-notif-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-notif-header">
        <div className="ims-notif-heading-group">
          <span className="ims-notif-hero-icon">
            <Bell size={19} />
          </span>
          <div>
            <h1 className="ims-notif-title">Notifications</h1>
            <p className="ims-notif-subtitle">
              {activePortal === 'sales'
                ? `Showing alerts for ${session?.username || 'your account'}.`
                : 'Showing Admin, shared, and scoped user notifications.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0}
          className="ims-notif-action-btn"
        >
          <CheckCheck size={15} />
          <span>Mark All Read ({unreadCount})</span>
        </button>
      </div>

      <div className="ims-notif-stats">
        <div className="ims-notif-stat-card">
          <p className="ims-notif-stat-label">My Logs</p>
          <p className="ims-notif-stat-value">{scopedItems.length}</p>
          <p className="ims-notif-stat-meta">Synced with top-bar bell</p>
        </div>
        <div className="ims-notif-stat-card is-alert">
          <p className="ims-notif-stat-label">Unread</p>
          <p className="ims-notif-stat-value">{unreadCount}</p>
          <p className="ims-notif-stat-meta">Auto-marked read when opened</p>
        </div>
        <div className="ims-notif-stat-card">
          <p className="ims-notif-stat-label">INV &amp; Sales</p>
          <p className="ims-notif-stat-value">{invCount}</p>
          <p className="ims-notif-stat-meta">Includes creator attribution</p>
        </div>
      </div>

      <div className="ims-notif-panel">
        <div className="ims-notif-toolbar">
          <div className="ims-notif-tabs" role="tablist" aria-label="Notification category">
            {[
              { key: 'all', label: 'All' },
              { key: 'sales', label: 'INV / Sales' },
              { key: 'purchase', label: 'Purchase' },
              { key: 'inventory', label: 'Inventory' },
              ...(activePortal === 'admin'
                ? [{ key: 'admin', label: 'Admin' }]
                : []),
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={typeFilter === tab.key}
                onClick={() => setTypeFilter(tab.key)}
                className={`ims-notif-tab ${typeFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-notif-filters">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ims-notif-select"
              aria-label="Filter by read status"
            >
              <option value="all">All Status</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>

            <div className="ims-notif-search-wrap">
              <Search size={14} className="ims-notif-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search INV, created by..."
                className="ims-notif-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-notif-list">
          {filteredItems.length === 0 ? (
            <div className="ims-notif-empty">
              No notifications for your role or user account.
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = getTypeMeta(item.type);
              const Icon = meta.Icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={`ims-notif-row ${!item.read ? 'is-unread' : ''}`}
                >
                  <div className="ims-notif-row-main">
                    <span className={`ims-notif-type-icon ${meta.cls}`}>
                      <Icon size={17} />
                    </span>

                    <div className="ims-notif-body">
                      <div className="ims-notif-badges">
                        <span className="ims-doc-chip">{item.docNo}</span>
                        <span className="ims-tag-chip">{meta.label}</span>
                        {!item.read && <span className="ims-unread-chip">Unread</span>}
                      </div>

                      <p className="ims-notif-row-title">{item.title}</p>
                      <p className="ims-notif-row-detail">{item.detail}</p>
                      <p className="ims-notif-creator">
                        Created by: <strong>{item.createdBy}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="ims-notif-row-side">
                    <span className="ims-notif-row-time">{item.time}</span>
                    <span className="ims-notif-open-pill">
                      <span>Open</span>
                      <ExternalLink size={13} />
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}