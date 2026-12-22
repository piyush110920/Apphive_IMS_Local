import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Plus,
  Search,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import '../../../styles/expiry-management.css';

const BATCH_STORAGE_KEY = 'apphive_ims_sales_batches_v1';
const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

// Keys that Sales / Billing pages may write when adding products with expiry dates
const SALES_SOURCE_KEYS = [
  'apphive_ims_sales_invoices_v1',
  'apphive_ims_billing_entries_v1',
];

const DEFAULT_BATCHES = [
  {
    id: 'b-1',
    invoiceNo: 'INV-2026-1084',
    sku: 'SKU-PCM-500',
    productName: 'Paracetamol 500mg Strip',
    category: 'Tablets',
    batchNo: 'PCM-88A',
    expiryDate: '2026-11-30',
    qty: 12,
    rate: 34,
    addedBy: 'Rohan Kulkarni (Sales Desktop)',
    source: 'Sales Billing',
  },
  {
    id: 'b-2',
    invoiceNo: 'INV-2026-1081',
    sku: 'SKU-COF-100',
    productName: 'Relief Cough Syrup 100ml',
    category: 'Syrups',
    batchNo: 'COF-19B',
    expiryDate: '2027-01-14',
    qty: 9,
    rate: 98,
    addedBy: 'Sneha Deshmukh (Sales Desktop)',
    source: 'Sales Billing',
  },
  {
    id: 'b-3',
    invoiceNo: 'INV-2026-1076',
    sku: 'SKU-AZI-250',
    productName: 'Azithromycin 250mg Pack',
    category: 'Tablets',
    batchNo: 'AZI-04C',
    expiryDate: '2027-03-18',
    qty: 24,
    rate: 125,
    addedBy: 'Rohan Kulkarni (Sales Desktop)',
    source: 'Sales Billing',
  },
  {
    id: 'b-4',
    invoiceNo: 'INV-2026-1062',
    sku: 'SKU-INS-10',
    productName: 'Insulin Vial 10ml',
    category: 'Injections',
    batchNo: 'INS-77D',
    expiryDate: '2027-11-30',
    qty: 16,
    rate: 415,
    addedBy: 'Aniket Joshi (Sales Desktop)',
    source: 'Sales Billing',
  },
];

function daysUntil(dateStr) {
  if (!dateStr) return 9999;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 9999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
}

function getExpiryMeta(dateStr) {
  const days = daysUntil(dateStr);
  if (days < 0) {
    return { key: 'expired', label: `Expired (${Math.abs(days)}d ago)`, cls: 'is-expired', days };
  }
  if (days <= 30) {
    return { key: 'near_expiry', label: `Near Expiry (${days}d)`, cls: 'is-near', days };
  }
  if (days <= 90) {
    return { key: 'watch', label: `Watch (${days}d)`, cls: 'is-watch', days };
  }
  return { key: 'safe', label: `Safe (${days}d)`, cls: 'is-safe', days };
}

function formatINR(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function extractSalesExpiryRows() {
  const rows = [];
  for (const key of SALES_SOURCE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [];

      for (const doc of list) {
        const items = Array.isArray(doc?.items) ? doc.items : [doc];
        for (const item of items) {
          const expiryDate = item?.expiryDate || item?.expiry || doc?.expiryDate;
          if (!expiryDate) continue;
          const name = item?.productName || item?.name || doc?.productName || 'Sales Item';
          const batchNo = item?.batchNo || item?.batch || 'AUTO-BATCH';
          const invoiceNo = doc?.invoiceNo || doc?.invNo || item?.invoiceNo || 'INV-SALES';
          rows.push({
            id: `sales-${key}-${invoiceNo}-${item?.sku || name}-${batchNo}-${expiryDate}`,
            invoiceNo,
            sku: item?.sku || 'SKU-SALES',
            productName: name,
            category: item?.category || 'Sales Billing',
            batchNo,
            expiryDate: String(expiryDate).slice(0, 10),
            qty: Number(item?.qty ?? item?.quantity ?? 1) || 1,
            rate: Number(item?.rate ?? item?.sellingPrice ?? item?.price ?? 0) || 0,
            addedBy: doc?.createdBy || item?.createdBy || 'Sales Desktop',
            source: 'Sales Billing',
          });
        }
      }
    } catch {
      // Ignore malformed local storage entries
    }
  }
  return rows;
}

