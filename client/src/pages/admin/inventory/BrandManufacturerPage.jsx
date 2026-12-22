import { useEffect, useMemo, useState } from 'react';
import {
  Tag,
  Factory,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Search,
  X,
} from 'lucide-react';
import '../../../styles/brand-manufacturer.css';

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const DEFAULT_BRANDS = [
  { id: 'br-1', name: 'Cipla', origin: 'India', source: 'manual', notes: 'Core pharma brand' },
  { id: 'br-2', name: 'Sun Pharma', origin: 'India', source: 'manual', notes: 'Chronic & acute care' },
  { id: 'br-3', name: 'Mankind', origin: 'India', source: 'manual', notes: 'OTC & formulations' },
  { id: 'br-4', name: 'Novo Nordisk', origin: 'Denmark', source: 'manual', notes: 'Cold-chain biologics' },
  { id: 'br-5', name: 'Dr Trust', origin: 'India', source: 'manual', notes: 'Medical devices' },
];

const DEFAULT_MANUFACTURERS = [
  {
    id: 'mf-1',
    name: 'Cipla Ltd.',
    gstin: '',
    city: 'Mumbai',
    contact: '',
    source: 'manual',
    notes: 'Primary formulation partner',
  },
  {
    id: 'mf-2',
    name: 'Sun Pharmaceutical Industries Ltd.',
    gstin: '',
    city: 'Mumbai',
    contact: '',
    source: 'manual',
    notes: 'Registered manufacturer',
  },
  {
    id: 'mf-3',
    name: 'Mankind Pharma Ltd.',
    gstin: '',
    city: 'New Delhi',
    contact: '',
    source: 'manual',
    notes: 'OTC & syrup plant',
  },
];

function toBrandObjects(rawBrands) {
  if (!Array.isArray(rawBrands) || !rawBrands.length) return DEFAULT_BRANDS;
  return rawBrands.map((item, idx) =>
    typeof item === 'string'
      ? { id: `br-sync-${idx}`, name: item, origin: 'India', source: 'auto', notes: '' }
      : {
          id: item.id || `br-${idx}`,
          name: item.name || 'Unnamed Brand',
          origin: item.origin || 'India',
          source: item.source || 'manual',
          notes: item.notes || '',
        }
  );
}

function toManufacturerObjects(rawManufacturers) {
  if (!Array.isArray(rawManufacturers) || !rawManufacturers.length) {
    return DEFAULT_MANUFACTURERS;
  }
  return rawManufacturers.map((item, idx) =>
    typeof item === 'string'
      ? { id: `mf-sync-${idx}`, name: item, gstin: '', city: '', contact: '', source: 'auto', notes: '' }
      : {
          id: item.id || `mf-${idx}`,
          name: item.name || 'Unnamed Manufacturer',
          gstin: item.gstin || '',
          city: item.city || '',
          contact: item.contact || '',
          source: item.source || 'manual',
          notes: item.notes || '',
        }
  );
}

function syncCatalogWithProducts(rawCatalog) {
  const catalog = rawCatalog && typeof rawCatalog === 'object' ? rawCatalog : {};
  const products = Array.isArray(catalog.products) ? catalog.products : [];

  let brands = toBrandObjects(catalog.brands);
  let manufacturers = toManufacturerObjects(catalog.manufacturers);
  let autoAdded = 0;

  for (const prod of products) {
    const bName = String(prod?.brand || '').trim();
    if (bName && !brands.some((b) => b.name.toLowerCase() === bName.toLowerCase())) {
      brands = [
        ...brands,
        {
          id: `br-auto-${Date.now()}-${autoAdded}`,
          name: bName,
          origin: 'Auto-detected',
          source: 'auto',
          notes: `Added from product ${prod.sku || prod.name || ''}`.trim(),
        },
      ];
      autoAdded += 1;
    }

    const mName = String(prod?.manufacturer || '').trim();
    if (mName && !manufacturers.some((m) => m.name.toLowerCase() === mName.toLowerCase())) {
      manufacturers = [
        ...manufacturers,
        {
          id: `mf-auto-${Date.now()}-${autoAdded}`,
          name: mName,
          gstin: '',
          city: '',
          contact: '',
          source: 'auto',
          notes: `Added from product ${prod.sku || prod.name || ''}`.trim(),
        },
      ];
      autoAdded += 1;
    }
  }

  return {
    ...catalog,
    brands,
    manufacturers,
    products,
    autoAdded,
  };
}

