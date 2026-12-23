import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { ROLE_MANIFEST } from './routes/roleManifest';
import {
  clearLoginSession,
  DEFAULT_IMS_CONFIG,
  loadImsConfig,
  loadLoginSession,
  saveImsConfig,
} from './config/apphiveSecret';
import ImsLayout from './layouts/ImsLayout';
import LoginPage from './pages/auth/LoginPage';
import ApphivePortalPage from './pages/apphive/ApphivePortalPage';

const pageModules = import.meta.glob('./pages/**/*.jsx');
const lazyCache = new Map();

const TAB_SESSION_STORAGE_KEY = 'apphive_ims_tab_session_v1';
const IMPERSONATE_HANDOFF_KEY = 'apphive_ims_impersonate_handoff';
const IMPERSONATE_HANDOFF_PREFIX = 'apphive_ims_impersonate_handoff_';

const SECTION_DEFAULT_REDIRECTS = {
  '/admin/inventory': '/admin/inventory/products-category',
  '/admin/purchase': '/admin/purchase/purchase-invoice',
  '/admin/sales': '/admin/sales/billing',
  '/admin/accounts-finance': '/admin/accounts-finance/income',
  '/admin/finance': '/admin/accounts-finance/income',
  '/admin/hrms': '/admin/hrms/attendance',
  '/admin/reports': '/admin/reports/finance-report',
  '/admin/administration': '/admin/administration/company-settings',
  '/admin/hrms/leave': '/admin/hrms/attendance',
  '/admin/hrms/leaves': '/admin/hrms/attendance',
  '/admin/hrms/leave-management': '/admin/hrms/attendance',
  '/sales/inventory': '/sales/inventory/products-category',
  '/sales/purchase': '/sales/purchase/purchase-invoice',
  '/sales/sales': '/sales/sales/billing',
};

