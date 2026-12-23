import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Wallet,
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  Download,
  X,
} from 'lucide-react';
import '../../../styles/expenses.css';

const EXPENSES_KEY = 'apphive_ims_expenses_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const EXPENSE_CATEGORIES = [
  'Shop Rent',
  'Electricity & Utilities',
  'Staff Salaries',
  'Logistics & Delivery',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Office Supplies',
  'Miscellaneous',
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
        to: '/admin/finance/expenses',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function ExpensesPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [cashBankEntries, setCashBankEntries] = useState(() =>
    safeReadArray(CASH_BANK_KEY)
  );
  const [expenses, setExpenses] = useState(() => safeReadArray(EXPENSES_KEY));

  const [typeFilter, setTypeFilter] = useState('all'); // all | credit | debit | expense
  const [modeFilter, setModeFilter] = useState('all'); // all | cash | bank
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    category: EXPENSE_CATEGORIES[0],
    title: '',
    vendorName: '',
    mode: 'cash', // 'cash' | 'bank'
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
      if (e.key === CASH_BANK_KEY) setCashBankEntries(safeReadArray(CASH_BANK_KEY));
      if (e.key === EXPENSES_KEY) setExpenses(safeReadArray(EXPENSES_KEY));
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

  // Unified ledger combining cash/bank entries (income, supplier payments, refunds) + manual expenses
  const ledgerRows = useMemo(() => {
    const expenseIds = new Set(expenses.map((e) => e.id));
    const list = [];

    for (const cb of cashBankEntries) {
      if (cb.expenseId && expenseIds.has(cb.expenseId)) continue;
      list.push({
        id: cb.id || `cb-${Math.random()}`,
        isExpense: cb.source === 'Expense',
        type: cb.type === 'credit' ? 'credit' : 'debit',
        source: cb.source || (cb.type === 'credit' ? 'Income' : 'Debit'),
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

    for (const exp of expenses) {
      list.push({
        id: exp.id,
        expenseId: exp.id,
        isExpense: true,
        type: 'debit',
        source: `Expense · ${exp.category}`,
        refNo: exp.refNo || 'EXP',
        partyName: exp.vendorName || exp.title || 'Operating Expense',
        mode: String(exp.mode || 'cash').toLowerCase() === 'bank' ? 'bank' : 'cash',
        account: exp.account || (exp.mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        amount: Number(exp.amount || 0) || 0,
        notes: exp.notes || exp.title || '',
        createdAt: exp.createdAt || '—',
        createdBy: exp.createdBy || 'Admin',
      });
    }

    return list;
  }, [cashBankEntries, expenses]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgerRows.filter((row) => {
      if (typeFilter === 'credit' && row.type !== 'credit') return false;
      if (typeFilter === 'debit' && row.type !== 'debit') return false;
      if (typeFilter === 'expense' && !row.isExpense) return false;
      if (modeFilter !== 'all' && row.mode !== modeFilter) return false;
      if (!q) return true;

      return (
        String(row.refNo || '').toLowerCase().includes(q) ||
        String(row.partyName || '').toLowerCase().includes(q) ||
        String(row.source || '').toLowerCase().includes(q) ||
        String(row.notes || '').toLowerCase().includes(q) ||
        String(row.account || '').toLowerCase().includes(q)
      );
    });
  }, [ledgerRows, typeFilter, modeFilter, search]);

  const stats = useMemo(() => {
    let totalCredit = 0;
    let totalDebit = 0;
    let cashBalance = 0;
    let bankBalance = 0;

    for (const r of ledgerRows) {
      const signed = r.type === 'credit' ? r.amount : -r.amount;
      if (r.type === 'credit') totalCredit += r.amount;
      else totalDebit += r.amount;

      if (r.mode === 'cash') cashBalance += signed;
      else bankBalance += signed;
    }

    return {
      totalCredit,
      totalDebit,
      netBalance: totalCredit - totalDebit,
      cashBalance,
      bankBalance,
    };
  }, [ledgerRows]);

  const openAddExpense = () => {
    setForm({
      category: EXPENSE_CATEGORIES[0],
      title: '',
      vendorName: '',
      mode: 'cash',
      account: 'Axis Bank (Nagpur HQ)',
      amount: '',
      refNo: `EXP-${Math.floor(1000 + Math.random() * 9000)}`,
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    const amt = Math.max(0.01, Number(form.amount) || 0);
    if (!amt || !form.title.trim()) return;

    const createdAt = new Date().toLocaleString('en-IN');
    const accountLabel =
      form.mode === 'bank'
        ? `Bank · ${form.account.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const refNo =
      (form.refNo || '').trim().toUpperCase() || `EXP-${Date.now().toString().slice(-4)}`;
    const expenseId = `exp-${Date.now()}`;

    const expRecord = {
      id: expenseId,
      category: form.category,
      title: form.title.trim(),
      vendorName: form.vendorName.trim() || form.title.trim(),
      mode: form.mode,
      account: accountLabel,
      amount: amt,
      refNo,
      notes: form.notes.trim() || form.title.trim(),
      createdAt,
      createdBy: actor,
    };

    const nextExpenses = [expRecord, ...expenses];
    setExpenses(nextExpenses);
    try {
      localStorage.setItem(EXPENSES_KEY, JSON.stringify(nextExpenses));
    } catch {
      // Ignore
    }

    const cbRecord = {
      id: `cb-${Date.now()}`,
      expenseId,
      type: 'debit',
      source: 'Expense',
      refNo,
      partyName: expRecord.vendorName,
      mode: form.mode,
      account: accountLabel,
      amount: amt,
      notes: `${form.category} · ${expRecord.title}`,
      createdAt,
      createdBy: actor,
    };

    const nextCb = [cbRecord, ...cashBankEntries];
    setCashBankEntries(nextCb);
    try {
      localStorage.setItem(CASH_BANK_KEY, JSON.stringify(nextCb));
    } catch {
      // Ignore
    }

    appendFinanceLog(
      refNo,
      `Expense ${formatINR(amt)} recorded (${form.category})`,
      `${expRecord.title} via ${accountLabel}`,
      actor
    );

    setModalOpen(false);
    showToast(`Added expense "${expRecord.title}" (${formatINR(amt)} via ${form.mode.toUpperCase()}).`);
  };

  const handleDeleteExpense = (expenseId) => {
    const nextExp = expenses.filter((e) => e.id !== expenseId);
    const nextCb = cashBankEntries.filter((c) => c.expenseId !== expenseId);
    setExpenses(nextExp);
    setCashBankEntries(nextCb);
    try {
      localStorage.setItem(EXPENSES_KEY, JSON.stringify(nextExp));
      localStorage.setItem(CASH_BANK_KEY, JSON.stringify(nextCb));
    } catch {
      // Ignore
    }
    showToast('Expense entry deleted.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Ref No',
      'Type',
      'Source / Category',
      'Party / Payee',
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
          r.type.toUpperCase(),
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
    a.download = `account-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredRows.length} ledger row(s).`);
  };

  return (
    <section className="ims-exp-page" style={themeStyle}>
      <div className="ims-exp-header">
        <div>
          <h1 className="ims-exp-title">Expenses &amp; Account Ledger</h1>
          <p className="ims-exp-subtitle">
            All income (credits from customers &amp; returns), supplier debits, and operating expenses across Cash &amp; Bank.
          </p>
        </div>

        <div className="ims-exp-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-exp-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddExpense}
            className="ims-exp-btn-accent"
          >
            <Plus size={15} />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-exp-toast">{toast}</div>}

      <div className="ims-exp-stats">
        <div className="ims-exp-stat">
          <p className="ims-exp-stat-label">Total Income (Credit)</p>
          <p className="ims-exp-stat-value is-credit">
            +{formatINR(stats.totalCredit)}
          </p>
          <p className="ims-exp-stat-meta">Customer bills &amp; credits</p>
        </div>

        <div className="ims-exp-stat">
          <p className="ims-exp-stat-label">Total Outflow (Debit)</p>
          <p className="ims-exp-stat-value is-debit">
            -{formatINR(stats.totalDebit)}
          </p>
          <p className="ims-exp-stat-meta">Suppliers, refunds &amp; expenses</p>
        </div>

        <div className="ims-exp-stat">
          <p className="ims-exp-stat-label">Cash Balance</p>
          <p className="ims-exp-stat-value">{formatINR(stats.cashBalance)}</p>
          <p className="ims-exp-stat-meta">Cash Drawer net</p>
        </div>

        <div className="ims-exp-stat">
          <p className="ims-exp-stat-label">Bank Balance</p>
          <p className="ims-exp-stat-value">{formatINR(stats.bankBalance)}</p>
          <p className="ims-exp-stat-meta">
            Net Total: {formatINR(stats.netBalance)}
          </p>
        </div>
      </div>

      <div className="ims-exp-card">
        <div className="ims-exp-toolbar">
          <div className="ims-exp-pills">
            {[
              { key: 'all', label: 'All Ledger' },
              { key: 'credit', label: 'Income (Credit)' },
              { key: 'debit', label: 'All Debits' },
              { key: 'expense', label: 'Expenses Only' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`ims-exp-pill ${typeFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-exp-filters">
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="ims-exp-select"
              aria-label="Filter by mode"
            >
              <option value="all">Cash &amp; Bank</option>
              <option value="cash">Cash Only</option>
              <option value="bank">Bank Only</option>
            </select>

            <div className="ims-exp-search-wrap">
              <Search size={14} className="ims-exp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, party, category..."
                className="ims-exp-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-exp-table-wrap">
          <table className="ims-exp-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ref No.</th>
                <th>Type</th>
                <th>Source / Category</th>
                <th>Customer / Supplier / Payee</th>
                <th>Cash / Bank</th>
                <th>Amount</th>
                <th>Notes</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-500">
                    No ledger entries yet. Record a sale, supplier payment, or click Add Expense.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td className="text-xs text-slate-600">{row.createdAt}</td>
                    <td className="ims-exp-mono">{row.refNo}</td>
                    <td>
                      {row.type === 'credit' ? (
                        <span className="ims-exp-badge is-credit">
                          <ArrowDownLeft size={12} />
                          <span>Credit</span>
                        </span>
                      ) : (
                        <span className="ims-exp-badge is-debit">
                          <ArrowUpRight size={12} />
                          <span>Debit</span>
                        </span>
                      )}
                    </td>
                    <td className="font-bold text-slate-900">{row.source}</td>
                    <td className="font-semibold text-slate-800">{row.partyName}</td>
                    <td>
                      {row.mode === 'bank' ? (
                        <span className="ims-exp-badge is-bank">
                          <Landmark size={12} />
                          <span>{row.account}</span>
                        </span>
                      ) : (
                        <span className="ims-exp-badge is-cash">
                          <Wallet size={12} />
                          <span>Cash</span>
                        </span>
                      )}
                    </td>
                    <td className="ims-exp-mono font-bold">
                      {row.type === 'credit'
                        ? `+${formatINR(row.amount)}`
                        : `-${formatINR(row.amount)}`}
                    </td>
                    <td className="text-xs text-slate-600">
                      {row.notes || `By ${row.createdBy}`}
                    </td>
                    <td>
                      {row.expenseId ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(row.expenseId)}
                          className="ims-exp-icon-btn"
                          title="Delete expense"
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

      {/* Add Expense Modal */}
      {modalOpen && (
        <div
          className="ims-exp-modal-backdrop"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="ims-exp-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-exp-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Add Operating Expense
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-exp-btn-secondary"
                style={{ height: 30, padding: '0 8px' }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveExpense}>
              <div className="ims-exp-grid">
                <div className="ims-exp-field">
                  <label>Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value }))
                    }
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ims-exp-field">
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
                    placeholder="e.g. 2500"
                  />
                </div>

                <div className="ims-exp-field is-full">
                  <label>Expense Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="e.g. December Shop Rent / Electricity Bill"
                  />
                </div>

                <div className="ims-exp-field">
                  <label>Payee / Vendor</label>
                  <input
                    type="text"
                    value={form.vendorName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, vendorName: e.target.value }))
                    }
                    placeholder="Optional payee name"
                  />
                </div>

                <div className="ims-exp-field">
                  <label>Payment Mode *</label>
                  <select
                    value={form.mode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, mode: e.target.value }))
                    }
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank</option>
                  </select>
                </div>

                {form.mode === 'bank' && (
                  <div className="ims-exp-field is-full">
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

                <div className="ims-exp-field">
                  <label>Reference No.</label>
                  <input
                    type="text"
                    value={form.refNo}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, refNo: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-exp-field is-full">
                  <label>Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Optional details about this expense"
                  />
                </div>
              </div>

              <div className="ims-exp-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-exp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-exp-btn-accent">
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}