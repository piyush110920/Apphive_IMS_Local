import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  CheckSquare,
  Square,
  Send,
  Trash2,
  X,
  Building2,
  ArrowUpRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import '../../../styles/purchase-orders.css';

const PO_STORAGE_KEY = 'apphive_ims_purchase_orders_v1';
const PI_STORAGE_KEY = 'apphive_ims_purchase_invoices_v1';
const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const SUPPLIERS_STORAGE_KEY = 'apphive_ims_suppliers_v1';
const BATCH_STORAGE_KEY = 'apphive_ims_sales_batches_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

const DEFAULT_PO_LINES = [
  {
    id: 'po-1',
    poNo: 'PO-2026-0101',
    supplierName: 'MedLine Distributors',
    supplierGstin: '27AABCM4821K1Z5',
    supplierPhone: '+91 98230 11223',
    productId: 'p-1',
    sku: 'SKU-PCM-500',
    productName: 'Paracetamol 500mg Strip',
    qty: 50,
    status: 'non_ordered',
    checkedForOrder: true,
    createdBy: 'Admin',
    createdAt: 'Today',
    orderedAt: '',
    linkedInvoiceNo: '',
  },
  {
    id: 'po-2',
    poNo: 'PO-2026-0102',
    supplierName: 'MedLine Distributors',
    supplierGstin: '27AABCM4821K1Z5',
    supplierPhone: '+91 98230 11223',
    productId: 'p-2',
    sku: 'SKU-AZI-250',
    productName: 'Azithromycin 250mg Pack',
    qty: 25,
    status: 'non_ordered',
    checkedForOrder: true,
    createdBy: 'Admin',
    createdAt: 'Today',
    orderedAt: '',
    linkedInvoiceNo: '',
  },
  {
    id: 'po-3',
    poNo: 'PO-2026-0103',
    supplierName: 'Apex Surgicals & Pharma',
    supplierGstin: '27AADCA9921H1Z2',
    supplierPhone: '+91 98224 55678',
    productId: 'p-5',
    sku: 'SKU-OXI-01',
    productName: 'Digital Pulse Oximeter',
    qty: 12,
    status: 'non_ordered',
    checkedForOrder: true,
    createdBy: 'Admin',
    createdAt: 'Today',
    orderedAt: '',
    linkedInvoiceNo: '',
  },
];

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

function loadCatalogProducts() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.products) ? parsed.products : [];
  } catch {
    return [];
  }
}

function loadSuppliers() {
  return safeReadArray(SUPPLIERS_STORAGE_KEY);
}

function loadPoLines() {
  try {
    const raw = localStorage.getItem(PO_STORAGE_KEY);
    if (!raw) return DEFAULT_PO_LINES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_PO_LINES;
  } catch {
    return DEFAULT_PO_LINES;
  }
}

function buildSupplierLookup(invoices, batches, catalogProducts) {
  const bySku = new Map();
  const byName = new Map();

  const record = (sku, name, supplierName, priority) => {
    const cleanSup = String(supplierName || '').trim();
    if (!cleanSup) return;
    const skuKey = String(sku || '').trim().toLowerCase();
    const nameKey = String(name || '').trim().toLowerCase();

    if (skuKey) {
      const prev = bySku.get(skuKey);
      if (!prev || priority >= prev.priority) {
        bySku.set(skuKey, { supplierName: cleanSup, priority });
      }
    }
    if (nameKey) {
      const prev = byName.get(nameKey);
      if (!prev || priority >= prev.priority) {
        byName.set(nameKey, { supplierName: cleanSup, priority });
      }
    }
  };

  // Highest priority: invoices already delivered or ordered
  for (let i = invoices.length - 1; i >= 0; i -= 1) {
    const inv = invoices[i];
    const supName = inv?.supplierName || inv?.vendorName || inv?.supplier?.name;
    if (!supName) continue;
    const prio = inv?.deliveryStatus === 'delivered' ? 3 : 2;
    const items = Array.isArray(inv?.items) ? inv.items : [];
    for (const it of items) {
      record(it?.sku, it?.productName || it?.name, supName, prio);
    }
  }

  for (const b of batches) {
    record(b?.sku, b?.productName, b?.supplierName || b?.vendorName, 1);
  }

  for (const p of catalogProducts) {
    record(p?.sku, p?.name, p?.supplierName || p?.lastSupplier, 0);
  }

  return { bySku, byName };
}

