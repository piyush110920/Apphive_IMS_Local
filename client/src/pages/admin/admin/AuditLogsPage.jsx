import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  Trash2,
  Shield,
  Users,
  X,
  RotateCcw,
} from 'lucide-react';
import '../../../styles/audit-logs.css';

const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const USER_ACTIVITY_LOG_KEY = 'apphive_ims_user_activity_logs_v1';
const SALES_ACCOUNTS_STORAGE_KEY = 'apphive_ims_sales_accounts_v1';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SNAPSHOTS_STORAGE_KEY = 'apphive_ims_backup_snapshots_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function parseDocDate(raw) {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isNaN(ts)) return new Date(ts);
  const match = String(raw).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    const dt = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

function toIsoDate(dt) {
  if (!dt) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

export default function AuditLogsPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [backendLogs, setBackendLogs] = useState([]);

  const [notifLogs, setNotifLogs] = useState(() =>
    safeReadJson(NOTIF_STORAGE_KEY, [])
  );
  const [userActivityLogs, setUserActivityLogs] = useState(() =>
    safeReadJson(USER_ACTIVITY_LOG_KEY, [])
  );
  const [salesAccounts, setSalesAccounts] = useState(() =>
    safeReadJson(SALES_ACCOUNTS_STORAGE_KEY, [])
  );
  const [payrollData, setPayrollData] = useState(() =>
    safeReadJson(PAYROLL_STORAGE_KEY, { history: [] })
  );
  const [cashBank, setCashBank] = useState(() =>
    safeReadJson(CASH_BANK_KEY, [])
  );
  const [invoices, setInvoices] = useState(() =>
    safeReadJson(SALES_INVOICES_KEY, [])
  );
  const [snapshots, setSnapshots] = useState(() =>
    safeReadJson(SNAPSHOTS_STORAGE_KEY, [])
  );

  const [roleFilter, setRoleFilter] = useState('all'); // all | admin | user
  const [actorFilter, setActorFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const syncRemoteLogs = async (notify = false) => {
    try {
      const [cfgRes, logRes] = await Promise.allSettled([
        fetch(`${API_BASE}/api/config`, { credentials: 'include' }),
        fetch(`${API_BASE}/api/audit-logs`, { credentials: 'include' }),
      ]);

      if (cfgRes.status === 'fulfilled' && cfgRes.value.ok) {
        const data = await cfgRes.value.json();
        const obj = data?.config || data?.theme || data;
        if (obj && typeof obj === 'object') setBackendCfg(obj);
      }

      if (logRes.status === 'fulfilled' && logRes.value.ok) {
        const data = await logRes.value.json();
        const rows = Array.isArray(data) ? data : data?.logs || [];
        if (Array.isArray(rows)) setBackendLogs(rows);
      }

      if (notify) showToast('Synced audit logs.');
    } catch {
      if (notify) showToast('Showing local audit logs.');
    }
  };

  useEffect(() => {
    syncRemoteLogs(false);
  }, []);

  useEffect(() => {
    const refreshFromStorage = () => {
      setNotifLogs(safeReadJson(NOTIF_STORAGE_KEY, []));
      setUserActivityLogs(safeReadJson(USER_ACTIVITY_LOG_KEY, []));
      setSalesAccounts(safeReadJson(SALES_ACCOUNTS_STORAGE_KEY, []));
      setPayrollData(safeReadJson(PAYROLL_STORAGE_KEY, { history: [] }));
      setCashBank(safeReadJson(CASH_BANK_KEY, []));
      setInvoices(safeReadJson(SALES_INVOICES_KEY, []));
      setSnapshots(safeReadJson(SNAPSHOTS_STORAGE_KEY, []));
    };

    const onStorage = (e) => {
      if (!e?.key || e.key === NOTIF_STORAGE_KEY) refreshFromStorage();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(NOTIF_SYNC_EVENT, refreshFromStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(NOTIF_SYNC_EVENT, refreshFromStorage);
    };
  }, []);

  const brandConfig = useMemo(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    const merged = { ...local, ...(config || {}), ...(backendCfg || {}) };
    const primary = sanitizeHex(
      merged.primaryColor || merged.theme?.primaryColor,
      '#0f172a'
    );
    const accent = sanitizeHex(
      merged.accentColor || merged.theme?.accentColor,
      '#f59e0b'
    );
    const accentDark = sanitizeHex(
      merged.accentDarkColor || merged.theme?.accentDarkColor,
      accent
    );
    return {
      companyName:
        merged.companyName || merged.brandName || 'Apphive IMS Local',
      themeStyle: {
        '--ims-primary': primary,
        '--ims-accent': accent,
        '--ims-accent-dark': accentDark,
      },
    };
  }, [config, backendCfg]);

  const salesLoginSet = useMemo(() => {
    const set = new Set();
    for (const acc of salesAccounts) {
      if (acc?.loginId) set.add(String(acc.loginId).toLowerCase());
      if (acc?.employeeName) set.add(String(acc.employeeName).toLowerCase());
    }
    return set;
  }, [salesAccounts]);

  const classifyActorRole = (actorName, explicitRole) => {
    const r = String(explicitRole || '').toLowerCase();
    if (r === 'admin' || r === 'super_admin') return 'admin';
    if (r === 'sales' || r === 'user' || r === 'staff') return 'user';
    const clean = String(actorName || '').trim().toLowerCase();
    if (!clean || clean === 'admin' || clean.includes('admin')) return 'admin';
    if (salesLoginSet.has(clean)) return 'user';
    return 'user';
  };

  const allLogs = useMemo(() => {
    const rows = [];

    const pushLog = (item) => {
      const actorName = String(item.actor || 'Admin').trim() || 'Admin';
      const role = classifyActorRole(actorName, item.role);
      const dt = parseDocDate(item.createdAt);
      const iso = toIsoDate(dt);
      rows.push({
        id: item.id,
        actor: actorName,
        role,
        module: String(item.module || 'system').toLowerCase(),
        refNo: item.refNo || '—',
        title: item.title || 'Activity',
        detail: item.detail || '',
        createdAt: item.createdAt || 'Just now',
        iso,
        ts: dt ? dt.getTime() : 0,
      });
    };

    for (const l of backendLogs) {
      pushLog({
        id: l.id || `be-${Math.random()}`,
        actor: l.actor || l.username || 'Admin',
        role: l.role,
        module: l.module || l.type || 'api',
        refNo: l.refNo || l.docNo,
        title: l.title || l.action || 'Backend Log',
        detail: l.detail || l.message || '',
        createdAt: l.createdAt || l.timestamp,
      });
    }

    for (const n of Array.isArray(notifLogs) ? notifLogs : []) {
      pushLog({
        id: `n-${n.id}`,
        actor: n.createdBy || n.actor || 'Admin',
        role: n.actorRole,
        module: n.type || 'notifications',
        refNo: n.docNo,
        title: n.title,
        detail: n.detail,
        createdAt: n.createdAt || n.time,
      });
    }

    for (const u of Array.isArray(userActivityLogs) ? userActivityLogs : []) {
      pushLog({
        id: `ua-${u.id}`,
        actor: u.actor || 'Admin',
        role: 'admin',
        module: 'users',
        refNo: u.employeeId,
        title: `${u.action} · ${u.employeeName}`,
        detail: u.detail,
        createdAt: u.createdAt,
      });
    }

    for (const p of Array.isArray(payrollData?.history) ? payrollData.history : []) {
      pushLog({
        id: `pay-${p.id}`,
        actor: p.createdBy || 'Admin',
        role: 'admin',
        module: 'payroll',
        refNo: p.refNo,
        title: `Paid Salary ${formatINR(p.finalPayable)} to ${p.employeeName}`,
        detail: `${p.account} · ${p.slipMonth || p.cycleLabel || ''}`,
        createdAt: p.createdAt,
      });
    }

    for (const inv of Array.isArray(invoices) ? invoices : []) {
      const creator = inv.createdBy || inv.salesperson || 'Sales User';
      pushLog({
        id: `inv-${inv.id || inv.invoiceNo}`,
        actor: creator,
        role: 'user',
        module: 'sales',
        refNo: inv.invoiceNo,
        title: `Created Invoice ${inv.invoiceNo} (${formatINR(inv.totalAmount)})`,
        detail: `Customer: ${inv.customerName || 'Walk-in'} · Mode: ${
          inv.paymentType || 'cash'
        }`,
        createdAt: inv.createdAt,
      });
    }

    const knownRefs = new Set(rows.map((r) => String(r.refNo || '').toUpperCase()));
    for (const cb of Array.isArray(cashBank) ? cashBank : []) {
      const refUpper = String(cb.refNo || '').toUpperCase();
      if (refUpper && knownRefs.has(refUpper)) continue;
      pushLog({
        id: `cb-${cb.id}`,
        actor: cb.createdBy || 'Admin',
        module: 'finance',
        refNo: cb.refNo,
        title: `${cb.source} · ${formatINR(cb.amount)}`,
        detail: `${cb.account || cb.mode} · ${cb.partyName || ''}`,
        createdAt: cb.createdAt,
      });
    }

    for (const snap of Array.isArray(snapshots) ? snapshots : []) {
      pushLog({
        id: `snap-${snap.id}`,
        actor: 'Admin',
        role: 'admin',
        module: 'backup',
        refNo: snap.checksum,
        title: `${snap.label} (${snap.dbName})`,
        detail: `${snap.storeCount} stores · Source: ${snap.source}`,
        createdAt: snap.createdAt,
      });
    }

    // Deduplicate by id
    const seen = new Set();
    return rows
      .filter((r) => {
        if (seen.has(r.id)) return false;
        seen.add(r.id);
        return true;
      })
      .sort((a, b) => b.ts - a.ts);
  }, [
    backendLogs,
    notifLogs,
    userActivityLogs,
    payrollData,
    invoices,
    cashBank,
    snapshots,
    salesLoginSet,
  ]);

  const actorOptions = useMemo(() => {
    const set = new Set(allLogs.map((l) => l.actor));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allLogs]);

  const moduleOptions = useMemo(() => {
    const set = new Set(allLogs.map((l) => l.module));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLogs.filter((l) => {
      if (roleFilter !== 'all' && l.role !== roleFilter) return false;
      if (actorFilter !== 'all' && l.actor !== actorFilter) return false;
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (fromDate && l.iso && l.iso < fromDate) return false;
      if (toDate && l.iso && l.iso > toDate) return false;
      if (!q) return true;
      return (
        l.actor.toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.refNo.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q)
      );
    });
  }, [allLogs, roleFilter, actorFilter, moduleFilter, fromDate, toDate, search]);

  const stats = useMemo(() => {
    let adminCount = 0;
    let userCount = 0;
    const uniqueActors = new Set();
    for (const l of allLogs) {
      uniqueActors.add(l.actor);
      if (l.role === 'admin') adminCount += 1;
      else userCount += 1;
    }
    return {
      total: allLogs.length,
      adminCount,
      userCount,
      uniqueActors: uniqueActors.size,
    };
  }, [allLogs]);

  const handleExportCsv = () => {
    const headers = [
      'Role',
      'Actor',
      'Module',
      'Ref No',
      'Action',
      'Details',
      'Timestamp',
    ];
    const lines = [
      headers.join(','),
      ...filteredLogs.map((l) =>
        [
          l.role.toUpperCase(),
          l.actor,
          l.module,
          l.refNo,
          l.title,
          l.detail,
          l.createdAt,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredLogs.length} audit log row(s).`);
  };

  const handleClearLocalLogs = () => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify([]));
      localStorage.setItem(USER_ACTIVITY_LOG_KEY, JSON.stringify([]));
      window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: [] }));
    } catch {
      // Ignore
    }
    setNotifLogs([]);
    setUserActivityLogs([]);
    showToast('Cleared local notification & user-activity audit buffers.');
  };

  const resetFilters = () => {
    setRoleFilter('all');
    setActorFilter('all');
    setModuleFilter('all');
    setFromDate('');
    setToDate('');
    setSearch('');
  };

  return (
    <section className="ims-al-page" style={brandConfig.themeStyle}>
      <div className="ims-al-header">
        <div>
          <h1 className="ims-al-title">Audit Logs</h1>
          <p className="ims-al-subtitle">
            Complete trail of Admin and all User actions across HRMS, Sales, Payroll, Finance, and Backups.
          </p>
        </div>

        <div className="ims-al-actions">
          <button
            type="button"
            onClick={() => syncRemoteLogs(true)}
            className="ims-al-btn-secondary"
          >
            <RefreshCw size={14} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-al-btn-primary"
          >
            <FileSpreadsheet size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-al-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleClearLocalLogs}
            className="ims-al-btn-danger"
          >
            <Trash2 size={14} />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-al-toast">{toast}</div>}

      <div className="ims-al-stats">
        <div className="ims-al-stat">
          <p className="ims-al-stat-label">Total Events</p>
          <p className="ims-al-stat-value">{stats.total}</p>
          <p className="ims-al-stat-meta">Filtered: {filteredLogs.length}</p>
        </div>
        <div className="ims-al-stat">
          <p className="ims-al-stat-label">Admin Actions</p>
          <p className="ims-al-stat-value">{stats.adminCount}</p>
          <p className="ims-al-stat-meta">Config, payroll, shifts &amp; auth</p>
        </div>
        <div className="ims-al-stat">
          <p className="ims-al-stat-label">User Actions</p>
          <p className="ims-al-stat-value">{stats.userCount}</p>
          <p className="ims-al-stat-meta">Sales billing &amp; staff ops</p>
        </div>
        <div className="ims-al-stat">
          <p className="ims-al-stat-label">Active Actors</p>
          <p className="ims-al-stat-value">{stats.uniqueActors}</p>
          <p className="ims-al-stat-meta">{brandConfig.companyName}</p>
        </div>
      </div>

      <div className="ims-al-card">
        <div className="ims-al-filters">
          <div className="ims-al-pills">
            {[
              { key: 'all', label: 'All Logs' },
              { key: 'admin', label: 'Admin Logs' },
              { key: 'user', label: 'User Logs' },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setRoleFilter(pill.key)}
                className={`ims-al-pill ${roleFilter === pill.key ? 'is-active' : ''}`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="ims-al-select"
            aria-label="Filter by actor"
          >
            <option value="all">All Actors</option>
            {actorOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="ims-al-select"
            aria-label="Filter by module"
          >
            <option value="all">All Modules</option>
            {moduleOptions.map((m) => (
              <option key={m} value={m}>
                {m.toUpperCase()}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="ims-al-date"
            aria-label="From date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="ims-al-date"
            aria-label="To date"
          />

          <div className="ims-al-search-wrap">
            <Search size={14} className="ims-al-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, ref..."
              className="ims-al-search"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="ims-al-btn-secondary"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="ims-al-table-wrap">
          <table className="ims-al-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Actor</th>
                <th>Module</th>
                <th>Ref</th>
                <th>Action &amp; Details</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    No audit logs match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} onClick={() => setSelectedLog(log)}>
                    <td>
                      <span
                        className={`ims-al-badge ${
                          log.role === 'admin' ? 'is-admin' : 'is-user'
                        }`}
                      >
                        {log.role === 'admin' ? (
                          <Shield size={11} />
                        ) : (
                          <Users size={11} />
                        )}
                        <span>{log.role}</span>
                      </span>
                    </td>
                    <td className="font-bold">{log.actor}</td>
                    <td>
                      <span className="ims-al-badge is-mod">{log.module}</span>
                    </td>
                    <td className="ims-al-mono text-slate-600">{log.refNo}</td>
                    <td>
                      <div className="font-bold text-slate-900">{log.title}</div>
                      {log.detail && (
                        <div className="text-[11.5px] text-slate-500">
                          {log.detail}
                        </div>
                      )}
                    </td>
                    <td className="text-xs text-slate-600 whitespace-nowrap">
                      {log.createdAt}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="ims-al-footer">
          Powered by apphivesolution.com
        </div>
      </div>

      {/* Log Detail Drawer */}
      {selectedLog && (
        <div
          className="ims-al-backdrop"
          onClick={() => setSelectedLog(null)}
        >
          <aside
            className="ims-al-drawer"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-al-drawer-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Audit Event Detail
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="ims-al-btn-secondary"
                style={{ height: 30, padding: '0 8px' }}
              >
                <X size={14} />
              </button>
            </div>

            <div className="ims-al-detail-box">
              <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                Role &amp; Actor
              </div>
              <div className="font-bold mt-1">
                {selectedLog.role.toUpperCase()} · {selectedLog.actor}
              </div>
            </div>

            <div className="ims-al-detail-box">
              <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                Module &amp; Reference
              </div>
              <div className="ims-al-mono mt-1">
                {selectedLog.module.toUpperCase()} · {selectedLog.refNo}
              </div>
            </div>

            <div className="ims-al-detail-box">
              <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                Action
              </div>
              <div className="font-bold mt-1">{selectedLog.title}</div>
              {selectedLog.detail && (
                <div className="text-slate-600 mt-1">{selectedLog.detail}</div>
              )}
            </div>

            <div className="ims-al-detail-box">
              <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                Timestamp
              </div>
              <div className="ims-al-mono mt-1">{selectedLog.createdAt}</div>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}