import { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Search,
  History,
  Wallet,
  Landmark,
  RotateCcw,
  CheckCircle2,
  Ban,
  ShieldCheck,
  X,
} from 'lucide-react';
import '../../../styles/credit-management.css';

const CUSTOMERS_STORAGE_KEY = 'apphive_ims_customers_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CUSTOMER_CREDITS_KEY = 'apphive_ims_customer_credits_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const CUSTOMER_PAYMENTS_KEY = 'apphive_ims_customer_payments_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const BLACKLIST_STORAGE_KEY = 'apphive_ims_credit_blacklist_v1';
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

function readBlacklistStore() {
  try {
    const raw = localStorage.getItem(BLACKLIST_STORAGE_KEY);
    if (!raw) return { blockedKeys: [], blockedNames: [], logs: [] };
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { blockedKeys: [], blockedNames: [], logs: parsed };
    }
    return {
      blockedKeys: Array.isArray(parsed?.blockedKeys) ? parsed.blockedKeys : [],
      blockedNames: Array.isArray(parsed?.blockedNames) ? parsed.blockedNames : [],
      logs: Array.isArray(parsed?.logs) ? parsed.logs : [],
    };
  } catch {
    return { blockedKeys: [], blockedNames: [], logs: [] };
  }
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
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

function appendCreditLog(docNo, title, detail, actor) {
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
        to: '/admin/sales/credit-management',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function CreditManagementPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [customers, setCustomers] = useState(() => safeReadArray(CUSTOMERS_STORAGE_KEY));
  const [invoices, setInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));
  const [credits, setCredits] = useState(() => safeReadArray(CUSTOMER_CREDITS_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(SALES_RETURNS_KEY));
  const [payments, setPayments] = useState(() => safeReadArray(CUSTOMER_PAYMENTS_KEY));
  const [blacklist, setBlacklist] = useState(() => readBlacklistStore());

  const [search, setSearch] = useState('');
  const [onlyOpenCredit, setOnlyOpenCredit] = useState(false);
  const [selectedKey, setSelectedKey] = useState('');
  const [toast, setToast] = useState('');

  // Settlement modal
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [settleForm, setSettleForm] = useState({
    customerName: '',
    mode: 'cash',
    account: 'Axis Bank (Nagpur HQ)',
    amount: 0,
    refNo: '',
    notes: '',
  });

  // Black Mark / Unmark modal
  const [markModal, setMarkModal] = useState({
    open: false,
    action: 'blackmark', // 'blackmark' | 'unmark'
    customerKey: '',
    customerName: '',
    reason: '',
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
      if (e.key === BLACKLIST_STORAGE_KEY) setBlacklist(readBlacklistStore());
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

  const blockedSet = useMemo(
    () => new Set((blacklist.blockedKeys || []).map((k) => String(k).toLowerCase())),
    [blacklist.blockedKeys]
  );

  // Only credit-gain users
  const creditUsers = useMemo(() => {
    const customerMetaMap = new Map(
      customers.map((c) => [String(c.name || '').trim().toLowerCase(), c])
    );
    const map = new Map();

    const ensureCreditUser = (name, id = '') => {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        const meta = customerMetaMap.get(key) || {};
        map.set(key, {
          key,
          id: id || meta.id || '',
          name: clean,
          phone: meta.phone || '',
          gstin: meta.gstin || '',
          totalCreditGained: 0,
          creditDeductedByReturn: 0,
          creditPaid: 0,
          closingCredit: 0,
          isBlackmarked: blockedSet.has(key),
          lastMarkReason: '',
          history: [],
        });
      }
      return map.get(key);
    };

    for (const inv of invoices) {
      if (String(inv.paymentType || '').toLowerCase() !== 'credit') continue;
      const entry = ensureCreditUser(inv.customerName, inv.customer?.id);
      if (!entry) continue;
      const amt = Number(inv.totalAmount || 0) || 0;
      entry.totalCreditGained += amt;
      entry.history.push({
        id: `cbill-${inv.id}`,
        ts: Date.parse(inv.createdAt) || 0,
        date: inv.createdAt || 'Bill',
        refNo: inv.invoiceNo,
        kind: 'Credit Bill (+)',
        mode: 'credit',
        account: 'Credit Account',
        delta: amt,
        notes: `${(inv.items || []).length} items`,
        createdBy: inv.createdBy || 'Admin',
      });
    }

    const openCreditByKey = new Map();
    for (const cr of credits) {
      const entry = ensureCreditUser(cr.customerName, cr.customerId);
      if (!entry) continue;
      const bal =
        cr.status === 'closed' || cr.status === 'paid'
          ? 0
          : Number(cr.balanceDue ?? cr.amount ?? 0) || 0;
      openCreditByKey.set(entry.key, (openCreditByKey.get(entry.key) || 0) + bal);
    }

    for (const ret of returnsList) {
      const ded = Number(ret.creditDeducted || 0) || 0;
      if (ded <= 0) continue;
      const entry = ensureCreditUser(ret.customerName, ret.customerId);
      if (!entry) continue;
      entry.creditDeductedByReturn += ded;
      entry.history.push({
        id: `cret-${ret.id}`,
        ts: Date.parse(ret.createdAt) || 0,
        date: ret.createdAt || 'Return',
        refNo: ret.returnNo,
        kind: 'Return Deduction (-)',
        mode: 'return',
        account: 'Credit Adjusted',
        delta: -ded,
        notes: ret.remarks || 'Sales return credit adjustment',
        createdBy: ret.createdBy || 'Admin',
      });
    }

    for (const pay of payments) {
      const key = String(pay.customerName || '').trim().toLowerCase();
      if (!map.has(key)) continue;
      const entry = map.get(key);
      const amt = Number(pay.amount || 0) || 0;
      entry.creditPaid += amt;
      entry.history.push({
        id: `cpay-${pay.id}`,
        ts: Date.parse(pay.createdAt) || 0,
        date: pay.createdAt || 'Payment',
        refNo: pay.refNo || 'RCPT',
        kind: 'Credit Settled (-)',
        mode: pay.mode === 'bank' ? 'bank' : 'cash',
        account: pay.account || (pay.mode === 'bank' ? 'Bank' : 'Cash Drawer'),
        delta: -amt,
        notes: pay.notes || 'Payment received',
        createdBy: pay.createdBy || 'Admin',
      });
    }

    // Black mark / unmark session notes
    for (const log of blacklist.logs || []) {
      const key = String(log.customerKey || log.customerName || '')
        .trim()
        .toLowerCase();
      const entry = map.get(key);
      if (!entry) continue;
      const isMark = log.action === 'blackmark';
      entry.lastMarkReason = log.reason || '';
      entry.history.push({
        id: log.id || `bm-${Date.now()}`,
        ts: log.ts || Date.now(),
        date: log.createdAt || 'Session',
        refNo: isMark ? 'BLK-MARK' : 'UN-MARK',
        kind: isMark ? 'Black Marked (Credit Blocked)' : 'Unmarked (Credit Allowed)',
        mode: 'blackmark',
        account: isMark ? 'Credit Blocked' : 'Credit Restored',
        delta: 0,
        notes: `Reason: ${log.reason || '—'} · Session: ${log.createdBy || actor}`,
        createdBy: log.createdBy || actor,
      });
    }

    for (const entry of map.values()) {
      const computed = Math.max(
        0,
        Math.round(
          (entry.totalCreditGained -
            entry.creditDeductedByReturn -
            entry.creditPaid) *
            100
        ) / 100
      );
      const trackedOpen = openCreditByKey.get(entry.key);
      entry.closingCredit =
        trackedOpen != null
          ? Math.max(0, Math.round(trackedOpen * 100) / 100)
          : computed;
      entry.history.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    }

    return Array.from(map.values()).sort((a, b) => b.closingCredit - a.closingCredit);
  }, [customers, invoices, credits, returnsList, payments, blacklist.logs, blockedSet, actor]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creditUsers.filter((u) => {
      if (onlyOpenCredit && u.closingCredit <= 0) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.gstin || '').toLowerCase().includes(q)
      );
    });
  }, [creditUsers, search, onlyOpenCredit]);

  const selectedUser = useMemo(
    () =>
      creditUsers.find((u) => u.key === selectedKey) ||
      filteredUsers[0] ||
      null,
    [creditUsers, selectedKey, filteredUsers]
  );

  const stats = useMemo(() => {
    let totalGained = 0;
    let totalDeducted = 0;
    let totalPaid = 0;
    let totalClosing = 0;
    let blockedCount = 0;

    for (const u of creditUsers) {
      totalGained += u.totalCreditGained;
      totalDeducted += u.creditDeductedByReturn;
      totalPaid += u.creditPaid;
      totalClosing += u.closingCredit;
      if (u.isBlackmarked) blockedCount += 1;
    }

    return {
      usersCount: creditUsers.length,
      totalGained,
      totalDeducted,
      totalPaid,
      totalClosing,
      blockedCount,
    };
  }, [creditUsers]);

  const openMarkModal = (user, action) => {
    if (!user) return;
    setMarkModal({
      open: true,
      action,
      customerKey: user.key,
      customerName: user.name,
      reason: '',
    });
  };

  const handleConfirmMark = (e) => {
    e.preventDefault();
    const reason = markModal.reason.trim();
    if (!reason) {
      showToast('Enter a reason for this black mark / unmark session.');
      return;
    }

    const isMark = markModal.action === 'blackmark';
    const key = markModal.customerKey.toLowerCase();
    const createdAt = new Date().toLocaleString('en-IN');

    const nextKeys = isMark
      ? Array.from(new Set([...(blacklist.blockedKeys || []), key]))
      : (blacklist.blockedKeys || []).filter((k) => String(k).toLowerCase() !== key);

    const nextNames = isMark
      ? Array.from(new Set([...(blacklist.blockedNames || []), markModal.customerName]))
      : (blacklist.blockedNames || []).filter(
          (n) => String(n).toLowerCase() !== key
        );

    const nextLogs = [
      {
        id: `bm-${Date.now()}`,
        ts: Date.now(),
        customerKey: key,
        customerName: markModal.customerName,
        action: markModal.action,
        reason,
        createdAt,
        createdBy: actor,
      },
      ...(blacklist.logs || []),
    ];

    const updatedStore = {
      blockedKeys: nextKeys,
      blockedNames: nextNames,
      logs: nextLogs,
    };

    setBlacklist(updatedStore);
    try {
      localStorage.setItem(BLACKLIST_STORAGE_KEY, JSON.stringify(updatedStore));
    } catch {
      // Ignore
    }

    appendCreditLog(
      isMark ? 'BLK-MARK' : 'UN-MARK',
      `${isMark ? 'Black marked' : 'Unmarked'} ${markModal.customerName}`,
      `Reason: ${reason} · Session: ${actor}`,
      actor
    );

    setMarkModal({
      open: false,
      action: 'blackmark',
      customerKey: '',
      customerName: '',
      reason: '',
    });
    showToast(
      isMark
        ? `Black marked ${markModal.customerName} — credit blocked.`
        : `Unmarked ${markModal.customerName} — credit allowed.`
    );
  };

  const openSettleModal = (user, full = false) => {
    const target = user || selectedUser;
    if (!target) return;
    setSettleForm({
      customerName: target.name,
      mode: 'cash',
      account: 'Axis Bank (Nagpur HQ)',
      amount: full ? target.closingCredit : Math.min(target.closingCredit, 500),
      refNo: `CLR-${Math.floor(1000 + Math.random() * 9000)}`,
      notes: full ? 'Full closing credit cleared' : 'Partial credit settlement',
    });
    setSettleModalOpen(true);
  };

  const handleSettleSubmit = (e) => {
    e.preventDefault();
    const cleanName = settleForm.customerName.trim();
    const amt = Math.max(1, Number(settleForm.amount) || 0);
    if (!cleanName || amt <= 0) return;

    const createdAt = new Date().toLocaleString('en-IN');
    const accountLabel =
      settleForm.mode === 'bank'
        ? `Bank · ${settleForm.account.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const refNo =
      (settleForm.refNo || '').trim().toUpperCase() ||
      `CLR-${Date.now().toString().slice(-4)}`;

    const target = creditUsers.find(
      (u) => u.name.toLowerCase() === cleanName.toLowerCase()
    );

    const payRecord = {
      id: `cp-${Date.now()}`,
      customerId: target?.id || '',
      customerName: cleanName,
      mode: settleForm.mode,
      account: accountLabel,
      amount: amt,
      refNo,
      notes: settleForm.notes.trim() || 'Credit settlement',
      createdAt,
      createdBy: actor,
    };

    const nextPayments = [payRecord, ...payments];
    setPayments(nextPayments);
    try {
      localStorage.setItem(CUSTOMER_PAYMENTS_KEY, JSON.stringify(nextPayments));
    } catch {
      // Ignore
    }

    const nextCredits = deductCustomerCredit(
      credits,
      cleanName,
      target?.id || '',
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
            source: 'Credit Settlement',
            refNo,
            partyName: cleanName,
            mode: settleForm.mode,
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

    appendCreditLog(
      refNo,
      `Credit settled ${formatINR(amt)} for ${cleanName}`,
      `${accountLabel} · Ref ${refNo}`,
      actor
    );

    setSelectedKey(cleanName.toLowerCase());
    setSettleModalOpen(false);
    showToast(`Settled ${formatINR(amt)} (${settleForm.mode.toUpperCase()}) for ${cleanName}.`);
  };

  return (
    <section className="ims-cm-page" style={themeStyle}>
      <div className="ims-cm-header">
        <div>
          <h1 className="ims-cm-title">Credit Management</h1>
          <p className="ims-cm-subtitle">
            Credit-gain users, closing credit, black-mark credit blocks, and session audit reasons.
          </p>
        </div>

        {selectedUser && (
          <div className="flex flex-wrap gap-2">
            {selectedUser.isBlackmarked ? (
              <button
                type="button"
                onClick={() => openMarkModal(selectedUser, 'unmark')}
                className="ims-cm-btn-success"
              >
                <ShieldCheck size={15} />
                <span>Unmark Black Mark</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openMarkModal(selectedUser, 'blackmark')}
                className="ims-cm-btn-danger"
              >
                <Ban size={15} />
                <span>Black Mark</span>
              </button>
            )}

            {selectedUser.closingCredit > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => openSettleModal(selectedUser, false)}
                  className="ims-cm-btn-secondary"
                >
                  <span>Partial Clear</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSettleModal(selectedUser, true)}
                  className="ims-cm-btn-accent"
                >
                  <CheckCircle2 size={15} />
                  <span>Settle Closing ({formatINR(selectedUser.closingCredit)})</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {toast && <div className="ims-cm-toast">{toast}</div>}

      <div className="ims-cm-stats">
        <div className="ims-cm-stat">
          <p className="ims-cm-stat-label">Credit Gain Users</p>
          <p className="ims-cm-stat-value">{stats.usersCount}</p>
        </div>
        <div className="ims-cm-stat">
          <p className="ims-cm-stat-label">Total Credit Gained</p>
          <p className="ims-cm-stat-value">{formatINR(stats.totalGained)}</p>
        </div>
        <div className="ims-cm-stat">
          <p className="ims-cm-stat-label">Credit Cleared / Returns</p>
          <p className="ims-cm-stat-value is-settled">
            {formatINR(stats.totalPaid + stats.totalDeducted)}
          </p>
        </div>
        <div className="ims-cm-stat">
          <p className="ims-cm-stat-label">Total Closing Credit</p>
          <p className="ims-cm-stat-value is-closing">
            {formatINR(stats.totalClosing)}
          </p>
        </div>
        <div className="ims-cm-stat">
          <p className="ims-cm-stat-label">Black Marked</p>
          <p className="ims-cm-stat-value is-blocked">{stats.blockedCount}</p>
        </div>
      </div>

      <div className="ims-cm-layout">
        {/* Left: Only Credit-Gain Users */}
        <aside className="ims-cm-card">
          <div className="ims-cm-card-head">
            <h2 className="ims-cm-card-title">
              <CreditCard size={15} />
              <span>Credit Users ({filteredUsers.length})</span>
            </h2>

            <button
              type="button"
              onClick={() => setOnlyOpenCredit((v) => !v)}
              className="ims-cm-btn-secondary"
              style={{ height: 30, padding: '0 10px', fontSize: 11 }}
            >
              <span>{onlyOpenCredit ? 'Open Only' : 'All Credit Users'}</span>
            </button>

            <div className="ims-cm-search-wrap">
              <Search size={14} className="ims-cm-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search credit user..."
                className="ims-cm-search"
              />
            </div>
          </div>

          <div className="ims-cm-list">
            {filteredUsers.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                No credit-gain customers found.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelected = selectedUser?.key === user.key;
                return (
                  <button
                    key={user.key}
                    type="button"
                    onClick={() => setSelectedKey(user.key)}
                    className={`ims-cm-user-btn ${
                      isSelected ? 'is-selected' : ''
                    } ${user.isBlackmarked ? 'is-blackmarked' : ''}`}
                  >
                    <div className="ims-cm-user-top">
                      <span className="ims-cm-user-name">
                        <span>{user.name}</span>
                        {user.isBlackmarked && (
                          <span className="ims-cm-badge is-blackmark">BLACK MARK</span>
                        )}
                      </span>
                      <span
                        className={`ims-cm-pill ${
                          user.closingCredit > 0 ? 'is-due' : 'is-cleared'
                        }`}
                      >
                        Closing: {formatINR(user.closingCredit)}
                      </span>
                    </div>
                    <div className="ims-cm-user-sub">
                      Gained {formatINR(user.totalCreditGained)} · Paid{' '}
                      {formatINR(user.creditPaid + user.creditDeductedByReturn)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Credit History & Closing Credit */}
        <div className="ims-cm-card">
          {selectedUser ? (
            <>
              <div className="ims-cm-banner">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 m-0 inline-flex items-center gap-2">
                    <span>{selectedUser.name}</span>
                    {selectedUser.isBlackmarked && (
                      <span className="ims-cm-badge is-blackmark">CREDIT BLOCKED</span>
                    )}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedUser.phone || 'No Phone'} ·{' '}
                    {selectedUser.gstin || 'No GSTIN'}
                  </div>
                </div>

                <span
                  className={`ims-cm-pill ${
                    selectedUser.closingCredit > 0 ? 'is-due' : 'is-cleared'
                  }`}
                  style={{ fontSize: 13, padding: '6px 12px' }}
                >
                  Closing Credit: {formatINR(selectedUser.closingCredit)}
                </span>
              </div>

              {selectedUser.isBlackmarked && (
                <div className="ims-cm-blackmark-alert">
                  Black Marked — Credit billing is blocked for this customer.
                  {selectedUser.lastMarkReason
                    ? ` Latest reason: ${selectedUser.lastMarkReason}`
                    : ''}
                </div>
              )}

              <div className="ims-cm-breakdown">
                <div className="ims-cm-mini-box">
                  <div className="ims-cm-mini-label">Total Credit Gained</div>
                  <div className="ims-cm-mini-val">
                    {formatINR(selectedUser.totalCreditGained)}
                  </div>
                </div>
                <div className="ims-cm-mini-box">
                  <div className="ims-cm-mini-label">Return Deductions</div>
                  <div className="ims-cm-mini-val">
                    -{formatINR(selectedUser.creditDeductedByReturn)}
                  </div>
                </div>
                <div className="ims-cm-mini-box">
                  <div className="ims-cm-mini-label">Payments Received</div>
                  <div className="ims-cm-mini-val">
                    -{formatINR(selectedUser.creditPaid)}
                  </div>
                </div>
                <div className="ims-cm-mini-box">
                  <div className="ims-cm-mini-label">Closing Credit</div>
                  <div className="ims-cm-mini-val">
                    {formatINR(selectedUser.closingCredit)}
                  </div>
                </div>
              </div>

              <div className="ims-cm-card-head">
                <h3 className="ims-cm-card-title">
                  <History size={15} />
                  <span>Credit &amp; Audit History ({selectedUser.history.length})</span>
                </h3>
              </div>

              <div className="ims-cm-table-wrap">
                <table className="ims-cm-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Ref No.</th>
                      <th>Entry</th>
                      <th>Mode</th>
                      <th>Impact</th>
                      <th>Reason / Session Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedUser.history.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-500">
                          No credit entries for this user yet.
                        </td>
                      </tr>
                    ) : (
                      selectedUser.history.map((row) => (
                        <tr key={row.id}>
                          <td className="text-xs text-slate-600">{row.date}</td>
                          <td className="ims-cm-mono">{row.refNo}</td>
                          <td className="font-bold text-slate-900">{row.kind}</td>
                          <td>
                            {row.mode === 'cash' ? (
                              <span className="ims-cm-badge is-cash">
                                <Wallet size={12} />
                                <span>Cash</span>
                              </span>
                            ) : row.mode === 'bank' ? (
                              <span className="ims-cm-badge is-bank">
                                <Landmark size={12} />
                                <span>{row.account}</span>
                              </span>
                            ) : row.mode === 'return' ? (
                              <span className="ims-cm-badge is-return">
                                <RotateCcw size={12} />
                                <span>Return</span>
                              </span>
                            ) : row.mode === 'blackmark' ? (
                              <span className="ims-cm-badge is-blackmark">
                                <Ban size={12} />
                                <span>{row.account}</span>
                              </span>
                            ) : (
                              <span className="ims-cm-badge is-credit">
                                <CreditCard size={12} />
                                <span>Credit</span>
                              </span>
                            )}
                          </td>
                          <td className="ims-cm-mono font-bold">
                            {row.mode === 'blackmark'
                              ? '—'
                              : row.delta >= 0
                                ? `+${formatINR(row.delta)}`
                                : `-${formatINR(Math.abs(row.delta))}`}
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
              No credit-gain customers yet. Bills paid on Credit will appear here automatically.
            </div>
          )}
        </div>
      </div>

      {/* Black Mark / Unmark Reason Modal */}
      {markModal.open && (
        <div
          className="ims-cm-modal-backdrop"
          onClick={() => setMarkModal((m) => ({ ...m, open: false }))}
        >
          <div
            className="ims-cm-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cm-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                {markModal.action === 'blackmark'
                  ? `Black Mark · ${markModal.customerName}`
                  : `Unmark Black Mark · ${markModal.customerName}`}
              </h2>
              <button
                type="button"
                onClick={() => setMarkModal((m) => ({ ...m, open: false }))}
                className="ims-cm-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleConfirmMark}>
              <div className="ims-cm-grid">
                <div className="ims-cm-field is-full">
                  <label>
                    {markModal.action === 'blackmark'
                      ? 'Reason for Black Marking (Blocks Credit) *'
                      : 'Reason for Unmarking (Restores Credit) *'}
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={markModal.reason}
                    onChange={(e) =>
                      setMarkModal((m) => ({ ...m, reason: e.target.value }))
                    }
                    placeholder={
                      markModal.action === 'blackmark'
                        ? 'e.g. Overdue credit past 30 days, bounced cheque'
                        : 'e.g. Pending dues cleared, re-approved by admin'
                    }
                  />
                </div>
              </div>

              <div className="ims-cm-modal-footer">
                <button
                  type="button"
                  onClick={() => setMarkModal((m) => ({ ...m, open: false }))}
                  className="ims-cm-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={
                    markModal.action === 'blackmark'
                      ? 'ims-cm-btn-danger'
                      : 'ims-cm-btn-success'
                  }
                >
                  {markModal.action === 'blackmark'
                    ? 'Confirm Black Mark'
                    : 'Confirm Unmark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Closing Credit Modal */}
      {settleModalOpen && (
        <div
          className="ims-cm-modal-backdrop"
          onClick={() => setSettleModalOpen(false)}
        >
          <div
            className="ims-cm-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cm-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Settle Closing Credit · {settleForm.customerName}
              </h2>
              <button
                type="button"
                onClick={() => setSettleModalOpen(false)}
                className="ims-cm-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSettleSubmit}>
              <div className="ims-cm-grid">
                <div className="ims-cm-field">
                  <label>Settlement Mode *</label>
                  <select
                    value={settleForm.mode}
                    onChange={(e) =>
                      setSettleForm((p) => ({ ...p, mode: e.target.value }))
                    }
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank</option>
                  </select>
                </div>

                <div className="ims-cm-field">
                  <label>Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={settleForm.amount}
                    onChange={(e) =>
                      setSettleForm((p) => ({ ...p, amount: e.target.value }))
                    }
                  />
                </div>

                {settleForm.mode === 'bank' && (
                  <div className="ims-cm-field is-full">
                    <label>Bank Account</label>
                    <input
                      type="text"
                      value={settleForm.account}
                      onChange={(e) =>
                        setSettleForm((p) => ({ ...p, account: e.target.value }))
                      }
                    />
                  </div>
                )}

                <div className="ims-cm-field">
                  <label>Reference / UTR No.</label>
                  <input
                    type="text"
                    value={settleForm.refNo}
                    onChange={(e) =>
                      setSettleForm((p) => ({ ...p, refNo: e.target.value }))
                    }
                  />
                </div>

                <div className="ims-cm-field">
                  <label>Notes</label>
                  <input
                    type="text"
                    value={settleForm.notes}
                    onChange={(e) =>
                      setSettleForm((p) => ({ ...p, notes: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="ims-cm-modal-footer">
                <button
                  type="button"
                  onClick={() => setSettleModalOpen(false)}
                  className="ims-cm-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-cm-btn-accent">
                  Confirm Settlement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}