import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  Wallet,
  Landmark,
  CreditCard,
  History,
  Plus,
  X,
  RotateCcw,
} from 'lucide-react';
import '../../../styles/customer-payments.css';

const CUSTOMERS_STORAGE_KEY = 'apphive_ims_customers_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CUSTOMER_CREDITS_KEY = 'apphive_ims_customer_credits_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const CUSTOMER_PAYMENTS_KEY = 'apphive_ims_customer_payments_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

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

function formatSignedINR(val) {
  const num = Math.round(Number(val || 0) * 100) / 100;
  const abs = formatINR(Math.abs(num));
  if (num > 0) return `+${abs}`;
  if (num < 0) return `-${abs}`;
  return abs;
}

function deductCustomerCredit(credits, customerName, customerId, amountToDeduct) {
  let remaining = Math.max(0, Number(amountToDeduct) || 0);
  const nameKey = String(customerName || '').trim().toLowerCase();

  return credits.map((entry) => {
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
}

function appendPaymentLog(docNo, title, detail, actor) {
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
        to: '/admin/sales/customer-payments',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function CustomerPaymentsPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [customers, setCustomers] = useState(() => safeReadArray(CUSTOMERS_STORAGE_KEY));
  const [invoices, setInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));
  const [credits, setCredits] = useState(() => safeReadArray(CUSTOMER_CREDITS_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(SALES_RETURNS_KEY));
  const [payments, setPayments] = useState(() => safeReadArray(CUSTOMER_PAYMENTS_KEY));

  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [scopeGlobal, setScopeGlobal] = useState(false); // false = selected customer KPIs, true = all customers
  const [historyFilter, setHistoryFilter] = useState('all'); // all | ledger | returns
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    customerName: '',
    mode: 'cash',
    account: 'Axis Bank (Nagpur HQ)',
    amount: 0,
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
          // Fallback to local config
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === CUSTOMERS_STORAGE_KEY) setCustomers(safeReadArray(CUSTOMERS_STORAGE_KEY));
      if (e.key === SALES_INVOICES_KEY) setInvoices(safeReadArray(SALES_INVOICES_KEY));
      if (e.key === CUSTOMER_CREDITS_KEY) setCredits(safeReadArray(CUSTOMER_CREDITS_KEY));
      if (e.key === SALES_RETURNS_KEY) setReturnsList(safeReadArray(SALES_RETURNS_KEY));
      if (e.key === CUSTOMER_PAYMENTS_KEY) setPayments(safeReadArray(CUSTOMER_PAYMENTS_KEY));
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

  const customerLedgers = useMemo(() => {
    const map = new Map();

    const ensure = (name, meta = {}) => {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: meta.id || '',
          name: clean,
          phone: meta.phone || '',
          gstin: meta.gstin || '',
          creditBalance: 0,
          totalBilled: 0,
          billsCount: 0,
          totalCollected: 0,
          totalReturned: 0,
          returnsCount: 0,
          creditAdjusted: 0,
          cashBankRefunded: 0,
          history: [],
        });
      }
      return map.get(key);
    };

    for (const c of customers) ensure(c.name, c);

    for (const inv of invoices) {
      const entry = ensure(inv.customerName, inv.customer);
      if (!entry) continue;
      const amt = Number(inv.totalAmount || 0) || 0;
      const mode = String(inv.paymentType || 'cash').toLowerCase();
      entry.totalBilled += amt;
      entry.billsCount += 1;
      if (mode !== 'credit') entry.totalCollected += amt;

      entry.history.push({
        id: `inv-${inv.id}`,
        category: 'ledger',
        date: inv.createdAt || 'Bill',
        refNo: inv.invoiceNo,
        kind: mode === 'credit' ? 'Credit Bill' : 'Invoice Paid',
        mode,
        account:
          inv.paymentAccount ||
          (mode === 'bank' ? 'Bank' : mode === 'credit' ? 'Credit Account' : 'Cash Drawer'),
        amount: amt,
        notes: `${(inv.items || []).length} items`,
        createdBy: inv.createdBy || 'Admin',
      });
    }

    for (const cr of credits) {
      const entry = ensure(cr.customerName, { id: cr.customerId });
      if (!entry) continue;
      const openBal =
        cr.status === 'closed' || cr.status === 'paid'
          ? 0
          : Number(cr.balanceDue ?? cr.amount ?? 0) || 0;
      entry.creditBalance += openBal;
    }

    for (const ret of returnsList) {
      const entry = ensure(ret.customerName, { id: ret.customerId });
      if (!entry) continue;
      const amt = Number(ret.totalAmount || 0) || 0;
      const credAdj = Number(ret.creditDeducted || 0) || 0;
      const refundAmt = Number(ret.cashBankRefund || 0) || 0;
      entry.totalReturned += amt;
      entry.returnsCount += 1;
      entry.creditAdjusted += credAdj;
      entry.cashBankRefunded += refundAmt;

      const itemsSummary = (ret.items || [])
        .map((it) => `${it.productName} (×${it.returnQty})`)
        .join(', ');

      entry.history.push({
        id: `ret-${ret.id}`,
        category: 'returns',
        date: ret.createdAt || 'Return',
        refNo: ret.returnNo,
        kind: 'Sales Return',
        mode: 'return',
        account:
          credAdj > 0 && refundAmt > 0
            ? `Credit -${formatINR(credAdj)} · ${ret.refundAccount}`
            : credAdj > 0
              ? `Credit -${formatINR(credAdj)}`
              : ret.refundAccount || 'Refund',
        amount: amt,
        notes: itemsSummary || ret.remarks || 'Returned items',
        createdBy: ret.createdBy || 'Admin',
      });
    }

    for (const pay of payments) {
      const entry = ensure(pay.customerName, { id: pay.customerId });
      if (!entry) continue;
      const amt = Number(pay.amount || 0) || 0;
      entry.totalCollected += amt;
      entry.history.push({
        id: pay.id,
        category: 'ledger',
        date: pay.createdAt || 'Payment',
        refNo: pay.refNo || 'RCPT',
        kind: 'Payment Received',
        mode: pay.mode === 'bank' ? 'bank' : 'cash',
        account: pay.account || (pay.mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        amount: amt,
        notes: pay.notes || 'Credit settled',
        createdBy: pay.createdBy || 'Admin',
      });
    }

    return Array.from(map.values()).sort((a, b) => b.creditBalance - a.creditBalance);
  }, [customers, invoices, credits, returnsList, payments]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customerLedgers;
    return customerLedgers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.gstin || '').toLowerCase().includes(q)
    );
  }, [customerLedgers, search]);

  const selectedCustomer = useMemo(
    () =>
      customerLedgers.find((c) => c.key === selectedKey) ||
      filteredCustomers[0] ||
      null,
    [customerLedgers, selectedKey, filteredCustomers]
  );

  const globalStats = useMemo(() => {
    let openCredit = 0;
    let totalCollected = 0;
    let totalReturned = 0;
    let totalBilled = 0;
    let billsCount = 0;
    let returnsCount = 0;

    for (const c of customerLedgers) {
      openCredit += c.creditBalance;
      totalCollected += c.totalCollected;
      totalReturned += c.totalReturned;
      totalBilled += c.totalBilled;
      billsCount += c.billsCount;
      returnsCount += c.returnsCount;
    }

    return {
      totalCollected,
      openCredit,
      totalReturned,
      totalBilled,
      billsCount,
      returnsCount,
      customersCount: customerLedgers.length,
    };
  }, [customerLedgers]);

  const activeKpis = useMemo(() => {
    if (scopeGlobal || !selectedCustomer) {
      return {
        labelPrefix: 'All Customers',
        collected: globalStats.totalCollected,
        creditPending: globalStats.openCredit,
        returned: globalStats.totalReturned,
        billed: globalStats.totalBilled,
        billsCount: globalStats.billsCount,
        returnsCount: globalStats.returnsCount,
      };
    }
    return {
      labelPrefix: selectedCustomer.name,
      collected: selectedCustomer.totalCollected,
      creditPending: selectedCustomer.creditBalance,
      returned: selectedCustomer.totalReturned,
      billed: selectedCustomer.totalBilled,
      billsCount: selectedCustomer.billsCount,
      returnsCount: selectedCustomer.returnsCount,
    };
  }, [scopeGlobal, selectedCustomer, globalStats]);

  const filteredHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    if (historyFilter === 'returns') {
      return selectedCustomer.history.filter((h) => h.category === 'returns');
    }
    if (historyFilter === 'ledger') {
      return selectedCustomer.history.filter((h) => h.category !== 'returns');
    }
    return selectedCustomer.history;
  }, [selectedCustomer, historyFilter]);

  const openReceiveModal = (cus) => {
    const target = cus || selectedCustomer;
    setPayForm({
      customerName: target?.name || '',
      mode: 'cash',
      account: 'Axis Bank (Nagpur HQ)',
      amount: target?.creditBalance > 0 ? target.creditBalance : 500,
      refNo: `RCPT-${Math.floor(1000 + Math.random() * 9000)}`,
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSavePayment = (e) => {
    e.preventDefault();
    const cleanName = payForm.customerName.trim();
    const amt = Math.max(1, Number(payForm.amount) || 0);
    if (!cleanName || amt <= 0) return;

    const createdAt = new Date().toLocaleString('en-IN');
    const accountLabel =
      payForm.mode === 'bank'
        ? `Bank · ${payForm.account.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const refNo =
      (payForm.refNo || '').trim().toUpperCase() ||
      `RCPT-${Date.now().toString().slice(-4)}`;

    const matched = customerLedgers.find(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );

    const record = {
      id: `cp-${Date.now()}`,
      customerId: matched?.id || '',
      customerName: cleanName,
      mode: payForm.mode,
      account: accountLabel,
      amount: amt,
      refNo,
      notes: payForm.notes.trim(),
      createdAt,
      createdBy: actor,
    };

    const nextPayments = [record, ...payments];
    setPayments(nextPayments);
    try {
      localStorage.setItem(CUSTOMER_PAYMENTS_KEY, JSON.stringify(nextPayments));
    } catch {
      // Ignore
    }

    const nextCredits = deductCustomerCredit(
      credits,
      cleanName,
      matched?.id || '',
      amt
    );
    setCredits(nextCredits);
    try {
      localStorage.setItem(CUSTOMER_CREDITS_KEY, JSON.stringify(nextCredits));
    } catch {
      // Ignore
    }

    try {
      const existingCashBank = safeReadArray(CASH_BANK_KEY);
      localStorage.setItem(
        CASH_BANK_KEY,
        JSON.stringify([
          {
            id: `cb-${Date.now()}`,
            type: 'credit',
            source: 'Customer Payment',
            refNo,
            partyName: cleanName,
            mode: payForm.mode,
            account: accountLabel,
            amount: amt,
            createdAt,
            createdBy: actor,
          },
          ...existingCashBank,
        ])
      );
    } catch {
      // Ignore
    }

    appendPaymentLog(
      refNo,
      `Payment ${formatINR(amt)} received from ${cleanName}`,
      `${accountLabel} · Ref ${refNo}`,
      actor
    );

    setSelectedKey(cleanName.toLowerCase());
    setScopeGlobal(false);
    setModalOpen(false);
    showToast(`Recorded ${formatINR(amt)} (${payForm.mode.toUpperCase()}) from ${cleanName}.`);
  };

  return (
    <section className="ims-cp-page" style={themeStyle}>
      <div className="ims-cp-header">
        <div>
          <h1 className="ims-cp-title">Customer Payments</h1>
          <p className="ims-cp-subtitle">
            Showing metrics for <strong>{activeKpis.labelPrefix}</strong> · Click any customer to inspect collections, credit, and returns.
          </p>
        </div>

        <div className="ims-cp-header-actions">
          <button
            type="button"
            onClick={() => setScopeGlobal((v) => !v)}
            className="ims-cp-btn-secondary"
          >
            <span>{scopeGlobal ? 'Show Selected Customer' : 'All Customers Summary'}</span>
          </button>
          <button
            type="button"
            onClick={() => openReceiveModal(selectedCustomer)}
            className="ims-cp-btn-accent"
          >
            <Plus size={15} />
            <span>Receive Payment</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-cp-toast">{toast}</div>}

      {/* Top KPI Strip (switches to selected customer on click) */}
      <div className="ims-cp-stats">
        <div className="ims-cp-stat">
          <p className="ims-cp-stat-label">Total Collection Till Date</p>
          <p className="ims-cp-stat-value is-collected">
            {formatINR(activeKpis.collected)}
          </p>
          <p className="ims-cp-stat-meta">{activeKpis.labelPrefix}</p>
        </div>

        <div className="ims-cp-stat">
          <p className="ims-cp-stat-label">Total Credit Pending</p>
          <p className="ims-cp-stat-value is-due">
            {activeKpis.creditPending > 0
              ? formatSignedINR(activeKpis.creditPending)
              : formatINR(0)}
          </p>
          <p className="ims-cp-stat-meta">Open receivable</p>
        </div>

        <div className="ims-cp-stat">
          <p className="ims-cp-stat-label">Total Returned</p>
          <p className="ims-cp-stat-value is-returned">
            {formatINR(activeKpis.returned)}
          </p>
          <p className="ims-cp-stat-meta">{activeKpis.returnsCount} return(s)</p>
        </div>

        <div className="ims-cp-stat">
          <p className="ims-cp-stat-label">Total Billed</p>
          <p className="ims-cp-stat-value">{formatINR(activeKpis.billed)}</p>
          <p className="ims-cp-stat-meta">{activeKpis.billsCount} invoice(s)</p>
        </div>

        <div className="ims-cp-stat">
          <p className="ims-cp-stat-label">Avg. Bill Value</p>
          <p className="ims-cp-stat-value">
            {formatINR(
              activeKpis.billsCount > 0
                ? activeKpis.billed / activeKpis.billsCount
                : 0
            )}
          </p>
          <p className="ims-cp-stat-meta">
            {globalStats.customersCount} total customers
          </p>
        </div>
      </div>

      <div className="ims-cp-layout">
        {/* Left: All Customers */}
        <aside className="ims-cp-card">
          <div className="ims-cp-card-head">
            <h2 className="ims-cp-card-title">
              <Users size={15} />
              <span>Customers ({filteredCustomers.length})</span>
            </h2>
            <div className="ims-cp-search-wrap">
              <Search size={14} className="ims-cp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer..."
                className="ims-cp-search"
              />
            </div>
          </div>

          <div className="ims-cp-list">
            {filteredCustomers.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                No customers found.
              </div>
            ) : (
              filteredCustomers.map((cus) => {
                const isSelected = !scopeGlobal && selectedCustomer?.key === cus.key;
                const pillCls =
                  cus.creditBalance > 0
                    ? 'is-credit'
                    : cus.totalCollected > 0
                      ? 'is-settled'
                      : 'is-zero';

                return (
                  <button
                    key={cus.key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(cus.key);
                      setScopeGlobal(false);
                    }}
                    className={`ims-cp-cus-btn ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="ims-cp-cus-top">
                      <span className="ims-cp-cus-name">{cus.name}</span>
                      <span className={`ims-cp-bal-pill ${pillCls}`}>
                        {formatSignedINR(cus.creditBalance)}
                      </span>
                    </div>
                    <div className="ims-cp-cus-sub">
                      Collected {formatINR(cus.totalCollected)}
                      {cus.totalReturned > 0
                        ? ` · Returned ${formatINR(cus.totalReturned)}`
                        : ''}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Selected Customer Payment & Return History */}
        <div className="ims-cp-card">
          {selectedCustomer ? (
            <>
              <div className="ims-cp-detail-banner">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedCustomer.name}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedCustomer.phone || 'No Phone'} ·{' '}
                    {selectedCustomer.gstin || 'No GSTIN'} · Collected:{' '}
                    <strong>{formatINR(selectedCustomer.totalCollected)}</strong> · Credit
                    Due:{' '}
                    <span
                      className={`ims-cp-bal-pill ${
                        selectedCustomer.creditBalance > 0
                          ? 'is-credit'
                          : 'is-settled'
                      }`}
                    >
                      {formatSignedINR(selectedCustomer.creditBalance)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openReceiveModal(selectedCustomer)}
                  className="ims-cp-btn-primary"
                >
                  <Plus size={14} />
                  <span>Receive Payment</span>
                </button>
              </div>

              <div className="ims-cp-card-head">
                <h3 className="ims-cp-card-title">
                  <History size={15} />
                  <span>
                    Payment &amp; Return History ({filteredHistory.length})
                  </span>
                </h3>

                <div className="ims-cp-pills">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'ledger', label: 'Bills & Payments' },
                    { key: 'returns', label: `Returns (${selectedCustomer.returnsCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setHistoryFilter(tab.key)}
                      className={`ims-cp-pill ${
                        historyFilter === tab.key ? 'is-active' : ''
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ims-cp-table-wrap">
                <table className="ims-cp-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Ref No.</th>
                      <th>Type</th>
                      <th>Mode / Settlement</th>
                      <th>Amount</th>
                      <th>Items / Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-500">
                          No entries for this filter yet.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((row) => (
                        <tr key={row.id}>
                          <td className="text-xs text-slate-600">{row.date}</td>
                          <td className="ims-cp-mono">{row.refNo}</td>
                          <td className="font-bold text-slate-900">{row.kind}</td>
                          <td>
                            {row.mode === 'cash' ? (
                              <span className="ims-cp-mode-badge is-cash">
                                <Wallet size={12} />
                                <span>Cash</span>
                              </span>
                            ) : row.mode === 'bank' ? (
                              <span className="ims-cp-mode-badge is-bank">
                                <Landmark size={12} />
                                <span>{row.account || 'Bank'}</span>
                              </span>
                            ) : row.mode === 'return' ? (
                              <span className="ims-cp-mode-badge is-return">
                                <RotateCcw size={12} />
                                <span>{row.account}</span>
                              </span>
                            ) : (
                              <span className="ims-cp-mode-badge is-credit">
                                <CreditCard size={12} />
                                <span>Credit</span>
                              </span>
                            )}
                          </td>
                          <td className="ims-cp-mono font-bold">
                            {formatINR(row.amount)}
                          </td>
                          <td className="text-xs text-slate-600">
                            {row.notes || `By ${row.createdBy}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a customer on the left to inspect payment history.
            </div>
          )}
        </div>
      </div>

      {/* Receive Payment Modal */}
      {modalOpen && (
        <div className="ims-cp-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="ims-cp-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cp-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Receive Customer Payment
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ims-cp-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSavePayment}>
              <div className="ims-cp-grid">
                <div className="ims-cp-field is-full">
                  <label>Customer *</label>
                  <input
                    type="text"
                    list="ims-cp-customers"
                    required
                    value={payForm.customerName}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, customerName: e.target.value }))
                    }
                  />
                  <datalist id="ims-cp-customers">
                    {customerLedgers.map((c) => (
                      <option key={c.key} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div className="ims-cp-field">
                  <label>Mode (Cash / Bank)</label>
                  <select
                    value={payForm.mode}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, mode: e.target.value }))
                    }
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank</option>
                  </select>
                </div>

                <div className="ims-cp-field">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={payForm.amount}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, amount: e.target.value }))
                    }
                  />
                </div>

                {payForm.mode === 'bank' && (
                  <div className="ims-cp-field is-full">
                    <label>Bank Account</label>
                    <input
                      type="text"
                      value={payForm.account}
                      onChange={(e) =>
                        setPayForm((p) => ({ ...p, account: e.target.value }))
                      }
                    />
                  </div>
                )}

                <div className="ims-cp-field">
                  <label>Reference / UTR No.</label>
                  <input
                    type="text"
                    value={payForm.refNo}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, refNo: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-cp-field">
                  <label>Notes</label>
                  <input
                    type="text"
                    value={payForm.notes}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Optional note"
                  />
                </div>
              </div>

              <div className="ims-cp-modal-footer">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ims-cp-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-cp-btn-primary">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}