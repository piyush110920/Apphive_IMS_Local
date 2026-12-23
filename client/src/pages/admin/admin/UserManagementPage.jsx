import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  KeyRound,
  LogIn,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
  Clock,
  Eye,
  EyeOff,
} from 'lucide-react';
import '../../../styles/user-management.css';

const EMPLOYEES_STORAGE_KEY = 'apphive_ims_employees_v1';
const USERS_STORAGE_KEY = 'apphive_ims_users_v1';
const ADMIN_USERS_STORAGE_KEY = 'apphive_ims_admin_users_v1';
const SALES_ACCOUNTS_STORAGE_KEY = 'apphive_ims_sales_accounts_v1';
const SESSION_STORAGE_KEY = 'apphive_ims_session_v1';
const TAB_SESSION_STORAGE_KEY = 'apphive_ims_tab_session_v1';
const IMPERSONATE_HANDOFF_KEY = 'apphive_ims_impersonate_handoff';
const IMPERSONATE_HANDOFF_PREFIX = 'apphive_ims_impersonate_handoff_';
const IMPERSONATION_LOG_KEY = 'apphive_ims_user_activity_logs_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_HR_EMPLOYEES = [
  {
    id: 'emp-1',
    empCode: 'EMP-1001',
    name: 'Rohan Deshmukh',
    username: 'rohan.pos',
    role: 'Billing Executive',
    department: 'Billing & POS',
    phone: '+91 98230 11223',
    email: 'rohan@apphivesolution.com',
    joiningDate: '2026-04-01',
    wageType: 'monthly',
    salary: 30000,
    status: 'active',
  },
  {
    id: 'emp-2',
    empCode: 'EMP-1002',
    name: 'Sneha Kulkarni',
    username: 'sneha.crm',
    role: 'Telecaller CRM',
    department: 'Telecaller',
    phone: '+91 97651 44556',
    email: 'sneha@apphivesolution.com',
    joiningDate: '2026-06-15',
    wageType: 'monthly',
    salary: 24000,
    status: 'active',
  },
  {
    id: 'emp-3',
    empCode: 'EMP-1003',
    name: 'Vikram Joshi',
    username: 'vikram.inv',
    role: 'Inventory Supervisor',
    department: 'Inventory',
    phone: '+91 94221 77889',
    email: 'vikram@apphivesolution.com',
    joiningDate: '2026-05-10',
    wageType: 'monthly',
    salary: 27000,
    status: 'active',
  },
];

