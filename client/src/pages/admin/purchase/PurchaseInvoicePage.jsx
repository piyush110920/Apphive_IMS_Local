import { useEffect, useMemo, useState } from 'react';
import {
  FilePlus2,
  Search,
  CheckCircle2,
  Pencil,
  Trash2,
  X,
  Plus,
  ArrowRight,
  ArrowLeft,
  Building2,
  PackagePlus,
} from 'lucide-react';
import '../../../styles/purchase-invoice.css';

const PI_STORAGE_KEY = 'apphive_ims_purchase_invoices_v1';
const PO_STORAGE_KEY = 'apphive_ims_purchase_orders_v1';
const SUPPLIERS_STORAGE_KEY = 'apphive_ims_suppliers_v1';
const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const BATCH_STORAGE_KEY = 'apphive_ims_sales_batches_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

function sanitizeHexColor(value, fallback) {
  const raw = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

function readLocalThemeConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function resolveThemeVars(config, backendTheme) {
  const localCfg = readLocalThemeConfig();
  const merged = {
    ...localCfg,
    ...(config || {}),
    ...(backendTheme || {}),
  };
  const primary = sanitizeHexColor(
    merged.primaryColor || merged.theme?.primaryColor || merged.brandColor,
    '#0f172a'
  );
  const accent = sanitizeHexColor(
    merged.accentColor ||
      merged.ctaColor ||
      merged.theme?.accentColor ||
      merged.theme?.ctaColor ||
      merged.secondaryColor,
    '#f59e0b'
  );
  const accentDark = sanitizeHexColor(
    merged.accentDarkColor || merged.theme?.accentDarkColor,
    accent
  );

  return {
    '--ims-primary': primary,
    '--ims-accent': accent,
    '--ims-accent-dark': accentDark,
  };
}

function safeReadArray(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCatalog() {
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

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

function makeCode(label) {
  const clean = String(label || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return (clean.slice(0, 3) || 'CAT').padEnd(3, 'X');
}

function createEmptyRow(idx = 0) {
  return {
    id: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    productId: '',
    sku: '',
    productName: '',
    hsn: '-',
    orderedQty: 0,
    billedQty: 0,
    freeScheme: 0,
    purchaseRate: 0,
    retailMrp: 0,
    discount: 0,
    discountType: '%',
    gstRate: 0,
    unit: 'PCS',
    batchNo: '',
    expiryDate: '',
  };
}

function computeRowMetrics(row) {
  const qty = Number(row.billedQty ?? row.receivedQty ?? row.orderedQty ?? 0) || 0;
  const rate = Number(row.purchaseRate ?? row.unitAmount ?? 0) || 0;
  const mrp = Number(row.retailMrp ?? 0) || 0;
  const disc = Number(row.discount ?? 0) || 0;
  const gstRate = Number(row.gstRate ?? 0) || 0;

  const gross = qty * rate;
  const discAmt =
    row.discountType === '₹' ? Math.min(gross, disc) : (gross * disc) / 100;
  const taxableNet = Math.max(0, gross - discAmt);
  const gstAmt = (taxableNet * gstRate) / 100;
  const lineTotal = taxableNet + gstAmt;

  const marginPct =
    mrp > 0 && rate > 0 ? (((mrp - rate) / mrp) * 100).toFixed(1) : '—';

  return { taxableNet, gstAmt, lineTotal, marginPct };
}

function computeDraftTotals(rows = []) {
  let taxableNet = 0;
  let gstAmount = 0;
  let totalAmount = 0;
  for (const r of rows) {
    const m = computeRowMetrics(r);
    taxableNet += m.taxableNet;
    gstAmount += m.gstAmt;
    totalAmount += m.lineTotal;
  }
  return {
    taxableNet: Math.round(taxableNet),
    gstAmount: Math.round(gstAmount),
    totalAmount: Math.round(totalAmount),
  };
}

function appendPiLog(docNo, title, detail, actor) {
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
        to: '/admin/purchase/purchase-invoice',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function PurchaseInvoicePage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [invoices, setInvoices] = useState(() => safeReadArray(PI_STORAGE_KEY));
  const [suppliers, setSuppliers] = useState(() => safeReadArray(SUPPLIERS_STORAGE_KEY));
  const [catalog, setCatalog] = useState(() => loadCatalog());

  const [filter, setFilter] = useState('all'); // all | pending | delivered
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  // Unified 2-step Procurement Editor (works for New PI AND Ordered/Pending PI)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [step, setStep] = useState(1); // 1 = Items Table, 2 = Supplier & Verification
  const [docNo, setDocNo] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [rows, setRows] = useState([createEmptyRow(0)]);
  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('delivered'); // delivered | pending

  // Floating autocomplete state for active row
  const [activeSuggestRowId, setActiveSuggestRowId] = useState(null);
  const [suggestRect, setSuggestRect] = useState(null);

  // Pop-up modal for unlisted Product
  const [prodPopupRowId, setProdPopupRowId] = useState(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    categoryInput: 'Tablets',
    brandInput: '',
    manufacturerInput: '',
    hsn: '30049099',
    gstRate: 18,
    lowestLevel: 10,
  });

  // Pop-up modal for unlisted Supplier
  const [supPopupOpen, setSupPopupOpen] = useState(false);
  const [supForm, setSupForm] = useState({
    name: '',
    gstin: '',
    phone: '',
    email: '',
    address: '',
    gstState: 'Maharashtra (27)',
    licenseNumber: '',
    other: '',
  });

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
            try {
              const prev = readLocalThemeConfig();
              localStorage.setItem(
                CONFIG_STORAGE_KEY,
                JSON.stringify({ ...prev, ...themeObj })
              );
            } catch {
              // Ignore storage errors
            }
            break;
          }
        } catch {
          // Fallback to local config when backend is offline
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const persistInvoices = (next) => {
    setInvoices(next);
    try {
      localStorage.setItem(PI_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistSuppliers = (next) => {
    setSuppliers(next);
    try {
      localStorage.setItem(SUPPLIERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistCatalog = (next) => {
    setCatalog(next);
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === PI_STORAGE_KEY) setInvoices(safeReadArray(PI_STORAGE_KEY));
      if (e.key === SUPPLIERS_STORAGE_KEY) setSuppliers(safeReadArray(SUPPLIERS_STORAGE_KEY));
      if (e.key === CATALOG_STORAGE_KEY) setCatalog(loadCatalog());
    };
    const onScrollOrClick = () => {
      setActiveSuggestRowId(null);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('scroll', onScrollOrClick, true);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('scroll', onScrollOrClick, true);
    };
  }, []);

  const openNewProcurement = () => {
    setEditingInvoiceId(null);
    setStep(1);
    setDocNo(`GRN-${Math.floor(100000 + Math.random() * 900000)}`);
    setSupplierInvoiceNo('');
    setRows([createEmptyRow(0)]);
    setSupplierName('');
    setSupplierGstin('');
    setSupplierPhone('');
    setDeliveryMode('delivered');
    setEditorOpen(true);
  };

  const openExistingInvoice = (inv) => {
    setEditingInvoiceId(inv.id);
    setStep(1);
    setDocNo(inv.invoiceNo);
    setSupplierInvoiceNo(inv.supplierInvoiceNo || inv.invoiceNo || '');
    setSupplierName(inv.supplierName || '');
    setSupplierGstin(inv.supplierGstin || '');
    setSupplierPhone(inv.supplierPhone || '');
    setDeliveryMode(inv.deliveryStatus === 'delivered' ? 'delivered' : 'pending');

    const mappedRows = (inv.items || []).map((it, i) => ({
      id: it.id || `row-${i}`,
      productId: it.productId || '',
      sku: it.sku || '',
      productName: it.productName || '',
      hsn: it.hsn || '-',
      orderedQty: Number(it.orderedQty ?? it.billedQty ?? 0) || 0,
      billedQty: Number(it.receivedQty ?? it.billedQty ?? it.orderedQty ?? 0) || 0,
      freeScheme: Number(it.freeScheme ?? 0) || 0,
      purchaseRate: Number(it.purchaseRate ?? it.unitAmount ?? 0) || 0,
      retailMrp: Number(it.retailMrp ?? 0) || 0,
      discount: Number(it.discount ?? 0) || 0,
      discountType: it.discountType || '%',
      gstRate: Number(it.gstRate ?? 0) || 0,
      unit: it.unit || 'PCS',
      batchNo: it.batchNo || '',
      expiryDate: it.expiryDate || '',
    }));
    setRows(mappedRows.length ? mappedRows : [createEmptyRow(0)]);
    setEditorOpen(true);
  };

  const updateRow = (rowId, patch) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
  };

  const selectCatalogProductForRow = (rowId, prod) => {
    updateRow(rowId, {
      productId: prod.id,
      sku: prod.sku || '',
      productName: prod.name,
      hsn: prod.hsn || '-',
      gstRate: Number(prod.gstRate ?? 0) || 0,
      billedQty: 1,
    });
    setActiveSuggestRowId(null);
  };

  const openNewProductPopupForRow = (row) => {
    setActiveSuggestRowId(null);
    setProdPopupRowId(row.id);
    setProdForm({
      name: row.productName || '',
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: `890${Math.floor(100000000 + Math.random() * 900000000)}`,
      categoryInput: catalog.categories[0]?.name || 'Tablets',
      brandInput: '',
      manufacturerInput: '',
      hsn: '30049099',
      gstRate: 18,
      lowestLevel: 10,
    });
  };

  const handleSaveProductPopup = (e) => {
    e.preventDefault();
    const cleanName = prodForm.name.trim();
    if (!cleanName) return;

    let nextCategories = [...catalog.categories];
    const catInput = (prodForm.categoryInput || 'General').trim();
    let matchedCat = nextCategories.find(
      (c) => c.name.toLowerCase() === catInput.toLowerCase()
    );
    if (!matchedCat) {
      matchedCat = {
        id: `cat-${Date.now()}`,
        name: catInput,
        code: makeCode(catInput),
        description: `Auto-created from Purchase Invoice ${docNo}`,
      };
      nextCategories = [...nextCategories, matchedCat];
    }

    const brandInput = (prodForm.brandInput || 'Generic').trim();
    const nextBrands =
      brandInput &&
      !catalog.brands.some(
        (b) => (typeof b === 'string' ? b : b.name).toLowerCase() === brandInput.toLowerCase()
      )
        ? [...catalog.brands, brandInput]
        : catalog.brands;

    const mfrInput = (prodForm.manufacturerInput || brandInput).trim();
    const nextManufacturers =
      mfrInput &&
      !catalog.manufacturers.some(
        (m) => (typeof m === 'string' ? m : m.name).toLowerCase() === mfrInput.toLowerCase()
      )
        ? [...catalog.manufacturers, mfrInput]
        : catalog.manufacturers;

    const newProd = {
      id: `p-${Date.now()}`,
      name: cleanName,
      sku: (prodForm.sku || `SKU-${Date.now().toString().slice(-4)}`).trim().toUpperCase(),
      barcode: prodForm.barcode.trim(),
      categoryId: matchedCat.id,
      brand: brandInput,
      manufacturer: mfrInput,
      hsn: prodForm.hsn.trim(),
      gstRate: Number(prodForm.gstRate) || 18,
      lowestLevel: Number(prodForm.lowestLevel) || 10,
      active: true,
    };

    persistCatalog({
      categories: nextCategories,
      brands: nextBrands,
      manufacturers: nextManufacturers,
      products: [newProd, ...(catalog.products || [])],
    });

    if (prodPopupRowId) {
      selectCatalogProductForRow(prodPopupRowId, newProd);
    }
    setProdPopupRowId(null);
    showToast(`Added "${cleanName}" to catalog & fetched HSN ${newProd.hsn || '—'}.`);
  };

  const activeSuggestRow = useMemo(
    () => rows.find((r) => r.id === activeSuggestRowId) || null,
    [rows, activeSuggestRowId]
  );

  const suggestions = useMemo(() => {
    if (!activeSuggestRow) return [];
    const q = String(activeSuggestRow.productName || '').trim().toLowerCase();
    const list = catalog.products || [];
    if (!q) return list.slice(0, 20);
    const prefix = [];
    const sub = [];
    for (const p of list) {
      const n = String(p.name || '').toLowerCase();
      const s = String(p.sku || '').toLowerCase();
      const b = String(p.barcode || '').toLowerCase();
      if (n.startsWith(q) || s.startsWith(q) || b.startsWith(q)) prefix.push(p);
      else if (n.includes(q) || s.includes(q) || b.includes(q)) sub.push(p);
      if (prefix.length >= 30) break;
    }
    return [...prefix, ...sub].slice(0, 30);
  }, [catalog.products, activeSuggestRow]);

  const draftTotals = useMemo(() => computeDraftTotals(rows), [rows]);

  const handleProceedToSupplier = () => {
    const validRows = rows.filter((r) => String(r.productName || '').trim());
    if (!validRows.length) {
      showToast('Add at least one product line before proceeding.');
      return;
    }
    setStep(2);
  };

  const findExistingSupplier = (name) => {
    const q = String(name || '').trim().toLowerCase();
    if (!q) return null;
    return suppliers.find((s) => String(s.name || '').trim().toLowerCase() === q) || null;
  };

  const commitInvoice = (overrideSupplier = null) => {
    const cleanSup = (overrideSupplier?.name || supplierName).trim();
    if (!cleanSup) {
      showToast('Select or add a supplier.');
      return;
    }

    const cleanRows = rows.filter((r) => String(r.productName || '').trim());
    const totals = computeDraftTotals(cleanRows);
    const nowLabel = new Date().toLocaleString('en-IN');
    const isDelivered = deliveryMode === 'delivered';

    const serializedItems = cleanRows.map((r) => ({
      id: r.id,
      productId: r.productId,
      sku: r.sku || 'SKU-PI',
      productName: r.productName,
      hsn: r.hsn,
      orderedQty: r.orderedQty || r.billedQty,
      receivedQty: r.billedQty,
      billedQty: r.billedQty,
      freeScheme: r.freeScheme,
      purchaseRate: r.purchaseRate,
      unitAmount: r.purchaseRate,
      retailMrp: r.retailMrp,
      discount: r.discount,
      discountType: r.discountType,
      gstRate: r.gstRate,
      unit: r.unit,
      batchNo: r.batchNo,
      expiryDate: r.expiryDate,
    }));

    const existing = editingInvoiceId
      ? invoices.find((i) => i.id === editingInvoiceId)
      : null;

    const record = {
      id: existing?.id || `pi-${Date.now()}`,
      invoiceNo: existing?.invoiceNo || docNo || `PI-${Date.now().toString().slice(-5)}`,
      poNo: existing?.poNo || 'DIRECT-GRN',
      supplierInvoiceNo: supplierInvoiceNo.trim() || docNo,
      supplierName: cleanSup,
      supplierGstin: overrideSupplier?.gstin || supplierGstin || existing?.supplierGstin || '',
      supplierPhone: overrideSupplier?.phone || supplierPhone || existing?.supplierPhone || '',
      orderStatus: isDelivered ? 'delivered' : 'ordered',
      deliveryStatus: isDelivered ? 'delivered' : 'pending',
      orderedAt: existing?.orderedAt || nowLabel,
      deliveredAt: isDelivered ? nowLabel : '',
      orderedBy: existing?.orderedBy || actor,
      subtotal: totals.taxableNet,
      gstAmount: totals.gstAmount,
      totalAmount: totals.totalAmount,
      items: serializedItems,
    };

    const nextInvoices = existing
      ? invoices.map((i) => (i.id === existing.id ? record : i))
      : [record, ...invoices];
    persistInvoices(nextInvoices);

    if (isDelivered) {
      try {
        const existingBatches = safeReadArray(BATCH_STORAGE_KEY);
        const batchAdds = serializedItems
          .filter((it) => it.expiryDate)
          .map((it, idx) => ({
            id: `pi-batch-${record.invoiceNo}-${idx}-${Date.now()}`,
            invoiceNo: record.invoiceNo,
            sku: it.sku,
            productName: it.productName,
            category: 'Purchase Delivery',
            batchNo: it.batchNo || `B-${idx + 1}`,
            expiryDate: it.expiryDate,
            qty: Number(it.billedQty || 1) || 1,
            rate: Number(it.purchaseRate || 0) || 0,
            addedBy: `${cleanSup} (${actor})`,
            source: 'Purchase Invoice',
          }));
        if (batchAdds.length) {
          localStorage.setItem(
            BATCH_STORAGE_KEY,
            JSON.stringify([...batchAdds, ...existingBatches])
          );
        }
      } catch {
        // Ignore
      }

      try {
        const poLines = safeReadArray(PO_STORAGE_KEY);
        if (poLines.length) {
          const nextPo = poLines.map((line) =>
            line.linkedInvoiceNo === record.invoiceNo
              ? { ...line, status: 'delivered' }
              : line
          );
          localStorage.setItem(PO_STORAGE_KEY, JSON.stringify(nextPo));
        }
      } catch {
        // Ignore
      }
    }

    appendPiLog(
      record.invoiceNo,
      `Purchase Invoice ${record.invoiceNo} ${isDelivered ? 'delivered' : 'saved as pending'}`,
      `${cleanSup} · ${serializedItems.length} items · ${formatINR(totals.totalAmount)}`,
      actor
    );

    setEditorOpen(false);
    showToast(
      `Saved ${record.invoiceNo} (${isDelivered ? 'Delivered' : 'Ordered / Pending'}).`
    );
  };

  const handleSaveStep2 = (e) => {
    e.preventDefault();
    const found = findExistingSupplier(supplierName);
    if (found) {
      setSupplierGstin(found.gstin || '');
      setSupplierPhone(found.phone || '');
      commitInvoice(found);
      return;
    }

    setSupForm({
      name: supplierName.trim(),
      gstin: '',
      phone: '',
      email: '',
      address: '',
      gstState: 'Maharashtra (27)',
      licenseNumber: '',
      other: 'Added from Purchase Invoice',
    });
    setSupPopupOpen(true);
  };

  const handleSaveSupplierPopup = (e) => {
    e.preventDefault();
    const cleanName = supForm.name.trim();
    if (!cleanName) return;

    const created = {
      id: `sup-${Date.now()}`,
      ...supForm,
      name: cleanName,
      gstin: supForm.gstin.trim().toUpperCase(),
      licenseNumber: supForm.licenseNumber.trim().toUpperCase(),
      source: 'manual',
      linkedInvoice: docNo,
    };
    persistSuppliers([created, ...suppliers]);
    setSupplierName(created.name);
    setSupplierGstin(created.gstin);
    setSupplierPhone(created.phone);
    setSupPopupOpen(false);
    showToast(`Added supplier "${cleanName}" & saving invoice...`);
    commitInvoice(created);
  };

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (filter === 'pending' && inv.deliveryStatus === 'delivered') return false;
      if (filter === 'delivered' && inv.deliveryStatus !== 'delivered') return false;
      if (!q) return true;
      return (
        String(inv.invoiceNo || '').toLowerCase().includes(q) ||
        String(inv.poNo || '').toLowerCase().includes(q) ||
        String(inv.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, filter, search]);

  const stats = useMemo(() => {
    const pending = invoices.filter((i) => i.deliveryStatus !== 'delivered').length;
    const delivered = invoices.filter((i) => i.deliveryStatus === 'delivered').length;
    const spend = invoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
    return { total: invoices.length, pending, delivered, spend };
  }, [invoices]);

  return (
    <section className="ims-pi-page" style={themeStyle}>
      <div className="ims-pi-header">
        <div>
          <h1 className="ims-pi-title">Purchase Invoice</h1>
          <p className="ims-pi-subtitle">
            Add 10–50+ products in the Items Table first, then verify Supplier — or open Ordered/Pending bills.
          </p>
        </div>

        <div className="ims-pi-actions">
          <button
            type="button"
            onClick={openNewProcurement}
            className="ims-pi-btn-primary"
          >
            <FilePlus2 size={15} />
            <span>New Purchase Invoice</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-pi-toast">{toast}</div>}

      <div className="ims-pi-stats">
        <div className="ims-pi-stat">
          <p className="ims-pi-stat-label">Total Invoices</p>
          <p className="ims-pi-stat-value">{stats.total}</p>
        </div>
        <div className="ims-pi-stat">
          <p className="ims-pi-stat-label">Ordered / Pending</p>
          <p className="ims-pi-stat-value">{stats.pending}</p>
        </div>
        <div className="ims-pi-stat">
          <p className="ims-pi-stat-label">Delivered</p>
          <p className="ims-pi-stat-value">{stats.delivered}</p>
        </div>
        <div className="ims-pi-stat">
          <p className="ims-pi-stat-label">Total Spend</p>
          <p className="ims-pi-stat-value">{formatINR(stats.spend)}</p>
        </div>
      </div>

      <div className="ims-pi-card">
        <div className="ims-pi-toolbar">
          <div className="ims-pi-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'pending', label: 'Ordered / Pending' },
              { key: 'delivered', label: 'Delivered' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`ims-pi-pill ${filter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-pi-search-wrap">
            <Search size={14} className="ims-pi-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PI, GRN, supplier..."
              className="ims-pi-search"
            />
          </div>
        </div>

        <div className="ims-pi-table-wrap">
          <table className="ims-pi-table">
            <thead>
              <tr>
                <th>Invoice / Ref</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    No purchase invoices yet. Click New Purchase Invoice to add items.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isDelivered = inv.deliveryStatus === 'delivered';
                  return (
                    <tr key={inv.id}>
                      <td>
                        <div className="ims-pi-mono">{inv.invoiceNo}</div>
                        <div className="text-[11px] text-slate-500">
                          PO: {inv.poNo || '—'}
                        </div>
                      </td>
                      <td>
                        <div className="font-bold text-slate-900">{inv.supplierName}</div>
                        <div className="text-[11px] text-slate-500">
                          {inv.supplierGstin || 'GSTIN: —'}
                        </div>
                      </td>
                      <td>
                        {isDelivered ? (
                          <span className="ims-pi-badge is-delivered">Delivered</span>
                        ) : (
                          <>
                            <span className="ims-pi-badge is-ordered">Ordered</span>
                            <span className="ims-pi-badge is-pending">Pending</span>
                          </>
                        )}
                      </td>
                      <td className="font-semibold">{(inv.items || []).length} items</td>
                      <td className="font-bold">{formatINR(inv.totalAmount)}</td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openExistingInvoice(inv)}
                            className="ims-pi-btn-secondary"
                            style={{ padding: '6px 10px', fontSize: 11.5 }}
                          >
                            <Pencil size={13} />
                            <span>{isDelivered ? 'Open Bill' : 'Receive Bill'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              persistInvoices(invoices.filter((x) => x.id !== inv.id))
                            }
                            className="ims-pi-icon-btn is-danger"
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

      {/* 2-Step Inward Procurement Editor */}
      {editorOpen && (
        <div className="ims-pi-modal-backdrop" onClick={() => setEditorOpen(false)}>
          <div
            className="ims-pi-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-pi-modal-head">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 m-0">
                  Inward Inventory Procurement{' '}
                  <span className="ims-pi-doc-code">{docNo}</span>
                </h2>
                <div className="text-xs text-slate-500 mt-0.5">
                  {step === 1
                    ? 'Step 1: Input products, HSN (auto-fetched), valuations, margins, and batch expiry.'
                    : 'Step 2: Select or verify supplier & finalize delivery status.'}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="ims-pi-stepper">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className={`ims-pi-step ${step === 1 ? 'is-active' : ''}`}
                  >
                    1. Items Table ({rows.filter((r) => r.productName.trim()).length})
                  </button>
                  <button
                    type="button"
                    onClick={handleProceedToSupplier}
                    className={`ims-pi-step ${step === 2 ? 'is-active' : ''}`}
                  >
                    2. Supplier &amp; Verification
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="ims-pi-icon-btn"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {step === 1 ? (
              <>
                <div className="ims-pi-table-wrap">
                  <table className="ims-pi-table">
                    <thead>
                      <tr>
                        <th>Product Description</th>
                        <th>HSN Code</th>
                        <th>Billed Qty</th>
                        <th>Free Scheme</th>
                        <th>Purchase Rate</th>
                        <th>Retail MRP</th>
                        <th>Discount</th>
                        <th>GST Rate</th>
                        <th>Taxable Net</th>
                        <th>Unit</th>
                        <th>Margin</th>
                        <th>Batch / Expiry</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => {
                        const metrics = computeRowMetrics(row);
                        return (
                          <tr key={row.id}>
                            <td className="ims-pi-cell-suggest">
                              <input
                                type="text"
                                value={row.productName}
                                onFocus={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setSuggestRect({
                                    top: rect.bottom + 4,
                                    left: rect.left,
                                  });
                                  setActiveSuggestRowId(row.id);
                                }}
                                onChange={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setSuggestRect({
                                    top: rect.bottom + 4,
                                    left: rect.left,
                                  });
                                  updateRow(row.id, {
                                    productName: e.target.value,
                                    productId: '',
                                  });
                                  setActiveSuggestRowId(row.id);
                                }}
                                placeholder="Type letter to search catalog..."
                                className="ims-pi-row-input is-desc"
                              />
                            </td>
                            <td className="ims-pi-mono">{row.hsn || '-'}</td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                value={row.billedQty}
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    billedQty: Number(e.target.value) || 0,
                                  })
                                }
                                className="ims-pi-row-input is-num"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                value={row.freeScheme}
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    freeScheme: Number(e.target.value) || 0,
                                  })
                                }
                                className="ims-pi-row-input is-num"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.purchaseRate}
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    purchaseRate: Number(e.target.value) || 0,
                                  })
                                }
                                className="ims-pi-row-input is-rate"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.retailMrp}
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    retailMrp: Number(e.target.value) || 0,
                                  })
                                }
                                className="ims-pi-row-input is-rate"
                              />
                            </td>
                            <td>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.1"
                                  value={row.discount}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      discount: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="ims-pi-row-input"
                                  style={{ width: 54 }}
                                />
                                <select
                                  value={row.discountType}
                                  onChange={(e) =>
                                    updateRow(row.id, { discountType: e.target.value })
                                  }
                                  className="ims-pi-row-input"
                                  style={{ width: 46, padding: '0 4px' }}
                                >
                                  <option value="%">%</option>
                                  <option value="₹">₹</option>
                                </select>
                              </div>
                            </td>
                            <td className="ims-pi-mono">{row.gstRate}%</td>
                            <td className="ims-pi-mono">
                              {formatINR(metrics.taxableNet)}
                            </td>
                            <td>
                              <input
                                type="text"
                                value={row.unit}
                                onChange={(e) =>
                                  updateRow(row.id, { unit: e.target.value })
                                }
                                className="ims-pi-row-input is-unit"
                              />
                            </td>
                            <td className="ims-pi-mono">{metrics.marginPct}</td>
                            <td>
                              <div className="flex flex-col gap-1">
                                <input
                                  type="text"
                                  value={row.batchNo}
                                  onChange={(e) =>
                                    updateRow(row.id, { batchNo: e.target.value })
                                  }
                                  placeholder="Batch"
                                  className="ims-pi-row-input is-date"
                                  style={{ height: 26 }}
                                />
                                <input
                                  type="date"
                                  value={row.expiryDate}
                                  onChange={(e) =>
                                    updateRow(row.id, { expiryDate: e.target.value })
                                  }
                                  className="ims-pi-row-input is-date"
                                  style={{ height: 26 }}
                                />
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.length > 1
                                      ? prev.filter((x) => x.id !== row.id)
                                      : [createEmptyRow(idx)]
                                  )
                                }
                                className="ims-pi-icon-btn is-danger"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="ims-pi-modal-footer">
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) => [...prev, createEmptyRow(prev.length)])
                    }
                    className="ims-pi-btn-secondary"
                  >
                    <Plus size={15} />
                    <span>+ Add Product Line</span>
                  </button>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                        Estimated Total (incl. GST)
                      </div>
                      <div className="text-base font-extrabold text-slate-900">
                        {formatINR(draftTotals.totalAmount)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleProceedToSupplier}
                      className="ims-pi-btn-amber"
                    >
                      <span>Proceed to Supplier &amp; Summary</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveStep2}>
                <div className="ims-pi-form-grid">
                  <div className="ims-pi-field">
                    <label>Supplier Name (auto-popup if new) *</label>
                    <input
                      type="text"
                      list="ims-pi-suppliers-list"
                      required
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                      placeholder="Select or type supplier name"
                    />
                    <datalist id="ims-pi-suppliers-list">
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>

                  <div className="ims-pi-field">
                    <label>Supplier Bill / Invoice No.</label>
                    <input
                      type="text"
                      value={supplierInvoiceNo}
                      onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                      placeholder="e.g. SUP-INV-9921"
                    />
                  </div>

                  <div className="ims-pi-field">
                    <label>GSTIN No.</label>
                    <input
                      type="text"
                      value={supplierGstin}
                      onChange={(e) => setSupplierGstin(e.target.value)}
                      placeholder="Auto-filled if listed"
                    />
                  </div>

                  <div className="ims-pi-field">
                    <label>Delivery Status</label>
                    <select
                      value={deliveryMode}
                      onChange={(e) => setDeliveryMode(e.target.value)}
                    >
                      <option value="delivered">Mark as Delivered (Sync Expiry &amp; PO)</option>
                      <option value="pending">Keep Ordered / Pending</option>
                    </select>
                  </div>
                </div>

                <div className="ims-pi-modal-footer">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="ims-pi-btn-secondary"
                  >
                    <ArrowLeft size={15} />
                    <span>Back to Items Table</span>
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="text-xs font-bold text-slate-700">
                      Taxable: {formatINR(draftTotals.taxableNet)} · GST:{' '}
                      {formatINR(draftTotals.gstAmount)} · Total:{' '}
                      <strong className="text-slate-950 text-sm">
                        {formatINR(draftTotals.totalAmount)}
                      </strong>
                    </div>
                    <button type="submit" className="ims-pi-btn-primary">
                      <CheckCircle2 size={15} />
                      <span>
                        {deliveryMode === 'delivered'
                          ? 'Verify & Mark Delivered'
                          : 'Save Pending Bill'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Floating Autocomplete Menu */}
      {editorOpen && activeSuggestRow && suggestRect && (
        <div
          className="ims-pi-suggest-menu"
          style={{ top: suggestRect.top, left: suggestRect.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {suggestions.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectCatalogProductForRow(activeSuggestRow.id, p)}
              className="ims-pi-suggest-item"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{p.name}</div>
                <div className="ims-pi-mono text-slate-500">
                  {p.sku} · HSN {p.hsn || '—'} · {p.gstRate ?? 0}% GST
                </div>
              </div>
            </button>
          ))}

          {activeSuggestRow.productName.trim() && (
            <button
              type="button"
              onClick={() => openNewProductPopupForRow(activeSuggestRow)}
              className="ims-pi-suggest-item is-create"
            >
              <span className="font-bold text-blue-700 inline-flex items-center gap-1.5">
                <PackagePlus size={14} />
                Add &ldquo;{activeSuggestRow.productName.trim()}&rdquo; as New Product
              </span>
            </button>
          )}
        </div>
      )}

      {/* Unlisted Product Pop-up */}
      {prodPopupRowId && (
        <div
          className="ims-pi-modal-backdrop"
          onClick={() => setProdPopupRowId(null)}
        >
          <div
            className="ims-pi-modal is-narrow"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-pi-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0 inline-flex items-center gap-2">
                <PackagePlus size={16} />
                <span>New Product — Add Master Details</span>
              </h2>
              <button
                type="button"
                onClick={() => setProdPopupRowId(null)}
                className="ims-pi-icon-btn"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveProductPopup}>
              <div className="ims-pi-form-grid">
                <div className="ims-pi-field">
                  <label>Product Name *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>SKU *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.sku}
                    onChange={(e) => setProdForm((p) => ({ ...p, sku: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Barcode</label>
                  <input
                    type="text"
                    value={prodForm.barcode}
                    onChange={(e) => setProdForm((p) => ({ ...p, barcode: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Category (auto-creates if new)</label>
                  <input
                    type="text"
                    value={prodForm.categoryInput}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, categoryInput: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Brand</label>
                  <input
                    type="text"
                    value={prodForm.brandInput}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, brandInput: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Manufacturer</label>
                  <input
                    type="text"
                    value={prodForm.manufacturerInput}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, manufacturerInput: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-pi-field">
                  <label>HSN Code *</label>
                  <input
                    type="text"
                    required
                    value={prodForm.hsn}
                    onChange={(e) => setProdForm((p) => ({ ...p, hsn: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>GST Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="28"
                    value={prodForm.gstRate}
                    onChange={(e) => setProdForm((p) => ({ ...p, gstRate: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field is-full">
                  <label>Lowest Level</label>
                  <input
                    type="number"
                    min="0"
                    value={prodForm.lowestLevel}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, lowestLevel: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="ims-pi-modal-footer">
                <button
                  type="button"
                  onClick={() => setProdPopupRowId(null)}
                  className="ims-pi-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-pi-btn-primary">
                  Save &amp; Fill Row
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unlisted Supplier Pop-up */}
      {supPopupOpen && (
        <div className="ims-pi-modal-backdrop" onClick={() => setSupPopupOpen(false)}>
          <div
            className="ims-pi-modal is-narrow"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-pi-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0 inline-flex items-center gap-2">
                <Building2 size={16} />
                <span>New Supplier — Add Details</span>
              </h2>
              <button
                type="button"
                onClick={() => setSupPopupOpen(false)}
                className="ims-pi-icon-btn"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveSupplierPopup}>
              <div className="ims-pi-form-grid">
                <div className="ims-pi-field">
                  <label>Name *</label>
                  <input
                    type="text"
                    required
                    value={supForm.name}
                    onChange={(e) => setSupForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>GSTIN No.</label>
                  <input
                    type="text"
                    value={supForm.gstin}
                    onChange={(e) => setSupForm((p) => ({ ...p, gstin: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    value={supForm.phone}
                    onChange={(e) => setSupForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={supForm.email}
                    onChange={(e) => setSupForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>GST State</label>
                  <input
                    type="text"
                    value={supForm.gstState}
                    onChange={(e) => setSupForm((p) => ({ ...p, gstState: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field">
                  <label>Licence Number</label>
                  <input
                    type="text"
                    value={supForm.licenseNumber}
                    onChange={(e) =>
                      setSupForm((p) => ({ ...p, licenseNumber: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-pi-field is-full">
                  <label>Address</label>
                  <textarea
                    rows={2}
                    value={supForm.address}
                    onChange={(e) => setSupForm((p) => ({ ...p, address: e.target.value }))}
                  />
                </div>
                <div className="ims-pi-field is-full">
                  <label>Other</label>
                  <input
                    type="text"
                    value={supForm.other}
                    onChange={(e) => setSupForm((p) => ({ ...p, other: e.target.value }))}
                  />
                </div>
              </div>
              <div className="ims-pi-modal-footer">
                <button
                  type="button"
                  onClick={() => setSupPopupOpen(false)}
                  className="ims-pi-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-pi-btn-primary">
                  Save Supplier &amp; Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}