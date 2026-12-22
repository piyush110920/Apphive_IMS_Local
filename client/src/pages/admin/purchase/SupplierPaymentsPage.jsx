import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Search,
  Wallet,
  Landmark,
  History,
} from 'lucide-react';
import '../../../styles/supplier-payments.css';

const SUPPLIERS_STORAGE_KEY = 'apphive_ims_suppliers_v1';
const PI_STORAGE_KEY = 'apphive_ims_purchase_invoices_v1';
const PR_STORAGE_KEY = 'apphive_ims_purchase_returns_v1';
const SP_STORAGE_KEY = 'apphive_ims_supplier_payments_v1';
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

function formatSignedINR(amount) {
  const num = Math.round(Number(amount || 0));
  const abs = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.abs(num));
  if (num < 0) return `-${abs}`;
  if (num > 0) return `+${abs}`;
  return abs;
}

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export default function SupplierPaymentsPage({ config }) {
  const [backendTheme, setBackendTheme] = useState(null);
  const [suppliers, setSuppliers] = useState(() => safeReadArray(SUPPLIERS_STORAGE_KEY));
  const [invoices, setInvoices] = useState(() => safeReadArray(PI_STORAGE_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(PR_STORAGE_KEY));
  const [payments, setPayments] = useState(() => safeReadArray(SP_STORAGE_KEY));

  const [search, setSearch] = useState('');
  const [selectedSupplierKey, setSelectedSupplierKey] = useState('');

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
      if (e.key === SUPPLIERS_STORAGE_KEY) setSuppliers(safeReadArray(SUPPLIERS_STORAGE_KEY));
      if (e.key === PI_STORAGE_KEY) setInvoices(safeReadArray(PI_STORAGE_KEY));
      if (e.key === PR_STORAGE_KEY) setReturnsList(safeReadArray(PR_STORAGE_KEY));
      if (e.key === SP_STORAGE_KEY) setPayments(safeReadArray(SP_STORAGE_KEY));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  // Build supplier ledger & signed balance: negative = need to pay, positive = advance stored
  const supplierLedgers = useMemo(() => {
    const map = new Map();

    const ensure = (name, meta = {}) => {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: clean,
          gstin: meta.gstin || '',
          phone: meta.phone || '',
          openingBalance: Number(meta.openingBalance ?? 0) || 0,
          balance: Number(meta.openingBalance ?? 0) || 0,
          history: [],
        });
      }
      return map.get(key);
    };

    for (const s of suppliers) {
      ensure(s.name, s);
    }

    for (const inv of invoices) {
      const entry = ensure(inv.supplierName, {
        gstin: inv.supplierGstin,
        phone: inv.supplierPhone,
      });
      if (!entry) continue;
      const amt = Number(inv.totalAmount || 0) || 0;
      if (amt > 0) {
        entry.balance -= amt;
        entry.history.push({
          id: `inv-${inv.id}`,
          date: inv.deliveredAt || inv.orderedAt || 'Invoice',
          refNo: inv.invoiceNo,
          kind: 'Purchase Invoice',
          mode: 'ledger',
          account: inv.deliveryStatus === 'delivered' ? 'Delivered' : 'Pending',
          delta: -amt,
          notes: `${(inv.items || []).length} items`,
          createdBy: inv.orderedBy || 'Admin',
        });
      }

      // Include any payment captured during Purchase Invoice delivery
      const paidAmt = Number(inv.paidAmount || inv.paymentAmount || 0) || 0;
      if (paidAmt > 0) {
        const payMode = String(inv.paymentMode || 'bank').toLowerCase() === 'cash' ? 'cash' : 'bank';
        entry.balance += paidAmt;
        entry.history.push({
          id: `inv-pay-${inv.id}`,
          date: inv.deliveredAt || inv.orderedAt || 'Payment',
          refNo: inv.paymentRef || inv.invoiceNo,
          kind: 'Payment on Delivery',
          mode: payMode,
          account: inv.paymentAccount || (payMode === 'cash' ? 'Cash Drawer' : 'Bank'),
          delta: paidAmt,
          notes: inv.paymentNotes || `Against ${inv.invoiceNo}`,
          createdBy: inv.orderedBy || 'Admin',
        });
      }
    }

    for (const ret of returnsList) {
      const entry = ensure(ret.supplierName, { gstin: ret.supplierGstin });
      if (!entry) continue;
      const amt = Number(ret.totalAmount || 0) || 0;
      if (amt > 0) {
        entry.balance += amt;
        entry.history.push({
          id: `ret-${ret.id}`,
          date: ret.createdAt || 'Return',
          refNo: ret.returnNo,
          kind: 'Purchase Return',
          mode: ret.creditMode === 'cash' ? 'cash' : 'bank',
          account: ret.creditAccount || 'Debit Note',
          delta: amt,
          notes: ret.remarks || 'Credit note',
          createdBy: ret.createdBy || 'Admin',
        });
      }
    }

    for (const pay of payments) {
      const entry = ensure(pay.supplierName);
      if (!entry) continue;
      const amt = Number(pay.amount || 0) || 0;
      const signed = pay.entryType === 'refund_from_supplier' ? -amt : amt;
      entry.balance += signed;
      entry.history.push({
        id: pay.id,
        date: pay.createdAt || 'Payment',
        refNo: pay.refNo || 'PAY',
        kind: pay.entryType === 'advance' ? 'Advance Stored' : 'Payment Sent',
        mode: pay.mode === 'cash' ? 'cash' : 'bank',
        account: pay.account || (pay.mode === 'cash' ? 'Cash Drawer' : 'Bank'),
        delta: signed,
        notes: pay.notes || '',
        createdBy: pay.createdBy || 'Admin',
      });
    }

    return Array.from(map.values()).sort((a, b) => a.balance - b.balance);
  }, [suppliers, invoices, returnsList, payments]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return supplierLedgers;
    return supplierLedgers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.gstin || '').toLowerCase().includes(q) ||
        String(s.phone || '').toLowerCase().includes(q)
    );
  }, [supplierLedgers, search]);

  const selectedSupplier = useMemo(
    () =>
      supplierLedgers.find((s) => s.key === selectedSupplierKey) ||
      filteredSuppliers[0] ||
      null,
    [supplierLedgers, selectedSupplierKey, filteredSuppliers]
  );

  const stats = useMemo(() => {
    let totalPayable = 0;
    let totalAdvance = 0;
    let dueSuppliers = 0;

    for (const s of supplierLedgers) {
      if (s.balance < 0) {
        totalPayable += Math.abs(s.balance);
        dueSuppliers += 1;
      } else if (s.balance > 0) {
        totalAdvance += s.balance;
      }
    }

    return {
      suppliers: supplierLedgers.length,
      dueSuppliers,
      totalPayable,
      totalAdvance,
    };
  }, [supplierLedgers]);

  return (
    <section className="ims-sp-page" style={themeStyle}>
      <div className="ims-sp-header">
        <div>
          <h1 className="ims-sp-title">Supplier Payments</h1>
          <p className="ims-sp-subtitle">
            Read-only ledger synced from Purchase Invoices &amp; Returns. Negative (-₹) = need to pay · Positive (+₹) = advance stored.
          </p>
        </div>
      </div>

      <div className="ims-sp-stats">
        <div className="ims-sp-stat">
          <p className="ims-sp-stat-label">Suppliers</p>
          <p className="ims-sp-stat-value">{stats.suppliers}</p>
        </div>
        <div className="ims-sp-stat">
          <p className="ims-sp-stat-label">Suppliers With Due</p>
          <p className="ims-sp-stat-value">{stats.dueSuppliers}</p>
        </div>
        <div className="ims-sp-stat">
          <p className="ims-sp-stat-label">Total Need To Pay</p>
          <p className="ims-sp-stat-value is-due">
            {stats.totalPayable > 0 ? `-${formatINR(stats.totalPayable)}` : formatINR(0)}
          </p>
        </div>
        <div className="ims-sp-stat">
          <p className="ims-sp-stat-label">Total Advance Stored</p>
          <p className="ims-sp-stat-value is-advance">
            {stats.totalAdvance > 0 ? `+${formatINR(stats.totalAdvance)}` : formatINR(0)}
          </p>
        </div>
      </div>

      <div className="ims-sp-layout">
        {/* Left: All Suppliers & Signed Balance */}
        <aside className="ims-sp-card">
          <div className="ims-sp-card-head">
            <h2 className="ims-sp-card-title">
              <Building2 size={15} />
              <span>Suppliers ({filteredSuppliers.length})</span>
            </h2>
            <div className="ims-sp-search-wrap">
              <Search size={14} className="ims-sp-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier..."
                className="ims-sp-search"
              />
            </div>
          </div>

          <div className="ims-sp-list">
            {filteredSuppliers.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                No suppliers found.
              </div>
            ) : (
              filteredSuppliers.map((sup) => {
                const isSelected = selectedSupplier?.key === sup.key;
                const balCls =
                  sup.balance < 0
                    ? 'is-due'
                    : sup.balance > 0
                      ? 'is-advance'
                      : 'is-zero';

                return (
                  <button
                    key={sup.key}
                    type="button"
                    onClick={() => setSelectedSupplierKey(sup.key)}
                    className={`ims-sp-sup-btn ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="ims-sp-sup-top">
                      <span className="ims-sp-sup-name">{sup.name}</span>
                      <span className={`ims-sp-bal-pill ${balCls}`}>
                        {formatSignedINR(sup.balance)}
                      </span>
                    </div>
                    <div className="ims-sp-sup-sub">
                      {sup.gstin ? `GSTIN: ${sup.gstin}` : 'GSTIN: —'}
                      {sup.phone ? ` · ${sup.phone}` : ''}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Selected Supplier Payment History */}
        <div className="ims-sp-card">
          {selectedSupplier ? (
            <>
              <div className="ims-sp-detail-banner">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedSupplier.name}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedSupplier.gstin || 'No GSTIN'} ·{' '}
                    {selectedSupplier.phone || 'No Phone'} ·{' '}
                    <span
                      className={`ims-sp-bal-pill ${
                        selectedSupplier.balance < 0
                          ? 'is-due'
                          : selectedSupplier.balance > 0
                            ? 'is-advance'
                            : 'is-zero'
                      }`}
                    >
                      Balance: {formatSignedINR(selectedSupplier.balance)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="ims-sp-card-head">
                <h3 className="ims-sp-card-title">
                  <History size={15} />
                  <span>
                    Payment &amp; Ledger History ({selectedSupplier.history.length})
                  </span>
                </h3>
              </div>

              <div className="ims-sp-table-wrap">
                <table className="ims-sp-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Ref No.</th>
                      <th>Type</th>
                      <th>Cash / Bank</th>
                      <th>Impact</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedSupplier.history.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-500">
                          No payment or ledger history yet for this supplier.
                        </td>
                      </tr>
                    ) : (
                      selectedSupplier.history.map((row) => (
                        <tr key={row.id}>
                          <td className="text-xs text-slate-600">{row.date}</td>
                          <td className="ims-sp-mono">{row.refNo}</td>
                          <td className="font-bold text-slate-900">{row.kind}</td>
                          <td>
                            {row.mode === 'cash' ? (
                              <span className="ims-sp-mode-badge is-cash">
                                <Wallet size={12} />
                                <span>Cash</span>
                              </span>
                            ) : row.mode === 'bank' ? (
                              <span className="ims-sp-mode-badge is-bank">
                                <Landmark size={12} />
                                <span>{row.account || 'Bank'}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {row.account}
                              </span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`ims-sp-bal-pill ${
                                row.delta < 0 ? 'is-due' : 'is-advance'
                              }`}
                            >
                              {formatSignedINR(row.delta)}
                            </span>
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
              Select a supplier on the left to inspect payment history.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}