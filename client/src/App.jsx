import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ERP_ROUTES } from './routes/erpManifest';
import RoleGuard from './components/RoleGuard';
import ErpLayout from './layouts/ErpLayout';

const pageModules = import.meta.glob('./pages/*/*.jsx');

const lazyComponents = Object.fromEntries(
  ERP_ROUTES.map((route) => {
    const globKey = route.importPath.replace('../', './');
    const loader = pageModules[globKey];
    return [route.path, loader ? lazy(loader) : null];
  })
);

export default function App() {
  const [userRole, setUserRole] = useState('SUPER_ADMIN');

  return (
    <BrowserRouter>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading module...</div>}>
        <Routes>
          <Route element={<ErpLayout userRole={userRole} onRoleChange={setUserRole} />}>
            {ERP_ROUTES.map((route) => {
              const PageComponent = lazyComponents[route.path];
              if (!PageComponent) return null;

              return (
                <Route
                  key={route.path}
                  path={route.path}
                  element={
                    <RoleGuard allowedRoles={route.roles} userRole={userRole}>
                      <PageComponent />
                    </RoleGuard>
                  }
                />
              );
            })}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
