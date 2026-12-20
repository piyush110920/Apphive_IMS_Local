import { NavLink, Outlet } from 'react-router-dom';
import { ROLE_MANIFEST } from '../routes/roleManifest';

export default function ImsLayout({ role, onRoleChange }) {
  const navItems = ROLE_MANIFEST[role] || [];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-60 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-4 border-b border-slate-200">
          <div className="font-semibold text-sm">Apphive IMS Local</div>
          <div className="text-xs text-slate-500 uppercase mt-0.5">
            {role === 'admin' ? 'Admin Portal' : 'Sales Desktop'}
          </div>
        </div>
        <nav className="p-2 space-y-1 text-xs font-medium">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `block rounded px-3 py-2 ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 border-b border-slate-200 bg-white px-4 flex items-center justify-end gap-2 text-xs">
          <span className="text-slate-500">Active Role:</span>
          <select
            value={role}
            onChange={(e) => onRoleChange(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-900"
          >
            <option value="admin">admin</option>
            <option value="sales">sales</option>
          </select>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
