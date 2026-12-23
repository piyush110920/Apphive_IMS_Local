import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Lock,
  RefreshCw,
  Save,
  Shield,
  Eye,
  EyeOff,
} from 'lucide-react';
import '../../../styles/company-settings.css';

const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const ADMIN_AUTH_KEY = 'apphive_ims_admin_auth_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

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

function appendSettingsLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'settings',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/administration/company-settings',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function CompanySettingsPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendCfg, setBackendCfg] = useState(null);
  const [companyForm, setCompanyForm] = useState(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    return {
      companyName: local.companyName || local.brandName || 'Apphive IMS Local',
      gstin: local.gstin || '',
      salesCapacity: local.salesCapacity ?? local.maxSalesAccounts ?? 1,
      phone: local.phone || local.phoneNumber || '',
      email: local.email || local.contactEmail || '',
      address: local.address || '',
      logoUrl: local.logoUrl || local.brandLogo || '',
    };
  });

  const [passForm, setPassForm] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [showPass, setShowPass] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const syncFromBackend = async (notify = false) => {
    const endpoints = [`${API_BASE}/api/config`, `${API_BASE}/api/theme`];
    let merged = null;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) continue;
        const data = await res.json();
        const obj = data?.config || data?.theme || data;
        if (obj && typeof obj === 'object') merged = { ...(merged || {}), ...obj };
      } catch {
        // Fallback to local config
      }
    }
    if (merged) {
      setBackendCfg(merged);
      setCompanyForm((prev) => ({
        ...prev,
        companyName: merged.companyName || merged.brandName || prev.companyName,
        gstin: merged.gstin ?? prev.gstin,
        salesCapacity:
          merged.salesCapacity ?? merged.maxSalesAccounts ?? prev.salesCapacity,
        logoUrl: merged.logoUrl || merged.brandLogo || prev.logoUrl,
      }));
      if (notify) showToast('Synced Apphive provisioned details from backend.');
    } else if (notify) {
      showToast('Using local provisioned configuration.');
    }
  };

  useEffect(() => {
    syncFromBackend(false);
  }, []);

  const mergedThemeSource = useMemo(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    return { ...local, ...(config || {}), ...(backendCfg || {}) };
  }, [config, backendCfg]);

  const themeStyle = useMemo(() => {
    const primary = sanitizeHex(
      mergedThemeSource.primaryColor || mergedThemeSource.theme?.primaryColor,
      '#0f172a'
    );
    const accent = sanitizeHex(
      mergedThemeSource.accentColor || mergedThemeSource.theme?.accentColor,
      '#f59e0b'
    );
    const accentDark = sanitizeHex(
      mergedThemeSource.accentDarkColor || mergedThemeSource.theme?.accentDarkColor,
      accent
    );
    return {
      '--ims-primary': primary,
      '--ims-accent': accent,
      '--ims-accent-dark': accentDark,
    };
  }, [mergedThemeSource]);

  const provisioned = useMemo(() => {
    const merged = { ...(config || {}), ...(backendCfg || {}) };
    return {
      companyName:
        merged.companyName || merged.brandName || companyForm.companyName,
      salesCapacity:
        merged.salesCapacity ??
        merged.maxSalesAccounts ??
        companyForm.salesCapacity,
      logoUrl: merged.logoUrl || merged.brandLogo || companyForm.logoUrl,
    };
  }, [config, backendCfg, companyForm]);

  const handleSaveCompanySettings = async (e) => {
    e.preventDefault();
    const existing = safeReadJson(CONFIG_STORAGE_KEY, {});
    const nextCfg = {
      ...existing,
      ...companyForm,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };

    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(nextCfg));
    } catch {
      // Ignore
    }

    try {
      await fetch(`${API_BASE}/api/config`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextCfg),
      });
    } catch {
      // Local fallback
    }

    appendSettingsLog(
      'CFG-SAVE',
      'Updated Company Settings',
      `${companyForm.companyName} · ${companyForm.phone || 'No phone'}`,
      actor
    );
    showToast('Saved company settings and contact details.');
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    const { newPassword, confirmPassword } = passForm;

    if (!STRONG_PASSWORD_REGEX.test(newPassword)) {
      showToast(
        'Password must include 1 uppercase, 1 lowercase, 1 number, and 1 special character (min 8 chars).'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New password and confirmation do not match.');
      return;
    }

    const nextAuth = {
      username: actor,
      passwordHash: btoa(newPassword),
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(nextAuth));
    } catch {
      // Ignore
    }

    try {
      await fetch(`${API_BASE}/api/auth/change-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });
    } catch {
      // Local fallback
    }

    appendSettingsLog(
      'AUTH-PWD',
      'Changed Admin Password',
      `Updated by ${actor}`,
      actor
    );
    setPassForm({ newPassword: '', confirmPassword: '' });
    showToast('Admin password updated.');
  };

  return (
    <section className="ims-cs-page" style={themeStyle}>
      <div className="ims-cs-header">
        <div>
          <h1 className="ims-cs-title">Company Settings</h1>
          <p className="ims-cs-subtitle">
            View Apphive-provisioned details, update address, mobile, email, logo, and change Admin password.
          </p>
        </div>

        <div className="ims-cs-actions">
          <button
            type="button"
            onClick={() => syncFromBackend(true)}
            className="ims-cs-btn-secondary"
          >
            <RefreshCw size={14} />
            <span>Sync Apphive</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCompanySettings}
            className="ims-cs-btn-accent"
          >
            <Save size={14} />
            <span>Save Settings</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-cs-toast">{toast}</div>}

      <div className="ims-cs-grid">
        {/* Apphive Provisioned Details: Logo, Sales Quota, Name */}
        <div className="ims-cs-card">
          <div className="ims-cs-card-head">
            <h2 className="ims-cs-card-title">
              <Shield size={15} />
              <span>Apphive Provisioned Details</span>
            </h2>
          </div>
          <div className="ims-cs-card-body">
            {provisioned.logoUrl && (
              <div className="ims-cs-logo-preview">
                <img src={provisioned.logoUrl} alt={provisioned.companyName} />
                <div className="text-xs text-slate-600">Provisioned Brand Logo</div>
              </div>
            )}

            <div className="ims-cs-readonly-grid">
              <div className="ims-cs-readonly-box">
                <div className="ims-cs-readonly-label">Name</div>
                <div className="ims-cs-readonly-val">
                  {provisioned.companyName}
                </div>
              </div>
              <div className="ims-cs-readonly-box">
                <div className="ims-cs-readonly-label">Sales Quota</div>
                <div className="ims-cs-readonly-val">
                  {provisioned.salesCapacity} account(s)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Admin Password Change (No current password required) */}
        <div className="ims-cs-card">
          <div className="ims-cs-card-head">
            <h2 className="ims-cs-card-title">
              <Lock size={15} />
              <span>Admin Password Security</span>
            </h2>
          </div>
          <form onSubmit={handleChangeAdminPassword} className="ims-cs-card-body">
            <div className="ims-cs-form-grid">
              <div className="ims-cs-field">
                <label>New Password *</label>
                <div className="flex gap-2">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={passForm.newPassword}
                    onChange={(e) =>
                      setPassForm((p) => ({ ...p, newPassword: e.target.value }))
                    }
                    placeholder="1 A-Z, 1 a-z, 1 0-9, 1 symbol"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="ims-cs-btn-secondary"
                  >
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="ims-cs-field">
                <label>Confirm Password *</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={passForm.confirmPassword}
                  onChange={(e) =>
                    setPassForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  placeholder="Repeat new password"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-500">
              Rule: at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character.
            </div>

            <div className="flex justify-end">
              <button type="submit" className="ims-cs-btn-primary">
                <Lock size={13} />
                <span>Update Admin Password</span>
              </button>
            </div>
          </form>
        </div>

        {/* Editable Business Profile */}
        <form
          onSubmit={handleSaveCompanySettings}
          className="ims-cs-card is-full"
        >
          <div className="ims-cs-card-head">
            <h2 className="ims-cs-card-title">
              <Building2 size={15} />
              <span>Business Contact &amp; Logo</span>
            </h2>
          </div>

          <div className="ims-cs-card-body">
            <div className="ims-cs-form-grid">
              <div className="ims-cs-field">
                <label>Company / Display Name</label>
                <input
                  type="text"
                  value={companyForm.companyName}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, companyName: e.target.value }))
                  }
                />
              </div>

              <div className="ims-cs-field">
                <label>GSTIN</label>
                <input
                  type="text"
                  value={companyForm.gstin}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, gstin: e.target.value }))
                  }
                  placeholder="e.g. 27AABCA1234F1Z5"
                />
              </div>

              <div className="ims-cs-field">
                <label>Mobile / Phone Number</label>
                <input
                  type="tel"
                  value={companyForm.phone}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  placeholder="+91 98230 00000"
                />
              </div>

              <div className="ims-cs-field">
                <label>Official Email</label>
                <input
                  type="email"
                  value={companyForm.email}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="accounts@company.in"
                />
              </div>

              <div className="ims-cs-field is-full">
                <label>Business Address</label>
                <textarea
                  rows={2}
                  value={companyForm.address}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, address: e.target.value }))
                  }
                  placeholder="Street, area, city, state, PIN"
                />
              </div>

              <div className="ims-cs-field is-full">
                <label>Logo URL</label>
                <input
                  type="text"
                  value={companyForm.logoUrl}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, logoUrl: e.target.value }))
                  }
                  placeholder="https://.../logo.png or data:image/..."
                />
              </div>
            </div>

            {companyForm.logoUrl && (
              <div className="ims-cs-logo-preview">
                <img src={companyForm.logoUrl} alt={companyForm.companyName} />
                <div className="text-xs text-slate-600">
                  Used on Pay Slips, Invoice Reports, Sales Reports, Purchase Reports, Expiry Reports, and Finance Reports.
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button type="submit" className="ims-cs-btn-accent">
                <Save size={14} />
                <span>Save All Settings</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}