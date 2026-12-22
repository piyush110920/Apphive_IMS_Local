import { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  Search,
  CheckSquare,
  Square,
  Receipt,
  FileText,
  Landmark,
  Wallet,
} from 'lucide-react';
import '../../../styles/purchase-return.css';

const PI_STORAGE_KEY = 'apphive_ims_purchase_invoices_v1';
const PR_STORAGE_KEY = 'apphive_ims_purchase_returns_v1';
const CASH_BANK_STORAGE_KEY = 'apphive_ims_cash_bank_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const RETURN_REASONS = [
  'Damaged in Transit',
  'Near Expiry / Short Shelf Life',
  'Wrong Item Supplied',
  'Excess Quantity',
  'Quality Rejection',
];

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

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

function appendReturnLog(docNo, title, detail, actor) {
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
        to: '/admin/purchase/purchase-return',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

function appendCashBankCredit(entry) {
  try {
    const raw = localStorage.getItem(CASH_BANK_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [entry, ...(Array.isArray(list) ? list : [])];
    localStorage.setItem(CASH_BANK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export default function PurchaseReturnPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [invoices, setInvoices] = useState(() => safeReadArray(PI_STORAGE_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(PR_STORAGE_KEY));

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(() => {
    const list = safeReadArray(PI_STORAGE_KEY);
    return list[0]?.id || '';
  });

  // Per-line selection & return draft for the selected invoice
  const [selectedLines, setSelectedLines] = useState({});
  const [returnQtyMap, setReturnQtyMap] = useState({});
  const [reasonMap, setReasonMap] = useState({});
  const [creditMode, setCreditMode] = useState('bank'); // 'cash' | 'bank'
  const [bankAccount, setBankAccount] = useState('Axis Bank (Nagpur HQ)');
  const [remarks, setRemarks] = useState('');
  const [toast, setToast] = useState('');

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
      if (e.key === PI_STORAGE_KEY) {
        const next = safeReadArray(PI_STORAGE_KEY);
        setInvoices(next);
        if (!selectedInvoiceId && next[0]?.id) setSelectedInvoiceId(next[0].id);
      }
      if (e.key === PR_STORAGE_KEY) {
        setReturnsList(safeReadArray(PR_STORAGE_KEY));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [selectedInvoiceId]);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const returnedQtyLookup = useMemo(() => {
    const map = new Map();
    for (const ret of returnsList) {
      const invId = ret.invoiceId || ret.invoiceNo;
      for (const it of ret.items || []) {
        const k = `${invId}|${it.lineKey || it.sku || it.productName}`;
        map.set(k, (map.get(k) || 0) + (Number(it.returnQty) || 0));
      }
    }
    return map;
  }, [returnsList]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((inv) => {
      return (
        String(inv.invoiceNo || '').toLowerCase().includes(q) ||
        String(inv.supplierInvoiceNo || '').toLowerCase().includes(q) ||
        String(inv.supplierName || '').toLowerCase().includes(q) ||
        String(inv.poNo || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, invoiceSearch]);

  const handleInvoiceSearchKeyDown = (e) => {
    if (e.key === 'Enter' && filteredInvoices.length > 0) {
      e.preventDefault();
      setSelectedInvoiceId(filteredInvoices[0].id);
      setSelectedLines({});
      setReturnQtyMap({});
    }
  };

  const selectedInvoice = useMemo(
    () =>
      invoices.find((i) => i.id === selectedInvoiceId) ||
      filteredInvoices[0] ||
      null,
    [invoices, selectedInvoiceId, filteredInvoices]
  );

  const invoiceLines = useMemo(() => {
    if (!selectedInvoice) return [];
    const items = Array.isArray(selectedInvoice.items) ? selectedInvoice.items : [];
    return items.map((it, idx) => {
      const lineKey = it.id || `${it.sku || 'SKU'}-${idx}`;
      const billedQty =
        Number(it.billedQty ?? it.receivedQty ?? it.orderedQty ?? 0) || 0;
      const alreadyReturned =
        returnedQtyLookup.get(`${selectedInvoice.id}|${lineKey}`) ||
        returnedQtyLookup.get(
          `${selectedInvoice.invoiceNo}|${it.sku || it.productName}`
        ) ||
        0;
      const remainingQty = Math.max(0, billedQty - alreadyReturned);
      const rate = Number(it.purchaseRate ?? it.unitAmount ?? 0) || 0;
      const gstRate = Number(it.gstRate ?? 0) || 0;

      return {
        lineKey,
        productId: it.productId || '',
        sku: it.sku || 'SKU-ITEM',
        productName: it.productName || 'Item',
        hsn: it.hsn || '-',
        batchNo: it.batchNo || '',
        expiryDate: it.expiryDate || '',
        billedQty,
        alreadyReturned,
        remainingQty,
        rate,
        gstRate,
      };
    });
  }, [selectedInvoice, returnedQtyLookup]);

  const draftReturnSummary = useMemo(() => {
    let itemsCount = 0;
    let totalQty = 0;
    let taxable = 0;
    let gst = 0;

    for (const line of invoiceLines) {
      if (!selectedLines[line.lineKey] || line.remainingQty <= 0) continue;
      const rawQty = Number(returnQtyMap[line.lineKey] ?? 1) || 0;
      const qty = Math.min(line.remainingQty, Math.max(0, rawQty));
      if (qty <= 0) continue;
      const sub = qty * line.rate;
      const tax = (sub * line.gstRate) / 100;
      itemsCount += 1;
      totalQty += qty;
      taxable += sub;
      gst += tax;
    }

    return {
      itemsCount,
      totalQty,
      taxable: Math.round(taxable),
      gst: Math.round(gst),
      total: Math.round(taxable + gst),
    };
  }, [invoiceLines, selectedLines, returnQtyMap]);

  const handleSubmitReturn = (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;

    const chosenLines = [];
    for (const line of invoiceLines) {
      if (!selectedLines[line.lineKey] || line.remainingQty <= 0) continue;
      const rawQty = Number(returnQtyMap[line.lineKey] ?? 1) || 0;
      const returnQty = Math.min(line.remainingQty, Math.max(0, rawQty));
      if (returnQty <= 0) continue;

      const sub = returnQty * line.rate;
      const gstAmt = (sub * line.gstRate) / 100;
      chosenLines.push({
        lineKey: line.lineKey,
        productId: line.productId,
        sku: line.sku,
        productName: line.productName,
        hsn: line.hsn,
        batchNo: line.batchNo,
        expiryDate: line.expiryDate,
        returnQty,
        rate: line.rate,
        gstRate: line.gstRate,
        amount: Math.round(sub + gstAmt),
        reason: reasonMap[line.lineKey] || RETURN_REASONS[0],
      });
    }

    if (!chosenLines.length) {
      showToast('Select at least one product with a valid return quantity.');
      return;
    }

    const returnNo = `PR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const totalQty = chosenLines.reduce((s, x) => s + x.returnQty, 0);
    const totalAmount = chosenLines.reduce((s, x) => s + x.amount, 0);
    const creditAccountLabel =
      creditMode === 'bank'
        ? `Bank · ${bankAccount.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const createdAt = new Date().toLocaleString('en-IN');

    const record = {
      id: `pr-${Date.now()}`,
      returnNo,
      invoiceId: selectedInvoice.id,
      invoiceNo: selectedInvoice.invoiceNo,
      supplierName: selectedInvoice.supplierName,
      supplierGstin: selectedInvoice.supplierGstin || '',
      creditMode,
      creditAccount: creditAccountLabel,
      createdAt,
      createdBy: actor,
      remarks: remarks.trim(),
      totalQty,
      totalAmount,
      items: chosenLines,
    };

    const nextReturns = [record, ...returnsList];
    setReturnsList(nextReturns);
    try {
      localStorage.setItem(PR_STORAGE_KEY, JSON.stringify(nextReturns));
    } catch {
      // Ignore
    }

    appendCashBankCredit({
      id: `cb-${Date.now()}`,
      type: 'credit',
      source: 'Purchase Return',
      refNo: returnNo,
      invoiceNo: selectedInvoice.invoiceNo,
      partyName: selectedInvoice.supplierName,
      mode: creditMode,
      account: creditAccountLabel,
      amount: totalAmount,
      createdAt,
      createdBy: actor,
    });

    appendReturnLog(
      returnNo,
      `Purchase Return ${returnNo} (${creditMode.toUpperCase()}) against ${selectedInvoice.invoiceNo}`,
      `${selectedInvoice.supplierName} · ${formatINR(totalAmount)} → ${creditAccountLabel}`,
      actor
    );

    setSelectedLines({});
    setReturnQtyMap({});
    setRemarks('');
    showToast(
      `Created ${returnNo} (${formatINR(totalAmount)}) credited to ${creditAccountLabel}.`
    );
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return returnsList.filter((ret) => {
      if (!q) return true;
      return (
        String(ret.returnNo || '').toLowerCase().includes(q) ||
        String(ret.invoiceNo || '').toLowerCase().includes(q) ||
        String(ret.supplierName || '').toLowerCase().includes(q) ||
        String(ret.creditAccount || '').toLowerCase().includes(q) ||
        (ret.items || []).some((it) =>
          String(it.productName || '').toLowerCase().includes(q)
        )
      );
    });
  }, [returnsList, historySearch]);

  const stats = useMemo(() => {
    const totalCredit = returnsList.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
    const totalReturnedUnits = returnsList.reduce((s, r) => s + Number(r.totalQty || 0), 0);
    return {
      invoices: invoices.length,
      returnsCount: returnsList.length,
      totalReturnedUnits,
      totalCredit,
    };
  }, [invoices, returnsList]);

  return (
    <section className="ims-pr-page" style={themeStyle}>
      <div className="ims-pr-header">
        <div>
          <h1 className="ims-pr-title">Purchase Return</h1>
          <p className="ims-pr-subtitle">
            Search any purchase invoice number, review all products, return items, and credit to Cash or Bank.
          </p>
        </div>
      </div>

      {toast && <div className="ims-pr-toast">{toast}</div>}

      <div className="ims-pr-stats">
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Purchase Invoices</p>
          <p className="ims-pr-stat-value">{stats.invoices}</p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Return Notes</p>
          <p className="ims-pr-stat-value">{stats.returnsCount}</p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Units Returned</p>
          <p className="ims-pr-stat-value">{stats.totalReturnedUnits}</p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Total Credit Note</p>
          <p className="ims-pr-stat-value">{formatINR(stats.totalCredit)}</p>
        </div>
      </div>

      <div className="ims-pr-layout">
        {/* Left: All Purchase Invoices + Invoice Search */}
        <aside className="ims-pr-card">
          <div className="ims-pr-card-head">
            <h2 className="ims-pr-card-title">
              <Receipt size={15} />
              <span>All Purchase Invoices ({filteredInvoices.length})</span>
            </h2>
            <div className="ims-pr-search-wrap" style={{ width: '100%' }}>
              <Search size={14} className="ims-pr-search-icon" />
              <input
                type="search"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                onKeyDown={handleInvoiceSearchKeyDown}
                placeholder="Search purchase invoice no. (Enter to open)..."
                className="ims-pr-search"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div className="ims-pr-inv-list">
            {filteredInvoices.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                No purchase invoice matches &ldquo;{invoiceSearch}&rdquo;.
              </div>
            ) : (
              filteredInvoices.map((inv) => {
                const isSelected = selectedInvoice?.id === inv.id;
                const isDelivered = inv.deliveryStatus === 'delivered';
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setSelectedInvoiceId(inv.id);
                      setSelectedLines({});
                      setReturnQtyMap({});
                    }}
                    className={`ims-pr-inv-item ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="ims-pr-inv-top">
                      <span className="ims-pr-inv-no">{inv.invoiceNo}</span>
                      <span
                        className={`ims-pr-badge ${
                          isDelivered ? 'is-delivered' : 'is-pending'
                        }`}
                      >
                        {isDelivered ? 'Delivered' : 'Pending'}
                      </span>
                    </div>
                    <div className="ims-pr-inv-sub font-semibold">
                      {inv.supplierName}
                    </div>
                    <div className="ims-pr-inv-sub">
                      {(inv.items || []).length} items · {formatINR(inv.totalAmount)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Open Invoice Product Details & Return Controls */}
        <form onSubmit={handleSubmitReturn} className="ims-pr-card">
          <div className="ims-pr-card-head">
            <div>
              <h2 className="ims-pr-card-title">
                <RotateCcw size={15} />
                <span>
                  {selectedInvoice
                    ? `Invoice ${selectedInvoice.invoiceNo} — Product Return`
                    : 'Select a Purchase Invoice'}
                </span>
              </h2>
              {selectedInvoice && (
                <div className="text-[11.5px] text-slate-500 mt-0.5">
                  Supplier: <strong>{selectedInvoice.supplierName}</strong>
                  {selectedInvoice.supplierGstin
                    ? ` · GSTIN: ${selectedInvoice.supplierGstin}`
                    : ''}
                  {selectedInvoice.supplierInvoiceNo
                    ? ` · Bill Ref: ${selectedInvoice.supplierInvoiceNo}`
                    : ''}
                </div>
              )}
            </div>

            {selectedInvoice && (
              <div className="ims-pr-credit-box">
                <span className="text-[11px] font-extrabold uppercase text-slate-500">
                  Credit To:
                </span>
                <button
                  type="button"
                  onClick={() => setCreditMode('cash')}
                  className={`ims-pr-mode-btn ${
                    creditMode === 'cash' ? 'is-active' : ''
                  }`}
                >
                  <Wallet size={13} />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreditMode('bank')}
                  className={`ims-pr-mode-btn ${
                    creditMode === 'bank' ? 'is-active' : ''
                  }`}
                >
                  <Landmark size={13} />
                  <span>Bank</span>
                </button>
                {creditMode === 'bank' && (
                  <input
                    type="text"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="Bank account name"
                    className="ims-pr-input"
                    style={{ width: 175 }}
                  />
                )}
              </div>
            )}
          </div>

          <div className="ims-pr-table-wrap">
            <table className="ims-pr-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Product / SKU / HSN</th>
                  <th>Batch / Exp</th>
                  <th>Billed</th>
                  <th>Returned</th>
                  <th>Return Qty</th>
                  <th>Reason</th>
                  <th>Rate / GST</th>
                  <th>Credit</th>
                </tr>
              </thead>
              <tbody>
                {invoiceLines.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-500">
                      No line items in the selected purchase invoice.
                    </td>
                  </tr>
                ) : (
                  invoiceLines.map((line) => {
                    const isChecked = Boolean(selectedLines[line.lineKey]);
                    const disabled = line.remainingQty <= 0;
                    const qtyVal = Math.min(
                      line.remainingQty,
                      Math.max(1, Number(returnQtyMap[line.lineKey] ?? 1) || 1)
                    );
                    const lineCredit = isChecked
                      ? Math.round(
                          qtyVal * line.rate * (1 + Number(line.gstRate || 0) / 100)
                        )
                      : 0;

                    return (
                      <tr key={line.lineKey}>
                        <td>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setSelectedLines((prev) => ({
                                ...prev,
                                [line.lineKey]: !prev[line.lineKey],
                              }));
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [line.lineKey]:
                                  prev[line.lineKey] ??
                                  Math.min(1, line.remainingQty),
                              }));
                            }}
                            className="ims-pr-check-btn"
                            aria-pressed={isChecked}
                          >
                            {isChecked ? (
                              <CheckSquare size={15} />
                            ) : (
                              <Square size={15} />
                            )}
                          </button>
                        </td>
                        <td>
                          <div className="font-bold text-slate-900">
                            {line.productName}
                          </div>
                          <div className="ims-pr-mono text-slate-500">
                            {line.sku} · HSN {line.hsn}
                          </div>
                        </td>
                        <td className="ims-pr-mono text-slate-600">
                          <div>{line.batchNo || '—'}</div>
                          <div className="text-[10.5px]">{line.expiryDate || '—'}</div>
                        </td>
                        <td className="font-semibold">{line.billedQty}</td>
                        <td className="text-slate-500">{line.alreadyReturned}</td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            max={line.remainingQty || 1}
                            disabled={disabled}
                            value={
                              returnQtyMap[line.lineKey] ??
                              Math.min(1, line.remainingQty)
                            }
                            onChange={(e) =>
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [line.lineKey]: Math.min(
                                  line.remainingQty,
                                  Math.max(1, Number(e.target.value) || 1)
                                ),
                              }))
                            }
                            className="ims-pr-input is-qty"
                          />
                        </td>
                        <td>
                          <select
                            disabled={disabled}
                            value={reasonMap[line.lineKey] || RETURN_REASONS[0]}
                            onChange={(e) =>
                              setReasonMap((prev) => ({
                                ...prev,
                                [line.lineKey]: e.target.value,
                              }))
                            }
                            className="ims-pr-select"
                          >
                            {RETURN_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="ims-pr-mono">
                          {formatINR(line.rate)}
                          <div className="text-[10.5px] text-slate-500">
                            {line.gstRate}% GST
                          </div>
                        </td>
                        <td className="ims-pr-mono font-bold">
                          {formatINR(lineCredit)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="ims-pr-footer-bar">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional debit note remarks..."
              className="ims-pr-input"
              style={{ width: 260, maxWidth: '100%' }}
            />

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                  Return Credit ({draftReturnSummary.itemsCount} items ·{' '}
                  {draftReturnSummary.totalQty} qty · {creditMode.toUpperCase()})
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {formatINR(draftReturnSummary.total)}
                </div>
              </div>

              <button
                type="submit"
                disabled={!selectedInvoice || draftReturnSummary.totalQty <= 0}
                className="ims-pr-btn-accent"
              >
                <RotateCcw size={15} />
                <span>Create Purchase Return</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Purchase Return History */}
      <div className="ims-pr-card">
        <div className="ims-pr-card-head">
          <h2 className="ims-pr-card-title">
            <FileText size={15} />
            <span>Return / Debit Note History ({filteredHistory.length})</span>
          </h2>
          <div className="ims-pr-search-wrap">
            <Search size={14} className="ims-pr-search-icon" />
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search PR, PI, supplier, cash/bank..."
              className="ims-pr-search"
            />
          </div>
        </div>

        <div className="ims-pr-table-wrap">
          <table className="ims-pr-table">
            <thead>
              <tr>
                <th>Return No.</th>
                <th>Against Invoice</th>
                <th>Supplier</th>
                <th>Returned Items</th>
                <th>Credit To</th>
                <th>Credit Amount</th>
                <th>Created By</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No purchase returns recorded yet.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((ret) => (
                  <tr key={ret.id}>
                    <td className="ims-pr-mono">{ret.returnNo}</td>
                    <td className="ims-pr-mono text-slate-600">{ret.invoiceNo}</td>
                    <td className="font-bold text-slate-900">{ret.supplierName}</td>
                    <td>
                      {(ret.items || [])
                        .map((it) => `${it.productName} (×${it.returnQty})`)
                        .join(', ')}
                    </td>
                    <td className="text-xs font-semibold text-slate-700">
                      {ret.creditAccount || (ret.creditMode || 'Bank').toUpperCase()}
                    </td>
                    <td className="font-bold">
                      <span className="ims-pr-badge is-returned">
                        {formatINR(ret.totalAmount)}
                      </span>
                    </td>
                    <td>
                      <div className="text-xs font-semibold text-slate-800">
                        {ret.createdBy}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {ret.createdAt}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}