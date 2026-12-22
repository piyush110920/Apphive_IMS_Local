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
  CreditCard,
} from 'lucide-react';
import '../../../styles/sales-return.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const CUSTOMER_CREDITS_KEY = 'apphive_ims_customer_credits_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const RETURN_REASONS = [
  'Customer Changed Mind',
  'Defective / Damaged Item',
  'Expired / Near Expiry',
  'Wrong Item Billed',
  'Excess Quantity',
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
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function getCustomerCreditBalance(credits, customerName, customerId) {
  const nameKey = String(customerName || '').trim().toLowerCase();
  return credits.reduce((sum, entry) => {
    const sameId = customerId && entry.customerId && entry.customerId === customerId;
    const sameName =
      nameKey &&
      String(entry.customerName || '').trim().toLowerCase() === nameKey;
    if (!sameId && !sameName) return sum;
    if (entry.status === 'closed' || entry.status === 'paid') return sum;
    return sum + (Number(entry.balanceDue ?? entry.amount ?? 0) || 0);
  }, 0);
}

function deductCustomerCredit(credits, customerName, customerId, amountToDeduct) {
  let remaining = Math.max(0, Number(amountToDeduct) || 0);
  const nameKey = String(customerName || '').trim().toLowerCase();

  const updated = credits.map((entry) => {
    if (remaining <= 0) return entry;
    if (entry.status === 'closed' || entry.status === 'paid') return entry;

    const sameId = customerId && entry.customerId && entry.customerId === customerId;
    const sameName =
      nameKey &&
      String(entry.customerName || '').trim().toLowerCase() === nameKey;
    if (!sameId && !sameName) return entry;

    const openBal = Number(entry.balanceDue ?? entry.amount ?? 0) || 0;
    if (openBal <= 0) return entry;

    const applied = Math.min(openBal, remaining);
    const nextBal = Math.round((openBal - applied) * 100) / 100;
    remaining = Math.round((remaining - applied) * 100) / 100;

    return {
      ...entry,
      balanceDue: nextBal,
      status: nextBal <= 0 ? 'closed' : 'open',
    };
  });

  return { updated, remainingToRefund: remaining };
}

function appendReturnLog(docNo, title, detail, actor) {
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
        to: '/admin/sales/sales-return',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

function appendCashBankDebit(entry) {
  try {
    const raw = localStorage.getItem(CASH_BANK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    localStorage.setItem(
      CASH_BANK_KEY,
      JSON.stringify([entry, ...(Array.isArray(list) ? list : [])])
    );
  } catch {
    // Ignore
  }
}

export default function SalesReturnPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [invoices, setInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(SALES_RETURNS_KEY));
  const [creditsList, setCreditsList] = useState(() => safeReadArray(CUSTOMER_CREDITS_KEY));

  const [billSearch, setBillSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedBillId, setSelectedBillId] = useState(() => {
    const list = safeReadArray(SALES_INVOICES_KEY);
    return list[0]?.id || '';
  });

  const [selectedLines, setSelectedLines] = useState({});
  const [returnQtyMap, setReturnQtyMap] = useState({});
  const [reasonMap, setReasonMap] = useState({});
  const [refundMode, setRefundMode] = useState('cash'); // 'cash' | 'bank'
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
      if (e.key === SALES_INVOICES_KEY) {
        const next = safeReadArray(SALES_INVOICES_KEY);
        setInvoices(next);
        if (!selectedBillId && next[0]?.id) setSelectedBillId(next[0].id);
      }
      if (e.key === SALES_RETURNS_KEY) setReturnsList(safeReadArray(SALES_RETURNS_KEY));
      if (e.key === CUSTOMER_CREDITS_KEY) setCreditsList(safeReadArray(CUSTOMER_CREDITS_KEY));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [selectedBillId]);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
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

  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        String(inv.invoiceNo || '').toLowerCase().includes(q) ||
        String(inv.customerName || '').toLowerCase().includes(q) ||
        String(inv.customer?.phone || '').toLowerCase().includes(q)
    );
  }, [invoices, billSearch]);

  const handleBillSearchKeyDown = (e) => {
    if (e.key === 'Enter' && filteredBills.length > 0) {
      e.preventDefault();
      setSelectedBillId(filteredBills[0].id);
      setSelectedLines({});
      setReturnQtyMap({});
    }
  };

  const selectedBill = useMemo(
    () => invoices.find((i) => i.id === selectedBillId) || filteredBills[0] || null,
    [invoices, selectedBillId, filteredBills]
  );

  const customerCreditBalance = useMemo(() => {
    if (!selectedBill) return 0;
    return getCustomerCreditBalance(
      creditsList,
      selectedBill.customerName,
      selectedBill.customer?.id
    );
  }, [creditsList, selectedBill]);

  const billLines = useMemo(() => {
    if (!selectedBill) return [];
    const items = Array.isArray(selectedBill.items) ? selectedBill.items : [];
    return items.map((it, idx) => {
      const lineKey = it.id || `${it.sku || 'SKU'}-${idx}`;
      const totalUnits = (Number(it.qty) || 1) * (Number(it.packs) || 1);
      const alreadyReturned =
        returnedQtyLookup.get(`${selectedBill.id}|${lineKey}`) ||
        returnedQtyLookup.get(
          `${selectedBill.invoiceNo}|${it.sku || it.productName}`
        ) ||
        0;
      const remainingQty = Math.max(0, totalUnits - alreadyReturned);
      const unitRate =
        totalUnits > 0 && it.lineTotal != null
          ? Number(it.lineTotal) / totalUnits
          : Number(it.price || 0) * (1 + Number(it.gstRate || 0) / 100);

      return {
        lineKey,
        productId: it.productId || '',
        sku: it.sku || 'SKU-POS',
        productName: it.productName || 'Item',
        hsn: it.hsn || '-',
        batchNo: it.batchNo || '',
        expiryDate: it.expiryDate || '',
        billedQty: totalUnits,
        alreadyReturned,
        remainingQty,
        unitRate: Math.round(unitRate * 100) / 100,
        gstRate: Number(it.gstRate || 0),
      };
    });
  }, [selectedBill, returnedQtyLookup]);

  const draftSummary = useMemo(() => {
    let itemsCount = 0;
    let totalQty = 0;
    let totalReturn = 0;

    for (const line of billLines) {
      if (!selectedLines[line.lineKey] || line.remainingQty <= 0) continue;
      const rawQty = Number(returnQtyMap[line.lineKey] ?? 1) || 0;
      const qty = Math.min(line.remainingQty, Math.max(0, rawQty));
      if (qty <= 0) continue;
      itemsCount += 1;
      totalQty += qty;
      totalReturn += qty * line.unitRate;
    }

    const roundedTotal = Math.round(totalReturn * 100) / 100;
    const creditDeducted = Math.min(customerCreditBalance, roundedTotal);
    const cashBankRefund = Math.max(
      0,
      Math.round((roundedTotal - creditDeducted) * 100) / 100
    );

    return {
      itemsCount,
      totalQty,
      totalReturn: roundedTotal,
      creditDeducted: Math.round(creditDeducted * 100) / 100,
      cashBankRefund,
    };
  }, [billLines, selectedLines, returnQtyMap, customerCreditBalance]);

  const handleSubmitReturn = (e) => {
    e.preventDefault();
    if (!selectedBill) return;

    const chosenLines = [];
    for (const line of billLines) {
      if (!selectedLines[line.lineKey] || line.remainingQty <= 0) continue;
      const rawQty = Number(returnQtyMap[line.lineKey] ?? 1) || 0;
      const returnQty = Math.min(line.remainingQty, Math.max(0, rawQty));
      if (returnQty <= 0) continue;

      chosenLines.push({
        lineKey: line.lineKey,
        productId: line.productId,
        sku: line.sku,
        productName: line.productName,
        hsn: line.hsn,
        batchNo: line.batchNo,
        expiryDate: line.expiryDate,
        returnQty,
        rate: line.unitRate,
        gstRate: line.gstRate,
        amount: Math.round(returnQty * line.unitRate * 100) / 100,
        reason: reasonMap[line.lineKey] || RETURN_REASONS[0],
      });
    }

    if (!chosenLines.length) {
      showToast('Select at least one product with a valid return quantity.');
      return;
    }

    const returnNo = `SR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const totalQty = chosenLines.reduce((s, x) => s + x.returnQty, 0);
    const totalAmount =
      Math.round(chosenLines.reduce((s, x) => s + x.amount, 0) * 100) / 100;
    const createdAt = new Date().toLocaleString('en-IN');

    // 1. Automatically deduct from customer credit balance first if present
    let creditDeducted = 0;
    let cashBankRefund = totalAmount;
    if (customerCreditBalance > 0) {
      const result = deductCustomerCredit(
        creditsList,
        selectedBill.customerName,
        selectedBill.customer?.id,
        totalAmount
      );
      creditDeducted = Math.round((totalAmount - result.remainingToRefund) * 100) / 100;
      cashBankRefund = Math.round(result.remainingToRefund * 100) / 100;

      setCreditsList(result.updated);
      try {
        localStorage.setItem(CUSTOMER_CREDITS_KEY, JSON.stringify(result.updated));
      } catch {
        // Ignore
      }
    }

    // 2. If any refund remains after credit deduction, pay out via Cash / Bank
    const refundAccountLabel =
      cashBankRefund > 0
        ? refundMode === 'bank'
          ? `Bank · ${bankAccount.trim() || 'Primary Bank'}`
          : 'Cash Drawer'
        : 'Deducted from Credit Account';

    if (cashBankRefund > 0) {
      appendCashBankDebit({
        id: `cb-${Date.now()}`,
        type: 'debit',
        source: 'Sales Return',
        refNo: returnNo,
        invoiceNo: selectedBill.invoiceNo,
        partyName: selectedBill.customerName,
        mode: refundMode,
        account: refundAccountLabel,
        amount: cashBankRefund,
        createdAt,
        createdBy: actor,
      });
    }

    // 3. Persist Sales Return record
    const record = {
      id: `sr-${Date.now()}`,
      returnNo,
      invoiceId: selectedBill.id,
      invoiceNo: selectedBill.invoiceNo,
      customerId: selectedBill.customer?.id || '',
      customerName: selectedBill.customerName,
      creditDeducted,
      cashBankRefund,
      refundMode: cashBankRefund > 0 ? refundMode : 'credit_adjustment',
      refundAccount: refundAccountLabel,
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
      localStorage.setItem(SALES_RETURNS_KEY, JSON.stringify(nextReturns));
    } catch {
      // Ignore
    }

    appendReturnLog(
      returnNo,
      `Sales Return ${returnNo} against ${selectedBill.invoiceNo}`,
      creditDeducted > 0 && cashBankRefund > 0
        ? `${selectedBill.customerName} · Credit -${formatINR(creditDeducted)} · Refund ${formatINR(cashBankRefund)} (${refundMode.toUpperCase()})`
        : creditDeducted > 0
          ? `${selectedBill.customerName} · Deducted ${formatINR(creditDeducted)} from Credit`
          : `${selectedBill.customerName} · Refunded ${formatINR(cashBankRefund)} (${refundMode.toUpperCase()})`,
      actor
    );

    setSelectedLines({});
    setReturnQtyMap({});
    setRemarks('');
    showToast(
      creditDeducted > 0 && cashBankRefund > 0
        ? `Returned ${formatINR(totalAmount)}: -${formatINR(creditDeducted)} from Credit, ${formatINR(cashBankRefund)} via ${refundAccountLabel}.`
        : creditDeducted > 0
          ? `Returned ${formatINR(totalAmount)} deducted from ${selectedBill.customerName}'s Credit balance.`
          : `Returned ${formatINR(totalAmount)} refunded via ${refundAccountLabel}.`
    );
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return returnsList.filter((ret) => {
      if (!q) return true;
      return (
        String(ret.returnNo || '').toLowerCase().includes(q) ||
        String(ret.invoiceNo || '').toLowerCase().includes(q) ||
        String(ret.customerName || '').toLowerCase().includes(q) ||
        String(ret.refundAccount || '').toLowerCase().includes(q) ||
        (ret.items || []).some((it) =>
          String(it.productName || '').toLowerCase().includes(q)
        )
      );
    });
  }, [returnsList, historySearch]);

  const stats = useMemo(() => {
    const totalCreditDeducted = returnsList.reduce(
      (s, r) => s + Number(r.creditDeducted || 0),
      0
    );
    const totalRefunded = returnsList.reduce(
      (s, r) => s + Number(r.cashBankRefund || 0),
      0
    );
    return {
      bills: invoices.length,
      returnsCount: returnsList.length,
      totalCreditDeducted,
      totalRefunded,
    };
  }, [invoices, returnsList]);

  return (
    <section className="ims-sr-page" style={themeStyle}>
      <div className="ims-sr-header">
        <div>
          <h1 className="ims-sr-title">Sales Return</h1>
          <p className="ims-sr-subtitle">
            Open any created bill to return items. If the customer has a credit balance, it deducts from credit first; otherwise refund via Cash or Bank.
          </p>
        </div>
      </div>

      {toast && <div className="ims-sr-toast">{toast}</div>}

      <div className="ims-sr-stats">
        <div className="ims-sr-stat">
          <p className="ims-sr-stat-label">Created Bills</p>
          <p className="ims-sr-stat-value">{stats.bills}</p>
        </div>
        <div className="ims-sr-stat">
          <p className="ims-sr-stat-label">Sales Returns</p>
          <p className="ims-sr-stat-value">{stats.returnsCount}</p>
        </div>
        <div className="ims-sr-stat">
          <p className="ims-sr-stat-label">Adjusted From Credit</p>
          <p className="ims-sr-stat-value">{formatINR(stats.totalCreditDeducted)}</p>
        </div>
        <div className="ims-sr-stat">
          <p className="ims-sr-stat-label">Cash / Bank Refunded</p>
          <p className="ims-sr-stat-value">{formatINR(stats.totalRefunded)}</p>
        </div>
      </div>

      <div className="ims-sr-layout">
        {/* Left: All Created Sales Bills */}
        <aside className="ims-sr-card">
          <div className="ims-sr-card-head">
            <h2 className="ims-sr-card-title">
              <Receipt size={15} />
              <span>All Sales Bills ({filteredBills.length})</span>
            </h2>
            <div className="ims-sr-search-wrap" style={{ width: '100%' }}>
              <Search size={14} className="ims-sr-search-icon" />
              <input
                type="search"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                onKeyDown={handleBillSearchKeyDown}
                placeholder="Search bill no. or customer..."
                className="ims-sr-search"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div className="ims-sr-bill-list">
            {filteredBills.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                No sales bills found.
              </div>
            ) : (
              filteredBills.map((inv) => {
                const isSelected = selectedBill?.id === inv.id;
                const mode = String(inv.paymentType || 'cash').toLowerCase();
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setSelectedBillId(inv.id);
                      setSelectedLines({});
                      setReturnQtyMap({});
                    }}
                    className={`ims-sr-bill-item ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="ims-sr-bill-top">
                      <span className="ims-sr-bill-no">{inv.invoiceNo}</span>
                      <span
                        className={`ims-sr-badge ${
                          mode === 'credit'
                            ? 'is-credit'
                            : mode === 'bank'
                              ? 'is-bank'
                              : 'is-cash'
                        }`}
                      >
                        {mode.toUpperCase()}
                      </span>
                    </div>
                    <div className="ims-sr-bill-sub font-semibold">
                      {inv.customerName || 'Walk-in Customer'}
                    </div>
                    <div className="ims-sr-bill-sub">
                      {(inv.items || []).length} items · {formatINR(inv.totalAmount)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Open Bill Return Form */}
        <form onSubmit={handleSubmitReturn} className="ims-sr-card">
          <div className="ims-sr-card-head">
            <div>
              <h2 className="ims-sr-card-title">
                <RotateCcw size={15} />
                <span>
                  {selectedBill
                    ? `Bill ${selectedBill.invoiceNo} — Sales Return`
                    : 'Select a Sales Bill'}
                </span>
              </h2>
              {selectedBill && (
                <div className="text-[11.5px] text-slate-500 mt-0.5">
                  Customer: <strong>{selectedBill.customerName}</strong> · Paid via{' '}
                  <strong>{selectedBill.paymentAccount || selectedBill.paymentType}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Automatic Credit Deduction vs Cash/Bank Refund Banner */}
          {selectedBill && (
            <div
              className={`ims-sr-settlement-box ${
                customerCreditBalance > 0 ? 'is-credit-applied' : ''
              }`}
            >
              <div className="flex items-center gap-2">
                <CreditCard size={15} />
                <span>
                  Customer Credit Balance:{' '}
                  <strong>{formatINR(customerCreditBalance)}</strong>
                  {customerCreditBalance > 0
                    ? ' — return will be deducted from credit first.'
                    : ' — no credit balance, select Cash or Bank refund.'}
                </span>
              </div>

              {(customerCreditBalance <= 0 || draftSummary.cashBankRefund > 0) && (
                <div className="ims-sr-refund-box">
                  <span className="text-[11px] font-extrabold uppercase text-slate-500">
                    Refund Via:
                  </span>
                  <button
                    type="button"
                    onClick={() => setRefundMode('cash')}
                    className={`ims-sr-mode-btn ${
                      refundMode === 'cash' ? 'is-active' : ''
                    }`}
                  >
                    <Wallet size={13} />
                    <span>Cash</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundMode('bank')}
                    className={`ims-sr-mode-btn ${
                      refundMode === 'bank' ? 'is-active' : ''
                    }`}
                  >
                    <Landmark size={13} />
                    <span>Bank</span>
                  </button>
                  {refundMode === 'bank' && (
                    <input
                      type="text"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="Bank account name"
                      className="ims-sr-input"
                      style={{ width: 170 }}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          <div className="ims-sr-table-wrap" style={{ marginTop: 12 }}>
            <table className="ims-sr-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Product / SKU</th>
                  <th>Batch / Exp</th>
                  <th>Billed</th>
                  <th>Returned</th>
                  <th>Return Qty</th>
                  <th>Reason</th>
                  <th>Unit Rate</th>
                  <th>Line Return</th>
                </tr>
              </thead>
              <tbody>
                {billLines.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-500">
                      No line items in the selected bill.
                    </td>
                  </tr>
                ) : (
                  billLines.map((line) => {
                    const isChecked = Boolean(selectedLines[line.lineKey]);
                    const disabled = line.remainingQty <= 0;
                    const qtyVal = Math.min(
                      line.remainingQty,
                      Math.max(1, Number(returnQtyMap[line.lineKey] ?? 1) || 1)
                    );
                    const lineTotal = isChecked ? qtyVal * line.unitRate : 0;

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
                                  prev[line.lineKey] ?? Math.min(1, line.remainingQty),
                              }));
                            }}
                            className="ims-sr-check-btn"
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
                          <div className="ims-sr-mono text-slate-500">
                            {line.sku} · HSN {line.hsn}
                          </div>
                        </td>
                        <td className="ims-sr-mono text-slate-600">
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
                            className="ims-sr-input is-qty"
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
                            className="ims-sr-select"
                          >
                            {RETURN_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="ims-sr-mono">{formatINR(line.unitRate)}</td>
                        <td className="ims-sr-mono font-bold">
                          {formatINR(lineTotal)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="ims-sr-footer-bar">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional return remarks..."
              className="ims-sr-input"
              style={{ width: 250, maxWidth: '100%' }}
            />

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                  {draftSummary.creditDeducted > 0
                    ? `Credit -${formatINR(draftSummary.creditDeducted)} · Refund ${formatINR(draftSummary.cashBankRefund)}`
                    : `Refund (${refundMode.toUpperCase()})`}
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {formatINR(draftSummary.totalReturn)}
                </div>
              </div>

              <button
                type="submit"
                disabled={!selectedBill || draftSummary.totalQty <= 0}
                className="ims-sr-btn-accent"
              >
                <RotateCcw size={15} />
                <span>Process Sales Return</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Sales Return History */}
      <div className="ims-sr-card">
        <div className="ims-sr-card-head">
          <h2 className="ims-sr-card-title">
            <FileText size={15} />
            <span>Sales Return History ({filteredHistory.length})</span>
          </h2>
          <div className="ims-sr-search-wrap">
            <Search size={14} className="ims-sr-search-icon" />
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search SR, INV, customer..."
              className="ims-sr-search"
            />
          </div>
        </div>

        <div className="ims-sr-table-wrap">
          <table className="ims-sr-table">
            <thead>
              <tr>
                <th>Return No.</th>
                <th>Against Bill</th>
                <th>Customer</th>
                <th>Returned Items</th>
                <th>Credit Deducted</th>
                <th>Cash / Bank Refund</th>
                <th>Created By</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No sales returns recorded yet.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((ret) => (
                  <tr key={ret.id}>
                    <td className="ims-sr-mono">{ret.returnNo}</td>
                    <td className="ims-sr-mono text-slate-600">{ret.invoiceNo}</td>
                    <td className="font-bold text-slate-900">{ret.customerName}</td>
                    <td>
                      {(ret.items || [])
                        .map((it) => `${it.productName} (×${it.returnQty})`)
                        .join(', ')}
                    </td>
                    <td className="ims-sr-mono">
                      {ret.creditDeducted > 0 ? (
                        <span className="ims-sr-badge is-credit">
                          -{formatINR(ret.creditDeducted)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {ret.cashBankRefund > 0 ? (
                        <span className="ims-sr-badge is-returned">
                          {formatINR(ret.cashBankRefund)} · {ret.refundAccount}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Adjusted in Credit
                        </span>
                      )}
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