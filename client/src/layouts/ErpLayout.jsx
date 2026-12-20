import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { ERP_ROUTES } from '../routes/erpManifest';

const ROLES = [
  'SUPER_ADMIN',
  'BUSINESS_OWNER',
  'MANAGER',
  'INVENTORY_STAFF',
  'SALES_STAFF',
  'ACCOUNTANT',
  'HR_MANAGER',
  'EMPLOYEE',
];

export default function ErpLayout({ userRole, onRoleChange }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const onStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', onStatus);
    window.addEventListener('offline', onStatus);
    return () => {
      window.removeEventListener('online', onStatus);
      window.removeEventListener('offline', onStatus);
    };
  }, []);

  const visibleRoutes = ERP_ROUTES.filter((r) => r.roles.includes(userRole));
  const grouped = visibleRoutes.reduce((acc, route) => {
    acc[route.module] = acc[route.module] || [];
    acc[route.module].push(route);
    return acc;
  }, {});

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-4 border-b border-slate-200">
          <div className="font-semibold text-base">Apphive IMS Local</div>
          <div className="text-xs text-slate-500 mt-0.5">LAN ERP Shell</div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4 text-sm">
          {Object.entries(grouped).map(([mod, routes]) => (
            <div key={mod}>
              <div className="px-2 mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {mod}
              </div>
              <ul className="space-y-0.5">
                {routes.map((route) => (
                  <li key={route.path}>
                    <NavLink
                      to={route.path}
                      end={route.path === '/'}
                      className={({ isActive }) =>
                        `block rounded px-2.5 py-1.5 transition ${
                          isActive
                            ? 'bg-slate-900 text-white font-medium'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`
                      }
                    >
                      {route.title}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="font-medium text-slate-700">
              {isOnline ? 'LAN + Internet' : 'Offline LAN Mode'}
            </span>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span>Role Preview:</span>
            <select
              value={userRole}
              onChange={(e) => onRoleChange(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-900"
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
        </header>

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
