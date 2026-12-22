import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Search,
  Pencil,
  Trash2,
  X,
  Building2,
} from 'lucide-react';
import '../../../styles/suppliers.css';

const SUPPLIERS_STORAGE_KEY = 'apphive_ims_suppliers_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const SALES_INVOICE_KEYS = [
  'apphive_ims_sales_invoices_v1',
  'apphive_ims_billing_entries_v1',
];

const INDIAN_GST_STATES = [
  'Maharashtra (27)',
  'Gujarat (24)',
  'Madhya Pradesh (23)',
  'Karnataka (29)',
  'Delhi (07)',
  'Tamil Nadu (33)',
  'Telangana (36)',
  'Rajasthan (08)',
  'Uttar Pradesh (09)',
  'West Bengal (19)',
];

const DEFAULT_SUPPLIERS = [
  {
    id: 'sup-1',
    name: 'MedLine Distributors',
    gstin: '27AABCM4821K1Z5',
    phone: '+91 98230 11223',
    email: 'orders@medlinedist.in',
    address: 'Plot 14, MIDC Hingna Road, Nagpur',
    gstState: 'Maharashtra (27)',
    licenseNumber: 'MH-NGP-20B-11492',
    other: 'Cold-chain delivery supported',
    source: 'manual',
    linkedInvoice: '',
  },
  {
    id: 'sup-2',
    name: 'Apex Surgicals & Pharma',
    gstin: '27AADCA9921H1Z2',
    phone: '+91 98224 55678',
    email: 'billing@apexsurgicals.in',
    address: 'Sitabuldi Main Road, Nagpur',
    gstState: 'Maharashtra (27)',
    licenseNumber: 'MH-NGP-21B-88210',
    other: '30-day credit terms',
    source: 'manual',
    linkedInvoice: '',
  },
];