function appendPoNotification(docNo, title, detail, actor) {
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
    // Ignore quota errors
  }
}

export default function PurchaseOrdersPage({ config, session }) {
  const navigate = useNavigate();
  const primaryColor = config?.primaryColor || '#0f172a';
  const actor = session?.username || 'Admin';
  const suggestBoxRef = useRef(null);

  const catalogProducts = useMemo(() => loadCatalogProducts(), []);
  const suppliersList = useMemo(() => loadSuppliers(), []);

  const [poLines, setPoLines] = useState(() => loadPoLines());
  const [purchaseInvoices, setPurchaseInvoices] = useState(() =>
    safeReadArray(PI_STORAGE_KEY)
  );
  const batches = useMemo(() => safeReadArray(BATCH_STORAGE_KEY), []);

  const [stageFilter, setStageFilter] = useState('non_ordered');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  // Searchable product autocomplete state (built for 10,000+ SKUs)
  const [productQuery, setProductQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestIndex, setActiveSuggestIndex] = useState(0);

  const [supplierName, setSupplierName] = useState(
    () => suppliersList[0]?.name || 'MedLine Distributors'
  );
  const [autoFetchedSupplier, setAutoFetchedSupplier] = useState('');
  const [qty, setQty] = useState(10);
  const [poNo, setPoNo] = useState(
    () => `PO-2026-${Math.floor(1100 + Math.random() * 8900)}`
  );

  const [activeSupplierKey, setActiveSupplierKey] = useState(null);

  const supplierLookup = useMemo(
    () => buildSupplierLookup(purchaseInvoices, batches, catalogProducts),
    [purchaseInvoices, batches, catalogProducts]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const persistPoLines = (next) => {
    setPoLines(next);
    try {
      localStorage.setItem(PO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistPurchaseInvoices = (next) => {
    setPurchaseInvoices(next);
    try {
      localStorage.setItem(PI_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === PO_STORAGE_KEY) setPoLines(loadPoLines());
      if (e.key === PI_STORAGE_KEY) setPurchaseInvoices(safeReadArray(PI_STORAGE_KEY));
    };
    const onOutside = (e) => {
      if (suggestBoxRef.current && !suggestBoxRef.current.contains(e.target)) {
        setSuggestOpen(false);
      }
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('mousedown', onOutside);
    };
  }, []);

  // Prefix-first suggestions from 1st letter, capped at 40 items for instant rendering
  const productSuggestions = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return catalogProducts.slice(0, 20);

    const prefixMatches = [];
    const substringMatches = [];

    for (const p of catalogProducts) {
      const name = String(p?.name || '').toLowerCase();
      const sku = String(p?.sku || '').toLowerCase();
      const barcode = String(p?.barcode || '').toLowerCase();

      if (name.startsWith(q) || sku.startsWith(q) || barcode.startsWith(q)) {
        prefixMatches.push(p);
      } else if (name.includes(q) || sku.includes(q) || barcode.includes(q)) {
        substringMatches.push(p);
      }
      if (prefixMatches.length >= 40) break;
    }

    return [...prefixMatches, ...substringMatches].slice(0, 40);
  }, [catalogProducts, productQuery]);

  const applyProductSelection = (product) => {
    setSelectedProduct(product);
    setProductQuery(product.name);
    setSuggestOpen(false);

    const skuMatch = supplierLookup.bySku.get(
      String(product.sku || '').trim().toLowerCase()
    );
    const nameMatch = supplierLookup.byName.get(
      String(product.name || '').trim().toLowerCase()
    );
    const fetched = (skuMatch || nameMatch)?.supplierName || '';

    if (fetched) {
      setSupplierName(fetched);
      setAutoFetchedSupplier(fetched);
    } else {
      setAutoFetchedSupplier('');
    }
  };

  const handleProductInputChange = (val) => {
    setProductQuery(val);
    setSelectedProduct(null);
    setSuggestOpen(true);
    setActiveSuggestIndex(0);

    const q = val.trim().toLowerCase();
    if (!q) {
      setAutoFetchedSupplier('');
      return;
    }
    const nameMatch = supplierLookup.byName.get(q);
    if (nameMatch?.supplierName) {
      setSupplierName(nameMatch.supplierName);
      setAutoFetchedSupplier(nameMatch.supplierName);
    }
  };

  const handleProductKeyDown = (e) => {
    if (!suggestOpen || productSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestIndex((prev) => (prev + 1) % productSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestIndex(
        (prev) => (prev - 1 + productSuggestions.length) % productSuggestions.length
      );
    } else if (e.key === 'Enter' && suggestOpen) {
      e.preventDefault();
      applyProductSelection(productSuggestions[activeSuggestIndex]);
    } else if (e.key === 'Escape') {
      setSuggestOpen(false);
    }
  };

  const handleAddOrderLine = (e) => {
    e.preventDefault();
    const finalName = (productQuery.trim() || selectedProduct?.name || '').trim();
    const cleanSupplier = (supplierName || '').trim();
    const cleanQty = Math.max(1, Number(qty) || 1);
    if (!finalName || !cleanSupplier) return;

    const matchedSupplier = suppliersList.find(
      (s) => s.name.toLowerCase() === cleanSupplier.toLowerCase()
    );

    const nextLine = {
      id: `po-${Date.now()}`,
      poNo: (poNo || '').trim().toUpperCase() || `PO-${Date.now().toString().slice(-4)}`,
      supplierName: cleanSupplier,
      supplierGstin: matchedSupplier?.gstin || '',
      supplierPhone: matchedSupplier?.phone || '',
      productId: selectedProduct?.id || '',
      sku: selectedProduct?.sku || 'SKU-CUSTOM',
      productName: finalName,
      qty: cleanQty,
      status: 'non_ordered',
      checkedForOrder: true,
      createdBy: actor,
      createdAt: new Date().toLocaleDateString('en-IN'),
      orderedAt: '',
      linkedInvoiceNo: '',
    };

    persistPoLines([nextLine, ...poLines]);
    setProductQuery('');
    setSelectedProduct(null);
    setAutoFetchedSupplier('');
    setQty(10);
    setPoNo(`PO-2026-${Math.floor(1100 + Math.random() * 8900)}`);
    setStageFilter('non_ordered');
    showToast(`Added "${finalName}" (${cleanQty} qty) to ${cleanSupplier} [Non-Ordered].`);
  };

  const supplierGroups = useMemo(() => {
    const map = new Map();
    for (const line of poLines) {
      const key = line.supplierName.trim().toLowerCase();
      if (!map.has(key)) {
        const supMeta = suppliersList.find((s) => s.name.toLowerCase() === key);
        map.set(key, {
          key,
          supplierName: line.supplierName,
          gstin: line.supplierGstin || supMeta?.gstin || '',
          phone: line.supplierPhone || supMeta?.phone || '',
          items: [],
          nonOrderedCount: 0,
          orderedCount: 0,
        });
      }
      const group = map.get(key);
      group.items.push(line);
      if (line.status === 'ordered') group.orderedCount += 1;
      else group.nonOrderedCount += 1;
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter((group) => {
      if (stageFilter === 'non_ordered' && group.nonOrderedCount === 0) return false;
      if (stageFilter === 'ordered' && group.orderedCount === 0) return false;
      if (!q) return true;
      return (
        group.supplierName.toLowerCase().includes(q) ||
        group.gstin.toLowerCase().includes(q) ||
        group.items.some(
          (it) =>
            it.productName.toLowerCase().includes(q) ||
            it.sku.toLowerCase().includes(q) ||
            it.poNo.toLowerCase().includes(q)
        )
      );
    });
  }, [poLines, suppliersList, stageFilter, search]);

  const activeSupplierGroup = useMemo(
    () => supplierGroups.find((g) => g.key === activeSupplierKey) || null,
    [supplierGroups, activeSupplierKey]
  );

  const stats = useMemo(() => {
    const nonOrdered = poLines.filter((l) => l.status !== 'ordered').length;
    const ordered = poLines.filter((l) => l.status === 'ordered').length;
    const pendingInvoices = purchaseInvoices.filter(
      (inv) => inv.deliveryStatus !== 'delivered'
    ).length;
    const suppliersWithPending = new Set(
      poLines
        .filter((l) => l.status !== 'ordered')
        .map((l) => l.supplierName.trim().toLowerCase())
    ).size;

    return { suppliersWithPending, nonOrdered, ordered, pendingInvoices };
  }, [poLines, purchaseInvoices]);

  const toggleLineCheckbox = (lineId) => {
    persistPoLines(
      poLines.map((l) =>
        l.id === lineId ? { ...l, checkedForOrder: !l.checkedForOrder } : l
      )
    );
  };

  const deleteLine = (lineId) => {
    persistPoLines(poLines.filter((l) => l.id !== lineId));
    showToast('Removed item from purchase order.');
  };

  const handleMarkOrderedAndPushToInvoice = (group) => {
    const checkedItems = group.items.filter(
      (item) => item.status !== 'ordered' && item.checkedForOrder
    );
    if (!checkedItems.length) {
      showToast('Select at least one non-ordered product checkbox first.');
      return;
    }

    const invoiceNo = `PI-ORD-${Date.now().toString().slice(-5)}`;
    const nowLabel = new Date().toLocaleString('en-IN');
    const checkedIds = new Set(checkedItems.map((i) => i.id));

    persistPoLines(
      poLines.map((item) =>
        checkedIds.has(item.id)
          ? {
              ...item,
              status: 'ordered',
              checkedForOrder: false,
              orderedAt: nowLabel,
              linkedInvoiceNo: invoiceNo,
            }
          : item
      )
    );

    const newInvoice = {
      id: `pi-${Date.now()}`,
      invoiceNo,
      poNo: checkedItems[0]?.poNo || 'PO-BATCH',
      supplierName: group.supplierName,
      supplierGstin: group.gstin || '',
      supplierPhone: group.phone || '',
      orderStatus: 'ordered',
      deliveryStatus: 'pending',
      orderedAt: nowLabel,
      deliveredAt: '',
      orderedBy: actor,
      totalAmount: 0,
      gstAmount: 0,
      items: checkedItems.map((it) => ({
        id: `pii-${it.id}`,
        productId: it.productId,
        sku: it.sku,
        productName: it.productName,
        orderedQty: it.qty,
        receivedQty: it.qty,
        unitAmount: 0,
        gstRate: 18,
        batchNo: '',
        expiryDate: '',
      })),
    };

    persistPurchaseInvoices([newInvoice, ...purchaseInvoices]);
    appendPoNotification(
      invoiceNo,
      `PO ordered for ${group.supplierName} (${checkedItems.length} items)`,
      'Moved to Purchase Invoice as ORDERED / PENDING',
      actor
    );
    showToast(
      `Marked ${checkedItems.length} item(s) ordered & moved to Purchase Invoice (${invoiceNo}).`
    );
    setActiveSupplierKey(null);
  };

  return (
    <section className="ims-po-page" style={{ '--ims-primary': primaryColor }}>
      <div className="ims-po-header">
        <div>
          <h1 className="ims-po-title">Purchase Orders</h1>
          <p className="ims-po-subtitle">
            Route: <span className="font-mono">/admin/purchase/purchase-orders</span> · Non-ordered → Supplier Check → Ordered → Purchase Invoice (Pending).
          </p>
        </div>

        <div className="ims-po-actions">
          <button
            type="button"
            onClick={() => navigate('/admin/purchase/purchase-invoice')}
            className="ims-po-btn-secondary"
          >
            <ArrowUpRight size={15} />
            <span>Purchase Invoices ({stats.pendingInvoices} Pending)</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-po-toast">{toast}</div>}

      <div className="ims-po-stats">
        <div className="ims-po-stat">
          <p className="ims-po-stat-label">Suppliers To Order</p>
          <p className="ims-po-stat-value">{stats.suppliersWithPending}</p>
        </div>
        <div className="ims-po-stat">
          <p className="ims-po-stat-label">Non-Ordered Items</p>
          <p className="ims-po-stat-value">{stats.nonOrdered}</p>
        </div>
        <div className="ims-po-stat">
          <p className="ims-po-stat-label">Ordered Items</p>
          <p className="ims-po-stat-value">{stats.ordered}</p>
        </div>
        <div className="ims-po-stat">
          <p className="ims-po-stat-label">Pending Invoices</p>
          <p className="ims-po-stat-value">{stats.pendingInvoices}</p>
        </div>
      </div>

      <form onSubmit={handleAddOrderLine} className="ims-po-card">
        <div className="ims-po-card-head">
          <h2 className="ims-po-card-title">
            <ClipboardList size={15} />
            <span>Create Purchase Order Item</span>
          </h2>
          <span className="ims-po-stage-badge is-non-ordered">Starts in Non-Ordered</span>
        </div>

        <div className="ims-po-builder-grid">
          <div className="ims-po-field" ref={suggestBoxRef}>
            <label>Search Product (SKU / Barcode / Name) *</label>
            <div className="ims-po-input-wrap">
              <Search size={14} className="ims-po-input-icon" />
              <input
                type="text"
                required
                value={productQuery}
                onFocus={() => setSuggestOpen(true)}
                onChange={(e) => handleProductInputChange(e.target.value)}
                onKeyDown={handleProductKeyDown}
                placeholder="Type 1st letter to search 10,000+ products..."
                className="ims-po-input-with-icon"
                autoComplete="off"
              />
              {productQuery && (
                <button
                  type="button"
                  className="ims-po-clear-btn"
                  onClick={() => {
                    setProductQuery('');
                    setSelectedProduct(null);
                    setAutoFetchedSupplier('');
                    setSuggestOpen(false);
                  }}
                  title="Clear product"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {suggestOpen && productSuggestions.length > 0 && (
              <div className="ims-po-suggest-menu" role="listbox">
                {productSuggestions.map((p, idx) => {
                  const sup =
                    supplierLookup.bySku.get(String(p.sku || '').toLowerCase())
                      ?.supplierName ||
                    supplierLookup.byName.get(String(p.name || '').toLowerCase())
                      ?.supplierName ||
                    '';
                  return (
                    <button
                      key={p.id || `${p.sku}-${idx}`}
                      type="button"
                      onClick={() => applyProductSelection(p)}
                      className={`ims-po-suggest-item ${
                        idx === activeSuggestIndex ? 'is-active' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="ims-po-suggest-title truncate">{p.name}</div>
                        <div className="ims-po-suggest-sub font-mono">
                          {p.sku}
                          {p.barcode ? ` · ${p.barcode}` : ''}
                        </div>
                      </div>
                      {sup && <span className="ims-po-suggest-tag">{sup}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ims-po-field">
            <label>Supplier (Auto-Fetched) *</label>
            <input
              type="text"
              list="ims-po-suppliers"
              required
              value={supplierName}
              onChange={(e) => {
                setSupplierName(e.target.value);
                setAutoFetchedSupplier('');
              }}
              placeholder="Auto-filled or pick supplier"
            />
            <datalist id="ims-po-suppliers">
              {suppliersList.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
            {autoFetchedSupplier && (
              <span className="ims-po-autofetch-note">
                Auto-fetched from last delivery
              </span>
            )}
          </div>

          <div className="ims-po-field">
            <label>Qty Required *</label>
            <input
              type="number"
              min="1"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </div>

          <div className="ims-po-field">
            <label>PO No.</label>
            <input
              type="text"
              value={poNo}
              onChange={(e) => setPoNo(e.target.value)}
            />
          </div>

          <button type="submit" className="ims-po-btn-primary" style={{ height: 38 }}>
            <Plus size={15} />
            <span>Add To Order</span>
          </button>
        </div>
      </form>

      <div className="ims-po-card">
        <div className="ims-po-toolbar">
          <div className="ims-po-pills">
            {[
              { key: 'non_ordered', label: 'Non-Ordered Suppliers' },
              { key: 'ordered', label: 'Ordered Suppliers' },
              { key: 'all', label: 'All Suppliers' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStageFilter(tab.key)}
                className={`ims-po-pill ${stageFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-po-search-wrap">
            <Search size={14} className="ims-po-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier, PO, item..."
              className="ims-po-search"
            />
          </div>
        </div>

        <div className="ims-po-supplier-grid">
          {supplierGroups.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 col-span-full text-center">
              No suppliers in this stage. Search and add a product above.
            </div>
          ) : (
            supplierGroups.map((group) => (
              <div key={group.key} className="ims-po-sup-card">
                <div>
                  <div className="ims-po-sup-top">
                    <div>
                      <h3 className="ims-po-sup-name">
                        <Building2
                          size={14}
                          style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }}
                        />
                        {group.supplierName}
                      </h3>
                      <div className="ims-po-sup-meta">
                        {group.gstin ? `GSTIN: ${group.gstin}` : 'GSTIN: —'}
                        {group.phone ? ` · ${group.phone}` : ''}
                      </div>
                    </div>

                    <span
                      className={`ims-po-stage-badge ${
                        group.nonOrderedCount > 0 ? 'is-non-ordered' : 'is-ordered'
                      }`}
                    >
                      {group.nonOrderedCount > 0
                        ? `${group.nonOrderedCount} Non-Ordered`
                        : 'Ordered'}
                    </span>
                  </div>

                  <div className="ims-po-mini-items" style={{ marginTop: 12 }}>
                    {group.items.slice(0, 4).map((it) => (
                      <div key={it.id} className="ims-po-mini-row">
                        <span className="truncate font-semibold text-slate-800">
                          {it.productName}
                        </span>
                        <span className="font-mono text-xs text-slate-600 shrink-0">
                          ×{it.qty} · {it.status === 'ordered' ? 'Ordered' : 'Pending'}
                        </span>
                      </div>
                    ))}
                    {group.items.length > 4 && (
                      <div className="text-[11px] text-slate-500">
                        +{group.items.length - 4} more item(s)
                      </div>
                    )}
                  </div>
                </div>

                <div className="ims-po-sup-footer">
                  <span className="text-xs font-bold text-slate-600">
                    Total Qty: {group.items.reduce((s, i) => s + Number(i.qty || 0), 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveSupplierKey(group.key)}
                    className="ims-po-btn-primary"
                  >
                    <span>Open Supplier</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {activeSupplierGroup && (
        <div
          className="ims-po-modal-backdrop"
          onClick={() => setActiveSupplierKey(null)}
        >
          <div className="ims-po-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ims-po-modal-head">
              <div>
                <h2 className="ims-po-sup-name">{activeSupplierGroup.supplierName}</h2>
                <div className="ims-po-sup-meta">
                  {activeSupplierGroup.gstin || 'No GSTIN'} ·{' '}
                  {activeSupplierGroup.phone || 'No Phone'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSupplierKey(null)}
                className="ims-po-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ims-po-table-wrap">
              <table className="ims-po-table">
                <thead>
                  <tr>
                    <th>Select</th>
                    <th>PO No.</th>
                    <th>Product / SKU</th>
                    <th>Qty</th>
                    <th>Stage</th>
                    <th>Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {activeSupplierGroup.items.map((item) => {
                    const isOrdered = item.status === 'ordered';
                    return (
                      <tr key={item.id}>
                        <td>
                          {isOrdered ? (
                            <span className="ims-po-stage-badge is-ordered">Done</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleLineCheckbox(item.id)}
                              className="ims-po-icon-btn"
                              aria-pressed={Boolean(item.checkedForOrder)}
                            >
                              {item.checkedForOrder ? (
                                <CheckSquare size={15} />
                              ) : (
                                <Square size={15} />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="font-mono text-xs font-bold">{item.poNo}</td>
                        <td>
                          <div className="font-bold text-slate-900">{item.productName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.sku}
                          </div>
                        </td>
                        <td className="font-bold">{item.qty}</td>
                        <td>
                          <span
                            className={`ims-po-stage-badge ${
                              isOrdered ? 'is-ordered' : 'is-non-ordered'
                            }`}
                          >
                            {isOrdered
                              ? `Ordered (${item.linkedInvoiceNo || 'PI'})`
                              : 'Non-Ordered'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => deleteLine(item.id)}
                            className="ims-po-icon-btn is-danger"
                            title="Delete item"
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

            <div className="ims-po-modal-footer">
              <button
                type="button"
                onClick={() => setActiveSupplierKey(null)}
                className="ims-po-btn-secondary"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleMarkOrderedAndPushToInvoice(activeSupplierGroup)}
                disabled={
                  !activeSupplierGroup.items.some(
                    (i) => i.status !== 'ordered' && i.checkedForOrder
                  )
                }
                className="ims-po-btn-primary"
              >
                <Send size={14} />
                <span>Ordered → Move to Purchase Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}