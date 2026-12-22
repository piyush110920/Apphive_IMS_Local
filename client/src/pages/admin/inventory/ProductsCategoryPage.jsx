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

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-tablets',
    name: 'Tablets',
    code: 'TAB',
    description: 'Oral solid dosage strips & boxes',
  },
  {
    id: 'cat-syrups',
    name: 'Syrups',
    code: 'SYR',
    description: 'Liquid suspensions & tonics',
  },
  {
    id: 'cat-injections',
    name: 'Injections',
    code: 'INJ',
    description: 'Cold-chain vials & ampoules',
  },
  {
    id: 'cat-otc',
    name: 'OTC & Wellness',
    code: 'OTC',
    description: 'Balms, vitamins & sanitizers',
  },
  {
    id: 'cat-devices',
    name: 'Devices',
    code: 'DEV',
    description: 'Thermometers, BP monitors & glucometers',
  },
];

const DEFAULT_BRANDS = ['Cipla', 'Sun Pharma', 'Mankind', 'Novo Nordisk', 'Dr Trust'];
const DEFAULT_MANUFACTURERS = [
  'Cipla Ltd.',
  'Sun Pharmaceutical Industries Ltd.',
  'Mankind Pharma Ltd.',
  'Novo Nordisk India Pvt. Ltd.',
  'Nureca / Dr. Trust',
];

const DEFAULT_PRODUCTS = [
  {
    id: 'p-1',
    name: 'Paracetamol 500mg Strip',
    sku: 'SKU-PCM-500',
    barcode: '8901104500123',
    categoryId: 'cat-tablets',
    brand: 'Cipla',
    manufacturer: 'Cipla Ltd.',
    hsn: '30049099',
    gstRate: 12,
    lowestLevel: 40,
    active: true,
  },
  {
    id: 'p-2',
    name: 'Azithromycin 250mg Pack',
    sku: 'SKU-AZI-250',
    barcode: '8901104500451',
    categoryId: 'cat-tablets',
    brand: 'Sun Pharma',
    manufacturer: 'Sun Pharmaceutical Industries Ltd.',
    hsn: '30042019',
    gstRate: 12,
    lowestLevel: 30,
    active: true,
  },
  {
    id: 'p-3',
    name: 'Relief Cough Syrup 100ml',
    sku: 'SKU-COF-100',
    barcode: '8901104500789',
    categoryId: 'cat-syrups',
    brand: 'Mankind',
    manufacturer: 'Mankind Pharma Ltd.',
    hsn: '30049069',
    gstRate: 12,
    lowestLevel: 15,
    active: true,
  },
  {
    id: 'p-4',
    name: 'Insulin Vial 10ml',
    sku: 'SKU-INS-10',
    barcode: '8901104500994',
    categoryId: 'cat-injections',
    brand: 'Novo Nordisk',
    manufacturer: 'Novo Nordisk India Pvt. Ltd.',
    hsn: '30043110',
    gstRate: 5,
    lowestLevel: 20,
    active: true,
  },
  {
    id: 'p-5',
    name: 'Digital Pulse Oximeter',
    sku: 'SKU-OXI-01',
    barcode: '8901104501205',
    categoryId: 'cat-devices',
    brand: 'Dr Trust',
    manufacturer: 'Nureca / Dr. Trust',
    hsn: '90181990',
    gstRate: 18,
    lowestLevel: 10,
    active: true,
  },
];

function sanitizeProduct(raw, index = 0) {
  const {
    stock: _stock,
    purchasePrice: _purchasePrice,
    sellingPrice: _sellingPrice,
    expiryDate: _expiryDate,
    ...clean
  } = raw || {};

  return {
    id: clean.id || `p-${index + 1}`,
    name: clean.name || 'Unnamed Product',
    sku: clean.sku || `SKU-${index + 1}`,
    barcode: clean.barcode || '',
    categoryId: clean.categoryId || DEFAULT_CATEGORIES[0].id,
    brand: clean.brand || 'Generic',
    manufacturer: clean.manufacturer || clean.brand || 'Generic',
    hsn: clean.hsn || '',
    gstRate: Number(clean.gstRate ?? 0),
    lowestLevel: Number(clean.lowestLevel ?? 0),
    active: clean.active !== false,
  };
}

