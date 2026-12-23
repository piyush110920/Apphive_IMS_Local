import { useEffect, useMemo, useState } from 'react';
import {
  UserCircle2,
  KeyRound,
  Save,
  ShieldCheck,
  Eye,
  EyeOff,
  Clock,
  Building2,
} from 'lucide-react';
import '../../styles/my-profile.css';

const EMPLOYEES_STORAGE_KEY = 'apphive_ims_employees_v1';
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const USERS_STORAGE_KEY = 'apphive_ims_users_v1';
const ADMIN_USERS_STORAGE_KEY = 'apphive_ims_admin_users_v1';
const SALES_ACCOUNTS_STORAGE_KEY = 'apphive_ims_sales_accounts_v1';
const ADMIN_AUTH_KEY = 'apphive_ims_admin_auth_v1';
const USER_ACTIVITY_LOG_KEY = 'apphive_ims_user_activity_logs_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const ATTENDANCE_STORAGE_KEY = 'apphive_ims_attendance_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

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

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function normalizeStr(v) {
  return String(v || '').trim().toLowerCase();
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

function appendNotif(docNo, title, detail, actor, targetRole = 'admin', targetUsers = []) {
  try {
    const list = safeReadJson(NOTIF_STORAGE_KEY, []);
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'users',
        docNo,
        title,
        detail,
        createdBy: actor,
        targetRole,
        targetUsers,
        scope: targetUsers.length ? 'personal' : 'role',
        includeAdmin: true,
        time: 'Just now',
        read: false,
        to: '/sales/my-profile',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function MyProfilePage({ config, session, portal = 'sales' }) {
  const [employees, setEmployees] = useState(() =>
    safeReadJson(EMPLOYEES_STORAGE_KEY, [])
  );
  const [hrMeta, setHrMeta] = useState(() =>
    safeReadJson(HR_META_STORAGE_KEY, {})
  );
  const [salesAccounts, setSalesAccounts] = useState(() =>
    safeReadJson(SALES_ACCOUNTS_STORAGE_KEY, [])
  );
  const [activityLogs, setActivityLogs] = useState(() =>
    safeReadJson(USER_ACTIVITY_LOG_KEY, [])
  );

  const [toast, setToast] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmPassword: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const themeStyle = useMemo(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    const merged = { ...local, ...(config || {}) };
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
      '--ims-primary': primary,
      '--ims-accent': accent,
      '--ims-accent-dark': accentDark,
    };
  }, [config]);

  const activeRole = session?.role || portal || 'sales';
  const isAdmin = activeRole === 'admin';

  const matchedAccount = useMemo(() => {
    const ids = new Set(
      [session?.username, session?.salesLoginId, session?.empCode, session?.userId]
        .map(normalizeStr)
        .filter(Boolean)
    );
    return (Array.isArray(salesAccounts) ? salesAccounts : []).find(
      (a) =>
        ids.has(normalizeStr(a.loginId)) ||
        ids.has(normalizeStr(a.empCode)) ||
        ids.has(normalizeStr(a.employeeId))
    );
  }, [salesAccounts, session]);

  const matchedEmployee = useMemo(() => {
    const ids = new Set(
      [
        session?.username,
        session?.salesLoginId,
        session?.empCode,
        session?.userId,
        session?.fullName,
        matchedAccount?.employeeId,
        matchedAccount?.empCode,
        matchedAccount?.employeeName,
      ]
        .map(normalizeStr)
        .filter(Boolean)
    );
    return (Array.isArray(employees) ? employees : []).find(
      (e) =>
        ids.has(normalizeStr(e.id)) ||
        ids.has(normalizeStr(e.empCode)) ||
        ids.has(normalizeStr(e.username)) ||
        ids.has(normalizeStr(e.name))
    );
  }, [employees, session, matchedAccount]);

  const profile = useMemo(() => {
    const empId = matchedEmployee?.id || matchedAccount?.employeeId || session?.userId || 'usr-self';
    const meta = hrMeta?.[empId] || {};
    const companyName =
      config?.companyName ||
      config?.brandName ||
      safeReadJson(CONFIG_STORAGE_KEY, {}).companyName ||
      'Apphive IMS Local';

    return {
      id: empId,
      empCode: matchedEmployee?.empCode || session?.empCode || (isAdmin ? 'ADM-001' : 'EMP-SELF'),
      name:
        matchedEmployee?.name ||
        session?.fullName ||
        matchedAccount?.employeeName ||
        session?.username ||
        (isAdmin ? 'Admin' : 'Sales User'),
      loginId:
        matchedAccount?.loginId ||
        session?.username ||
        matchedEmployee?.username ||
        'admin',
      role: matchedEmployee?.role || (isAdmin ? 'Administrator' : 'Sales Executive'),
      department: matchedEmployee?.department || (isAdmin ? 'Administration' : 'Sales & Billing'),
      joiningDate: matchedEmployee?.joiningDate || '—',
      wageType: matchedEmployee?.wageType || 'monthly',
      salary: Number(matchedEmployee?.salary || 0) || 0,
      status: matchedEmployee?.status || 'active',
      phone: meta.phone || matchedEmployee?.phone || '',
      email: meta.email || matchedEmployee?.email || session?.email || '',
      address: meta.address || matchedEmployee?.address || '',
      companyName,
      impersonatedBy: session?.impersonatedBy || '',
      loginAt: session?.loginAt || '',
      passwordUpdatedAt: matchedAccount?.updatedAt || matchedAccount?.createdAt || '—',
    };
  }, [matchedEmployee, matchedAccount, hrMeta, session, isAdmin, config]);

  const [contactForm, setContactForm] = useState({
    phone: profile.phone,
    email: profile.email,
    address: profile.address,
  });

  useEffect(() => {
    setContactForm({
      phone: profile.phone,
      email: profile.email,
      address: profile.address,
    });
  }, [profile.phone, profile.email, profile.address]);

  const passwordChecks = useMemo(() => {
    const p = passwordForm.newPassword;
    return {
      length: p.length >= 8,
      upper: /[A-Z]/.test(p),
      lower: /[a-z]/.test(p),
      number: /\d/.test(p),
      special: /[^A-Za-z0-9]/.test(p),
    };
  }, [passwordForm.newPassword]);

  const summary = useMemo(() => {
    const ids = new Set(
      [profile.id, profile.empCode, profile.loginId, profile.name]
        .map(normalizeStr)
        .filter(Boolean)
    );

    const payrollRaw = safeReadJson(PAYROLL_STORAGE_KEY, { history: [] });
    const payList = Array.isArray(payrollRaw)
      ? payrollRaw
      : Array.isArray(payrollRaw?.history)
        ? payrollRaw.history
        : [];
    const myPay = payList.filter((p) =>
      [p.empId, p.employeeId, p.empCode, p.employeeName]
        .map(normalizeStr)
        .some((k) => k && ids.has(k))
    );
    const totalCredited = myPay.reduce(
      (sum, p) => sum + (Number(p.finalPayable ?? p.netPay ?? p.amount ?? 0) || 0),
      0
    );

    const attList = safeReadJson(ATTENDANCE_STORAGE_KEY, []);
    const presentDays = (Array.isArray(attList) ? attList : []).filter(
      (r) =>
        [r.empId, r.employeeId, r.empCode, r.employeeName]
          .map(normalizeStr)
          .some((k) => k && ids.has(k)) &&
        ['present', 'p', 'half-day', 'half_day', 'late'].includes(
          String(r.status || '').toLowerCase()
        )
    ).length;

    const invList = safeReadJson(SALES_INVOICES_KEY, []);
    const billedCount = (Array.isArray(invList) ? invList : []).filter((inv) =>
      ids.has(normalizeStr(inv.createdBy || inv.salesperson))
    ).length;

    const myLogs = (Array.isArray(activityLogs) ? activityLogs : []).filter(
      (l) =>
        [l.employeeId, l.employeeName, l.actor]
          .map(normalizeStr)
          .some((k) => k && ids.has(k))
    );

    return {
      totalCredited,
      presentDays,
      billedCount,
      logsCount: myLogs.length,
      recentLogs: myLogs.slice(0, 6),
    };
  }, [profile, activityLogs]);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    const nextMeta = {
      ...hrMeta,
      [profile.id]: {
        ...(hrMeta?.[profile.id] || {}),
        phone: contactForm.phone.trim(),
        email: contactForm.email.trim(),
        address: contactForm.address.trim(),
        updatedAt: new Date().toISOString(),
      },
    };
    setHrMeta(nextMeta);
    try {
      localStorage.setItem(HR_META_STORAGE_KEY, JSON.stringify(nextMeta));
    } catch {
      // Ignore
    }

    if (Array.isArray(employees) && employees.length) {
      const nextEmps = employees.map((emp) =>
        String(emp.id) === String(profile.id) ||
        normalizeStr(emp.empCode) === normalizeStr(profile.empCode)
          ? {
              ...emp,
              phone: contactForm.phone.trim(),
              email: contactForm.email.trim(),
              address: contactForm.address.trim(),
            }
          : emp
      );
      setEmployees(nextEmps);
      try {
        localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(nextEmps));
      } catch {
        // Ignore
      }
    }

    try {
      await fetch(`${API_BASE}/api/profile`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: profile.id,
          phone: contactForm.phone.trim(),
          email: contactForm.email.trim(),
          address: contactForm.address.trim(),
        }),
      });
    } catch {
      // Local fallback
    }

    appendNotif(
      profile.empCode,
      `Profile updated by ${profile.name}`,
      `Contact info saved (${contactForm.phone || 'no phone'})`,
      profile.loginId,
      'admin',
      [profile.loginId, profile.empCode]
    );
    showToast('Profile contact details saved.');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const cleanPass = passwordForm.newPassword.trim();
    const cleanConfirm = passwordForm.confirmPassword.trim();

    if (!STRONG_PASSWORD_REGEX.test(cleanPass)) {
      showToast(
        'Password needs 8+ chars, 1 uppercase, 1 lowercase, 1 number, and 1 special char.'
      );
      return;
    }
    if (cleanPass !== cleanConfirm) {
      showToast('New password and confirm password do not match.');
      return;
    }

    const updatedAt = new Date().toLocaleString('en-IN');

    if (isAdmin) {
      try {
        localStorage.setItem(
          ADMIN_AUTH_KEY,
          JSON.stringify({
            username: profile.loginId,
            passwordHash: btoa(cleanPass),
            updatedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore
      }
    } else if (matchedAccount) {
      const nextAccounts = salesAccounts.map((acc) =>
        acc.id === matchedAccount.id
          ? { ...acc, password: cleanPass, updatedAt, updatedBy: profile.loginId }
          : acc
      );
      setSalesAccounts(nextAccounts);
      try {
        localStorage.setItem(
          SALES_ACCOUNTS_STORAGE_KEY,
          JSON.stringify(nextAccounts)
        );
      } catch {
        // Ignore
      }
    }

    for (const key of [USERS_STORAGE_KEY, ADMIN_USERS_STORAGE_KEY]) {
      const list = safeReadJson(key, []);
      if (!Array.isArray(list)) continue;
      const next = list.map((u) =>
        normalizeStr(u.username) === normalizeStr(profile.loginId) ||
        normalizeStr(u.empCode) === normalizeStr(profile.empCode)
          ? { ...u, password: cleanPass, updatedAt }
          : u
      );
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }

    try {
      await fetch(
        isAdmin
          ? `${API_BASE}/api/auth/change-password`
          : `${API_BASE}/api/users/${encodeURIComponent(profile.id)}/password`,
        {
          method: isAdmin ? 'POST' : 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: cleanPass, newPassword: cleanPass }),
        }
      );
    } catch {
      // Local fallback
    }

    const logEntry = {
      id: `log-${Date.now()}`,
      employeeId: profile.id,
      employeeName: profile.name,
      action: 'PASSWORD_CHANGED',
      detail: `Password changed by ${profile.loginId}`,
      actor: profile.loginId,
      createdAt: updatedAt,
    };
    const nextLogs = [logEntry, ...activityLogs];
    setActivityLogs(nextLogs);
    try {
      localStorage.setItem(USER_ACTIVITY_LOG_KEY, JSON.stringify(nextLogs));
    } catch {
      // Ignore
    }

    appendNotif(
      profile.empCode,
      `Password changed for ${profile.name}`,
      `Self-service update by ${profile.loginId}`,
      profile.loginId,
      'admin',
      [profile.loginId, profile.empCode]
    );

    setPasswordForm({ newPassword: '', confirmPassword: '' });
    showToast('Password updated successfully.');
  };

  const initials = (profile.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <section className="ims-mp-page" style={themeStyle}>
      <div className="ims-mp-header">
        <div>
          <h1 className="ims-mp-title">My Profile</h1>
          <p className="ims-mp-subtitle">
            View your account profile, update contact details, change password, and review personal activity.
          </p>
        </div>
      </div>

      {toast && <div className="ims-mp-toast">{toast}</div>}

      <div className="ims-mp-hero">
        <div className="ims-mp-hero-left">
          <div className="ims-mp-avatar">{initials || 'U'}</div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 m-0">
              {profile.name}
            </h2>
            <div className="ims-mp-mono text-xs text-slate-600 mt-0.5">
              {profile.empCode} · Login ID: {profile.loginId}
            </div>
            <div className="ims-mp-badges">
              <span className="ims-mp-badge is-role">
                <ShieldCheck size={12} />
                <span>{activeRole}</span>
              </span>
              <span className="ims-mp-badge is-active">{profile.status}</span>
              {profile.impersonatedBy && (
                <span className="ims-mp-badge is-impersonated">
                  Session via {profile.impersonatedBy}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-right text-xs text-slate-600">
          <div className="font-bold text-slate-900 flex items-center justify-end gap-1.5">
            <Building2 size={14} />
            <span>{profile.companyName}</span>
          </div>
          <div className="mt-1">
            {profile.role} · {profile.department}
          </div>
        </div>
      </div>

      <div className="ims-mp-stats">
        <div className="ims-mp-stat">
          <p className="ims-mp-stat-label">Salary Credited</p>
          <p className="ims-mp-stat-value">{formatINR(summary.totalCredited)}</p>
        </div>
        <div className="ims-mp-stat">
          <p className="ims-mp-stat-label">Attendance Days</p>
          <p className="ims-mp-stat-value">{summary.presentDays}</p>
        </div>
        <div className="ims-mp-stat">
          <p className="ims-mp-stat-label">Invoices Billed</p>
          <p className="ims-mp-stat-value">{summary.billedCount}</p>
        </div>
        <div className="ims-mp-stat">
          <p className="ims-mp-stat-label">Activity Logs</p>
          <p className="ims-mp-stat-value">{summary.logsCount}</p>
        </div>
      </div>

      <div className="ims-mp-grid">
        {/* Account & HR Details */}
        <div className="ims-mp-card">
          <div className="ims-mp-card-head">
            <h2 className="ims-mp-card-title">
              <UserCircle2 size={15} />
              <span>Profile &amp; Employment Details</span>
            </h2>
          </div>
          <div className="ims-mp-card-body">
            <div className="ims-mp-details-grid">
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Employee Code</div>
                <div className="ims-mp-detail-val ims-mp-mono">{profile.empCode}</div>
              </div>
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Login ID</div>
                <div className="ims-mp-detail-val ims-mp-mono">{profile.loginId}</div>
              </div>
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Role &amp; Department</div>
                <div className="ims-mp-detail-val">
                  {profile.role} · {profile.department}
                </div>
              </div>
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Joining Date</div>
                <div className="ims-mp-detail-val ims-mp-mono">{profile.joiningDate}</div>
              </div>
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Base Salary ({profile.wageType})</div>
                <div className="ims-mp-detail-val">{formatINR(profile.salary)}</div>
              </div>
              <div className="ims-mp-detail-box">
                <div className="ims-mp-detail-label">Last Password Update</div>
                <div className="ims-mp-detail-val ims-mp-mono">
                  {profile.passwordUpdatedAt}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="ims-mp-card">
          <div className="ims-mp-card-head">
            <h2 className="ims-mp-card-title">
              <KeyRound size={15} />
              <span>Change Password</span>
            </h2>
          </div>
          <div className="ims-mp-card-body">
            <div className="ims-mp-form-grid">
              <div className="ims-mp-field">
                <label>New Password *</label>
                <div className="flex gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwordForm.newPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                    }
                    placeholder="Enter new password"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="ims-mp-btn-secondary"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="ims-mp-field">
                <label>Confirm Password *</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  placeholder="Re-enter password"
                />
              </div>
            </div>

            <div className="ims-mp-rules">
              <span className={`ims-mp-rule ${passwordChecks.length ? 'is-ok' : ''}`}>
                • Minimum 8 characters
              </span>
              <span className={`ims-mp-rule ${passwordChecks.upper ? 'is-ok' : ''}`}>
                • 1 uppercase letter (A-Z)
              </span>
              <span className={`ims-mp-rule ${passwordChecks.lower ? 'is-ok' : ''}`}>
                • 1 lowercase letter (a-z)
              </span>
              <span className={`ims-mp-rule ${passwordChecks.number && passwordChecks.special ? 'is-ok' : ''}`}>
                • 1 number &amp; 1 special symbol
              </span>
            </div>

            <div className="flex justify-end">
              <button type="submit" className="ims-mp-btn-primary">
                <KeyRound size={14} />
                <span>Update Password</span>
              </button>
            </div>
          </div>
        </form>

        {/* Editable Contact Info */}
        <form onSubmit={handleSaveContact} className="ims-mp-card is-full">
          <div className="ims-mp-card-head">
            <h2 className="ims-mp-card-title">
              <Save size={15} />
              <span>Contact Information</span>
            </h2>
          </div>
          <div className="ims-mp-card-body">
            <div className="ims-mp-form-grid">
              <div className="ims-mp-field">
                <label>Mobile Number</label>
                <input
                  type="tel"
                  value={contactForm.phone}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  placeholder="+91 98230 00000"
                />
              </div>

              <div className="ims-mp-field">
                <label>Email Address</label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="name@company.in"
                />
              </div>

              <div className="ims-mp-field is-full">
                <label>Address</label>
                <textarea
                  rows={2}
                  value={contactForm.address}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, address: e.target.value }))
                  }
                  placeholder="Street, locality, city, PIN"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" className="ims-mp-btn-accent">
                <Save size={14} />
                <span>Save Contact Details</span>
              </button>
            </div>
          </div>
        </form>

        {/* Recent Activity */}
        <div className="ims-mp-card is-full">
          <div className="ims-mp-card-head">
            <h2 className="ims-mp-card-title">
              <Clock size={15} />
              <span>Recent Personal Logs</span>
            </h2>
          </div>
          <div className="ims-mp-card-body">
            {summary.recentLogs.length === 0 ? (
              <div className="ims-mp-detail-box text-center text-slate-500">
                No recent profile or session logs recorded yet.
              </div>
            ) : (
              <div className="ims-mp-log-list">
                {summary.recentLogs.map((log) => (
                  <div key={log.id} className="ims-mp-log-item">
                    <div>
                      <span className="ims-mp-badge is-role">{log.action}</span>
                      <span className="text-xs font-bold text-slate-900 ml-2">
                        {log.detail}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">{log.createdAt}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ims-mp-footer">Powered by apphivesolution.com</div>
        </div>
      </div>
    </section>
  );
}