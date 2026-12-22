import { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Printer,
  Wand2,
  Pencil,
  Search,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import '../../../styles/barcode-sku.css';

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

function loadCatalogRaw() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return { categories: [], brands: [], manufacturers: [], products: [] };
    const parsed = JSON.parse(raw);
    return {
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      brands: Array.isArray(parsed.brands) ? parsed.brands : [],
      manufacturers: Array.isArray(parsed.manufacturers) ? parsed.manufacturers : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
    };
  } catch {
    return { categories: [], brands: [], manufacturers: [], products: [] };
  }
}

function generateEan13() {
  const base = `890${Math.floor(100000000 + Math.random() * 900000000)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(base[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${base}${check}`;
}

function buildPattern(code = '') {
  const seed = String(code || 'APPHIVE-SKU');
  const bars = [];
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    bars.push(ch % 3 === 0 ? 3 : ch % 2 === 0 ? 2 : 1);
    bars.push(i % 2 === 0 ? 1 : 2);
  }
  while (bars.length < 28) {
    bars.push((bars.length % 3) + 1);
  }
  return bars.slice(0, 36);
}

function appendBarcodeLog(docNo, title, detail, actor) {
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
        to: '/admin/inventory/barcode-sku',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore quota errors
  }
}

export default function BarcodeSkuPage({ config, session }) {
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';

  const [catalog, setCatalog] = useState(() => loadCatalogRaw());
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [copiesMap, setCopiesMap] = useState({});
  const [toast, setToast] = useState('');

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [skuInput, setSkuInput] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const persistProducts = (nextProducts) => {
    const nextCatalog = { ...catalog, products: nextProducts };
    setCatalog(nextCatalog);
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(nextCatalog));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === CATALOG_STORAGE_KEY) {
        setCatalog(loadCatalogRaw());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const categoryMap = useMemo(() => {
    const m = new Map();
    for (const c of catalog.categories || []) m.set(c.id, c);
    return m;
  }, [catalog.categories]);

  const stats = useMemo(() => {
    const products = catalog.products || [];
    const missingBarcode = products.filter((p) => !String(p.barcode || '').trim()).length;
    const missingSku = products.filter((p) => !String(p.sku || '').trim()).length;
    return {
      total: products.length,
      ready: products.length - Math.max(missingBarcode, missingSku),
      missingBarcode,
      selectedCount: selectedIds.size,
    };
  }, [catalog.products, selectedIds]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalog.products || []).filter((p) => {
      const hasSku = Boolean(String(p.sku || '').trim());
      const hasBarcode = Boolean(String(p.barcode || '').trim());
      if (filter === 'missing_barcode' && hasBarcode) return false;
      if (filter === 'missing_sku' && hasSku) return false;
      if (filter === 'ready' && (!hasSku || !hasBarcode)) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.barcode || '').toLowerCase().includes(q) ||
        String(p.hsn || '').toLowerCase().includes(q)
      );
    });
  }, [catalog.products, filter, search]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const allSelected =
      filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const p of filteredProducts) next.delete(p.id);
      } else {
        for (const p of filteredProducts) next.add(p.id);
      }
      return next;
    });
  };

  const handleAutoGenerateMissing = () => {
    let generated = 0;
    const nextProducts = (catalog.products || []).map((p, idx) => {
      const sku = String(p.sku || '').trim() || `SKU-${1000 + idx}`;
      const barcode = String(p.barcode || '').trim() || generateEan13();
      if (!p.sku || !p.barcode) generated += 1;
      return { ...p, sku, barcode };
    });

    if (generated === 0) {
      showToast('All products already have SKU and Barcode assigned.');
      return;
    }

    persistProducts(nextProducts);
    appendBarcodeLog(
      'BC-AUTO',
      `Auto-generated ${generated} SKU/Barcode entries`,
      'EAN-13 compliant barcodes assigned',
      actor
    );
    showToast(`Generated SKU/Barcode for ${generated} product(s).`);
  };

  const openEditModal = (product) => {
    setEditTarget(product);
    setSkuInput(product.sku || '');
    setBarcodeInput(product.barcode || '');
  };

  const saveEditModal = (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const cleanSku = (skuInput || '').trim().toUpperCase();
    const cleanBarcode = (barcodeInput || '').trim();

    const nextProducts = (catalog.products || []).map((p) =>
      p.id === editTarget.id ? { ...p, sku: cleanSku, barcode: cleanBarcode } : p
    );
    persistProducts(nextProducts);
    appendBarcodeLog(
      cleanSku || 'BC-UPD',
      `Updated SKU/Barcode for "${editTarget.name}"`,
      `SKU: ${cleanSku || '—'} · Barcode: ${cleanBarcode || '—'}`,
      actor
    );
    showToast(`Saved SKU/Barcode for "${editTarget.name}".`);
    setEditTarget(null);
  };

  const labelEntries = useMemo(() => {
    const chosen = (catalog.products || []).filter((p) => selectedIds.has(p.id));
    const expanded = [];
    for (const p of chosen) {
      const copies = Math.min(20, Math.max(1, Number(copiesMap[p.id] ?? 1)));
      for (let i = 0; i < copies; i += 1) {
        expanded.push({ key: `${p.id}-${i}`, product: p });
      }
    }
    return expanded;
  }, [catalog.products, selectedIds, copiesMap]);

  return (
    <section className="ims-bs-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-bs-header">
        <div>
          <h1 className="ims-bs-title">Barcode &amp; SKU</h1>
          <p className="ims-bs-subtitle">
            Assign SKUs, generate EAN-13 barcodes, and print shelf labels.
          </p>
        </div>

        <div className="ims-bs-actions">
          <button type="button" onClick={handleAutoGenerateMissing} className="ims-bs-btn-secondary">
            <Wand2 size={15} />
            <span>Auto-Generate Missing</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={labelEntries.length === 0}
            className="ims-bs-btn-primary"
          >
            <Printer size={15} />
            <span>Print Labels ({labelEntries.length})</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-bs-toast">{toast}</div>}

      <div className="ims-bs-stats">
        <div className="ims-bs-stat">
          <p className="ims-bs-stat-label">Total Products</p>
          <p className="ims-bs-stat-value">{stats.total}</p>
        </div>
        <div className="ims-bs-stat">
          <p className="ims-bs-stat-label">Ready for Print</p>
          <p className="ims-bs-stat-value">{stats.ready}</p>
        </div>
        <div className="ims-bs-stat">
          <p className="ims-bs-stat-label">Missing Barcode</p>
          <p className="ims-bs-stat-value">{stats.missingBarcode}</p>
        </div>
        <div className="ims-bs-stat">
          <p className="ims-bs-stat-label">Selected Labels</p>
          <p className="ims-bs-stat-value">{labelEntries.length}</p>
        </div>
      </div>

      <div className="ims-bs-card">
        <div className="ims-bs-toolbar">
          <div className="ims-bs-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'ready', label: 'Ready' },
              { key: 'missing_barcode', label: 'Missing Barcode' },
              { key: 'missing_sku', label: 'Missing SKU' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`ims-bs-pill ${filter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-bs-search-wrap">
            <Search size={14} className="ims-bs-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, barcode..."
              className="ims-bs-search"
            />
          </div>
        </div>

        <div className="ims-bs-table-wrap">
          <table className="ims-bs-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    className="ims-bs-icon-btn"
                    title="Select all filtered"
                  >
                    {filteredProducts.length > 0 &&
                    filteredProducts.every((p) => selectedIds.has(p.id)) ? (
                      <CheckSquare size={15} />
                    ) : (
                      <Square size={15} />
                    )}
                  </button>
                </th>
                <th>Product</th>
                <th>Category</th>
                <th>SKU</th>
                <th>Barcode</th>
                <th>Status</th>
                <th>Copies</th>
                <th>Edit</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    No matching products found.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const hasSku = Boolean(String(p.sku || '').trim());
                  const hasBarcode = Boolean(String(p.barcode || '').trim());
                  const isReady = hasSku && hasBarcode;
                  const isChecked = selectedIds.has(p.id);

                  return (
                    <tr key={p.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleSelect(p.id)}
                          className="ims-bs-icon-btn"
                          aria-pressed={isChecked}
                        >
                          {isChecked ? <CheckSquare size={15} /> : <Square size={15} />}
                        </button>
                      </td>
                      <td>
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          HSN: {p.hsn || '—'} · {p.gstRate ?? 0}% GST
                        </div>
                      </td>
                      <td>{categoryMap.get(p.categoryId)?.name || 'General'}</td>
                      <td className="ims-bs-mono">{p.sku || '—'}</td>
                      <td className="ims-bs-mono">{p.barcode || '—'}</td>
                      <td>
                        <span className={`ims-bs-badge ${isReady ? 'is-ok' : 'is-warn'}`}>
                          {isReady ? 'Ready' : 'Needs Code'}
                        </span>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={copiesMap[p.id] ?? 1}
                          onChange={(e) =>
                            setCopiesMap((prev) => ({
                              ...prev,
                              [p.id]: Math.min(20, Math.max(1, Number(e.target.value) || 1)),
                            }))
                          }
                          className="ims-bs-qty-input"
                        />
                      </td>
                      <td>
                        <div className="ims-bs-row-actions">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="ims-bs-icon-btn"
                            title="Edit SKU & Barcode"
                          >
                            <Pencil size={13} />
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

      {labelEntries.length > 0 && (
        <div className="ims-bs-card">
          <div className="ims-bs-toolbar">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
              <Barcode size={15} />
              Printable Label Sheet Preview ({labelEntries.length} labels)
            </span>
          </div>

          <div className="ims-bs-labels-grid">
            {labelEntries.map(({ key, product }) => {
              const code = product.barcode || product.sku || '0000000000000';
              const bars = buildPattern(code);
              return (
                <div key={key} className="ims-bs-label-card">
                  <div className="ims-bs-label-name">{product.name}</div>
                  <div className="ims-bs-bars" aria-hidden="true">
                    {bars.map((w, idx) => (
                      <span
                        key={idx}
                        className="ims-bs-bar"
                        style={{ width: `${w * 1.4}px` }}
                      />
                    ))}
                  </div>
                  <div className="ims-bs-label-meta">{code}</div>
                  <div className="text-[10.5px] text-slate-500">
                    SKU: {product.sku || '—'} · HSN {product.hsn || '—'} · {product.gstRate ?? 0}% GST
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {editTarget && (
        <div className="ims-bs-modal-backdrop" onClick={() => setEditTarget(null)}>
          <div className="ims-bs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-bs-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Edit SKU &amp; Barcode — {editTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="ims-bs-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={saveEditModal}>
              <div className="ims-bs-field">
                <label>SKU</label>
                <input
                  type="text"
                  value={skuInput}
                  onChange={(e) => setSkuInput(e.target.value)}
                  placeholder="e.g. SKU-PCM-500"
                />
              </div>

              <div className="ims-bs-field">
                <label>Barcode (EAN-13 / Code-128)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan or generate barcode"
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setBarcodeInput(generateEan13())}
                    className="ims-bs-btn-secondary"
                  >
                    <Wand2 size={14} />
                    <span>Generate</span>
                  </button>
                </div>
              </div>

              <div className="ims-bs-modal-footer">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="ims-bs-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-bs-btn-primary">
                  Save Codes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}