function loadBatches() {
  let saved = [];
  try {
    const raw = localStorage.getItem(BATCH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) saved = parsed;
    } else {
      saved = DEFAULT_BATCHES;
    }
  } catch {
    saved = DEFAULT_BATCHES;
  }

  const salesRows = extractSalesExpiryRows();
  const merged = [...salesRows, ...saved];
  const seen = new Set();
  return merged.filter((row) => {
    const dedupeKey = `${row.invoiceNo}|${row.sku}|${row.batchNo}|${row.expiryDate}`;
    if (seen.has(dedupeKey)) return false;
    seen.add(dedupeKey);
    return true;
  });
}

function loadCatalogProducts() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const catMap = new Map((parsed.categories || []).map((c) => [c.id, c.name]));
    return (parsed.products || []).map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: catMap.get(p.categoryId) || 'General',
    }));
  } catch {
    return [];
  }
}

function appendExpiryLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'inventory',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/inventory/expiry-management',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore quota errors
  }
}

export default function ExpiryManagementPage({ config, session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';

  const [batches, setBatches] = useState(() => loadBatches());
  const catalogProducts = useMemo(() => loadCatalogProducts(), []);

  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get('filter') || 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [addedByFilter, setAddedByFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    invoiceNo: 'INV-2026-',
    productId: '',
    sku: '',
    productName: '',
    category: 'Tablets',
    batchNo: '',
    expiryDate: '',
    qty: 10,
    rate: 0,
    addedBy: actor,
  });

  useEffect(() => {
    const urlFilter = searchParams.get('filter');
    if (urlFilter) setStatusFilter(urlFilter);
  }, [searchParams]);

  const persistBatches = (next) => {
    setBatches(next);
    try {
      const manualOnly = next.filter((b) => !String(b.id).startsWith('sales-'));
      localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(manualOnly));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (
        e.key === BATCH_STORAGE_KEY ||
        SALES_SOURCE_KEYS.includes(e.key)
      ) {
        setBatches(loadBatches());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const categories = useMemo(() => {
    const set = new Set(batches.map((b) => b.category).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [batches]);

  const creators = useMemo(() => {
    const set = new Set(batches.map((b) => b.addedBy).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [batches]);

  const stats = useMemo(() => {
    let expiredCount = 0;
    let expiredValue = 0;
    let nearCount = 0;
    let nearValue = 0;
    let totalValue = 0;

    for (const b of batches) {
      const val = Number(b.qty || 0) * Number(b.rate || 0);
      totalValue += val;
      const meta = getExpiryMeta(b.expiryDate);
      if (meta.key === 'expired') {
        expiredCount += 1;
        expiredValue += val;
      } else if (meta.key === 'near_expiry') {
        nearCount += 1;
        nearValue += val;
      }
    }

    return {
      total: batches.length,
      totalValue,
      expiredCount,
      expiredValue,
      nearCount,
      nearValue,
    };
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches
      .filter((b) => {
        const meta = getExpiryMeta(b.expiryDate);
        if (statusFilter !== 'all' && meta.key !== statusFilter) return false;
        if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
        if (addedByFilter !== 'all' && b.addedBy !== addedByFilter) return false;
        if (!q) return true;
        return (
          String(b.productName || '').toLowerCase().includes(q) ||
          String(b.sku || '').toLowerCase().includes(q) ||
          String(b.batchNo || '').toLowerCase().includes(q) ||
          String(b.invoiceNo || '').toLowerCase().includes(q) ||
          String(b.addedBy || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));
  }, [batches, statusFilter, categoryFilter, addedByFilter, search]);

  const setFilterSynced = (next) => {
    setStatusFilter(next);
    if (next === 'all') {
      searchParams.delete('filter');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ filter: next }, { replace: true });
    }
  };

  const handleSelectCatalogProduct = (id) => {
    const found = catalogProducts.find((p) => p.id === id);
    if (!found) {
      setForm((prev) => ({ ...prev, productId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      productId: found.id,
      sku: found.sku || prev.sku,
      productName: found.name,
      category: found.category || prev.category,
    }));
  };

  const handleAddBatch = (e) => {
    e.preventDefault();
    const productName = form.productName.trim();
    const expiryDate = form.expiryDate;
    if (!productName || !expiryDate) return;

    const invoiceNo =
      (form.invoiceNo || '').trim() || `INV-${Date.now().toString().slice(-5)}`;
    const newRow = {
      id: `b-${Date.now()}`,
      invoiceNo,
      sku: (form.sku || 'SKU-SALES').trim().toUpperCase(),
      productName,
      category: (form.category || 'General').trim(),
      batchNo: (form.batchNo || `B-${Date.now().toString().slice(-4)}`).trim().toUpperCase(),
      expiryDate,
      qty: Math.max(1, Number(form.qty) || 1),
      rate: Math.max(0, Number(form.rate) || 0),
      addedBy: (form.addedBy || actor).trim(),
      source: 'Sales Billing',
    };

    const next = [newRow, ...batches];
    persistBatches(next);
    appendExpiryLog(
      invoiceNo,
      `Expiry recorded for "${productName}" (${expiryDate})`,
      `Batch ${newRow.batchNo} · Qty ${newRow.qty}`,
      newRow.addedBy
    );
    showToast(`Added expiry batch for "${productName}".`);
    setModalOpen(false);
  };

  const handleDeleteBatch = (id) => {
    const next = batches.filter((b) => b.id !== id);
    persistBatches(next);
    showToast('Batch record removed.');
  };

  return (
    <section className="ims-ex-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-ex-header">
        <div>
          <h1 className="ims-ex-title">Expiry Management</h1>
          <p className="ims-ex-subtitle">
            Products added during Sales Billing with expiry dates, sorted by earliest expiry.
          </p>
        </div>

        <div className="ims-ex-actions">
          <button
            type="button"
            onClick={() => {
              setBatches(loadBatches());
              showToast('Synced with Sales Billing entries.');
            }}
            className="ims-ex-btn-secondary"
          >
            <RefreshCw size={15} />
            <span>Sync Sales</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({
                invoiceNo: `INV-2026-${Math.floor(1100 + Math.random() * 8900)}`,
                productId: catalogProducts[0]?.id || '',
                sku: catalogProducts[0]?.sku || '',
                productName: catalogProducts[0]?.name || '',
                category: catalogProducts[0]?.category || 'Tablets',
                batchNo: `B-${Math.floor(100 + Math.random() * 900)}`,
                expiryDate: '',
                qty: 10,
                rate: 0,
                addedBy: actor,
              });
              setModalOpen(true);
            }}
            className="ims-ex-btn-primary"
          >
            <Plus size={15} />
            <span>Add Sales Expiry</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-ex-toast">{toast}</div>}

      <div className="ims-ex-stats">
        <div className="ims-ex-stat">
          <p className="ims-ex-stat-label">Tracked Batches</p>
          <p className="ims-ex-stat-value">{stats.total}</p>
          <p className="ims-ex-stat-meta">Value: {formatINR(stats.totalValue)}</p>
        </div>
        <div className="ims-ex-stat is-expired">
          <p className="ims-ex-stat-label">Expired</p>
          <p className="ims-ex-stat-value">{stats.expiredCount}</p>
          <p className="ims-ex-stat-meta">Loss: {formatINR(stats.expiredValue)}</p>
        </div>
        <div className="ims-ex-stat is-near">
          <p className="ims-ex-stat-label">Near Expiry (≤ 30d)</p>
          <p className="ims-ex-stat-value">{stats.nearCount}</p>
          <p className="ims-ex-stat-meta">At risk: {formatINR(stats.nearValue)}</p>
        </div>
        <div className="ims-ex-stat">
          <p className="ims-ex-stat-label">Filtered Rows</p>
          <p className="ims-ex-stat-value">{filteredBatches.length}</p>
          <p className="ims-ex-stat-meta">Active filter view</p>
        </div>
      </div>

      <div className="ims-ex-card">
        <div className="ims-ex-toolbar">
          <div className="ims-ex-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'expired', label: 'Expired' },
              { key: 'near_expiry', label: 'Near Expiry (≤ 30d)' },
              { key: 'watch', label: 'Watch (31–90d)' },
              { key: 'safe', label: 'Safe (> 90d)' },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setFilterSynced(pill.key)}
                className={`ims-ex-pill ${statusFilter === pill.key ? 'is-active' : ''}`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="ims-ex-filters">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="ims-ex-select"
              aria-label="Filter by category"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Categories' : c}
                </option>
              ))}
            </select>

            <select
              value={addedByFilter}
              onChange={(e) => setAddedByFilter(e.target.value)}
              className="ims-ex-select"
              aria-label="Filter by sales user"
            >
              {creators.map((u) => (
                <option key={u} value={u}>
                  {u === 'all' ? 'All Sales Users' : u}
                </option>
              ))}
            </select>

            <div className="ims-ex-search-wrap">
              <Search size={14} className="ims-ex-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search INV, batch, SKU..."
                className="ims-ex-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-ex-table-wrap">
          <table className="ims-ex-table">
            <thead>
              <tr>
                <th>Invoice / Batch</th>
                <th>Product / SKU</th>
                <th>Category</th>
                <th>Expiry Date</th>
                <th>Status</th>
                <th>Qty / Rate</th>
                <th>Added By</th>
                <th>Remove</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    No expiry records match the applied filters.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((row) => {
                  const meta = getExpiryMeta(row.expiryDate);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="ims-ex-mono">{row.invoiceNo}</div>
                        <div className="text-[11px] text-slate-500">Batch: {row.batchNo}</div>
                      </td>
                      <td>
                        <div className="font-bold text-slate-900">{row.productName}</div>
                        <div className="ims-ex-mono text-slate-500">{row.sku}</div>
                      </td>
                      <td>{row.category || 'General'}</td>
                      <td className="ims-ex-mono">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock size={13} />
                          {row.expiryDate}
                        </span>
                      </td>
                      <td>
                        <span className={`ims-ex-badge ${meta.cls}`}>{meta.label}</span>
                      </td>
                      <td>
                        <div className="font-bold">{row.qty} qty</div>
                        <div className="text-[11px] text-slate-500">
                          {formatINR(row.rate)} · Val {formatINR(row.qty * row.rate)}
                        </div>
                      </td>
                      <td>
                        <div className="text-xs font-semibold text-slate-800">{row.addedBy}</div>
                        <div className="text-[10.5px] text-slate-500">{row.source}</div>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => handleDeleteBatch(row.id)}
                          className="ims-ex-icon-btn"
                          title="Remove batch record"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="ims-ex-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="ims-ex-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-ex-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Add Sales Billing Expiry Entry
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-ex-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleAddBatch}>
              <div className="ims-ex-form-grid">
                <div className="ims-ex-field">
                  <label>Invoice No *</label>
                  <input
                    type="text"
                    required
                    value={form.invoiceNo}
                    onChange={(e) => setForm((p) => ({ ...p, invoiceNo: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>From Catalog (optional)</label>
                  <select
                    value={form.productId}
                    onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                  >
                    <option value="">Custom Product</option>
                    {catalogProducts.map((cp) => (
                      <option key={cp.id} value={cp.id}>
                        {cp.name} ({cp.sku})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ims-ex-field">
                  <label>Product Name *</label>
                  <input
                    type="text"
                    required
                    value={form.productName}
                    onChange={(e) => setForm((p) => ({ ...p, productName: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>SKU</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>Batch No *</label>
                  <input
                    type="text"
                    required
                    value={form.batchNo}
                    onChange={(e) => setForm((p) => ({ ...p, batchNo: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={form.expiryDate}
                    onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={form.qty}
                    onChange={(e) => setForm((p) => ({ ...p, qty: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field">
                  <label>Billing Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.rate}
                    onChange={(e) => setForm((p) => ({ ...p, rate: e.target.value }))}
                  />
                </div>
                <div className="ims-ex-field is-full">
                  <label>Added By (Sales User)</label>
                  <input
                    type="text"
                    value={form.addedBy}
                    onChange={(e) => setForm((p) => ({ ...p, addedBy: e.target.value }))}
                  />
                </div>
              </div>

              <div className="ims-ex-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-ex-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-ex-btn-primary">
                  Save Expiry Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}