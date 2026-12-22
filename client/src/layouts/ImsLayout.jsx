import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Boxes,
  ShoppingCart,
  Receipt,
  Landmark,
  Users,
  BarChart3,
  ShieldCheck,
  FileSpreadsheet,
  UserCircle2,
  Bell,
  Menu,
  LogOut,
  ChevronDown,
  ChevronRight,
  Pin,
} from 'lucide-react';
import { ROLE_MANIFEST } from '../routes/roleManifest';
import '../styles/layout.css';

const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const SIDEBAR_PIN_KEY = 'apphive_ims_sidebar_pinned_v1';

const DEFAULT_NOTIFICATIONS = [
  {
    id: 'n-1',
    title: 'Low stock: Paracetamol 500mg below reorder level',
    time: '5m ago',
    read: false,
    to: '/admin/inventory/products-category?filter=low_stock',
  },
  {
    id: 'n-2',
    title: '3 batches entering near-expiry window',
    time: '24m ago',
    read: false,
    to: '/admin/inventory/expiry-management',
  },
  {
    id: 'n-3',
    title: 'Supplier invoice #PI-1042 pending payment',
    time: '1h ago',
    read: false,
    to: '/admin/purchase/supplier-payments',
  },
  {
    id: 'n-4',
    title: 'Customer credit overdue: ₹14,500',
    time: '3h ago',
    read: false,
    to: '/admin/sales/credit-management',
  },
  {
    id: 'n-5',
    title: 'Daily POS shift summary synced',
    time: 'Yesterday',
    read: true,
    to: '/admin/reports/sales-report',
  },
  {
    id: 'n-6',
    title: 'Expired batch audit scheduled',
    time: '2d ago',
    read: true,
    to: '/admin/reports/expiry-report',
  },
];

function getNavIcon(key) {
  switch (key) {
    case 'Dashboard':
      return LayoutDashboard;
    case 'Notifications':
      return Bell;
    case 'Inventory':
      return Boxes;
    case 'Purchase':
      return ShoppingCart;
    case 'Sales':
      return Receipt;
    case 'AccountsFinance':
      return Landmark;
    case 'HRMS':
      return Users;
    case 'Reports':
    case 'MyReport':
      return BarChart3;
    case 'Administration':
      return ShieldCheck;
    case 'MyProfile':
      return UserCircle2;
    default:
      return FileSpreadsheet;
  }
}

function loadNotifications() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_NOTIFICATIONS;
  } catch {
    return DEFAULT_NOTIFICATIONS;
  }
}

