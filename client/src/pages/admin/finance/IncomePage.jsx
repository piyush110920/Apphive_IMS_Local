import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Wallet,
  Landmark,
  ArrowDownLeft,
  Trash2,
  Download,
  X,
} from 'lucide-react';
import '../../../styles/income.css';

const INCOME_KEY = 'apphive_ims_income_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CUSTOMER_PAYMENTS_KEY = 'apphive_ims_customer_payments_v1';
const PURCHASE_RETURNS_KEY = 'apphive_ims_purchase_returns_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const INCOME_CATEGORIES = [
  'Sales Billing',
  'Customer Payment',
  'Purchase Return Credit',
  'Consultancy & Service',
  'Interest Income',
  'Scrap / Asset Sale',
  'Rebate / Cashback',
  'Other Income',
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

function appendFinanceLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'finance',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/finance/income',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function IncomePage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [manualIncome, setManualIncome] = useState(() => safeReadArray(INCOME_KEY));
  const [cashBank, setCashBank] = useState(() => safeReadArray(CASH_BANK_KEY));
  const [salesInvoices, setSalesInvoices] = useState(() =>
    safeReadArray(SALES_INVOICES_KEY)
  );
  const [customerPayments, setCustomerPayments] = useState(() =>
    safeReadArray(CUSTOMER_PAYMENTS_KEY)
  );
  const [purchaseReturns, setPurchaseReturns] = useState(() =>
    safeReadArray(PURCHASE_RETURNS_KEY)
  );

  const [sourceFilter, setSourceFilter] = useState('all'); // all | billing | payments | returns | other
  const [modeFilter, setModeFilter] = useState('all'); // all | cash | bank
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'Consultancy & Service',
    title: '',
    partyName: '',
    mode: 'bank', // 'cash' | 'bank'
    account: 'Axis Bank (Nagpur HQ)',
    amount: '',
    refNo: '',
    notes: '',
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
      if (e.key === INCOME_KEY) setManualIncome(safeReadArray(INCOME_KEY));
      if (e.key === CASH_BANK_KEY) setCashBank(safeReadArray(CASH_BANK_KEY));
      if (e.key === SALES_INVOICES_KEY) setSalesInvoices(safeReadArray(SALES_INVOICES_KEY));
      if (e.key === CUSTOMER_PAYMENTS_KEY)
        setCustomerPayments(safeReadArray(CUSTOMER_PAYMENTS_KEY));
      if (e.key === PURCHASE_RETURNS_KEY)
        setPurchaseReturns(safeReadArray(PURCHASE_RETURNS_KEY));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  // Unified income feed (de-duplicated by refNo/id)
  const incomeRows = useMemo(() => {
    const rows = [];
    const seenRefs = new Set();
    const manualIds = new Set(manualIncome.map((m) => m.id));

    const pushUnique = (row) => {
      const dedupeKey = row.incomeId
        ? `inc:${row.incomeId}`
        : `${row.group}:${row.refNo}:${row.partyName}:${row.amount}`;
      if (seenRefs.has(dedupeKey)) return;
      seenRefs.add(dedupeKey);
      rows.push(row);
    };

    // 1. Manual income entries
    for (const inc of manualIncome) {
      pushUnique({
        id: inc.id,
        incomeId: inc.id,
        group: 'other',
        source: inc.category || 'Other Income',
        refNo: inc.refNo || 'INC',
        partyName: inc.partyName || inc.title || '—',
        mode: String(inc.mode || 'bank').toLowerCase() === 'cash' ? 'cash' : 'bank',
        account: inc.account || (inc.mode === 'cash' ? 'Cash Drawer' : 'Bank'),
        amount: Number(inc.amount || 0) || 0,
        notes: inc.notes || inc.title || '',
        createdAt: inc.createdAt || '—',
        createdBy: inc.createdBy || 'Admin',
      });
    }

    // 2. Credit entries in Cash & Bank ledger
    for (const cb of cashBank) {
      if (cb.type !== 'credit') continue;
      if (cb.incomeId && manualIds.has(cb.incomeId)) continue;
      const src = String(cb.source || 'Income');
      const group = src.toLowerCase().includes('return')
        ? 'returns'
        : src.toLowerCase().includes('payment') || src.toLowerCase().includes('settlement')
          ? 'payments'
          : src.toLowerCase().includes('billing') || src.toLowerCase().includes('sale')
            ? 'billing'
            : 'other';

      pushUnique({
        id: cb.id || `cb-${Math.random()}`,
        group,
        source: src,
        refNo: cb.refNo || 'TXN',
        partyName: cb.partyName || '—',
        mode: String(cb.mode || 'cash').toLowerCase() === 'bank' ? 'bank' : 'cash',
        account: cb.account || (cb.mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        amount: Number(cb.amount || 0) || 0,
        notes: cb.notes || '',
        createdAt: cb.createdAt || '—',
        createdBy: cb.createdBy || 'Admin',
      });
    }

    // 3. Fallback from Sales Invoices (Cash/Bank)
    for (const inv of salesInvoices) {
      const mode = String(inv.paymentType || 'cash').toLowerCase();
      if (mode === 'credit') continue;
      pushUnique({
        id: `inv-inc-${inv.id}`,
        group: 'billing',
        source: 'Sales Billing',
        refNo: inv.invoiceNo,
        partyName: inv.customerName || 'Walk-in Customer',
        mode: mode === 'bank' ? 'bank' : 'cash',
        account: inv.paymentAccount || (mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        amount: Number(inv.totalAmount || 0) || 0,
        notes: `${(inv.items || []).length} items`,
        createdAt: inv.createdAt || '—',
        createdBy: inv.createdBy || 'Admin',
      });
    }

    // 4. Fallback from Customer Payments
    for (const pay of customerPayments) {
      pushUnique({
        id: `pay-inc-${pay.id}`,
        group: 'payments',
        source: 'Customer Payment',
        refNo: pay.refNo || 'RCPT',
        partyName: pay.customerName || '—',
        mode: String(pay.mode || 'cash').toLowerCase() === 'bank' ? 'bank' : 'cash',
        account: pay.account || (pay.mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        amount: Number(pay.amount || 0) || 0,
        notes: pay.notes || 'Credit collected',
        createdAt: pay.createdAt || '—',
        createdBy: pay.createdBy || 'Admin',
      });
    }

    // 5. Fallback from Purchase Returns (debit notes)
    for (const ret of purchaseReturns) {
      pushUnique({
        id: `ret-inc-${ret.id}`,
        group: 'returns',
        source: 'Purchase Return Credit',
        refNo: ret.returnNo,
        partyName: ret.supplierName || '—',
        mode: String(ret.creditMode || 'bank').toLowerCase() === 'cash' ? 'cash' : 'bank',
        account: ret.creditAccount || 'Debit Note',
        amount: Number(ret.totalAmount || 0) || 0,
        notes: ret.remarks || 'Supplier return credit',
        createdAt: ret.createdAt || '—',
        createdBy: ret.createdBy || 'Admin',
      });
    }

    return rows;
  }, [manualIncome, cashBank, salesInvoices, customerPayments, purchaseReturns]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incomeRows.filter((row) => {
      if (sourceFilter !== 'all' && row.group !== sourceFilter) return false;
      if (modeFilter !== 'all' && row.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        String(row.refNo || '').toLowerCase().includes(q) ||
        String(row.partyName || '').toLowerCase().includes(q) ||
        String(row.source || '').toLowerCase().includes(q) ||
        String(row.account || '').toLowerCase().includes(q) ||
        String(row.notes || '').toLowerCase().includes(q)
      );
    });
  }, [incomeRows, sourceFilter, modeFilter, search]);

  const stats = useMemo(() => {
    let totalIncome = 0;
    let cashIncome = 0;
    let bankIncome = 0;
    let otherIncome = 0;

    for (const r of incomeRows) {
      const amt = Number(r.amount || 0) || 0;
      totalIncome += amt;
      if (r.mode === 'cash') cashIncome += amt;
      else bankIncome += amt;
      if (r.group === 'other') otherIncome += amt;
    }

    return { totalIncome, cashIncome, bankIncome, otherIncome };
  }, [incomeRows]);

  const openAddModal = () => {
    setForm({
      category: 'Consultancy & Service',
      title: '',
      partyName: '',
      mode: 'bank',
      account: 'Axis Bank (Nagpur HQ)',
      amount: '',
      refNo: `INC-${Math.floor(1000 + Math.random() * 9000)}`,
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSaveIncome = (e) => {
    e.preventDefault();
    const amt = Math.max(0.01, Number(form.amount) || 0);
    if (!amt || !form.title.trim()) return;

    const createdAt = new Date().toLocaleString('en-IN');
    const accountLabel =
      form.mode === 'bank'
        ? `Bank · ${form.account.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const refNo =
      (form.refNo || '').trim().toUpperCase() || `INC-${Date.now().toString().slice(-4)}`;
    const incomeId = `inc-${Date.now()}`;

    const incRecord = {
      id: incomeId,
      category: form.category,
      title: form.title.trim(),
      partyName: form.partyName.trim() || form.title.trim(),
      mode: form.mode,
      account: accountLabel,
      amount: amt,
      refNo,
      notes: form.notes.trim() || form.title.trim(),
      createdAt,
      createdBy: actor,
    };

    const nextManual = [incRecord, ...manualIncome];
    setManualIncome(nextManual);
    try {
      localStorage.setItem(INCOME_KEY, JSON.stringify(nextManual));
    } catch {
      // Ignore
    }

    const cbRecord = {
      id: `cb-${Date.now()}`,
      incomeId,
      type: 'credit',
      source: form.category,
      refNo,
      partyName: incRecord.partyName,
      mode: form.mode,
      account: accountLabel,
      amount: amt,
      notes: incRecord.notes,
      createdAt,
      createdBy: actor,
    };

    const nextCb = [cbRecord, ...cashBank];
    setCashBank(nextCb);
    try {
      localStorage.setItem(CASH_BANK_KEY, JSON.stringify(nextCb));
    } catch {
      // Ignore
    }

    appendFinanceLog(
      refNo,
      `Income ${formatINR(amt)} recorded (${form.category})`,
      `${incRecord.title} via ${accountLabel}`,
      actor
    );

    setModalOpen(false);
    showToast(`Added income "${incRecord.title}" (${formatINR(amt)}).`);
  };

  const handleDeleteManual = (incomeId) => {
    const nextManual = manualIncome.filter((i) => i.id !== incomeId);
    const nextCb = cashBank.filter((c) => c.incomeId !== incomeId);
    setManualIncome(nextManual);
    setCashBank(nextCb);
    try {
      localStorage.setItem(INCOME_KEY, JSON.stringify(nextManual));
      localStorage.setItem(CASH_BANK_KEY, JSON.stringify(nextCb));
    } catch {
      // Ignore
    }
    showToast('Income entry deleted.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Ref No',
      'Source',
      'Party',
      'Mode',
      'Account',
      'Amount',
      'Notes',
      'By',
    ];
    const lines = [headers.join(',')];
    for (const r of filteredRows) {
      lines.push(
        [
          r.createdAt,
          r.refNo,
          r.source,
          r.partyName,
          r.mode.toUpperCase(),
          r.account,
          r.amount,
          r.notes,
          r.createdBy,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `income-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredRows.length} income row(s).`);
  };

  return (
    <section className="ims-inc-page" style={themeStyle}>
      <div className="ims-inc-header">
        <div>
          <h1 className="ims-inc-title">Income Ledger</h1>
          <p className="ims-inc-subtitle">
            All incoming revenue from sales bills, customer credit payments, return credits, and other income.
          </p>
        </div>

        <div className="ims-inc-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-inc-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="ims-inc-btn-accent"
          >
            <Plus size={15} />
            <span>Add Income</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-inc-toast">{toast}</div>}

      <div className="ims-inc-stats">
        <div className="ims-inc-stat">
          <p className="ims-inc-stat-label">Total Income</p>
          <p className="ims-inc-stat-value is-total">
            +{formatINR(stats.totalIncome)}
          </p>
          <p className="ims-inc-stat-meta">{incomeRows.length} entries</p>
        </div>

        <div className="ims-inc-stat">
          <p className="ims-inc-stat-label">Cash Income</p>
          <p className="ims-inc-stat-value">{formatINR(stats.cashIncome)}</p>
          <p className="ims-inc-stat-meta">Cash Drawer inflows</p>
        </div>

        <div className="ims-inc-stat">
          <p className="ims-inc-stat-label">Bank Income</p>
          <p className="ims-inc-stat-value">{formatINR(stats.bankIncome)}</p>
          <p className="ims-inc-stat-meta">UPI / NEFT / Bank inflows</p>
        </div>

        <div className="ims-inc-stat">
          <p className="ims-inc-stat-label">Other Income</p>
          <p className="ims-inc-stat-value">{formatINR(stats.otherIncome)}</p>
          <p className="ims-inc-stat-meta">Manual &amp; non-invoice</p>
        </div>
      </div>

      <div className="ims-inc-card">
        <div className="ims-inc-toolbar">
          <div className="ims-inc-pills">
            {[
              { key: 'all', label: 'All Income' },
              { key: 'billing', label: 'Sales Billing' },
              { key: 'payments', label: 'Customer Payments' },
              { key: 'returns', label: 'Return Credits' },
              { key: 'other', label: 'Other Income' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSourceFilter(tab.key)}
                className={`ims-inc-pill ${sourceFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-inc-filters">
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="ims-inc-select"
              aria-label="Filter by payment mode"
            >
              <option value="all">Cash &amp; Bank</option>
              <option value="cash">Cash Only</option>
              <option value="bank">Bank Only</option>
            </select>

            <div className="ims-inc-search-wrap">
              <Search size={14} className="ims-inc-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, party, source..."
                className="ims-inc-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-inc-table-wrap">
          <table className="ims-inc-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ref No.</th>
                <th>Source</th>
                <th>Party / Customer</th>
                <th>Cash / Bank</th>
                <th>Amount</th>
                <th>Notes</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    No income records yet. Complete a bill, collect payment, or click Add Income.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td className="text-xs text-slate-600">{row.createdAt}</td>
                    <td className="ims-inc-mono">{row.refNo}</td>
                    <td>
                      <span className="ims-inc-badge is-source">
                        <ArrowDownLeft size={12} />
                        <span>{row.source}</span>
                      </span>
                    </td>
                    <td className="font-bold text-slate-900">{row.partyName}</td>
                    <td>
                      {row.mode === 'bank' ? (
                        <span className="ims-inc-badge is-bank">
                          <Landmark size={12} />
                          <span>{row.account}</span>
                        </span>
                      ) : (
                        <span className="ims-inc-badge is-cash">
                          <Wallet size={12} />
                          <span>Cash</span>
                        </span>
                      )}
                    </td>
                    <td className="ims-inc-mono font-bold text-emerald-700">
                      +{formatINR(row.amount)}
                    </td>
                    <td className="text-xs text-slate-600">
                      {row.notes || `By ${row.createdBy}`}
                    </td>
                    <td>
                      {row.incomeId ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteManual(row.incomeId)}
                          className="ims-inc-icon-btn"
                          title="Delete income entry"
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Auto</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Income Modal */}
      {modalOpen && (
        <div
          className="ims-inc-modal-backdrop"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="ims-inc-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-inc-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Add Other Income
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-inc-btn-secondary"
                style={{ height: 30, padding: '0 8px' }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveIncome}>
              <div className="ims-inc-grid">
                <div className="ims-inc-field">
                  <label>Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value }))
                    }
                  >
                    {INCOME_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ims-inc-field">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    placeholder="e.g. 5000"
                  />
                </div>

                <div className="ims-inc-field is-full">
                  <label>Income Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="e.g. Bank Interest / Packaging Scrap Sale"
                  />
                </div>

                <div className="ims-inc-field">
                  <label>From / Party</label>
                  <input
                    type="text"
                    value={form.partyName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, partyName: e.target.value }))
                    }
                    placeholder="Optional party name"
                  />
                </div>

                <div className="ims-inc-field">
                  <label>Mode *</label>
                  <select
                    value={form.mode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, mode: e.target.value }))
                    }
                  >
                    <option value="bank">Bank</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                {form.mode === 'bank' && (
                  <div className="ims-inc-field is-full">
                    <label>Bank Account</label>
                    <input
                      type="text"
                      value={form.account}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, account: e.target.value }))
                      }
                      placeholder="e.g. Axis Bank (Nagpur HQ)"
                    />
                  </div>
                )}

                <div className="ims-inc-field">
                  <label>Reference No.</label>
                  <input
                    type="text"
                    value={form.refNo}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, refNo: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-inc-field is-full">
                  <label>Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Optional details"
                  />
                </div>
              </div>

              <div className="ims-inc-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-inc-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-inc-btn-accent">
                  Save Income
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}