function loadCatalogState() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) {
      return {
        categories: [],
        brands: DEFAULT_BRANDS,
        manufacturers: DEFAULT_MANUFACTURERS,
        products: [],
        autoAdded: 0,
      };
    }
    return syncCatalogWithProducts(JSON.parse(raw));
  } catch {
    return {
      categories: [],
      brands: DEFAULT_BRANDS,
      manufacturers: DEFAULT_MANUFACTURERS,
      products: [],
      autoAdded: 0,
    };
  }
}

function appendLog(docNo, title, detail, actor) {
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
        to: '/admin/inventory/brand-manufacturer',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota errors
  }
}

export default function BrandManufacturerPage({ config, session }) {
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';

  const [catalog, setCatalog] = useState(() => {
    const initial = loadCatalogState();
    try {
      const { autoAdded: _a, ...persistable } = initial;
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore
    }
    return initial;
  });

  const [brandSearch, setBrandSearch] = useState('');
  const [mfrSearch, setMfrSearch] = useState('');
  const [toast, setToast] = useState('');

  // Brand modal
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [editingBrandId, setEditingBrandId] = useState(null);
  const [brandForm, setBrandForm] = useState({ name: '', origin: 'India', notes: '' });

  // Manufacturer modal
  const [mfrModalOpen, setMfrModalOpen] = useState(false);
  const [editingMfrId, setEditingMfrId] = useState(null);
  const [mfrForm, setMfrForm] = useState({
    name: '',
    gstin: '',
    city: '',
    contact: '',
    notes: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const persistCatalog = (next) => {
    const { autoAdded: _a, ...persistable } = next;
    setCatalog(persistable);
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === CATALOG_STORAGE_KEY) {
        setCatalog(loadCatalogState());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleAutoSync = () => {
    const synced = syncCatalogWithProducts(catalog);
    persistCatalog(synced);
    showToast(
      synced.autoAdded > 0
        ? `Auto-added ${synced.autoAdded} missing brand/manufacturer entries from products.`
        : 'All product brands and manufacturers are already synced.'
    );
  };

  const brandCounts = useMemo(() => {
    const map = new Map();
    for (const p of catalog.products || []) {
      const k = String(p?.brand || '').trim().toLowerCase();
      if (k) map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [catalog.products]);

  const mfrCounts = useMemo(() => {
    const map = new Map();
    for (const p of catalog.products || []) {
      const k = String(p?.manufacturer || '').trim().toLowerCase();
      if (k) map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [catalog.products]);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    return (catalog.brands || []).filter(
      (b) =>
        !q ||
        b.name.toLowerCase().includes(q) ||
        (b.origin || '').toLowerCase().includes(q) ||
        (b.notes || '').toLowerCase().includes(q)
    );
  }, [catalog.brands, brandSearch]);

  const filteredManufacturers = useMemo(() => {
    const q = mfrSearch.trim().toLowerCase();
    return (catalog.manufacturers || []).filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        (m.city || '').toLowerCase().includes(q) ||
        (m.gstin || '').toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q)
    );
  }, [catalog.manufacturers, mfrSearch]);

  const openCreateBrand = () => {
    setEditingBrandId(null);
    setBrandForm({ name: '', origin: 'India', notes: '' });
    setBrandModalOpen(true);
  };

  const openEditBrand = (b) => {
    setEditingBrandId(b.id);
    setBrandForm({ name: b.name, origin: b.origin || '', notes: b.notes || '' });
    setBrandModalOpen(true);
  };

  const saveBrand = (e) => {
    e.preventDefault();
    const name = brandForm.name.trim();
    if (!name) return;

    if (editingBrandId) {
      persistCatalog({
        ...catalog,
        brands: catalog.brands.map((b) =>
          b.id === editingBrandId
            ? { ...b, name, origin: brandForm.origin.trim(), notes: brandForm.notes.trim() }
            : b
        ),
      });
      showToast(`Updated brand "${name}".`);
    } else {
      if (catalog.brands.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
        showToast(`Brand "${name}" already exists.`);
        return;
      }
      persistCatalog({
        ...catalog,
        brands: [
          ...catalog.brands,
          {
            id: `br-${Date.now()}`,
            name,
            origin: brandForm.origin.trim() || 'India',
            source: 'manual',
            notes: brandForm.notes.trim(),
          },
        ],
      });
      appendLog('BRD-NEW', `Brand "${name}" added`, brandForm.notes.trim() || 'Manual entry', actor);
      showToast(`Added brand "${name}".`);
    }
    setBrandModalOpen(false);
  };

  const deleteBrand = (id) => {
    persistCatalog({
      ...catalog,
      brands: catalog.brands.filter((b) => b.id !== id),
    });
    showToast('Brand removed.');
  };

  const openCreateMfr = () => {
    setEditingMfrId(null);
    setMfrForm({ name: '', gstin: '', city: '', contact: '', notes: '' });
    setMfrModalOpen(true);
  };

  const openEditMfr = (m) => {
    setEditingMfrId(m.id);
    setMfrForm({
      name: m.name,
      gstin: m.gstin || '',
      city: m.city || '',
      contact: m.contact || '',
      notes: m.notes || '',
    });
    setMfrModalOpen(true);
  };

  const saveMfr = (e) => {
    e.preventDefault();
    const name = mfrForm.name.trim();
    if (!name) return;

    if (editingMfrId) {
      persistCatalog({
        ...catalog,
        manufacturers: catalog.manufacturers.map((m) =>
          m.id === editingMfrId
            ? {
                ...m,
                name,
                gstin: mfrForm.gstin.trim().toUpperCase(),
                city: mfrForm.city.trim(),
                contact: mfrForm.contact.trim(),
                notes: mfrForm.notes.trim(),
              }
            : m
        ),
      });
      showToast(`Updated manufacturer "${name}".`);
    } else {
      if (catalog.manufacturers.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
        showToast(`Manufacturer "${name}" already exists.`);
        return;
      }
      persistCatalog({
        ...catalog,
        manufacturers: [
          ...catalog.manufacturers,
          {
            id: `mf-${Date.now()}`,
            name,
            gstin: mfrForm.gstin.trim().toUpperCase(),
            city: mfrForm.city.trim(),
            contact: mfrForm.contact.trim(),
            source: 'manual',
            notes: mfrForm.notes.trim(),
          },
        ],
      });
      appendLog('MFR-NEW', `Manufacturer "${name}" added`, mfrForm.city.trim() || 'Manual entry', actor);
      showToast(`Added manufacturer "${name}".`);
    }
    setMfrModalOpen(false);
  };

  const deleteMfr = (id) => {
    persistCatalog({
      ...catalog,
      manufacturers: catalog.manufacturers.filter((m) => m.id !== id),
    });
    showToast('Manufacturer removed.');
  };

  return (
    <section className="ims-bm-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-bm-header">
        <div>
          <h1 className="ims-bm-title">Brand &amp; Manufacturer</h1>
          <p className="ims-bm-subtitle">
            Auto-syncs unlisted entries from products or add/edit them directly here.
          </p>
        </div>

        <div className="ims-bm-actions">
          <button type="button" onClick={handleAutoSync} className="ims-bm-btn-secondary">
            <RefreshCw size={15} />
            <span>Auto-Sync From Products</span>
          </button>
          <button type="button" onClick={openCreateBrand} className="ims-bm-btn-secondary">
            <Plus size={15} />
            <span>Add Brand</span>
          </button>
          <button type="button" onClick={openCreateMfr} className="ims-bm-btn-primary">
            <Plus size={15} />
            <span>Add Manufacturer</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-bm-toast">{toast}</div>}

      <div className="ims-bm-stats">
        <div className="ims-bm-stat">
          <p className="ims-bm-stat-label">Total Brands</p>
          <p className="ims-bm-stat-value">{catalog.brands.length}</p>
        </div>
        <div className="ims-bm-stat">
          <p className="ims-bm-stat-label">Total Manufacturers</p>
          <p className="ims-bm-stat-value">{catalog.manufacturers.length}</p>
        </div>
        <div className="ims-bm-stat">
          <p className="ims-bm-stat-label">Linked Products</p>
          <p className="ims-bm-stat-value">{catalog.products.length}</p>
        </div>
      </div>

      <div className="ims-bm-grid">
        {/* Brands */}
        <div className="ims-bm-card">
          <div className="ims-bm-card-head">
            <h2 className="ims-bm-card-title">
              <Tag size={15} />
              <span>Brands</span>
            </h2>
            <div className="ims-bm-search-wrap">
              <Search size={13} className="ims-bm-search-icon" />
              <input
                type="search"
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                placeholder="Search brand..."
                className="ims-bm-search"
              />
            </div>
          </div>

          <div className="ims-bm-list">
            {filteredBrands.length === 0 ? (
              <div className="ims-bm-empty">No brands found.</div>
            ) : (
              filteredBrands.map((b) => {
                const count = brandCounts.get(b.name.toLowerCase()) || 0;
                return (
                  <div key={b.id} className="ims-bm-item">
                    <div className="ims-bm-item-main">
                      <div className="ims-bm-item-title-row">
                        <span className="ims-bm-item-name">{b.name}</span>
                        <span className="ims-bm-badge">{count} products</span>
                        {b.source === 'auto' && (
                          <span className="ims-bm-badge is-auto">Auto-added</span>
                        )}
                      </div>
                      <div className="ims-bm-item-meta">
                        {b.origin || 'India'}
                        {b.notes ? ` · ${b.notes}` : ''}
                      </div>
                    </div>

                    <div className="ims-bm-item-actions">
                      <button
                        type="button"
                        className="ims-bm-icon-btn"
                        onClick={() => openEditBrand(b)}
                        title="Edit Brand"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="ims-bm-icon-btn is-danger"
                        onClick={() => deleteBrand(b.id)}
                        title="Delete Brand"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Manufacturers */}
        <div className="ims-bm-card">
          <div className="ims-bm-card-head">
            <h2 className="ims-bm-card-title">
              <Factory size={15} />
              <span>Manufacturers</span>
            </h2>
            <div className="ims-bm-search-wrap">
              <Search size={13} className="ims-bm-search-icon" />
              <input
                type="search"
                value={mfrSearch}
                onChange={(e) => setMfrSearch(e.target.value)}
                placeholder="Search manufacturer..."
                className="ims-bm-search"
              />
            </div>
          </div>

          <div className="ims-bm-list">
            {filteredManufacturers.length === 0 ? (
              <div className="ims-bm-empty">No manufacturers found.</div>
            ) : (
              filteredManufacturers.map((m) => {
                const count = mfrCounts.get(m.name.toLowerCase()) || 0;
                return (
                  <div key={m.id} className="ims-bm-item">
                    <div className="ims-bm-item-main">
                      <div className="ims-bm-item-title-row">
                        <span className="ims-bm-item-name">{m.name}</span>
                        <span className="ims-bm-badge">{count} products</span>
                        {m.source === 'auto' && (
                          <span className="ims-bm-badge is-auto">Auto-added</span>
                        )}
                      </div>
                      <div className="ims-bm-item-meta">
                        {[m.city, m.gstin && `GSTIN: ${m.gstin}`, m.contact, m.notes]
                          .filter(Boolean)
                          .join(' · ') || 'Registered manufacturer'}
                      </div>
                    </div>

                    <div className="ims-bm-item-actions">
                      <button
                        type="button"
                        className="ims-bm-icon-btn"
                        onClick={() => openEditMfr(m)}
                        title="Edit Manufacturer"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="ims-bm-icon-btn is-danger"
                        onClick={() => deleteMfr(m.id)}
                        title="Delete Manufacturer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Brand Modal */}
      {brandModalOpen && (
        <div className="ims-bm-modal-backdrop" onClick={() => setBrandModalOpen(false)}>
          <div className="ims-bm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-bm-modal-head">
              <h2 className="ims-bm-card-title">
                {editingBrandId ? 'Edit Brand' : 'Add Brand'}
              </h2>
              <button
                type="button"
                className="ims-bm-icon-btn"
                onClick={() => setBrandModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={saveBrand}>
              <div className="ims-bm-form-grid">
                <div className="ims-bm-field">
                  <label>Brand Name *</label>
                  <input
                    type="text"
                    required
                    value={brandForm.name}
                    onChange={(e) => setBrandForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Cipla"
                  />
                </div>
                <div className="ims-bm-field">
                  <label>Country / Origin</label>
                  <input
                    type="text"
                    value={brandForm.origin}
                    onChange={(e) => setBrandForm((p) => ({ ...p, origin: e.target.value }))}
                    placeholder="e.g. India"
                  />
                </div>
                <div className="ims-bm-field is-full">
                  <label>Notes</label>
                  <textarea
                    rows={2}
                    value={brandForm.notes}
                    onChange={(e) => setBrandForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Optional notes"
                  />
                </div>
              </div>
              <div className="ims-bm-modal-footer">
                <button
                  type="button"
                  className="ims-bm-btn-secondary"
                  onClick={() => setBrandModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="ims-bm-btn-primary">
                  {editingBrandId ? 'Update Brand' : 'Save Brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manufacturer Modal */}
      {mfrModalOpen && (
        <div className="ims-bm-modal-backdrop" onClick={() => setMfrModalOpen(false)}>
          <div className="ims-bm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-bm-modal-head">
              <h2 className="ims-bm-card-title">
                {editingMfrId ? 'Edit Manufacturer' : 'Add Manufacturer'}
              </h2>
              <button
                type="button"
                className="ims-bm-icon-btn"
                onClick={() => setMfrModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={saveMfr}>
              <div className="ims-bm-form-grid">
                <div className="ims-bm-field is-full">
                  <label>Manufacturer Name *</label>
                  <input
                    type="text"
                    required
                    value={mfrForm.name}
                    onChange={(e) => setMfrForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Cipla Ltd."
                  />
                </div>
                <div className="ims-bm-field">
                  <label>GSTIN</label>
                  <input
                    type="text"
                    value={mfrForm.gstin}
                    onChange={(e) => setMfrForm((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="Optional"
                  />
                </div>
                <div className="ims-bm-field">
                  <label>City</label>
                  <input
                    type="text"
                    value={mfrForm.city}
                    onChange={(e) => setMfrForm((p) => ({ ...p, city: e.target.value }))}
                    placeholder="e.g. Nagpur"
                  />
                </div>
                <div className="ims-bm-field is-full">
                  <label>Contact / Phone</label>
                  <input
                    type="text"
                    value={mfrForm.contact}
                    onChange={(e) => setMfrForm((p) => ({ ...p, contact: e.target.value }))}
                    placeholder="Optional"
                  />
                </div>
                <div className="ims-bm-field is-full">
                  <label>Notes</label>
                  <textarea
                    rows={2}
                    value={mfrForm.notes}
                    onChange={(e) => setMfrForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Optional notes"
                  />
                </div>
              </div>
              <div className="ims-bm-modal-footer">
                <button
                  type="button"
                  className="ims-bm-btn-secondary"
                  onClick={() => setMfrModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="ims-bm-btn-primary">
                  {editingMfrId ? 'Update Manufacturer' : 'Save Manufacturer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}