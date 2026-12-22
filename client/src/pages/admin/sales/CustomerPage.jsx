import { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Pencil,
  Trash2,
  X,
  Users,
} from 'lucide-react';
import '../../../styles/customers.css';

const CUSTOMERS_STORAGE_KEY = 'apphive_ims_customers_v1';
const SALES_INVOICE_KEYS = [
  'apphive_ims_sales_invoices_v1',
  'apphive_ims_billing_entries_v1',
];
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_CUSTOMERS = [
  {
    id: 'cus-1',
    name: 'Shree Ganesh Medical Store',
    phone: '+91 98231 44110',
    email: 'accounts@ganeshmedical.in',
    address: 'Dharampeth Main Road, Nagpur, Maharashtra',
    gstin: '27AAACG4412R1Z9',
    source: 'manual',
  },
  {
    id: 'cus-2',
    name: 'LifeCare Clinic & Pharmacy',
    phone: '+91 97654 22890',
    email: 'billing@lifecareclinic.in',
    address: 'Sadar Bazaar, Nagpur, Maharashtra',
    gstin: '27AABCL8821K1Z4',
    source: 'manual',
  },
];

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
};

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function resolveThemeVars(config, backendTheme) {
  let localCfg = {};
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) localCfg = JSON.parse(raw) || {};
  } catch {
    // Ignore
  }
  const merged = { ...localCfg, ...(config || {}), ...(backendTheme || {}) };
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

