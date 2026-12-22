import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROLE_MANIFEST } from './routes/roleManifest';
import { loadImsConfig } from './config/apphiveSecret';
import ImsLayout from './layouts/ImsLayout';
import ApphivePortalPage from './pages/apphive/ApphivePortalPage';

const pageModules = import.meta.glob('./pages/*/*.jsx');

export default function App() {
  const [config, setConfig] = useState(() => loadImsConfig());

  return (
    <BrowserRouter>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/admin" replace />} />

          <Route element={<ImsLayout portal="admin" config={config} />}>
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            {ROLE_MANIFEST.admin.map((item) => {
              const loader = pageModules[item.importPath.replace('../', './')];
              const Component = loader ? lazy(loader) : null;
              return Component ? <Route key={item.path} path={item.path} element={<Component />} /> : null;
            })}
          </Route>

          <Route element={<ImsLayout portal="sales" config={config} />}>
            <Route path="/sales" element={<Navigate to="/sales/dashboard" replace />} />
            {ROLE_MANIFEST.sales.map((item) => {
              const loader = pageModules[item.importPath.replace('../', './')];
              const Component = loader ? lazy(loader) : null;
              return Component ? <Route key={item.path} path={item.path} element={<Component />} /> : null;
            })}
          </Route>

          <Route element={<ImsLayout portal="apphive" config={config} />}>
            <Route
              path="/apphive"
              element={<ApphivePortalPage config={config} onConfigChange={setConfig} />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
