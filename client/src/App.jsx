import { Component, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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

function getLazyPage(importPath) {
  const globKey = importPath.replace('../', './');
  if (lazyCache.has(globKey)) return lazyCache.get(globKey);
  const loader = pageModules[globKey];
  const component = loader ? lazy(loader) : null;
  lazyCache.set(globKey, component);
  return component;
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Failed to load this module.' };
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
  if (!session || session.role !== allowedRole) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function renderManifestRoutes(portalKey, config, onConfigChange, session, onLogout) {
  const items = ROLE_MANIFEST[portalKey] || [];
  const routes = [];

  for (const item of items) {
    const Component = getLazyPage(item.importPath);
    if (Component) {
      routes.push(
        <Route
          key={item.path}
          path={item.path}
          element={
            <RouteErrorBoundary>
              <Component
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
      const ChildComponent = getLazyPage(child.importPath);
      if (ChildComponent) {
        routes.push(
          <Route
            key={child.path}
            path={child.path}
            element={
              <RouteErrorBoundary>
                <ChildComponent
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

export default function App() {
  const [config, setConfig] = useState(() => loadImsConfig());
  const [session, setSession] = useState(() => loadLoginSession());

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
    clearLoginSession();
    setSession(null);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--ims-primary',
      config?.primaryColor || DEFAULT_IMS_CONFIG.primaryColor
    );
  }, [config?.primaryColor]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === 'apphive_ims_local_config_v1') {
        setConfig(loadImsConfig());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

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
            element={<LoginPage config={config} onLoginSuccess={setSession} />}
          />

          <Route
            element={
              <ProtectedPortal allowedRole="admin" session={session}>
                <ImsLayout portal="admin" config={config} session={session} onLogout={handleLogout} />
              </ProtectedPortal>
            }
          >
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            {renderManifestRoutes('admin', config, updateConfig, session, handleLogout)}
          </Route>

          <Route
            element={
              <ProtectedPortal allowedRole="sales" session={session}>
                <ImsLayout portal="sales" config={config} session={session} onLogout={handleLogout} />
              </ProtectedPortal>
            }
          >
            <Route path="/sales" element={<Navigate to="/sales/dashboard" replace />} />
            {renderManifestRoutes('sales', config, updateConfig, session, handleLogout)}
          </Route>

          <Route element={<ImsLayout portal="apphive" config={config} session={session} onLogout={handleLogout} />}>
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
    </BrowserRouter>
  );
}