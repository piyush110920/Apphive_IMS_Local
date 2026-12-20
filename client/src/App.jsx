import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROLE_MANIFEST } from './routes/roleManifest';
import RoleGuard from './components/RoleGuard';
import ImsLayout from './layouts/ImsLayout';

const pageModules = import.meta.glob('./pages/*/*.jsx');

export default function App() {
  const [role, setRole] = useState('admin');

  return (
    <BrowserRouter>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
        <Routes>
          <Route element={<ImsLayout role={role} onRoleChange={setRole} />}>
            {(['admin', 'sales']).flatMap((roleKey) =>
              ROLE_MANIFEST[roleKey].map((item) => {
                const loader = pageModules[item.importPath.replace('../', './')];
                const Component = loader ? lazy(loader) : null;
                if (!Component) return null;

                return (
                  <Route
                    key={item.path}
                    path={item.path}
                    element={
                      <RoleGuard role={role} allowedRole={roleKey}>
                        <Component />
                      </RoleGuard>
                    }
                  />
                );
              })
            )}
          </Route>
          <Route
            path="*"
            element={<Navigate to={role === 'admin' ? '/admin/dashboard' : '/sales/dashboard'} replace />}
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
