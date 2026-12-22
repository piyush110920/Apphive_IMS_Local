import { NavLink, Outlet } from 'react-router-dom';
import { ROLE_MANIFEST } from '../routes/roleManifest';

export default function ImsLayout({ portal, config }) {
  const navItems = portal === 'apphive' ? [] : ROLE_MANIFEST[portal] || [];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-60 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-4 border-b border-slate-200 flex items-center gap-2.5">
          {config.logoDataUrl && (
            <img
              src={config.logoDataUrl}
              alt={config.brandName}
              className="h-8 w-8 rounded object-contain border border-slate-200"
            />
          )}
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate">{config.brandName}</div>
            <div className="text-[11px] text-slate-500 uppercase">
              {portal === 'admin'
                ? 'Admin Portal'
                : portal === 'sales'
                  ? 'Sales Desktop'
                  : 'Apphive Secret'}
            </div>
          </div>
        </div>

        <nav className="p-2 space-y-1 text-xs font-medium flex-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `block rounded px-3 py-2 ${
                  isActive ? 'text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'
                }`
              }
              style={({ isActive }) =>
                isActive ? { backgroundColor: config.primaryColor } : undefined
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 flex gap-2 text-xs">
          <NavLink to="/admin" className="flex-1 text-center rounded border border-slate-200 py-1.5">
            /admin
          </NavLink>
          <NavLink to="/sales" className="flex-1 text-center rounded border border-slate-200 py-1.5">
            /sales
          </NavLink>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="h-12 px-4 flex items-center justify-between text-xs text-white"
          style={{ backgroundColor: config.primaryColor }}
        >
          <span className="font-medium uppercase tracking-wide">{portal}</span>
          <span>
            Sales Capacity: {config.salesUsers.length}/{config.maxSalesUsers}
          </span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