function extractCustomersFromSales() {
  const found = [];
  for (const key of SALES_INVOICE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [];
      for (const doc of list) {
        const cus = doc?.customer || {};
        const name = String(cus?.name || doc?.customerName || '').trim();
        if (!name) continue;
        found.push({
          id: `cus-auto-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name,
          phone: String(cus?.phone || doc?.customerPhone || '').trim(),
          email: String(cus?.email || doc?.customerEmail || '').trim(),
          address: String(cus?.address || doc?.customerAddress || '').trim(),
          gstin: String(cus?.gstin || doc?.customerGstin || '').trim().toUpperCase(),
          source: 'auto',
        });
      }
    } catch {
      // Ignore
    }
  }
  return found;
}

function loadCustomersMerged() {
  let saved = [];
  try {
    const raw = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) saved = parsed;
    } else {
      saved = DEFAULT_CUSTOMERS;
    }
  } catch {
    saved = DEFAULT_CUSTOMERS;
  }

  const merged = [...saved];
  for (const autoCus of extractCustomersFromSales()) {
    const exists = merged.some(
      (c) =>
        c.name.toLowerCase() === autoCus.name.toLowerCase() ||
        (c.gstin && autoCus.gstin && c.gstin.toUpperCase() === autoCus.gstin.toUpperCase())
    );
    if (!exists) merged.unshift(autoCus);
  }
  return merged;
}

function appendCustomerLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'sales',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/sales/customer',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function CustomerPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [customers, setCustomers] = useState(() => {
    const initial = loadCustomersMerged();
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(initial));
    } catch {
      // Ignore
    }
    return initial;
  });

  const [filter, setFilter] = useState('all'); // all | gst | non_gst
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    let active = true;
    const endpoints = [`${API_BASE}/api/config`, `${API_BASE}/api/theme`];
    (async () => {
      for (const url of endpoints) {
        try {
          const res = await fetch(url, { credentials: 'include' });
          if (!res.ok) continue;
          const data = await res.json();
          const themeObj = data?.theme || data?.config || data;
          if (active && themeObj && typeof themeObj === 'object') {
            setBackendTheme(themeObj);
            break;
          }
        } catch {
          // Fallback to local theme
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === CUSTOMERS_STORAGE_KEY || SALES_INVOICE_KEYS.includes(e.key)) {
        setCustomers(loadCustomersMerged());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const persistCustomers = (next) => {
    setCustomers(next);
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (cus) => {
    setEditingId(cus.id);
    setForm({
      name: cus.name || '',
      phone: cus.phone || '',
      email: cus.email || '',
      address: cus.address || '',
      gstin: cus.gstin || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const payload = {
      name,
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      gstin: form.gstin.trim().toUpperCase(),
    };

    if (editingId) {
      persistCustomers(
        customers.map((c) => (c.id === editingId ? { ...c, ...payload } : c))
      );
      showToast(`Updated customer "${name}".`);
    } else {
      const created = {
        id: `cus-${Date.now()}`,
        ...payload,
        source: 'manual',
      };
      persistCustomers([created, ...customers]);
      appendCustomerLog(
        'CUS-NEW',
        `Customer "${name}" added`,
        `${payload.phone || 'No phone'} · GSTIN ${payload.gstin || 'N/A'}`,
        actor
      );
      showToast(`Added customer "${name}".`);
    }
    setModalOpen(false);
  };

  const handleDelete = (id) => {
    persistCustomers(customers.filter((c) => c.id !== id));
    showToast('Customer removed.');
  };

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const hasGstin = Boolean(String(c.gstin || '').trim());
      if (filter === 'gst' && !hasGstin) return false;
      if (filter === 'non_gst' && hasGstin) return false;
      if (!q) return true;
      return (
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        String(c.address || '').toLowerCase().includes(q) ||
        String(c.gstin || '').toLowerCase().includes(q)
      );
    });
  }, [customers, filter, search]);

  const stats = useMemo(() => {
    const gstCount = customers.filter((c) => Boolean(String(c.gstin || '').trim())).length;
    return {
      total: customers.length,
      gstCount,
      nonGstCount: customers.length - gstCount,
    };
  }, [customers]);

  return (
    <section className="ims-cus-page" style={themeStyle}>
      <div className="ims-cus-header">
        <div>
          <h1 className="ims-cus-title">Customers</h1>
          <p className="ims-cus-subtitle">
            Manage all sales customers with contact, email, address, and GSTIN details.
          </p>
        </div>

        <div className="ims-cus-actions">
          <button type="button" onClick={openCreate} className="ims-cus-btn-primary">
            <UserPlus size={15} />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-cus-toast">{toast}</div>}

      <div className="ims-cus-stats">
        <div className="ims-cus-stat">
          <p className="ims-cus-stat-label">Total Customers</p>
          <p className="ims-cus-stat-value">{stats.total}</p>
        </div>
        <div className="ims-cus-stat">
          <p className="ims-cus-stat-label">GSTIN Registered</p>
          <p className="ims-cus-stat-value">{stats.gstCount}</p>
        </div>
        <div className="ims-cus-stat">
          <p className="ims-cus-stat-label">Non-GST / Retail</p>
          <p className="ims-cus-stat-value">{stats.nonGstCount}</p>
        </div>
      </div>

      <div className="ims-cus-card">
        <div className="ims-cus-toolbar">
          <div className="ims-cus-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'gst', label: 'GSTIN Registered' },
              { key: 'non_gst', label: 'Non-GST' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`ims-cus-pill ${filter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-cus-search-wrap">
            <Search size={14} className="ims-cus-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, GSTIN..."
              className="ims-cus-search"
            />
          </div>
        </div>

        <div className="ims-cus-table-wrap">
          <table className="ims-cus-table">
            <thead>
              <tr>
                <th>Customer Name</th>
                <th>Contact Number</th>
                <th>Email</th>
                <th>Address</th>
                <th>GSTIN Number</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    No customers found. Click Add Customer to create one.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((cus) => (
                  <tr key={cus.id}>
                    <td className="font-bold text-slate-900">
                      <Users
                        size={13}
                        style={{
                          display: 'inline',
                          marginRight: 6,
                          verticalAlign: '-2px',
                        }}
                      />
                      {cus.name}
                      {cus.source === 'auto' && (
                        <span className="ims-cus-badge">Auto-added</span>
                      )}
                    </td>
                    <td className="ims-cus-mono">{cus.phone || '—'}</td>
                    <td className="text-slate-700">{cus.email || '—'}</td>
                    <td className="text-slate-600" style={{ maxWidth: 260 }}>
                      {cus.address || '—'}
                    </td>
                    <td className="ims-cus-mono">{cus.gstin || '—'}</td>
                    <td>
                      <div className="ims-cus-row-actions">
                        <button
                          type="button"
                          onClick={() => openEdit(cus)}
                          className="ims-cus-icon-btn"
                          title="Edit Customer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(cus.id)}
                          className="ims-cus-icon-btn is-danger"
                          title="Delete Customer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="ims-cus-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="ims-cus-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cus-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                {editingId ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-cus-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="ims-cus-form-grid">
                <div className="ims-cus-field">
                  <label>Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. LifeCare Pharmacy"
                  />
                </div>

                <div className="ims-cus-field">
                  <label>Contact Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 98230 00000"
                  />
                </div>

                <div className="ims-cus-field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="customer@example.in"
                  />
                </div>

                <div className="ims-cus-field">
                  <label>GSTIN Number</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="e.g. 27AABCU9603R1ZM"
                  />
                </div>

                <div className="ims-cus-field is-full">
                  <label>Address</label>
                  <textarea
                    rows={3}
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Street, locality, city, state, PIN"
                  />
                </div>
              </div>

              <div className="ims-cus-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-cus-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-cus-btn-primary">
                  {editingId ? 'Update Customer' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}