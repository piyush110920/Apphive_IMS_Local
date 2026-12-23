import { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Pencil,
  Trash2,
  Download,
  RefreshCw,
  ShieldCheck,
  X,
  Briefcase,
} from 'lucide-react';
import '../../../styles/hrms-employees.css';

const EMPLOYEES_STORAGE_KEY = 'apphive_ims_employees_v1';
const USERS_STORAGE_KEY = 'apphive_ims_users_v1';
const ADMIN_USERS_STORAGE_KEY = 'apphive_ims_admin_users_v1';
const SALES_ACCOUNTS_STORAGE_KEY = 'apphive_ims_sales_accounts_v1';
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEPARTMENTS = [
  'Sales',
  'Billing & POS',
  'Inventory',
  'Telecaller',
  'Accounts & Finance',
  'Operations',
];

const DEFAULT_EMPLOYEES = [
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
    salary: 22000,
    status: 'active',
    address: 'Sadar, Nagpur, Maharashtra',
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
    salary: 18500,
    status: 'active',
    address: 'Dharampeth, Nagpur, Maharashtra',
  },
];

const EMPTY_FORM = {
  empCode: '',
  name: '',
  username: '',
  role: '',
  department: 'Sales',
  phone: '',
  email: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  wageType: 'monthly',
  salary: '',
  status: 'active',
  address: '',
};

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function readLocalConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    return raw ? JSON.parse(raw) || {} : {};
  } catch {
    return {};
  }
}

function resolveThemeVars(config, backendCfg) {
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
    '--ims-primary': primary,
    '--ims-accent': accent,
    '--ims-accent-dark': accentDark,
  };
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