function extractSuppliersFromSalesInvoices() {
  const discovered = [];

  for (const key of SALES_INVOICE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const invoices = Array.isArray(parsed) ? parsed : [];

      for (const inv of invoices) {
        const sup = inv?.supplier || inv?.vendor || {};
        const name = String(
          sup?.name || inv?.supplierName || inv?.vendorName || ''
        ).trim();
        if (!name) continue;

        discovered.push({
          id: `sup-auto-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          name,
          gstin: String(sup?.gstin || inv?.supplierGstin || '').trim().toUpperCase(),
          phone: String(sup?.phone || inv?.supplierPhone || '').trim(),
          email: String(sup?.email || inv?.supplierEmail || '').trim(),
          address: String(sup?.address || inv?.supplierAddress || '').trim(),
          gstState: String(sup?.gstState || inv?.gstState || 'Maharashtra (27)').trim(),
          licenseNumber: String(sup?.licenseNumber || inv?.licenseNumber || '').trim(),
          other: String(sup?.other || inv?.supplierNotes || '').trim(),
          source: 'auto',
          linkedInvoice: String(inv?.invoiceNo || inv?.invNo || '').trim(),
        });
      }
    } catch {
      // Ignore malformed storage entries
    }
  }

  return discovered;
}

function loadSuppliersMerged() {
  let saved = [];
  try {
    const raw = localStorage.getItem(SUPPLIERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) saved = parsed;
    } else {
      saved = DEFAULT_SUPPLIERS;
    }
  } catch {
    saved = DEFAULT_SUPPLIERS;
  }

  const fromSales = extractSuppliersFromSalesInvoices();
  const merged = [...saved];
  let addedCount = 0;

  for (const autoSup of fromSales) {
    const exists = merged.some(
      (s) =>
        s.name.toLowerCase() === autoSup.name.toLowerCase() ||
        (s.gstin && autoSup.gstin && s.gstin.toUpperCase() === autoSup.gstin.toUpperCase())
    );
    if (!exists) {
      merged.unshift(autoSup);
      addedCount += 1;
    }
  }

  return { suppliers: merged, addedCount };
}

function appendSupplierLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'purchase',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/purchase/suppliers',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore quota errors
  }
}

const EMPTY_FORM = {
  name: '',
  gstin: '',
  phone: '',
  email: '',
  address: '',
  gstState: 'Maharashtra (27)',
  licenseNumber: '',
  other: '',
};

export default function SuppliersPage({ config, session }) {
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';

  const [suppliers, setSuppliers] = useState(() => {
    const initial = loadSuppliersMerged();
    try {
      localStorage.setItem(SUPPLIERS_STORAGE_KEY, JSON.stringify(initial.suppliers));
    } catch {
      // Ignore
    }
    return initial.suppliers;
  });

  const [sourceFilter, setSourceFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const persistSuppliers = (next) => {
    setSuppliers(next);
    try {
      localStorage.setItem(SUPPLIERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === SUPPLIERS_STORAGE_KEY || SALES_INVOICE_KEYS.includes(e.key)) {
        const merged = loadSuppliersMerged();
        setSuppliers(merged.suppliers);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleSyncSalesInvoices = () => {
    const merged = loadSuppliersMerged();
    persistSuppliers(merged.suppliers);
    showToast(
      merged.addedCount > 0
        ? `Synced ${merged.addedCount} supplier(s) from sales invoices.`
        : 'All sales invoice suppliers are already listed.'
    );
  };

  const statesList = useMemo(() => {
    const set = new Set([
      ...INDIAN_GST_STATES,
      ...suppliers.map((s) => s.gstState).filter(Boolean),
    ]);
    return Array.from(set);
  }, [suppliers]);

  const stats = useMemo(() => {
    const autoCount = suppliers.filter((s) => s.source === 'auto').length;
    const gstRegistered = suppliers.filter((s) => Boolean(String(s.gstin || '').trim())).length;
    const licensed = suppliers.filter((s) => Boolean(String(s.licenseNumber || '').trim())).length;
    return {
      total: suppliers.length,
      autoCount,
      gstRegistered,
      licensed,
    };
  }, [suppliers]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (sourceFilter === 'auto' && s.source !== 'auto') return false;
      if (sourceFilter === 'manual' && s.source === 'auto') return false;
      if (stateFilter !== 'all' && s.gstState !== stateFilter) return false;
      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.gstin || '').toLowerCase().includes(q) ||
        String(s.phone || '').toLowerCase().includes(q) ||
        String(s.email || '').toLowerCase().includes(q) ||
        String(s.address || '').toLowerCase().includes(q) ||
        String(s.gstState || '').toLowerCase().includes(q) ||
        String(s.licenseNumber || '').toLowerCase().includes(q) ||
        String(s.other || '').toLowerCase().includes(q)
      );
    });
  }, [suppliers, sourceFilter, stateFilter, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (sup) => {
    setEditingId(sup.id);
    setForm({
      name: sup.name || '',
      gstin: sup.gstin || '',
      phone: sup.phone || '',
      email: sup.email || '',
      address: sup.address || '',
      gstState: sup.gstState || 'Maharashtra (27)',
      licenseNumber: sup.licenseNumber || '',
      other: sup.other || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    const payload = {
      name,
      gstin: form.gstin.trim().toUpperCase(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      gstState: form.gstState.trim() || 'Maharashtra (27)',
      licenseNumber: form.licenseNumber.trim().toUpperCase(),
      other: form.other.trim(),
    };

    if (editingId) {
      const next = suppliers.map((s) =>
        s.id === editingId ? { ...s, ...payload } : s
      );
      persistSuppliers(next);
      showToast(`Updated supplier "${name}".`);
    } else {
      const newSup = {
        id: `sup-${Date.now()}`,
        ...payload,
        source: 'manual',
        linkedInvoice: '',
      };
      const next = [newSup, ...suppliers];
      persistSuppliers(next);
      appendSupplierLog(
        'SUP-NEW',
        `Supplier "${name}" added`,
        `${payload.gstState} · GSTIN ${payload.gstin || 'N/A'}`,
        actor
      );
      showToast(`Added supplier "${name}".`);
    }
    setModalOpen(false);
  };

  const handleDelete = (id) => {
    const next = suppliers.filter((s) => s.id !== id);
    persistSuppliers(next);
    showToast('Supplier removed.');
  };

  return (
    <section className="ims-sup-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-sup-header">
        <div>
          <h1 className="ims-sup-title">Suppliers</h1>
          <p className="ims-sup-subtitle">
            Route: <span className="font-mono">/admin/purchase/suppliers</span> · Includes suppliers added during sales invoices.
          </p>
        </div>

        <div className="ims-sup-actions">
          <button
            type="button"
            onClick={handleSyncSalesInvoices}
            className="ims-sup-btn-secondary"
          >
            <RefreshCw size={15} />
            <span>Sync From Sales INV</span>
          </button>
          <button type="button" onClick={openCreate} className="ims-sup-btn-primary">
            <Plus size={15} />
            <span>Add Supplier</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-sup-toast">{toast}</div>}

      <div className="ims-sup-stats">
        <div className="ims-sup-stat">
          <p className="ims-sup-stat-label">Total Suppliers</p>
          <p className="ims-sup-stat-value">{stats.total}</p>
        </div>
        <div className="ims-sup-stat">
          <p className="ims-sup-stat-label">Auto-Added (Sales INV)</p>
          <p className="ims-sup-stat-value">{stats.autoCount}</p>
        </div>
        <div className="ims-sup-stat">
          <p className="ims-sup-stat-label">GSTIN Registered</p>
          <p className="ims-sup-stat-value">{stats.gstRegistered}</p>
        </div>
        <div className="ims-sup-stat">
          <p className="ims-sup-stat-label">Licensed</p>
          <p className="ims-sup-stat-value">{stats.licensed}</p>
        </div>
      </div>

      <div className="ims-sup-card">
        <div className="ims-sup-toolbar">
          <div className="ims-sup-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'manual', label: 'Manual' },
              { key: 'auto', label: 'Auto-Added (Sales INV)' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSourceFilter(tab.key)}
                className={`ims-sup-pill ${sourceFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-sup-filters">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="ims-sup-select"
              aria-label="Filter by GST State"
            >
              <option value="all">All GST States</option>
              {statesList.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <div className="ims-sup-search-wrap">
              <Search size={14} className="ims-sup-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, GSTIN, phone, licence..."
                className="ims-sup-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-sup-table-wrap">
          <table className="ims-sup-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>GSTIN No.</th>
                <th>Phone &amp; Email</th>
                <th>Address</th>
                <th>GST State</th>
                <th>Licence No.</th>
                <th>Other</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="ims-sup-empty">
                    No suppliers match your current filter.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((sup) => (
                  <tr key={sup.id}>
                    <td>
                      <div className="ims-sup-name">
                        <Building2
                          size={13}
                          style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }}
                        />
                        {sup.name}
                        {sup.source === 'auto' && (
                          <span className="ims-sup-badge is-auto">Auto-added</span>
                        )}
                      </div>
                      {sup.linkedInvoice && (
                        <div className="ims-sup-meta">INV: {sup.linkedInvoice}</div>
                      )}
                    </td>
                    <td className="ims-sup-mono">{sup.gstin || '—'}</td>
                    <td>
                      <div className="font-semibold">{sup.phone || '—'}</div>
                      <div className="ims-sup-meta">{sup.email || '—'}</div>
                    </td>
                    <td className="ims-sup-meta" style={{ color: '#334155', maxWidth: 220 }}>
                      {sup.address || '—'}
                    </td>
                    <td>{sup.gstState || '—'}</td>
                    <td className="ims-sup-mono">{sup.licenseNumber || '—'}</td>
                    <td className="ims-sup-meta" style={{ maxWidth: 180 }}>
                      {sup.other || '—'}
                    </td>
                    <td>
                      <div className="ims-sup-actions-cell">
                        <button
                          type="button"
                          onClick={() => openEdit(sup)}
                          className="ims-sup-icon-btn"
                          title="Edit Supplier"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sup.id)}
                          className="ims-sup-icon-btn is-danger"
                          title="Delete Supplier"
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
        <div className="ims-sup-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="ims-sup-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-sup-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                {editingId ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-sup-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="ims-sup-form-grid">
                <div className="ims-sup-field">
                  <label>Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Supplier / firm name"
                  />
                </div>
                <div className="ims-sup-field">
                  <label>GSTIN No.</label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="e.g. 27AABCM4821K1Z5"
                  />
                </div>
                <div className="ims-sup-field">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 98230 00000"
                  />
                </div>
                <div className="ims-sup-field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="accounts@supplier.in"
                  />
                </div>
                <div className="ims-sup-field">
                  <label>GST State</label>
                  <input
                    type="text"
                    list="ims-gst-states"
                    value={form.gstState}
                    onChange={(e) => setForm((p) => ({ ...p, gstState: e.target.value }))}
                    placeholder="e.g. Maharashtra (27)"
                  />
                  <datalist id="ims-gst-states">
                    {statesList.map((st) => (
                      <option key={st} value={st} />
                    ))}
                  </datalist>
                </div>
                <div className="ims-sup-field">
                  <label>Licence Number</label>
                  <input
                    type="text"
                    value={form.licenseNumber}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, licenseNumber: e.target.value }))
                    }
                    placeholder="Drug / trade licence no."
                  />
                </div>
                <div className="ims-sup-field is-full">
                  <label>Address</label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Street, area, city, PIN"
                  />
                </div>
                <div className="ims-sup-field is-full">
                  <label>Other</label>
                  <textarea
                    rows={2}
                    value={form.other}
                    onChange={(e) => setForm((p) => ({ ...p, other: e.target.value }))}
                    placeholder="Credit days, bank notes, contact person, etc."
                  />
                </div>
              </div>

              <div className="ims-sup-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-sup-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-sup-btn-primary">
                  {editingId ? 'Update Supplier' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}