function consumeImpersonationHandoff() {
  try {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    const match = combined.match(/impersonate=([^&]+)/);
    const nonce = match ? decodeURIComponent(match[1]) : '';

    const keysToTry = [
      nonce ? `${IMPERSONATE_HANDOFF_PREFIX}${nonce}` : '',
      IMPERSONATE_HANDOFF_KEY,
    ].filter(Boolean);

    let raw = null;
    for (const k of keysToTry) {
      const val = localStorage.getItem(k);
      if (val) {
        raw = val;
        break;
      }
    }

    for (const k of keysToTry) {
      localStorage.removeItem(k);
    }

    if (match) {
      const cleanedSearch = window.location.search
        .replace(/([?&])impersonate=[^&]*(&|$)/, (_, p1, p2) => (p2 ? p1 : ''))
        .replace(/[?&]$/, '');
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${cleanedSearch}`
      );
    }

    if (!raw) return null;
    const payload = JSON.parse(raw);
    if (!payload || (payload.expiresAt && Date.now() > payload.expiresAt)) {
      return null;
    }

    const hydrated = {
      ...payload,
      role: 'sales',
      portal: 'sales',
      authenticated: true,
    };
    sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, JSON.stringify(hydrated));
    return hydrated;
  } catch {
    return null;
  }
}

function loadInitialSession() {
  const handedOff = consumeImpersonationHandoff();
  if (handedOff) return handedOff;

  try {
    const tabRaw = sessionStorage.getItem(TAB_SESSION_STORAGE_KEY);
    if (tabRaw) {
      const parsed = JSON.parse(tabRaw);
      if (parsed?.role) return parsed;
    }
  } catch {
    // Ignore
  }

  return loadLoginSession();
}

function resolvePageLoader(importPath, portalKey) {
  const normalized = String(importPath || '').replace('../', './');
  if (pageModules[normalized]) return pageModules[normalized];

  // Reflect existing Admin pages when a Sales manifest entry shares the same module
  if (portalKey === 'sales' && normalized.startsWith('./pages/sales/')) {
    const adminFallback = normalized.replace('./pages/sales/', './pages/admin/');
    if (pageModules[adminFallback]) return pageModules[adminFallback];
  }

  return null;
}

function getLazyPage(importPath, portalKey) {
  const cacheKey = `${portalKey}:${importPath}`;
  if (lazyCache.has(cacheKey)) return lazyCache.get(cacheKey);
  const loader = resolvePageLoader(importPath, portalKey);
  const component = loader ? lazy(loader) : null;
  lazyCache.set(cacheKey, component);
  return component;
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Failed to load this module.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6">
          <div className="max-w-lg rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <p className="font-semibold">Module Error</p>
            <p className="mt-1 text-xs text-rose-700">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-3 rounded bg-rose-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProtectedPortal({ allowedRole, session, children }) {
  const effectiveSession = session || loadInitialSession();
  if (!effectiveSession || effectiveSession.role !== allowedRole) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function isLeaveRoute(item) {
  const p = String(item?.path || '').toLowerCase();
  const key = String(item?.key || '').toLowerCase();
  const label = String(item?.label || '').toLowerCase();
  return p.includes('/leave') || key.includes('leave') || label.includes('leave');
}

function renderManifestRoutes(portalKey, config, onConfigChange, session, onLogout) {
  const items = ROLE_MANIFEST[portalKey] || [];
  const routes = [];

  for (const item of items) {
    if (isLeaveRoute(item)) continue;

    const PageComponent = getLazyPage(item.importPath, portalKey);
    if (PageComponent) {
      routes.push(
        <Route
          key={item.path}
          path={item.path}
          element={
            <RouteErrorBoundary>
              <PageComponent
                portal={portalKey}
                config={config}
                onConfigChange={onConfigChange}
                session={session}
                onLogout={onLogout}
              />
            </RouteErrorBoundary>
          }
        />
      );
    }

    for (const child of item.children || []) {
      if (isLeaveRoute(child)) continue;
      const ChildComponent = getLazyPage(child.importPath, portalKey);
      if (ChildComponent) {
        routes.push(
          <Route
            key={child.path}
            path={child.path}
            element={
              <RouteErrorBoundary>
                <ChildComponent
                  portal={portalKey}
                  config={config}
                  onConfigChange={onConfigChange}
                  session={session}
                  onLogout={onLogout}
                />
              </RouteErrorBoundary>
            }
          />
        );
      }
    }
  }

  return routes;
}

function FloatingChrome() {
  const { pathname } = useLocation();
  const [showScrollTop, setShowScrollTop] = useState(false);

  const getScrollContainer = () => document.querySelector('.ims-content');

  useEffect(() => {
    const el = getScrollContainer();
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);

  useEffect(() => {
    const el = getScrollContainer();
    const target = el || window;
    const onScroll = () => {
      const top = el ? el.scrollTop : window.scrollY;
      setShowScrollTop(top > 240);
    };
    onScroll();
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const handleScrollTop = () => {
    const el = getScrollContainer();
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="ims-floating-chrome">
      {showScrollTop && (
        <button
          type="button"
          onClick={handleScrollTop}
          className="ims-scroll-top-btn"
          title="Scroll to top"
          aria-label="Scroll to top"
        >
          <ArrowUp size={16} />
        </button>
      )}
      <div className="ims-powered-popup">Powered by apphivesolution.com</div>
    </div>
  );
}

export default function App() {
  const [config, setConfig] = useState(() => loadImsConfig());
  const [session, setSession] = useState(() => loadInitialSession());

  const handleLoginSuccess = useCallback((nextSession) => {
    try {
      if (nextSession) {
        sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      }
    } catch {
      // Ignore
    }
    setSession(nextSession);
  }, []);

  const updateConfig = useCallback((nextOrUpdater) => {
    setConfig((prev) => {
      const resolved =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      const merged = { ...DEFAULT_IMS_CONFIG, ...prev, ...resolved };
      saveImsConfig(merged);
      return merged;
    });
  }, []);

  const handleLogout = useCallback(() => {
    try {
      sessionStorage.removeItem(TAB_SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
    clearLoginSession();
    setSession(null);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--ims-primary',
      config?.primaryColor || DEFAULT_IMS_CONFIG.primaryColor
    );
    document.documentElement.style.scrollBehavior = 'smooth';
  }, [config?.primaryColor]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === 'apphive_ims_local_config_v1') {
        setConfig(loadImsConfig());
      }
      if (event.key === 'apphive_ims_session_v1') {
        const tabRaw = sessionStorage.getItem(TAB_SESSION_STORAGE_KEY);
        if (!tabRaw) setSession(loadLoginSession());
      }
    };
    const onHashChange = () => {
      const handedOff = consumeImpersonationHandoff();
      if (handedOff) setSession(handedOff);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const sectionRedirects = useMemo(
    () =>
      Object.entries(SECTION_DEFAULT_REDIRECTS).map(([from, to]) => (
        <Route key={from} path={from} element={<Navigate to={to} replace />} />
      )),
    []
  );

  return (
    <BrowserRouter>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
        <Routes>
          <Route
            path="/"
            element={
              session ? (
                <Navigate
                  to={session.role === 'sales' ? '/sales/dashboard' : '/admin/dashboard'}
                  replace
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route
            path="/login"
            element={<LoginPage config={config} onLoginSuccess={handleLoginSuccess} />}
          />

          <Route
            element={
              <ProtectedPortal allowedRole="admin" session={session}>
                <ImsLayout
                  portal="admin"
                  config={config}
                  session={session}
                  onLogout={handleLogout}
                />
              </ProtectedPortal>
            }
          >
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            {sectionRedirects}
            {renderManifestRoutes('admin', config, updateConfig, session, handleLogout)}
          </Route>

          <Route
            element={
              <ProtectedPortal allowedRole="sales" session={session}>
                <ImsLayout
                  portal="sales"
                  config={config}
                  session={session}
                  onLogout={handleLogout}
                />
              </ProtectedPortal>
            }
          >
            <Route path="/sales" element={<Navigate to="/sales/dashboard" replace />} />
            {sectionRedirects}
            {renderManifestRoutes('sales', config, updateConfig, session, handleLogout)}
          </Route>

          <Route
            element={
              <ImsLayout
                portal="apphive"
                config={config}
                session={session}
                onLogout={handleLogout}
              />
            }
          >
            <Route
              path="/apphive"
              element={
                <RouteErrorBoundary>
                  <ApphivePortalPage config={config} onConfigChange={updateConfig} />
                </RouteErrorBoundary>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
      <FloatingChrome />
    </BrowserRouter>
  );
}