export default function ImsLayout({ portal, config, session, onLogout }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const popoverRef = useRef(null);

  const [pinned, setPinned] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_PIN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hovered, setHovered] = useState(false);
  const [flyoutKey, setFlyoutKey] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpandedKey, setMobileExpandedKey] = useState('Inventory');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState(() => loadNotifications());

  const navItems = portal === 'apphive' ? [] : ROLE_MANIFEST[portal] || [];
  const primaryColor = config?.primaryColor || '#0f172a';
  const salesUsersCount = Array.isArray(config?.salesUsers) ? config.salesUsers.length : 0;
  const maxSalesUsers = config?.maxSalesUsers ?? 0;

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const topFiveNotifications = useMemo(
    () => notifications.slice(0, 5),
    [notifications]
  );

  const activeFlyoutItem = useMemo(
    () =>
      navItems.find((item) => item.key === flyoutKey && item.children?.length > 0) || null,
    [navItems, flyoutKey]
  );

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications));
    } catch {
      // Ignore storage quota issues in LAN/private browsing
    }
  }, [notifications]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_PIN_KEY, pinned ? '1' : '0');
    } catch {
      // Ignore storage quota issues
    }
  }, [pinned]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
        setFlyoutKey(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleClusterEnter = () => {
    if (window.innerWidth > 860) {
      setHovered(true);
    }
  };

  const handleClusterLeave = () => {
    setHovered(false);
    setFlyoutKey(null);
  };

  const handleNavClick = (item) => {
    const hasChildren = Array.isArray(item.children) && item.children.length > 0;
    if (window.innerWidth <= 860 && hasChildren) {
      setMobileExpandedKey((prev) => (prev === item.key ? null : item.key));
      return;
    }
    setFlyoutKey(hasChildren ? item.key : null);
    setMobileOpen(false);
    navigate(item.path);
  };

  const handleNotificationClick = (item) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    setNotifOpen(false);
    const target =
      portal === 'sales' && item.to.startsWith('/admin/')
        ? item.to.replace('/admin/', '/sales/')
        : item.to;
    navigate(target);
  };

  const viewAllPath =
    portal === 'sales' ? '/sales/notifications' : '/admin/notifications';
  const displayName =
    session?.username || (portal === 'sales' ? 'Sales User' : 'Admin');
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="ims-shell" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-top-row">
        <div className="ims-brand-header">
          <div className="ims-brand-left">
            {config?.logoDataUrl && (
              <img
                src={config.logoDataUrl}
                alt={config?.brandName || 'IMS'}
                className="ims-brand-logo"
              />
            )}
            <div className="ims-brand-text">
              <div className="ims-brand-title">
                {config?.brandName || 'Apphive IMS Local'}
              </div>
              <div className="ims-brand-sub">
                {portal === 'admin'
                  ? 'Admin Portal'
                  : portal === 'sales'
                    ? 'Sales Desktop'
                    : 'Apphive Secret'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`ims-pin-btn ${pinned ? 'is-pinned' : ''}`}
            onClick={() => setPinned((prev) => !prev)}
            aria-pressed={pinned}
            aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
            title={pinned ? 'Unpin sidebar (hover to expand)' : 'Pin sidebar open'}
          >
            <Pin size={14} />
          </button>
        </div>

        <header className="ims-topbar">
          <div className="ims-topbar-left">
            <button
              type="button"
              className="ims-mobile-menu-btn"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span className="ims-portal-chip">
              {portal === 'apphive' ? 'APPHIVE' : portal.toUpperCase()}
            </span>
            {portal !== 'apphive' && (
              <span className="ims-capacity-pill">
                Sales Capacity: {salesUsersCount}/{maxSalesUsers}
              </span>
            )}
          </div>

          <div className="ims-topbar-right" ref={popoverRef}>
            <div className="ims-popover-wrap">
              <button
                type="button"
                className="ims-icon-btn"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
              >
                <Bell size={17} />
                {unreadCount > 0 && <span className="ims-badge">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="ims-dropdown" role="menu">
                  <div className="ims-dropdown-header">
                    <span>Notifications</span>
                    <span className="text-slate-500 font-medium">
                      {unreadCount} unread
                    </span>
                  </div>
                  <div>
                    {topFiveNotifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        className={`ims-notif-item ${!item.read ? 'is-unread' : ''}`}
                      >
                        <span className="ims-notif-title">
                          <span>{item.title}</span>
                          {!item.read && <span className="ims-notif-dot" />}
                        </span>
                        <span className="ims-notif-time">{item.time}</span>
                      </button>
                    ))}
                  </div>
                  <Link
                    to={viewAllPath}
                    onClick={() => setNotifOpen(false)}
                    className="ims-dropdown-footer"
                  >
                    View All
                  </Link>
                </div>
              )}
            </div>

            <div className="ims-popover-wrap">
              <button
                type="button"
                className="ims-profile-btn"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
              >
                <span className="ims-avatar">{initials}</span>
                <span className="ims-profile-name">{displayName}</span>
                <ChevronDown size={14} />
              </button>

              {profileOpen && (
                <div className="ims-dropdown ims-profile-menu" role="menu">
                  <div className="ims-profile-meta">
                    <div className="text-xs font-bold text-slate-900">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 uppercase">
                      {portal}
                    </div>
                  </div>

                  {portal === 'sales' && (
                    <button
                      type="button"
                      className="ims-menu-action text-slate-700"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/sales/my-profile');
                      }}
                    >
                      <UserCircle2 size={15} />
                      <span>My Profile</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="ims-menu-action ims-signout-btn"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout?.();
                      navigate('/login', { replace: true });
                    }}
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      </div>

      <div className="ims-body-row">
        <div
          className={`ims-backdrop ${mobileOpen ? 'is-open' : ''}`}
          onClick={() => setMobileOpen(false)}
        />
        <div className={`ims-sidebar-rail-slot ${pinned ? 'is-pinned' : ''}`} />

        <div
          className={`ims-sidebar-cluster ${hovered ? 'is-hovered' : ''} ${
            pinned ? 'is-pinned' : ''
          } ${mobileOpen ? 'is-mobile-open' : ''}`}
          onMouseEnter={handleClusterEnter}
          onMouseLeave={handleClusterLeave}
        >
          <aside className="ims-sidebar">
            <nav className="ims-nav" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = getNavIcon(item.key);
                const hasChildren =
                  Array.isArray(item.children) && item.children.length > 0;
                const isRouteActive =
                  pathname === item.path ||
                  (hasChildren &&
                    item.children.some((c) => pathname.startsWith(c.path)));
                const isMobileSubOpen = mobileExpandedKey === item.key;

                return (
                  <div key={item.path}>
                    <button
                      type="button"
                      onMouseEnter={() =>
                        setFlyoutKey(hasChildren ? item.key : null)
                      }
                      onClick={() => handleNavClick(item)}
                      className={`ims-nav-item-btn ${
                        isRouteActive ? 'is-active' : ''
                      }`}
                      title={item.label}
                    >
                      <span className="ims-nav-item-left">
                        <Icon size={17} className="ims-nav-icon" />
                        <span className="ims-nav-label">{item.label}</span>
                      </span>
                      {hasChildren && (
                        <ChevronRight size={14} className="ims-nav-chevron" />
                      )}
                    </button>

                    {hasChildren && (
                      <div
                        className={`ims-mobile-subnav ${
                          isMobileSubOpen ? 'is-open' : ''
                        }`}
                      >
                        {item.children.map((child) => (
                          <NavLink
                            key={child.path}
                            to={child.path}
                            onClick={() => setMobileOpen(false)}
                            className={({ isActive }) =>
                              `ims-mobile-subnav-link ${
                                isActive ? 'is-active' : ''
                              }`
                            }
                          >
                            {child.label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </aside>

          {activeFlyoutItem && (
            <div
              className="ims-flyout-drawer"
              role="menu"
              aria-label={`${activeFlyoutItem.label} subpages`}
            >
              <div className="ims-flyout-heading">{activeFlyoutItem.label}</div>
              {activeFlyoutItem.children.map((child) => (
                <NavLink
                  key={child.path}
                  to={child.path}
                  onClick={() => {
                    setHovered(false);
                    setFlyoutKey(null);
                  }}
                  className={({ isActive }) =>
                    `ims-flyout-link ${isActive ? 'is-active' : ''}`
                  }
                >
                  {child.label}
                </NavLink>
              ))}
            </div>
          )}
        </div>

        <main className="ims-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}