function loadCatalog() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) {
      return {
        categories: DEFAULT_CATEGORIES,
        brands: DEFAULT_BRANDS,
        manufacturers: DEFAULT_MANUFACTURERS,
        products: DEFAULT_PRODUCTS,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length
          ? parsed.categories.map(({ gst, ...rest }) => rest)
          : DEFAULT_CATEGORIES,
      brands:
        Array.isArray(parsed.brands) && parsed.brands.length
          ? parsed.brands
          : DEFAULT_BRANDS,
      manufacturers:
        Array.isArray(parsed.manufacturers) && parsed.manufacturers.length
          ? parsed.manufacturers
          : DEFAULT_MANUFACTURERS,
      products: Array.isArray(parsed.products)
        ? parsed.products.map(sanitizeProduct)
        : DEFAULT_PRODUCTS,
    };
  } catch {
    return {
      categories: DEFAULT_CATEGORIES,
      brands: DEFAULT_BRANDS,
      manufacturers: DEFAULT_MANUFACTURERS,
      products: DEFAULT_PRODUCTS,
    };
  }
}

function getProductStatus(product) {
  if (product.active === false) {
    return { key: 'inactive', label: 'Inactive', cls: 'is-expired' };
  }
  if (Number(product.lowestLevel ?? 0) >= 30) {
    return { key: 'low_stock', label: 'High Alert Threshold', cls: 'is-low' };
  }
  return { key: 'active', label: 'Active Master', cls: 'is-ok' };
}

function appendInventoryNotification(entry) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'inventory',
        time: 'Just now',
        read: false,
        to: '/admin/inventory/products-category',
        ...entry,
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota errors
  }
}

