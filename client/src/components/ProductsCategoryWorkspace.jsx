import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FolderPlus,
  PackagePlus,
  Search,
  Pencil,
  Trash2,
  X,
  Layers,
} from 'lucide-react';
import '../../../styles/products-category.css';

const STORAGE_KEY = 'apphive_ims_catalog_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const DEFAULT_CATEGORIES = [
  { id: 'cat-tablets', name: 'Tablets', code: 'TAB', gst: 12, description: 'Oral solid dosage strips & boxes' },
  { id: 'cat-syrups', name: 'Syrups', code: 'SYR', gst: 12, description: 'Liquid suspensions & tonics' },
  { id: 'cat-injections', name: 'Injections', code: 'INJ', gst: 12, description: 'Cold-chain vials & ampoules' },
  { id: 'cat-otc', name: 'OTC & Wellness', code: 'OTC', gst: 18, description: 'Balms, vitamins & sanitizers' },
  { id: 'cat-devices', name: 'Devices', code: 'DEV', gst: 18, description: 'Thermometers, BP monitors & glucometers' },
];

const DEFAULT_PRODUCTS = [
  {
    id: 'p-1',
    sku: 'SKU-PCM-500',
    name: 'Paracetamol 500mg Strip',
    categoryId: 'cat-tablets',
    brand: 'Cipla',
    stock: 18,
    reorderLevel: 40,
    purchasePrice: 22,
    sellingPrice: 34,
    expiryDate: '2027-08-15',
    active: true,
  },
  {
    id: 'p-2',
    sku: 'SKU-AZI-250',
    name: 'Azithromycin 250mg Pack',
    categoryId: 'cat-tablets',
    brand: 'Sun Pharma',
    stock: 95,
    reorderLevel: 30,
    purchasePrice: 88,
    sellingPrice: 125,
    expiryDate: '2027-01-12',
    active: true,
  },
  {
    id: 'p-3',
    sku: 'SKU-COF-100',
    name: 'Relief Cough Syrup 100ml',
    categoryId: 'cat-syrups',
    brand: 'Mankind',
    stock: 12,
    reorderLevel: 15,
    purchasePrice: 64,
    sellingPrice: 98,
    expiryDate: '2026-10-01',
    active: true,
  },
  {
    id: 'p-4',
    sku: 'SKU-INS-10',
    name: 'Insulin Vial 10ml',
    categoryId: 'cat-injections',
    brand: 'Novo Nordisk',
    stock: 46,
    reorderLevel: 20,
    purchasePrice: 310,
    sellingPrice: 415,
    expiryDate: '2027-11-30',
    active: true,
  },
  {
    id: 'p-5',
    sku: 'SKU-OXI-01',
    name: 'Digital Pulse Oximeter',
    categoryId: 'cat-devices',
    brand: 'Dr Trust',
    stock: 28,
    reorderLevel: 10,
    purchasePrice: 650,
    sellingPrice: 990,
    expiryDate: '2029-12-31',
    active: true,
  },
];

function loadCatalog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { categories: DEFAULT_CATEGORIES, products: DEFAULT_PRODUCTS };
    const parsed = JSON.parse(raw);
    return {
      categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : DEFAULT_CATEGORIES,
      products: Array.isArray(parsed.products) ? parsed.products : DEFAULT_PRODUCTS,
    };
  } catch {
    return { categories: DEFAULT_CATEGORIES, products: DEFAULT_PRODUCTS };
  }
}

function getStockStatus(product) {
  const now = new Date();
  const exp = product.expiryDate ? new Date(product.expiryDate) : null;
  const daysLeft = exp ? Math.ceil((exp - now) / (1000 * 60 * 60 * 24)) : 999;

  if (daysLeft <= 0) return { key: 'expired', label: 'Expired', cls: 'is-expired' };
  if (daysLeft <= 45) return { key: 'near_expiry', label: 'Near Expiry', cls: 'is-near' };
  if (Number(product.stock) <= Number(product.reorderLevel)) {
    return { key: 'low_stock', label: 'Low Stock', cls: 'is-low' };
  }
  return { key: 'active', label: 'In Stock', cls: 'is-ok' };
}