function safeReadObject(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function slugUsername(name, fallbackCode) {
  const base = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return base || String(fallbackCode || 'staff').toLowerCase();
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

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

function appendEmpLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'hrms',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/hrms/employees',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function EmployeesPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendCfg, setBackendCfg] = useState(null);
  const [employees, setEmployees] = useState(() => {
    const initial = safeReadArray(EMPLOYEES_STORAGE_KEY, DEFAULT_EMPLOYEES);
    try {
      if (!localStorage.getItem(EMPLOYEES_STORAGE_KEY)) {
        localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(initial));
      }
    } catch {
      // Ignore
    }
    return initial;
  });

  const [salesAccounts, setSalesAccounts] = useState(() =>
    safeReadArray(SALES_ACCOUNTS_STORAGE_KEY, [])
  );
  const [hrMeta, setHrMeta] = useState(() => safeReadObject(HR_META_STORAGE_KEY));

  const [statusFilter, setStatusFilter] = useState('all'); // all | active | on_leave | inactive
  const [deptFilter, setDeptFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const syncBackendConfigAndQuota = async (notify = false) => {
    const endpoints = [
      `${API_BASE}/api/config`,
      `${API_BASE}/api/theme`,
      `${API_BASE}/api/sales/quota`,
    ];
    let mergedCfg = null;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) continue;
        const data = await res.json();
        const cfgObj = data?.config || data?.theme || data?.quota || data;
        if (cfgObj && typeof cfgObj === 'object') {
          mergedCfg = { ...(mergedCfg || {}), ...cfgObj };
        }
      } catch {
        // Fallback to local config
      }
    }
    if (mergedCfg) {
      setBackendCfg(mergedCfg);
      try {
        const prev = readLocalConfig();
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ ...prev, ...mergedCfg }));
      } catch {
        // Ignore
      }
      if (notify) showToast('Synced employee & sales account quota from backend.');
    } else if (notify) {
      showToast('Using local quota configuration.');
    }
  };

  useEffect(() => {
    syncBackendConfigAndQuota(false);
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === EMPLOYEES_STORAGE_KEY) {
        setEmployees(safeReadArray(EMPLOYEES_STORAGE_KEY, DEFAULT_EMPLOYEES));
      }
      if (e.key === SALES_ACCOUNTS_STORAGE_KEY) {
        setSalesAccounts(safeReadArray(SALES_ACCOUNTS_STORAGE_KEY, []));
      }
      if (e.key === HR_META_STORAGE_KEY) {
        setHrMeta(safeReadObject(HR_META_STORAGE_KEY));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendCfg),
    [config, backendCfg]
  );

  const salesAccountLimit = useMemo(
    () => extractSalesLimit(config, backendCfg),
    [config, backendCfg]
  );

  const syncEmployeeToUserCreationStore = (emp) => {
    const userEntry = {
      id: `usr-${emp.id}`,
      employeeId: emp.id,
      empCode: emp.empCode,
      fullName: emp.name,
      name: emp.name,
      username: emp.username || slugUsername(emp.name, emp.empCode),
      email: emp.email || '',
      phone: emp.phone || '',
      role: emp.department === 'Sales' ? 'sales' : 'staff',
      designation: emp.role || 'Staff',
      department: emp.department || 'Operations',
      status: emp.status || 'active',
      source: 'hrms_employees',
      updatedAt: new Date().toISOString(),
    };

    for (const key of [USERS_STORAGE_KEY, ADMIN_USERS_STORAGE_KEY]) {
      const existing = safeReadArray(key, []);
      const idx = existing.findIndex(
        (u) =>
          String(u.employeeId || '') === String(emp.id) ||
          String(u.empCode || '').toLowerCase() === String(emp.empCode || '').toLowerCase() ||
          (emp.email &&
            String(u.email || '').toLowerCase() === String(emp.email).toLowerCase())
      );
      const next =
        idx >= 0
          ? existing.map((u, i) => (i === idx ? { ...u, ...userEntry } : u))
          : [userEntry, ...existing];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
  };

  const removeEmployeeFromUserCreationStore = (emp) => {
    for (const key of [USERS_STORAGE_KEY, ADMIN_USERS_STORAGE_KEY]) {
      const existing = safeReadArray(key, []);
      const next = existing.filter(
        (u) =>
          String(u.employeeId || '') !== String(emp.id) &&
          String(u.empCode || '').toLowerCase() !== String(emp.empCode || '').toLowerCase()
      );
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
  };

  const persistEmployees = (next) => {
    setEmployees(next);
    try {
      localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistSalesAccounts = (next) => {
    setSalesAccounts(next);
    try {
      localStorage.setItem(SALES_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      empCode: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingId(emp.id);
    setForm({
      empCode: emp.empCode || '',
      name: emp.name || '',
      username: emp.username || slugUsername(emp.name, emp.empCode),
      role: emp.role || '',
      department: emp.department || 'Sales',
      phone: emp.phone || '',
      email: emp.email || '',
      joiningDate: emp.joiningDate || '',
      wageType: emp.wageType || 'monthly',
      salary: emp.salary ?? '',
      status: emp.status || 'active',
      address: emp.address || '',
    });
    setModalOpen(true);
  };

  const handleSaveEmployee = (e) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;

    const empCode =
      form.empCode.trim().toUpperCase() ||
      `EMP-${Math.floor(1000 + Math.random() * 9000)}`;

    const payload = {
      empCode,
      name: cleanName,
      username: form.username.trim().toLowerCase() || slugUsername(cleanName, empCode),
      role: form.role.trim() || 'Staff',
      department: form.department,
      phone: form.phone.trim(),
      email: form.email.trim(),
      joiningDate: form.joiningDate,
      wageType: form.wageType,
      salary: Math.max(0, Number(form.salary) || 0),
      status: form.status,
      address: form.address.trim(),
    };

    let record;
    if (editingId) {
      record = { id: editingId, ...payload };
      persistEmployees(
        employees.map((emp) => (emp.id === editingId ? { ...emp, ...payload } : emp))
      );
      showToast(`Updated employee "${cleanName}" & synced to User Creation.`);
    } else {
      record = { id: `emp-${Date.now()}`, ...payload };
      persistEmployees([record, ...employees]);
      appendEmpLog(
        empCode,
        `Added employee ${cleanName}`,
        `${payload.role} · ${payload.department} (synced to User Creation)`,
        actor
      );
      showToast(`Added "${cleanName}" (${empCode}) and synced to User Creation.`);
    }

    syncEmployeeToUserCreationStore(record);
    const nextMeta = {
      ...hrMeta,
      [record.id.toLowerCase()]: payload,
    };
    setHrMeta(nextMeta);
    try {
      localStorage.setItem(HR_META_STORAGE_KEY, JSON.stringify(nextMeta));
    } catch {
      // Ignore
    }

    setModalOpen(false);
  };

  const handleDeleteEmployee = (emp) => {
    persistEmployees(employees.filter((e) => e.id !== emp.id));
    removeEmployeeFromUserCreationStore(emp);
    persistSalesAccounts(
      salesAccounts.filter((acc) => String(acc.employeeId) !== String(emp.id))
    );
    showToast(`Removed ${emp.name} from Employees & User Creation.`);
  };

  const getSalesAccountForEmployee = (empId) =>
    salesAccounts.find((acc) => String(acc.employeeId) === String(empId)) || null;

  const handleToggleSalesSystemAccount = async (emp) => {
    const existing = getSalesAccountForEmployee(emp.id);

    if (existing) {
      const next = salesAccounts.filter(
        (acc) => String(acc.employeeId) !== String(emp.id)
      );
      persistSalesAccounts(next);
      appendEmpLog(
        emp.empCode,
        `Revoked Sales System account for ${emp.name}`,
        `Active sales accounts: ${next.length}${
          salesAccountLimit != null ? `/${salesAccountLimit}` : ''
        }`,
        actor
      );
      showToast(`Revoked Sales System account for ${emp.name}.`);
      return;
    }

    if (salesAccountLimit !== null && salesAccounts.length >= salesAccountLimit) {
      showToast(
        `Sales System account quota reached (${salesAccounts.length}/${salesAccountLimit} set by backend).`
      );
      return;
    }

    const accountRecord = {
      id: `sa-${Date.now()}`,
      employeeId: emp.id,
      empCode: emp.empCode,
      name: emp.name,
      username: emp.username || slugUsername(emp.name, emp.empCode),
      email: emp.email || '',
      role: 'sales',
      active: true,
      createdAt: new Date().toISOString(),
      createdBy: actor,
    };

    try {
      await fetch(`${API_BASE}/api/sales/accounts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(accountRecord),
      });
    } catch {
      // Local persistence still applies for offline/local IMS mode
    }

    const next = [accountRecord, ...salesAccounts];
    persistSalesAccounts(next);
    appendEmpLog(
      emp.empCode,
      `Created Sales System account for ${emp.name}`,
      `Login: ${accountRecord.username} (${next.length}${
        salesAccountLimit != null ? `/${salesAccountLimit}` : ''
      })`,
      actor
    );
    showToast(
      `Created Sales System account for ${emp.name} (${accountRecord.username}).`
    );
  };

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter !== 'all' && emp.status !== statusFilter) return false;
      if (deptFilter !== 'all' && emp.department !== deptFilter) return false;
      if (!q) return true;
      return (
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.empCode || '').toLowerCase().includes(q) ||
        String(emp.username || '').toLowerCase().includes(q) ||
        String(emp.role || '').toLowerCase().includes(q) ||
        String(emp.phone || '').toLowerCase().includes(q) ||
        String(emp.email || '').toLowerCase().includes(q)
      );
    });
  }, [employees, statusFilter, deptFilter, search]);

  const stats = useMemo(() => {
    const activeCount = employees.filter((e) => e.status === 'active').length;
    const monthlyPayroll = employees
      .filter((e) => e.status === 'active' && e.wageType === 'monthly')
      .reduce((s, e) => s + (Number(e.salary) || 0), 0);
    return {
      total: employees.length,
      activeCount,
      salesAccountsUsed: salesAccounts.length,
      salesAccountLimit,
      monthlyPayroll,
    };
  }, [employees, salesAccounts.length, salesAccountLimit]);

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Name',
      'Username',
      'Role',
      'Department',
      'Phone',
      'Email',
      'Sales System Account',
      'Joining Date',
      'Wage Type',
      'Salary',
      'Status',
    ];
    const lines = [
      headers.join(','),
      ...filteredEmployees.map((emp) => {
        const sa = getSalesAccountForEmployee(emp.id);
        return [
          emp.empCode,
          emp.name,
          emp.username || slugUsername(emp.name, emp.empCode),
          emp.role,
          emp.department,
          emp.phone,
          emp.email,
          sa ? `ACTIVE (${sa.username})` : 'NONE',
          emp.joiningDate,
          emp.wageType,
          emp.salary,
          emp.status,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `employees-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredEmployees.length} employee(s).`);
  };

  return (
    <section className="ims-emp-page" style={themeStyle}>
      <div className="ims-emp-header">
        <div>
          <h1 className="ims-emp-title">Employees</h1>
          <p className="ims-emp-subtitle">
            Create multiple employees (auto-synced to User Creation) and provision Sales System accounts within backend quota
            {salesAccountLimit !== null
              ? ` (${stats.salesAccountsUsed}/${salesAccountLimit} used).`
              : '.'}
          </p>
        </div>

        <div className="ims-emp-actions">
          <button
            type="button"
            onClick={() => syncBackendConfigAndQuota(true)}
            className="ims-emp-btn-secondary"
          >
            <RefreshCw size={14} />
            <span>Sync Quota</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-emp-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="ims-emp-btn-accent"
          >
            <UserPlus size={15} />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-emp-toast">{toast}</div>}

      <div className="ims-emp-stats">
        <div className="ims-emp-stat">
          <p className="ims-emp-stat-label">Total Employees</p>
          <p className="ims-emp-stat-value">{stats.total}</p>
          <p className="ims-emp-stat-meta">Synced to User Creation</p>
        </div>
        <div className="ims-emp-stat">
          <p className="ims-emp-stat-label">Active Staff</p>
          <p className="ims-emp-stat-value">{stats.activeCount}</p>
          <p className="ims-emp-stat-meta">Currently working</p>
        </div>
        <div className="ims-emp-stat">
          <p className="ims-emp-stat-label">Sales System Accounts</p>
          <p className="ims-emp-stat-value">
            {stats.salesAccountLimit !== null
              ? `${stats.salesAccountsUsed} / ${stats.salesAccountLimit}`
              : stats.salesAccountsUsed}
          </p>
          <p className="ims-emp-stat-meta">
            {salesAccountLimit !== null
              ? `${Math.max(0, salesAccountLimit - stats.salesAccountsUsed)} slot(s) remaining`
              : 'Backend limit: Unlimited'}
          </p>
        </div>
        <div className="ims-emp-stat">
          <p className="ims-emp-stat-label">Monthly Payroll</p>
          <p className="ims-emp-stat-value">{formatINR(stats.monthlyPayroll)}</p>
          <p className="ims-emp-stat-meta">Active monthly wages</p>
        </div>
      </div>

      <div className="ims-emp-card">
        <div className="ims-emp-toolbar">
          <div className="ims-emp-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'on_leave', label: 'On Leave' },
              { key: 'inactive', label: 'Inactive' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`ims-emp-pill ${
                  statusFilter === tab.key ? 'is-active' : ''
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-emp-filters">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="ims-emp-select"
              aria-label="Filter by department"
            >
              <option value="all">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <div className="ims-emp-search-wrap">
              <Search size={14} className="ims-emp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, user..."
                className="ims-emp-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-emp-table-wrap">
          <table className="ims-emp-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Employee</th>
                <th>Department &amp; Role</th>
                <th>Sales System</th>
                <th>Contact</th>
                <th>Wage</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    No employees found. Click Add Employee to create one.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => {
                  const salesAcc = getSalesAccountForEmployee(emp.id);
                  const quotaReached =
                    !salesAcc &&
                    salesAccountLimit !== null &&
                    salesAccounts.length >= salesAccountLimit;

                  return (
                    <tr key={emp.id}>
                      <td className="ims-emp-mono">{emp.empCode}</td>
                      <td>
                        <div className="font-bold text-slate-900">
                          <Briefcase
                            size={13}
                            style={{
                              display: 'inline',
                              marginRight: 6,
                              verticalAlign: '-2px',
                            }}
                          />
                          {emp.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          @{emp.username || slugUsername(emp.name, emp.empCode)}
                        </div>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-800">
                          {emp.role || 'Staff'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {emp.department}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={quotaReached}
                          onClick={() => handleToggleSalesSystemAccount(emp)}
                          className={
                            salesAcc ? 'ims-emp-btn-primary' : 'ims-emp-btn-secondary'
                          }
                          style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                          title={
                            quotaReached
                              ? `Quota full (${salesAccountLimit})`
                              : salesAcc
                                ? 'Click to revoke Sales System account'
                                : 'Create Sales System account for this employee'
                          }
                        >
                          <ShieldCheck size={13} />
                          <span>
                            {salesAcc
                              ? 'Sales Active'
                              : quotaReached
                                ? 'Quota Full'
                                : 'Grant Sales'}
                          </span>
                        </button>
                      </td>
                      <td>
                        <div className="ims-emp-mono">{emp.phone || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {emp.email || '—'}
                        </div>
                      </td>
                      <td className="ims-emp-mono font-bold">
                        {formatINR(emp.salary)}
                        <div className="text-[10.5px] font-normal text-slate-500 capitalize">
                          {emp.wageType}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`ims-emp-badge ${
                            emp.status === 'active'
                              ? 'is-active'
                              : emp.status === 'on_leave'
                                ? 'is-leave'
                                : 'is-inactive'
                          }`}
                        >
                          {emp.status === 'on_leave'
                            ? 'On Leave'
                            : emp.status === 'inactive'
                              ? 'Inactive'
                              : 'Active'}
                        </span>
                      </td>
                      <td>
                        <div className="ims-emp-row-actions">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="ims-emp-icon-btn"
                            title="Edit Employee"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEmployee(emp)}
                            className="ims-emp-icon-btn is-danger"
                            title="Delete Employee"
                          >
                            <Trash2 size={13} />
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

      {/* Add / Edit Employee Modal */}
      {modalOpen && (
        <div
          className="ims-emp-modal-backdrop"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="ims-emp-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-emp-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                {editingId ? 'Edit Employee' : 'Add Employee'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-emp-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee}>
              <div className="ims-emp-grid">
                <div className="ims-emp-field">
                  <label>Employee Code</label>
                  <input
                    type="text"
                    value={form.empCode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, empCode: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="e.g. Amit Sharma"
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Login Username (User Creation)</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, username: e.target.value }))
                    }
                    placeholder="auto from name if blank"
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Department</label>
                  <select
                    value={form.department}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, department: e.target.value }))
                    }
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ims-emp-field">
                  <label>Role / Designation *</label>
                  <input
                    type="text"
                    required
                    value={form.role}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, role: e.target.value }))
                    }
                    placeholder="e.g. Sales Executive"
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Contact Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="+91 98230 00000"
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, email: e.target.value }))
                    }
                    placeholder="name@company.in"
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Joining Date</label>
                  <input
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, joiningDate: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-emp-field">
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value }))
                    }
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div className="ims-emp-field">
                  <label>Wage Type</label>
                  <select
                    value={form.wageType}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, wageType: e.target.value }))
                    }
                  >
                    <option value="monthly">Monthly</option>
                    <option value="daily">Daily</option>
                  </select>
                </div>

                <div className="ims-emp-field">
                  <label>Salary / Wage (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.salary}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, salary: e.target.value }))
                    }
                    placeholder="e.g. 20000"
                  />
                </div>

                <div className="ims-emp-field is-full">
                  <label>Address</label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, address: e.target.value }))
                    }
                    placeholder="Street, city, state, PIN"
                  />
                </div>
              </div>

              <div className="ims-emp-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-emp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-emp-btn-accent">
                  {editingId ? 'Update Employee' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}