export function consumeImpersonationHandoff() {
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
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search.replace(/([?&])impersonate=[^&]*(&|$)/, (_, p1, p2) => (p2 ? p1 : '')).replace(/[?&]$/, '')}`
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
      token: payload.token || `impersonate_${nonce || Date.now()}`,
    };

    sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, JSON.stringify(hydrated));
    return hydrated;
  } catch {
    return null;
  }
}

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function safeReadArray(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.users)) return parsed.users;
    return fallback;
  } catch {
    return fallback;
  }
}

function readLocalConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    return raw ? JSON.parse(raw) || {} : {};
  } catch {
    return {};
  }
}

function extractSalesLimit(config, backendCfg) {
  const localCfg = readLocalConfig();
  const merged = { ...localCfg, ...(config || {}), ...(backendCfg || {}) };
  const candidates = [
    merged.salesAccountLimit,
    merged.maxSalesAccounts,
    merged.salesCapacity,
    merged.limits?.salesAccounts,
    merged.limits?.salesCapacity,
    merged.quota?.salesAccounts,
    merged.plan?.salesAccountLimit,
  ];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0) return Math.floor(num);
  }
  return null;
}

function slugLoginId(name, code) {
  const base = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return base || String(code || 'sales').toLowerCase();
}

function appendNotifLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'users',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/users',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function UserManagementPage({
  config,
  session,
  onNavigate,
  onImpersonateUser,
}) {
  const actor = session?.username || 'Admin';

  const [backendCfg, setBackendCfg] = useState(null);
  const [employees, setEmployees] = useState(() =>
    safeReadArray(EMPLOYEES_STORAGE_KEY, DEFAULT_HR_EMPLOYEES)
  );
  const [salesAccounts, setSalesAccounts] = useState(() =>
    safeReadArray(SALES_ACCOUNTS_STORAGE_KEY, [])
  );
  const [activityLogs, setActivityLogs] = useState(() =>
    safeReadArray(IMPERSONATION_LOG_KEY, [])
  );

  const [filter, setFilter] = useState('all'); // all | sales_active | sales_off
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [createSalesEmp, setCreateSalesEmp] = useState(null);
  const [salesForm, setSalesForm] = useState({ loginId: '', password: '' });

  const [passwordTarget, setPasswordTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const [profileEmp, setProfileEmp] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const syncFromBackend = async (notify = false) => {
    const endpoints = [
      `${API_BASE}/api/config`,
      `${API_BASE}/api/theme`,
      `${API_BASE}/api/sales/quota`,
    ];
    let merged = null;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) continue;
        const data = await res.json();
        const obj = data?.config || data?.theme || data?.quota || data;
        if (obj && typeof obj === 'object') merged = { ...(merged || {}), ...obj };
      } catch {
        // Fallback
      }
    }
    if (merged) {
      setBackendCfg(merged);
      try {
        const prev = readLocalConfig();
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ ...prev, ...merged }));
      } catch {
        // Ignore
      }
      if (notify) showToast('Synced Sales account quota & config from backend.');
    } else if (notify) {
      showToast('Using local quota & HR employee records.');
    }
  };

  useEffect(() => {
    syncFromBackend(false);
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === EMPLOYEES_STORAGE_KEY) {
        setEmployees(safeReadArray(EMPLOYEES_STORAGE_KEY, DEFAULT_HR_EMPLOYEES));
      }
      if (e.key === SALES_ACCOUNTS_STORAGE_KEY) {
        setSalesAccounts(safeReadArray(SALES_ACCOUNTS_STORAGE_KEY, []));
      }
      if (e.key === IMPERSONATION_LOG_KEY) {
        setActivityLogs(safeReadArray(IMPERSONATION_LOG_KEY, []));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const brandConfig = useMemo(() => {
    const localCfg = readLocalConfig();
    const merged = { ...localCfg, ...(config || {}), ...(backendCfg || {}) };
    const primary = sanitizeHex(
      merged.primaryColor || merged.theme?.primaryColor || merged.brandColor,
      '#0f172a'
    );
    const accent = sanitizeHex(
      merged.accentColor ||
        merged.ctaColor ||
        merged.theme?.accentColor ||
        merged.secondaryColor,
      '#f59e0b'
    );
    const accentDark = sanitizeHex(
      merged.accentDarkColor || merged.theme?.accentDarkColor,
      accent
    );
    return {
      companyName:
        merged.companyName ||
        merged.brandName ||
        merged.businessName ||
        'Apphive IMS Local',
      themeStyle: {
        '--ims-primary': primary,
        '--ims-accent': accent,
        '--ims-accent-dark': accentDark,
      },
    };
  }, [config, backendCfg]);

  const salesAccountLimit = useMemo(
    () => extractSalesLimit(config, backendCfg),
    [config, backendCfg]
  );

  const roster = useMemo(() => {
    const base = employees.length ? employees : DEFAULT_HR_EMPLOYEES;
    const seen = new Set();
    const out = [];
    base.forEach((emp, idx) => {
      const id = String(emp.id || emp.empCode || `emp-${idx}`);
      if (seen.has(id)) return;
      seen.add(id);
      out.push({
        id,
        empCode: emp.empCode || `EMP-${1001 + idx}`,
        name: emp.name || emp.fullName || `Employee ${idx + 1}`,
        username: emp.username || slugLoginId(emp.name, emp.empCode),
        role: emp.role || emp.designation || 'Staff',
        department: emp.department || 'Operations',
        phone: emp.phone || '—',
        email: emp.email || '—',
        joiningDate: emp.joiningDate || '—',
        salary: Number(emp.salary || 0) || 0,
        status: emp.status || 'active',
      });
    });
    return out;
  }, [employees]);

  const getSalesAccount = (empId) =>
    salesAccounts.find((acc) => String(acc.employeeId) === String(empId)) || null;

  const persistSalesAccounts = (next) => {
    setSalesAccounts(next);
    try {
      localStorage.setItem(SALES_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const syncUserRoleInStores = (emp, salesAcc) => {
    for (const key of [USERS_STORAGE_KEY, ADMIN_USERS_STORAGE_KEY]) {
      const list = safeReadArray(key, []);
      const idx = list.findIndex(
        (u) =>
          String(u.employeeId || '') === String(emp.id) ||
          String(u.empCode || '').toLowerCase() === emp.empCode.toLowerCase()
      );
      const patch = salesAcc
        ? {
            role: 'sales',
            salesLoginId: salesAcc.loginId,
            salesActive: true,
            updatedAt: new Date().toISOString(),
          }
        : {
            role: 'staff',
            salesActive: false,
            updatedAt: new Date().toISOString(),
          };
      const next =
        idx >= 0
          ? list.map((u, i) => (i === idx ? { ...u, ...patch } : u))
          : [
              {
                id: `usr-${emp.id}`,
                employeeId: emp.id,
                empCode: emp.empCode,
                fullName: emp.name,
                name: emp.name,
                username: salesAcc?.loginId || emp.username,
                email: emp.email,
                ...patch,
              },
              ...list,
            ];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
  };

  const appendUserActivity = (empId, employeeName, action, detail) => {
    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: empId,
      employeeName,
      action,
      detail,
      actor,
      createdAt: new Date().toLocaleString('en-IN'),
    };
    const next = [entry, ...activityLogs];
    setActivityLogs(next);
    try {
      localStorage.setItem(IMPERSONATION_LOG_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const handleToggleSales = (emp) => {
    const existing = getSalesAccount(emp.id);

    if (existing) {
      const next = salesAccounts.filter(
        (acc) => String(acc.employeeId) !== String(emp.id)
      );
      persistSalesAccounts(next);
      syncUserRoleInStores(emp, null);
      appendUserActivity(
        emp.id,
        emp.name,
        'SALES_REVOKED',
        `Revoked Sales login (${existing.loginId})`
      );
      appendNotifLog(
        emp.empCode,
        `Revoked Sales account for ${emp.name}`,
        `Login ID ${existing.loginId} deactivated`,
        actor
      );
      showToast(`Disabled Sales page for ${emp.name}.`);
      return;
    }

    if (salesAccountLimit !== null && salesAccounts.length >= salesAccountLimit) {
      showToast(
        `Sales account limit reached (${salesAccounts.length}/${salesAccountLimit} set by backend).`
      );
      return;
    }

    setCreateSalesEmp(emp);
    setSalesForm({
      loginId: emp.username || slugLoginId(emp.name, emp.empCode),
      password: '',
    });
    setShowPassword(false);
  };

  const handleCreateSalesAccount = async (e) => {
    e.preventDefault();
    if (!createSalesEmp) return;
    const loginId = salesForm.loginId.trim().toLowerCase();
    const password = salesForm.password.trim();
    if (!loginId || !password) return;

    const newAcc = {
      id: `sa-${Date.now()}`,
      employeeId: createSalesEmp.id,
      empCode: createSalesEmp.empCode,
      employeeName: createSalesEmp.name,
      loginId,
      password,
      role: 'sales',
      active: true,
      createdAt: new Date().toLocaleString('en-IN'),
      createdBy: actor,
    };

    try {
      await fetch(`${API_BASE}/api/sales/accounts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAcc),
      });
    } catch {
      // Offline/local fallback
    }

    const next = [newAcc, ...salesAccounts];
    persistSalesAccounts(next);
    syncUserRoleInStores(createSalesEmp, newAcc);
    appendUserActivity(
      createSalesEmp.id,
      createSalesEmp.name,
      'SALES_CREATED',
      `Created Sales login ID "${loginId}"`
    );
    appendNotifLog(
      createSalesEmp.empCode,
      `Created Sales login for ${createSalesEmp.name}`,
      `Login ID: ${loginId}`,
      actor
    );

    setCreateSalesEmp(null);
    showToast(`Sales account created for ${createSalesEmp.name} (${loginId}).`);
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!passwordTarget) return;
    const cleanPass = newPassword.trim();
    if (!cleanPass) return;

    const next = salesAccounts.map((acc) =>
      String(acc.employeeId) === String(passwordTarget.id)
        ? {
            ...acc,
            password: cleanPass,
            updatedAt: new Date().toLocaleString('en-IN'),
            updatedBy: actor,
          }
        : acc
    );
    persistSalesAccounts(next);

    try {
      await fetch(`${API_BASE}/api/users/${encodeURIComponent(passwordTarget.id)}/password`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: cleanPass }),
      });
    } catch {
      // Local fallback
    }

    appendUserActivity(
      passwordTarget.id,
      passwordTarget.name,
      'PASSWORD_UPDATED',
      `Password updated by ${actor}`
    );
    appendNotifLog(
      passwordTarget.empCode,
      `Updated password for ${passwordTarget.name}`,
      `Changed by ${actor}`,
      actor
    );

    setPasswordTarget(null);
    setNewPassword('');
    showToast(`Password updated for ${passwordTarget.name}.`);
  };

  const handleLoginAsUser = async (emp, salesAcc) => {
    if (!salesAcc) return;

    const nonce = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const handoffKey = `${IMPERSONATE_HANDOFF_PREFIX}${nonce}`;
    const impersonatedSession = {
      userId: emp.id,
      username: salesAcc.loginId,
      fullName: emp.name,
      empCode: emp.empCode,
      role: 'sales',
      portal: 'sales',
      impersonatedBy: actor,
      loginAt: new Date().toISOString(),
      expiresAt: Date.now() + 60_000,
    };

    try {
      localStorage.setItem(handoffKey, JSON.stringify(impersonatedSession));
      localStorage.setItem(IMPERSONATE_HANDOFF_KEY, JSON.stringify(impersonatedSession));
    } catch {
      // Ignore storage quota errors
    }

    try {
      await fetch(`${API_BASE}/api/auth/impersonate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: emp.id,
          loginId: salesAcc.loginId,
          role: 'sales',
        }),
      });
    } catch {
      // Local fallback when backend endpoint is not present
    }

    appendUserActivity(
      emp.id,
      emp.name,
      'LOGIN_AS_USER',
      `Admin opened Sales portal in new tab as "${salesAcc.loginId}"`
    );
    appendNotifLog(
      emp.empCode,
      `Logged in as ${emp.name}`,
      `Sales session opened in new tab by ${actor}`,
      actor
    );

    const targetUrl = `${window.location.origin}/sales?impersonate=${encodeURIComponent(
      nonce
    )}#impersonate=${encodeURIComponent(nonce)}`;
    const opened = window.open(targetUrl, '_blank');

    if (!opened) {
      try {
        localStorage.removeItem(handoffKey);
        localStorage.removeItem(IMPERSONATE_HANDOFF_KEY);
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(impersonatedSession));
      } catch {
        // Ignore
      }
      if (typeof onImpersonateUser === 'function') {
        onImpersonateUser(impersonatedSession);
      } else if (typeof onNavigate === 'function') {
        onNavigate('/sales');
      } else {
        showToast('Pop-up blocked — switched current session to Sales user.');
      }
      return;
    }

    showToast(`Opened Sales tab logged in as ${salesAcc.loginId}.`);
  };

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((emp) => {
      const hasSales = Boolean(getSalesAccount(emp.id));
      if (filter === 'sales_active' && !hasSales) return false;
      if (filter === 'sales_off' && hasSales) return false;
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.empCode.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.role.toLowerCase().includes(q)
      );
    });
  }, [roster, salesAccounts, filter, search]);

  const profileLogs = useMemo(() => {
    if (!profileEmp) return [];
    const logs = [];

    for (const l of activityLogs) {
      if (
        String(l.employeeId) === String(profileEmp.id) ||
        String(l.employeeName || '').toLowerCase() === profileEmp.name.toLowerCase()
      ) {
        logs.push({
          id: l.id,
          type: l.action,
          title: l.detail,
          time: l.createdAt,
        });
      }
    }

    const payrollRaw = safeReadJsonFallback(PAYROLL_STORAGE_KEY);
    const history = Array.isArray(payrollRaw)
      ? payrollRaw
      : Array.isArray(payrollRaw?.history)
        ? payrollRaw.history
        : [];
    for (const p of history) {
      if (
        String(p.empId) === String(profileEmp.id) ||
        String(p.employeeName || '').toLowerCase() === profileEmp.name.toLowerCase()
      ) {
        logs.push({
          id: `pay-${p.id}`,
          type: 'PAYROLL_PAID',
          title: `Salary ₹${Math.round(
            Number(p.finalPayable || 0)
          ).toLocaleString('en-IN')} (${p.slipMonth || p.cycleLabel || 'Cycle'}) via ${p.mode}`,
          time: p.createdAt || '—',
        });
      }
    }

    const invoices = safeReadArray(SALES_INVOICES_KEY, []);
    for (const inv of invoices) {
      const creator = String(inv.createdBy || inv.salesperson || '').toLowerCase();
      const acc = getSalesAccount(profileEmp.id);
      if (
        creator &&
        (creator === profileEmp.name.toLowerCase() ||
          (acc && creator === acc.loginId.toLowerCase()))
      ) {
        logs.push({
          id: `inv-${inv.id || inv.invoiceNo}`,
          type: 'SALES_BILL',
          title: `Invoice ${inv.invoiceNo} · ₹${Number(
            inv.totalAmount || 0
          ).toLocaleString('en-IN')}`,
          time: inv.createdAt || '—',
        });
      }
    }

    const cbRows = safeReadArray(CASH_BANK_KEY, []);
    for (const cb of cbRows) {
      if (
        String(cb.createdBy || '').toLowerCase() === profileEmp.name.toLowerCase()
      ) {
        logs.push({
          id: `cb-${cb.id}`,
          type: 'CASH_BANK',
          title: `${cb.source} · ${cb.refNo} · ₹${Number(
            cb.amount || 0
          ).toLocaleString('en-IN')}`,
          time: cb.createdAt || '—',
        });
      }
    }

    return logs;
  }, [profileEmp, activityLogs, salesAccounts]);

  const stats = useMemo(() => {
    const activeSales = salesAccounts.length;
    const quotaFull =
      salesAccountLimit !== null && activeSales >= salesAccountLimit;
    return {
      totalEmployees: roster.length,
      activeSales,
      salesAccountLimit,
      quotaFull,
      totalLogs: activityLogs.length,
    };
  }, [roster.length, salesAccounts.length, salesAccountLimit, activityLogs.length]);

  return (
    <section className="ims-um-page" style={brandConfig.themeStyle}>
      <div className="ims-um-header">
        <div>
          <h1 className="ims-um-title">User Management</h1>
          <p className="ims-um-subtitle">
            HR employees synced automatically. Toggle Sales Page to set ID &amp; password, update passwords, login as user, or inspect logs.
          </p>
        </div>

        <div className="ims-um-actions">
          <button
            type="button"
            onClick={() => syncFromBackend(true)}
            className="ims-um-btn-secondary"
          >
            <RefreshCw size={14} />
            <span>Sync Quota</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-um-toast">{toast}</div>}

      <div className="ims-um-stats">
        <div className="ims-um-stat">
          <p className="ims-um-stat-label">HR Employees</p>
          <p className="ims-um-stat-value">{stats.totalEmployees}</p>
          <p className="ims-um-stat-meta">From HR directory</p>
        </div>
        <div className="ims-um-stat">
          <p className="ims-um-stat-label">Sales Accounts</p>
          <p className="ims-um-stat-value">
            {stats.salesAccountLimit !== null
              ? `${stats.activeSales} / ${stats.salesAccountLimit}`
              : stats.activeSales}
          </p>
          <p className="ims-um-stat-meta">
            {stats.quotaFull ? 'Backend quota reached' : 'Sales portal access'}
          </p>
        </div>
        <div className="ims-um-stat">
          <p className="ims-um-stat-label">Auth &amp; Session Logs</p>
          <p className="ims-um-stat-value">{stats.totalLogs}</p>
          <p className="ims-um-stat-meta">Click any row for profile</p>
        </div>
        <div className="ims-um-stat">
          <p className="ims-um-stat-label">Organization</p>
          <p className="ims-um-stat-value" style={{ fontSize: '1.1rem' }}>
            {brandConfig.companyName}
          </p>
          <p className="ims-um-stat-meta">Role-based access</p>
        </div>
      </div>

      <div className="ims-um-card">
        <div className="ims-um-toolbar">
          <div className="ims-um-pills">
            {[
              { key: 'all', label: 'All HR Employees' },
              { key: 'sales_active', label: 'Sales Enabled' },
              { key: 'sales_off', label: 'Sales Off' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`ims-um-pill ${filter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-um-search-wrap">
            <Search size={14} className="ims-um-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, dept..."
              className="ims-um-search"
            />
          </div>
        </div>

        <div className="ims-um-table-wrap">
          <table className="ims-um-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role &amp; Dept</th>
                <th>Sales Page Toggle</th>
                <th>Sales Login ID</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-slate-500">
                    No HR employees match this filter.
                  </td>
                </tr>
              ) : (
                filteredRoster.map((emp) => {
                  const salesAcc = getSalesAccount(emp.id);
                  const isOn = Boolean(salesAcc);
                  const toggleDisabled =
                    !isOn &&
                    salesAccountLimit !== null &&
                    salesAccounts.length >= salesAccountLimit;

                  return (
                    <tr key={emp.id} onClick={() => setProfileEmp(emp)}>
                      <td>
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="ims-um-mono text-slate-500">
                          {emp.empCode}
                        </div>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-800">
                          {emp.role}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {emp.department}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isOn}
                            disabled={toggleDisabled}
                            onClick={() => handleToggleSales(emp)}
                            className={`ims-um-switch ${isOn ? 'is-on' : ''}`}
                            title={
                              toggleDisabled
                                ? `Sales quota reached (${salesAccountLimit})`
                                : isOn
                                  ? 'Disable Sales Page'
                                  : 'Enable Sales Page & set ID/password'
                            }
                          />
                          <span
                            className={`ims-um-badge ${
                              isOn ? 'is-on' : 'is-off'
                            }`}
                          >
                            <ShieldCheck size={12} />
                            <span>{isOn ? 'Sales ON' : 'OFF'}</span>
                          </span>
                        </div>
                      </td>
                      <td className="ims-um-mono">
                        {isOn ? salesAcc.loginId : '—'}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="ims-um-row-actions">
                          <button
                            type="button"
                            disabled={!isOn}
                            onClick={() => {
                              setPasswordTarget(emp);
                              setNewPassword('');
                              setShowPassword(false);
                            }}
                            className="ims-um-mini-btn"
                            title="Update user password"
                          >
                            <KeyRound size={12} />
                            <span>Password</span>
                          </button>

                          <button
                            type="button"
                            disabled={!isOn}
                            onClick={() => handleLoginAsUser(emp, salesAcc)}
                            className="ims-um-mini-btn is-login"
                            title="Login as this Sales user in a new tab"
                          >
                            <LogIn size={12} />
                            <span>Login as User</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {createSalesEmp && (
        <div
          className="ims-um-backdrop is-center"
          onClick={() => setCreateSalesEmp(null)}
        >
          <div
            className="ims-um-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-um-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Create Sales Account · {createSalesEmp.name}
              </h2>
              <button
                type="button"
                onClick={() => setCreateSalesEmp(null)}
                className="ims-um-mini-btn"
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleCreateSalesAccount}>
              <div className="ims-um-field">
                <label>Sales Login ID *</label>
                <input
                  type="text"
                  required
                  value={salesForm.loginId}
                  onChange={(e) =>
                    setSalesForm((p) => ({ ...p, loginId: e.target.value }))
                  }
                  placeholder="e.g. rohan.sales"
                />
              </div>

              <div className="ims-um-field">
                <label>Password *</label>
                <div className="flex gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={salesForm.password}
                    onChange={(e) =>
                      setSalesForm((p) => ({ ...p, password: e.target.value }))
                    }
                    placeholder="Set initial password"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="ims-um-btn-secondary"
                    style={{ height: 38 }}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="ims-um-footer">
                <button
                  type="button"
                  onClick={() => setCreateSalesEmp(null)}
                  className="ims-um-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-um-btn-accent">
                  Create Sales Access
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordTarget && (
        <div
          className="ims-um-backdrop is-center"
          onClick={() => setPasswordTarget(null)}
        >
          <div
            className="ims-um-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-um-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Update Password · {passwordTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="ims-um-mini-btn"
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleUpdatePassword}>
              <div className="ims-um-field">
                <label>New Password *</label>
                <div className="flex gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="ims-um-btn-secondary"
                    style={{ height: 38 }}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="ims-um-footer">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="ims-um-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-um-btn-primary">
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {profileEmp && (
        <div
          className="ims-um-backdrop"
          onClick={() => setProfileEmp(null)}
        >
          <aside
            className="ims-um-drawer"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-um-head">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 m-0">
                  <UserCheck
                    size={16}
                    style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }}
                  />
                  {profileEmp.name}
                </h2>
                <div className="ims-um-mono text-slate-500">
                  {profileEmp.empCode} · {profileEmp.role}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileEmp(null)}
                className="ims-um-mini-btn"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ims-um-profile-grid">
              <div className="ims-um-info-box">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Department
                </div>
                <div className="font-bold mt-0.5">{profileEmp.department}</div>
              </div>
              <div className="ims-um-info-box">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Joining Date
                </div>
                <div className="ims-um-mono mt-0.5">{profileEmp.joiningDate}</div>
              </div>
              <div className="ims-um-info-box">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Phone / Email
                </div>
                <div className="font-semibold mt-0.5">{profileEmp.phone}</div>
                <div className="text-[11px] text-slate-500">{profileEmp.email}</div>
              </div>
              <div className="ims-um-info-box">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Sales Portal
                </div>
                <div className="font-bold mt-0.5">
                  {getSalesAccount(profileEmp.id)?.loginId || 'Not Enabled'}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-2">
                <Clock size={13} style={{ display: 'inline', marginRight: 5 }} />
                Activity Logs &amp; History ({profileLogs.length})
              </h3>

              <div className="ims-um-log-list">
                {profileLogs.length === 0 ? (
                  <div className="ims-um-info-box text-center text-slate-500">
                    No logs or history entries recorded for this employee yet.
                  </div>
                ) : (
                  profileLogs.map((log) => (
                    <div key={log.id} className="ims-um-log-item">
                      <div className="flex items-center justify-between gap-2">
                        <span className="ims-um-badge is-off">{log.type}</span>
                        <span className="text-[11px] text-slate-500">{log.time}</span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-1.5">
                        {log.title}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

function safeReadJsonFallback(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}