function formatINR(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function pushActivityLog(entry) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'inventory',
        time: 'Just now',
        read: false,
        ...entry,
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore quota issues
  }
}

export default function ProductsCategoryWorkspace({ portal = 'admin', config, session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || (portal === 'sales' ? 'Sales Desktop' : 'Admin');

  const [catalog, setCatalog] = useState(() => loadCatalog());
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('filter') || 'all');
  const [search, setSearch] = useState('');

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', code: '', gst: 18, description: '' });

  // Product modal state
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState(null);
  const [prodForm, setProdForm] = useState({
    sku: '',
    name: '',
    categoryId: DEFAULT_CATEGORIES[0].id,
    brand: '',
    stock: 20,
    reorderLevel: 10,
    purchasePrice: 0,
    sellingPrice: 0,
    expiryDate: '2027-12-31',
    active: true,
  });

  useEffect(() => {
    const paramFilter = searchParams.get('filter');
    if (paramFilter) setStatusFilter(paramFilter);
  }, [searchParams]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog));
    } catch {
      // Ignore quota issues
    }
  }, [catalog]);

  const categoryMap = useMemo(() => {
    const map = new Map();
    for (const c of catalog.categories) map.set(c.id, c);
    return map;
  }, [catalog.categories]);

  const categoryStats = useMemo(() => {
    return catalog.categories.map((cat) => {
      const matching = catalog.products.filter((p) => p.categoryId === cat.id);
      const valuation = matching.reduce((sum, p) => sum + Number(p.stock || 0) * Number(p.purchasePrice || 0), 0);
      return { ...cat, productCount: matching.length, valuation };
    });
  }, [catalog]);

  const summary = useMemo(() => {
    const totalValuation = catalog.products.reduce(
      (sum, p) => sum + Number(p.stock || 0) * Number(p.purchasePrice || 0),
      0
    );
    const lowStockCount = catalog.products.filter((p) => getStockStatus(p).key === 'low_stock').length;
    return {
      categories: catalog.categories.length,
      products: catalog.products.length,
      totalValuation,
      lowStockCount,
    };
  }, [catalog]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      const st = getStockStatus(p);
      if (statusFilter === 'low_stock' && st.key !== 'low_stock') return false;
      if (statusFilter === 'near_expiry' && st.key !== 'near_expiry') return false;
      if (statusFilter === 'expired' && st.key !== 'expired') return false;
      if (statusFilter === 'active' && !p.active) return false;
      if (!q) return true;
      const catName = categoryMap.get(p.categoryId)?.name || '';
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }, [catalog.products, selectedCategoryId, statusFilter, search, categoryMap]);

  const openCreateCategory = () => {
    setEditingCatId(null);
    setCatForm({ name: '', code: '', gst: 18, description: '' });
    setCatModalOpen(true);
  };

  const openEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setCatForm({
      name: cat.name,
      code: cat.code,
      gst: cat.gst ?? 18,
      description: cat.description || '',
    });
    setCatModalOpen(true);
  };

  const saveCategory = (e) => {
    e.preventDefault();
    const name = catForm.name.trim();
    if (!name) return;
    const code = (catForm.code.trim() || name.slice(0, 3)).toUpperCase();
    const gst = Math.max(0, Number(catForm.gst) || 0);

    if (editingCatId) {
      setCatalog((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === editingCatId ? { ...c, name, code, gst, description: catForm.description.trim() } : c
        ),
      }));
    } else {
      const id = `cat-${Date.now()}`;
      setCatalog((prev) => ({
        ...prev,
        categories: [
          ...prev.categories,
          { id, name, code, gst, description: catForm.description.trim() },
        ],
      }));
      pushActivityLog({
        docNo: `CAT-${code}`,
        title: `Category "${name}" created`,
        detail: `GST ${gst}% · ${catForm.description.trim() || 'Inventory category'}`,
        createdBy: actor,
        to: `/${portal}/inventory/products-category`,
      });
    }
    setCatModalOpen(false);
  };

  const deleteCategory = (catId) => {
    const inUse = catalog.products.some((p) => p.categoryId === catId);
    if (inUse) {
      window.alert('Cannot delete a category that still has products assigned.');
      return;
    }
    setCatalog((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
    }));
    if (selectedCategoryId === catId) setSelectedCategoryId('all');
  };

  const openCreateProduct = () => {
    setEditingProdId(null);
    const defaultCat =
      selectedCategoryId !== 'all' ? selectedCategoryId : catalog.categories[0]?.id || '';
    setProdForm({
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      name: '',
      categoryId: defaultCat,
      brand: '',
      stock: 25,
      reorderLevel: 10,
      purchasePrice: 0,
      sellingPrice: 0,
      expiryDate: '2027-12-31',
      active: true,
    });
    setProdModalOpen(true);
  };

  const openEditProduct = (product) => {
    setEditingProdId(product.id);
    setProdForm({ ...product });
    setProdModalOpen(true);
  };

  const saveProduct = (e) => {
    e.preventDefault();
    const name = prodForm.name.trim();
    if (!name) return;

    const payload = {
      ...prodForm,
      sku: (prodForm.sku || `SKU-${Date.now().toString().slice(-4)}`).trim().toUpperCase(),
      name,
      brand: (prodForm.brand || 'Generic').trim(),
      stock: Math.max(0, Number(prodForm.stock) || 0),
      reorderLevel: Math.max(0, Number(prodForm.reorderLevel) || 0),
      purchasePrice: Math.max(0, Number(prodForm.purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(prodForm.sellingPrice) || 0),
    };

    if (editingProdId) {
      setCatalog((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === editingProdId ? { ...payload, id: editingProdId } : p)),
      }));
    } else {
      const id = `p-${Date.now()}`;
      setCatalog((prev) => ({
        ...prev,
        products: [{ ...payload, id }, ...prev.products],
      }));
      pushActivityLog({
        docNo: payload.sku,
        title: `Product "${payload.name}" added`,
        detail: `Stock ${payload.stock} · Buy ${formatINR(payload.purchasePrice)} · Sell ${formatINR(payload.sellingPrice)}`,
        createdBy: actor,
        to: `/${portal}/inventory/products-category`,
      });
    }
    setProdModalOpen(false);
  };

  const deleteProduct = (id) => {
    setCatalog((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  };

  const setFilterBoth = (nextFilter) => {
    setStatusFilter(nextFilter);
    if (nextFilter === 'all') {
      searchParams.delete('filter');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ filter: nextFilter }, { replace: true });
    }
  };

  return (
    <section className="ims-pc-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-pc-header">
        <div>
          <h1 className="ims-pc-title">Products &amp; Category</h1>
          <p className="ims-pc-subtitle">
            Create and manage categories and products in one place.
          </p>
        </div>

        <div className="ims-pc-actions">
          <button type="button" onClick={openCreateCategory} className="ims-pc-btn-secondary">
            <FolderPlus size={16} />
            <span>Add Category</span>
          </button>
          <button type="button" onClick={openCreateProduct} className="ims-pc-btn-primary">
            <PackagePlus size={16} />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <div className="ims-pc-stats">
        <div className="ims-pc-stat">
          <p className="ims-pc-stat-label">Categories</p>
          <p className="ims-pc-stat-value">{summary.categories}</p>
        </div>
        <div className="ims-pc-stat">
          <p className="ims-pc-stat-label">Products</p>
          <p className="ims-pc-stat-value">{summary.products}</p>
        </div>
        <div className="ims-pc-stat">
          <p className="ims-pc-stat-label">Stock Valuation</p>
          <p className="ims-pc-stat-value">{formatINR(summary.totalValuation)}</p>
        </div>
        <div className="ims-pc-stat">
          <p className="ims-pc-stat-label">Low Stock</p>
          <p className="ims-pc-stat-value">{summary.lowStockCount}</p>
        </div>
      </div>

      <div className="ims-pc-layout">
        {/* Categories Column */}
        <aside className="ims-pc-card">
          <div className="ims-pc-card-head">
            <span className="inline-flex items-center gap-2 ims-pc-card-title">
              <Layers size={15} />
              Categories
            </span>
            <button
              type="button"
              onClick={openCreateCategory}
              className="ims-icon-mini-btn"
              title="New Category"
            >
              <FolderPlus size={14} />
            </button>
          </div>

          <div className="ims-cat-list">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`ims-cat-item ${selectedCategoryId === 'all' ? 'is-active' : ''}`}
            >
              <div>
                <div className="ims-cat-name">All Categories</div>
                <div className="ims-cat-meta">Complete catalog</div>
              </div>
              <span className="ims-cat-count">{catalog.products.length}</span>
            </button>

            {categoryStats.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`ims-cat-item ${isSelected ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedCategoryId(cat.id);
                  }}
                >
                  <div className="min-w-0">
                    <div className="ims-cat-name truncate">
                      {cat.name} <span className="text-[10px] opacity-75">({cat.code})</span>
                    </div>
                    <div className="ims-cat-meta">
                      GST {cat.gst}% · {formatINR(cat.valuation)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <span className="ims-cat-count">{cat.productCount}</span>
                    <button
                      type="button"
                      className="ims-icon-mini-btn"
                      onClick={() => openEditCategory(cat)}
                      title="Edit Category"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      className="ims-icon-mini-btn is-danger"
                      onClick={() => deleteCategory(cat.id)}
                      title="Delete Category"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Products Table Column */}
        <div className="ims-pc-card">
          <div className="ims-pc-toolbar">
            <div className="ims-pc-pills">
              {[
                { key: 'all', label: 'All' },
                { key: 'active', label: 'Active' },
                { key: 'low_stock', label: 'Low Stock' },
                { key: 'near_expiry', label: 'Near Expiry' },
                { key: 'expired', label: 'Expired' },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilterBoth(pill.key)}
                  className={`ims-pc-pill ${statusFilter === pill.key ? 'is-active' : ''}`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="ims-pc-search-wrap">
              <Search size={14} className="ims-pc-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, product, brand..."
                className="ims-pc-search"
              />
            </div>
          </div>

          <div className="ims-table-wrap">
            <table className="ims-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Stock</th>
                  <th>Buy / Sell</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-500">
                      No products found for the current selection.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const status = getStockStatus(p);
                    const cat = categoryMap.get(p.categoryId);
                    return (
                      <tr key={p.id}>
                        <td className="font-mono text-xs font-bold">{p.sku}</td>
                        <td>
                          <div className="font-bold text-slate-900">{p.name}</div>
                          <div className="text-[11px] text-slate-500">{p.brand || 'Generic'}</div>
                        </td>
                        <td>{cat?.name || 'Uncategorized'}</td>
                        <td className="font-semibold">
                          {p.stock}{' '}
                          <span className="text-[11px] text-slate-400">(min {p.reorderLevel})</span>
                        </td>
                        <td>
                          <div className="font-semibold">{formatINR(p.sellingPrice)}</div>
                          <div className="text-[11px] text-slate-500">Buy {formatINR(p.purchasePrice)}</div>
                        </td>
                        <td className="text-xs text-slate-600">{p.expiryDate || '—'}</td>
                        <td>
                          <span className={`ims-status-badge ${status.cls}`}>{status.label}</span>
                        </td>
                        <td>
                          <div className="ims-cat-actions">
                            <button
                              type="button"
                              className="ims-icon-mini-btn"
                              onClick={() => openEditProduct(p)}
                              title="Edit Product"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="ims-icon-mini-btn is-danger"
                              onClick={() => deleteProduct(p.id)}
                              title="Delete Product"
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
      </div>

      {/* Category Modal */}
      {catModalOpen && (
        <div className="ims-modal-backdrop" onClick={() => setCatModalOpen(false)}>
          <div className="ims-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-modal-head">
              <h2 className="ims-pc-card-title">
                {editingCatId ? 'Edit Category' : 'Create Category'}
              </h2>
              <button type="button" className="ims-icon-mini-btn" onClick={() => setCatModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={saveCategory}>
              <div className="ims-form-grid">
                <div className="ims-field">
                  <label>Category Name *</label>
                  <input
                    type="text"
                    required
                    value={catForm.name}
                    onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Antibiotics"
                  />
                </div>
                <div className="ims-field">
                  <label>Code</label>
                  <input
                    type="text"
                    value={catForm.code}
                    onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="e.g. ANT"
                  />
                </div>
                <div className="ims-field">
                  <label>GST (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="28"
                    value={catForm.gst}
                    onChange={(e) => setCatForm((p) => ({ ...p, gst: e.target.value }))}
                  />
                </div>
                <div className="ims-field is-full">
                  <label>Description</label>
                  <textarea
                    rows={2}
                    value={catForm.description}
                    onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Optional notes for this category"
                  />
                </div>
              </div>

              <div className="ims-modal-footer">
                <button type="button" className="ims-pc-btn-secondary" onClick={() => setCatModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ims-pc-btn-primary">
                  {editingCatId ? 'Update Category' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {prodModalOpen && (
        <div className="ims-modal-backdrop" onClick={() => setProdModalOpen(false)}>
          <div className="ims-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-modal-head">
              <h2 className="ims-pc-card-title">
                {editingProdId ? 'Edit Product' : 'Create Product'}
              </h2>
              <button type="button" className="ims-icon-mini-btn" onClick={() => setProdModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <div className="ims-form-grid">
                <div className="ims-field">
                  <label>SKU / Barcode *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.sku}
                    onChange={(e) => setProdForm((p) => ({ ...p, sku: e.target.value }))}
                  />
                </div>
                <div className="ims-field">
                  <label>Product Name *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Amoxicillin 500mg"
                  />
                </div>
                <div className="ims-field">
                  <label>Category *</label>
                  <select
                    value={prodForm.categoryId}
                    onChange={(e) => setProdForm((p) => ({ ...p, categoryId: e.target.value }))}
                  >
                    {catalog.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ims-field">
                  <label>Brand</label>
                  <input
                    type="text"
                    value={prodForm.brand}
                    onChange={(e) => setProdForm((p) => ({ ...p, brand: e.target.value }))}
                    placeholder="e.g. Cipla"
                  />
                </div>
                <div className="ims-field">
                  <label>Opening Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={prodForm.stock}
                    onChange={(e) => setProdForm((p) => ({ ...p, stock: e.target.value }))}
                  />
                </div>
                <div className="ims-field">
                  <label>Reorder Level</label>
                  <input
                    type="number"
                    min="0"
                    value={prodForm.reorderLevel}
                    onChange={(e) => setProdForm((p) => ({ ...p, reorderLevel: e.target.value }))}
                  />
                </div>
                <div className="ims-field">
                  <label>Purchase Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prodForm.purchasePrice}
                    onChange={(e) => setProdForm((p) => ({ ...p, purchasePrice: e.target.value }))}
                  />
                </div>
                <div className="ims-field">
                  <label>Selling Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prodForm.sellingPrice}
                    onChange={(e) => setProdForm((p) => ({ ...p, sellingPrice: e.target.value }))}
                  />
                </div>
                <div className="ims-field is-full">
                  <label>Expiry Date</label>
                  <input
                    type="date"
                    value={prodForm.expiryDate}
                    onChange={(e) => setProdForm((p) => ({ ...p, expiryDate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="ims-modal-footer">
                <button type="button" className="ims-pc-btn-secondary" onClick={() => setProdModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ims-pc-btn-primary">
                  {editingProdId ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}