function makeCode(label) {
  const clean = String(label || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return (clean.slice(0, 3) || 'CAT').padEnd(3, 'X');
}

export default function ProductsCategoryPage({ config, session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';

  const [catalog, setCatalog] = useState(() => loadCatalog());
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get('filter') || 'all'
  );
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState('');

  // Category modal state (Code & Description)
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState(null);
  const [catForm, setCatForm] = useState({
    name: '',
    code: '',
    description: '',
  });

  // Product modal state (batch stock, prices, and expiry are entered during billing)
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    categoryInput: DEFAULT_CATEGORIES[0].name,
    brandInput: '',
    manufacturerInput: '',
    hsn: '',
    gstRate: 18,
    lowestLevel: 10,
    active: true,
  });

  useEffect(() => {
    const paramFilter = searchParams.get('filter');
    if (paramFilter) {
      setStatusFilter(paramFilter);
    }
  }, [searchParams]);

  useEffect(() => {
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    } catch {
      // Ignore storage quota errors
    }
  }, [catalog]);

  const showFeedback = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3000);
  };

  const categoryMap = useMemo(() => {
    const map = new Map();
    for (const c of catalog.categories) {
      map.set(c.id, c);
    }
    return map;
  }, [catalog.categories]);

  const categoryStats = useMemo(() => {
    return catalog.categories.map((cat) => {
      const productCount = catalog.products.filter(
        (p) => p.categoryId === cat.id
      ).length;
      return {
        ...cat,
        productCount,
      };
    });
  }, [catalog]);

  const summary = useMemo(() => {
    const activeProducts = catalog.products.filter((p) => p.active !== false).length;
    const highThresholdCount = catalog.products.filter(
      (p) => Number(p.lowestLevel ?? 0) >= 30
    ).length;
    return {
      categories: catalog.categories.length,
      products: catalog.products.length,
      activeProducts,
      highThresholdCount,
    };
  }, [catalog]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      const status = getProductStatus(p);
      if (statusFilter === 'low_stock' && status.key !== 'low_stock') return false;
      if (statusFilter === 'active' && p.active === false) return false;
      if (!q) return true;
      const catName = categoryMap.get(p.categoryId)?.name || '';
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.hsn || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.manufacturer || '').toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }, [catalog.products, selectedCategoryId, statusFilter, search, categoryMap]);

  const openCreateCategory = () => {
    setEditingCatId(null);
    setCatForm({ name: '', code: '', description: '' });
    setCatModalOpen(true);
  };

  const openEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setCatForm({
      name: cat.name,
      code: cat.code,
      description: cat.description || '',
    });
    setCatModalOpen(true);
  };

  const saveCategory = (e) => {
    e.preventDefault();
    const code = (catForm.code || '').trim().toUpperCase();
    const description = (catForm.description || '').trim();
    const name = (catForm.name || code || description).trim();
    if (!code && !description) return;

    const finalCode = code || makeCode(name);
    const finalName = catForm.name.trim() || finalCode;

    if (editingCatId) {
      setCatalog((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === editingCatId
            ? { ...c, name: finalName, code: finalCode, description }
            : c
        ),
      }));
      showFeedback(`Updated category "${finalCode}".`);
    } else {
      const id = `cat-${Date.now()}`;
      setCatalog((prev) => ({
        ...prev,
        categories: [
          ...prev.categories,
          { id, name: finalName, code: finalCode, description },
        ],
      }));
      appendInventoryNotification({
        docNo: `CAT-${finalCode}`,
        title: `Category ${finalCode} created`,
        detail: description || 'Inventory category',
        createdBy: actor,
      });
      showFeedback(`Created category "${finalCode}".`);
    }
    setCatModalOpen(false);
  };

  const deleteCategory = (catId) => {
    const inUse = catalog.products.some((p) => p.categoryId === catId);
    if (inUse) {
      showFeedback('Cannot delete a category that still has products assigned.');
      return;
    }
    setCatalog((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
    }));
    if (selectedCategoryId === catId) {
      setSelectedCategoryId('all');
    }
    showFeedback('Category deleted.');
  };

  const openCreateProduct = () => {
    setEditingProdId(null);
    const activeCat =
      selectedCategoryId !== 'all'
        ? categoryMap.get(selectedCategoryId)?.name || ''
        : catalog.categories[0]?.name || '';
    setProdForm({
      name: '',
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: `890${Math.floor(100000000 + Math.random() * 900000000)}`,
      categoryInput: activeCat,
      brandInput: '',
      manufacturerInput: '',
      hsn: '30049099',
      gstRate: 18,
      lowestLevel: 10,
      active: true,
    });
    setProdModalOpen(true);
  };

  const openEditProduct = (product) => {
    setEditingProdId(product.id);
    const catName = categoryMap.get(product.categoryId)?.name || '';
    setProdForm({
      name: product.name || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      categoryInput: catName,
      brandInput: product.brand || '',
      manufacturerInput: product.manufacturer || '',
      hsn: product.hsn || '',
      gstRate: product.gstRate ?? 18,
      lowestLevel: product.lowestLevel ?? 10,
      active: product.active !== false,
    });
    setProdModalOpen(true);
  };

  const saveProduct = (e) => {
    e.preventDefault();
    const name = prodForm.name.trim();
    if (!name) return;

    const sku = (prodForm.sku || `SKU-${Date.now().toString().slice(-4)}`)
      .trim()
      .toUpperCase();
    const barcode = (prodForm.barcode || '').trim();
    const hsn = (prodForm.hsn || '').trim();
    const gstRate = Math.max(0, Number(prodForm.gstRate) || 0);
    const lowestLevel = Math.max(0, Number(prodForm.lowestLevel) || 0);

    const catNameInput = (prodForm.categoryInput || 'General').trim();
    const brandInput = (prodForm.brandInput || 'Generic').trim();
    const manufacturerInput = (prodForm.manufacturerInput || brandInput).trim();

    const autoCreated = [];
    let nextCategories = [...catalog.categories];
    let nextBrands = [...catalog.brands];
    let nextManufacturers = [...catalog.manufacturers];

    let matchedCategory = nextCategories.find(
      (c) =>
        c.name.toLowerCase() === catNameInput.toLowerCase() ||
        c.code.toLowerCase() === catNameInput.toLowerCase()
    );
    if (!matchedCategory) {
      const code = makeCode(catNameInput);
      matchedCategory = {
        id: `cat-${Date.now()}`,
        name: catNameInput,
        code,
        description: `Auto-created for ${name}`,
      };
      nextCategories = [...nextCategories, matchedCategory];
      autoCreated.push(`Category "${catNameInput}"`);
    }

    if (
      brandInput &&
      !nextBrands.some((b) => b.toLowerCase() === brandInput.toLowerCase())
    ) {
      nextBrands = [...nextBrands, brandInput];
      autoCreated.push(`Brand "${brandInput}"`);
    }

    if (
      manufacturerInput &&
      !nextManufacturers.some(
        (m) => m.toLowerCase() === manufacturerInput.toLowerCase()
      )
    ) {
      nextManufacturers = [...nextManufacturers, manufacturerInput];
      autoCreated.push(`Manufacturer "${manufacturerInput}"`);
    }

    const productPayload = {
      name,
      sku,
      barcode,
      categoryId: matchedCategory.id,
      brand: brandInput,
      manufacturer: manufacturerInput,
      hsn,
      gstRate,
      lowestLevel,
      active: true,
    };

    if (editingProdId) {
      setCatalog({
        categories: nextCategories,
        brands: nextBrands,
        manufacturers: nextManufacturers,
        products: catalog.products.map((p) =>
          p.id === editingProdId ? { ...productPayload, id: editingProdId } : p
        ),
      });
      showFeedback(
        autoCreated.length
          ? `Updated "${name}" & auto-created ${autoCreated.join(', ')}.`
          : `Updated product "${name}".`
      );
    } else {
      const newProduct = { ...productPayload, id: `p-${Date.now()}` };
      setCatalog({
        categories: nextCategories,
        brands: nextBrands,
        manufacturers: nextManufacturers,
        products: [newProduct, ...catalog.products],
      });
      appendInventoryNotification({
        docNo: sku,
        title: `Product "${name}" added (${gstRate}% GST)`,
        detail: `${matchedCategory.name} · ${brandInput} · ${manufacturerInput} · HSN ${hsn || 'N/A'}`,
        createdBy: actor,
      });
      showFeedback(
        autoCreated.length
          ? `Added "${name}" & auto-created ${autoCreated.join(', ')}.`
          : `Added product "${name}".`
      );
    }

    setProdModalOpen(false);
  };

  const deleteProduct = (id) => {
    setCatalog((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
    showFeedback('Product deleted.');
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
            Stock, purchase/sale rates, and expiry are captured per billing entry.
          </p>
        </div>

        <div className="ims-pc-actions">
          <button
            type="button"
            onClick={openCreateCategory}
            className="ims-pc-btn-secondary"
          >
            <FolderPlus size={16} />
            <span>Add Category</span>
          </button>
          <button
            type="button"
            onClick={openCreateProduct}
            className="ims-pc-btn-primary"
          >
            <PackagePlus size={16} />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {feedback && <div className="ims-pc-toast">{feedback}</div>}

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
          <p className="ims-pc-stat-label">Active Masters</p>
          <p className="ims-pc-stat-value">{summary.activeProducts}</p>
        </div>
        <div className="ims-pc-stat">
          <p className="ims-pc-stat-label">Lowest Level ≥ 30</p>
          <p className="ims-pc-stat-value">{summary.highThresholdCount}</p>
        </div>
      </div>

      <div className="ims-pc-layout">
        <aside className="ims-pc-card">
          <div className="ims-pc-card-head">
            <span className="ims-pc-card-title ims-inline-head">
              <Layers size={15} />
              <span>Categories</span>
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
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedCategoryId(cat.id);
                    }
                  }}
                >
                  <div className="ims-cat-info">
                    <div className="ims-cat-name">
                      {cat.code} <span className="ims-cat-code">· {cat.name}</span>
                    </div>
                    <div className="ims-cat-meta">
                      {cat.description || 'No description'}
                    </div>
                  </div>

                  <div
                    className="ims-cat-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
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

        <div className="ims-pc-card">
          <div className="ims-pc-toolbar">
            <div className="ims-pc-pills">
              {[
                { key: 'all', label: 'All' },
                { key: 'active', label: 'Active' },
                { key: 'low_stock', label: 'Threshold ≥ 30' },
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
                placeholder="Search SKU, barcode, HSN, brand..."
                className="ims-pc-search"
              />
            </div>
          </div>

          <div className="ims-table-wrap">
            <table className="ims-table">
              <thead>
                <tr>
                  <th>Product / SKU / Barcode</th>
                  <th>Category</th>
                  <th>Brand / Manufacturer</th>
                  <th>HSN / GST</th>
                  <th>Lowest Level</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="ims-table-empty">
                      No products found for the current selection.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const status = getProductStatus(p);
                    const cat = categoryMap.get(p.categoryId);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="ims-prod-name">{p.name}</div>
                          <div className="ims-mono">{p.sku}</div>
                          <div className="ims-prod-brand">
                            BC: {p.barcode || '—'}
                          </div>
                        </td>
                        <td>
                          <div className="ims-prod-name">
                            {cat?.name || 'Uncategorized'}
                          </div>
                          <div className="ims-prod-brand">{cat?.code || '—'}</div>
                        </td>
                        <td>
                          <div className="ims-prod-name">{p.brand || 'Generic'}</div>
                          <div className="ims-prod-brand">
                            {p.manufacturer || '—'}
                          </div>
                        </td>
                        <td>
                          <div className="ims-mono">{p.hsn || '—'}</div>
                          <div className="ims-prod-sell">{p.gstRate ?? 0}% GST</div>
                        </td>
                        <td>
                          <span className="ims-prod-stock">
                            {p.lowestLevel ?? 0}
                          </span>
                        </td>
                        <td>
                          <span className={`ims-status-badge ${status.cls}`}>
                            {status.label}
                          </span>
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

      {catModalOpen && (
        <div className="ims-modal-backdrop" onClick={() => setCatModalOpen(false)}>
          <div className="ims-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-modal-head">
              <h2 className="ims-pc-card-title">
                {editingCatId ? 'Edit Category' : 'Create Category'}
              </h2>
              <button
                type="button"
                className="ims-icon-mini-btn"
                onClick={() => setCatModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={saveCategory}>
              <div className="ims-form-grid">
                <div className="ims-field">
                  <label>Category Code *</label>
                  <input
                    type="text"
                    required
                    value={catForm.code}
                    onChange={(e) =>
                      setCatForm((prev) => ({ ...prev, code: e.target.value }))
                    }
                    placeholder="e.g. TAB, SYR, DEV"
                  />
                </div>
                <div className="ims-field">
                  <label>Category Name (optional)</label>
                  <input
                    type="text"
                    value={catForm.name}
                    onChange={(e) =>
                      setCatForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Defaults to code if blank"
                  />
                </div>
                <div className="ims-field is-full">
                  <label>Description *</label>
                  <textarea
                    rows={3}
                    required
                    value={catForm.description}
                    onChange={(e) =>
                      setCatForm((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Describe this category"
                  />
                </div>
              </div>

              <div className="ims-modal-footer">
                <button
                  type="button"
                  className="ims-pc-btn-secondary"
                  onClick={() => setCatModalOpen(false)}
                >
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

      {prodModalOpen && (
        <div className="ims-modal-backdrop" onClick={() => setProdModalOpen(false)}>
          <div className="ims-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-modal-head">
              <h2 className="ims-pc-card-title">
                {editingProdId ? 'Edit Product' : 'Create Product'}
              </h2>
              <button
                type="button"
                className="ims-icon-mini-btn"
                onClick={() => setProdModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <div className="ims-form-grid">
                <div className="ims-field">
                  <label>Product Name *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="e.g. Amoxicillin 500mg"
                  />
                </div>
                <div className="ims-field">
                  <label>SKU *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.sku}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, sku: e.target.value }))
                    }
                    placeholder="e.g. SKU-AMX-500"
                  />
                </div>
                <div className="ims-field">
                  <label>Barcode</label>
                  <input
                    type="text"
                    value={prodForm.barcode}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, barcode: e.target.value }))
                    }
                    placeholder="Scan or enter barcode"
                  />
                </div>
                <div className="ims-field">
                  <label>Category (auto-creates if new) *</label>
                  <input
                    type="text"
                    list="ims-category-options"
                    required
                    value={prodForm.categoryInput}
                    onChange={(e) =>
                      setProdForm((prev) => ({
                        ...prev,
                        categoryInput: e.target.value,
                      }))
                    }
                    placeholder="Select or type category"
                  />
                  <datalist id="ims-category-options">
                    {catalog.categories.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div className="ims-field">
                  <label>Brand (auto-creates if new)</label>
                  <input
                    type="text"
                    list="ims-brand-options"
                    value={prodForm.brandInput}
                    onChange={(e) =>
                      setProdForm((prev) => ({
                        ...prev,
                        brandInput: e.target.value,
                      }))
                    }
                    placeholder="Select or type brand"
                  />
                  <datalist id="ims-brand-options">
                    {catalog.brands.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div className="ims-field">
                  <label>Manufacturer (auto-creates if new)</label>
                  <input
                    type="text"
                    list="ims-manufacturer-options"
                    value={prodForm.manufacturerInput}
                    onChange={(e) =>
                      setProdForm((prev) => ({
                        ...prev,
                        manufacturerInput: e.target.value,
                      }))
                    }
                    placeholder="Select or type manufacturer"
                  />
                  <datalist id="ims-manufacturer-options">
                    {catalog.manufacturers.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div className="ims-field">
                  <label>HSN Code</label>
                  <input
                    type="text"
                    value={prodForm.hsn}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, hsn: e.target.value }))
                    }
                    placeholder="e.g. 30049099"
                  />
                </div>
                <div className="ims-field">
                  <label>GST Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="28"
                    step="0.1"
                    value={prodForm.gstRate}
                    onChange={(e) =>
                      setProdForm((prev) => ({ ...prev, gstRate: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-field is-full">
                  <label>Lowest Level (Reorder Alert)</label>
                  <input
                    type="number"
                    min="0"
                    value={prodForm.lowestLevel}
                    onChange={(e) =>
                      setProdForm((prev) => ({
                        ...prev,
                        lowestLevel: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="ims-modal-footer">
                <button
                  type="button"
                  className="ims-pc-btn-secondary"
                  onClick={() => setProdModalOpen(false)}
                >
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