import { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  Landmark,
  Search,
  Gift,
  CheckCircle2,
  Lock,
  Download,
  X,
} from 'lucide-react';
import '../../../styles/hrms-payroll.css';

const EMPLOYEES_KEY = 'apphive_ims_employees_v1';
const USERS_STORAGE_KEYS = [
  'apphive_ims_users_v1',
  'apphive_ims_admin_users_v1',
];
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const ATTENDANCE_STORAGE_KEY = 'apphive_ims_attendance_v1';
const HOLIDAYS_STORAGE_KEY = 'apphive_ims_holidays_v1';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const EXPENSES_KEY = 'apphive_ims_expenses_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_DUMMY_EMPLOYEES = [
  {
    id: 'emp-1',
    empCode: 'EMP-1001',
    name: 'Rohan Deshmukh',
    department: 'Billing & POS',
    role: 'Billing Executive',
    joiningDate: '2026-08-01',
    wageType: 'monthly',
    salary: 30000,
    status: 'active',
  },
  {
    id: 'emp-2',
    empCode: 'EMP-1002',
    name: 'Sneha Kulkarni',
    department: 'Telecaller',
    role: 'Telecaller CRM',
    joiningDate: '2026-09-15',
    wageType: 'monthly',
    salary: 24000,
    status: 'active',
  },
  {
    id: 'emp-3',
    empCode: 'EMP-1003',
    name: 'Vikram Joshi',
    department: 'Inventory',
    role: 'Inventory Supervisor',
    joiningDate: '2026-12-10',
    wageType: 'monthly',
    salary: 27000,
    status: 'active',
  },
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

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso) {
  if (!iso) return new Date(2026, 0, 1);
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return Number.isNaN(dt.getTime()) ? new Date(2026, 0, 1) : dt;
}

function addMonths(date, months) {
  return new Date(date.getFullYear(), date.getMonth() + months, date.getDate());
}

function formatINRRound(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

const formatINR = formatINRRound;

function loadEmployees() {
  const hrMeta = safeReadJson(HR_META_STORAGE_KEY, {});
  const rawEmployees = safeReadJson(EMPLOYEES_KEY, null);
  let source = Array.isArray(rawEmployees) && rawEmployees.length ? rawEmployees : [];

  if (!source.length) {
    for (const k of USERS_STORAGE_KEYS) {
      const parsed = safeReadJson(k, null);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.users)
          ? parsed.users
          : [];
      if (list.length) {
        source = list;
        break;
      }
    }
  }
  if (!source.length) source = DEFAULT_DUMMY_EMPLOYEES;

  const seen = new Set();
  const out = [];
  source.forEach((u, idx) => {
    const id = String(u.id || u._id || u.empCode || u.username || `emp-${idx}`);
    if (seen.has(id)) return;
    seen.add(id);
    const meta = hrMeta[id.toLowerCase()] || {};
    out.push({
      id,
      empCode: u.empCode || `EMP-${1001 + idx}`,
      name: String(u.name || u.fullName || u.username || `Employee ${idx + 1}`).trim(),
      department: meta.department || u.department || 'Operations',
      role: meta.role || u.role || 'Staff',
      joiningDate: meta.joiningDate || u.joiningDate || '2026-08-01',
      salary: Number(meta.salary ?? u.salary ?? 30000) || 30000,
      status: meta.status || u.status || 'active',
    });
  });
  return out;
}

function appendPayLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'hrms',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/hrms/payroll',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function PayrollPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [employees] = useState(() => loadEmployees());
  const [attendance] = useState(() => safeReadJson(ATTENDANCE_STORAGE_KEY, {}));
  const [holidays] = useState(() => safeReadJson(HOLIDAYS_STORAGE_KEY, {}));

  const [payrollStore, setPayrollStore] = useState(() =>
    safeReadJson(PAYROLL_STORAGE_KEY, {
      completedCycles: {},
      drafts: {},
      history: [],
    })
  );

  const [filter, setFilter] = useState('all'); // all | eligible | locked
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({
    mode: 'cash', // 'cash' | 'bank'
    account: 'Axis Bank (Nagpur HQ)',
    refNo: '',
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
          // Ignore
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
    setTimeout(() => setToast(''), 3200);
  };

  const persistPayrollStore = (next) => {
    setPayrollStore(next);
    try {
      localStorage.setItem(PAYROLL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const updateDraft = (empId, patch) => {
    const prevDraft = payrollStore.drafts?.[empId] || {
      grantedLeaveDays: 0,
      allowance: 0,
      allowanceNote: '',
    };
    persistPayrollStore({
      ...payrollStore,
      drafts: {
        ...(payrollStore.drafts || {}),
        [empId]: { ...prevDraft, ...patch },
      },
    });
  };

  const today = new Date();

  const cards = useMemo(() => {
    return employees.map((emp) => {
      const joinDate = parseIsoDate(emp.joiningDate);
      const paidCycles = Number(payrollStore.completedCycles?.[emp.id] || 0) || 0;
      const cycleIndex = paidCycles + 1;

      const cycleStart = addMonths(joinDate, paidCycles);
      const cycleEnd = addMonths(joinDate, cycleIndex);
      const nextCycleStart = cycleEnd;
      const nextCycleLabel = nextCycleStart.toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
      });

      const isEligible = today >= cycleEnd;

      let calendarDays = 0;
      let workingDays = 0;
      let presentDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let holidayDays = 0;

      const cursor = new Date(
        cycleStart.getFullYear(),
        cycleStart.getMonth(),
        cycleStart.getDate()
      );
      const endLimit = new Date(
        cycleEnd.getFullYear(),
        cycleEnd.getMonth(),
        cycleEnd.getDate()
      );

      while (cursor < endLimit) {
        const iso = toIsoDate(cursor);
        const isSunday = cursor.getDay() === 0;
        const isHol = Boolean(holidays[iso]) || isSunday;

        calendarDays += 1;
        if (isHol) {
          holidayDays += 1;
        } else {
          workingDays += 1;
        }

        const mark = attendance[iso]?.[emp.id];
        if (mark === 'HOL') {
          // Accounted in holidayDays
        } else if (mark === 'A') {
          absentDays += 1;
        } else if (mark === 'H') {
          halfDays += 1;
        } else if (mark === 'P' || (!mark && !isHol && cursor < today)) {
          presentDays += 1;
        }

        cursor.setDate(cursor.getDate() + 1);
      }

      const effectiveWorkingDays = Math.max(1, workingDays);
      const baseSalary = Math.round(Number(emp.salary || 0) || 0);
      const perDaySalary = Math.round(baseSalary / effectiveWorkingDays);

      const draft = payrollStore.drafts?.[emp.id] || {
        grantedLeaveDays: 0,
        allowance: 0,
        allowanceNote: '',
      };

      const totalLeaveUnits = absentDays + halfDays * 0.5;
      const grantedLeaveDays = Math.max(
        0,
        Math.min(totalLeaveUnits, Number(draft.grantedLeaveDays) || 0)
      );
      const deductibleDays = Math.max(0, totalLeaveUnits - grantedLeaveDays);

      const deductionAmount = Math.round(deductibleDays * perDaySalary);
      const earnedSalary = Math.round(Math.max(0, baseSalary - deductionAmount));
      const allowance = Math.round(Math.max(0, Number(draft.allowance) || 0));
      const finalPayable = Math.round(earnedSalary + allowance);

      return {
        emp,
        cycleIndex,
        cycleLabel: `${toIsoDate(cycleStart)} → ${toIsoDate(cycleEnd)}`,
        nextCycleLabel,
        isEligible,
        calendarDays,
        workingDays: effectiveWorkingDays,
        holidayDays,
        presentDays,
        halfDays,
        absentDays,
        totalLeaveUnits,
        grantedLeaveDays,
        deductibleDays,
        baseSalary,
        perDaySalary,
        deductionAmount,
        earnedSalary,
        allowance,
        allowanceNote: draft.allowanceNote || '',
        finalPayable,
      };
    });
  }, [employees, payrollStore, attendance, holidays, today]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === 'eligible' && !c.isEligible) return false;
      if (filter === 'locked' && c.isEligible) return false;
      if (!q) return true;
      return (
        c.emp.name.toLowerCase().includes(q) ||
        c.emp.empCode.toLowerCase().includes(q) ||
        c.emp.department.toLowerCase().includes(q)
      );
    });
  }, [cards, filter, search]);

  const stats = useMemo(() => {
    const eligible = cards.filter((c) => c.isEligible);
    const totalPayable = eligible.reduce((s, c) => s + c.finalPayable, 0);
    const totalPaid = (payrollStore.history || []).reduce(
      (s, h) => s + (Number(h.finalPayable) || 0),
      0
    );
    return {
      totalEmployees: cards.length,
      eligibleCount: eligible.length,
      totalPayable,
      totalPaid,
    };
  }, [cards, payrollStore.history]);

  const openPayModal = (card) => {
    setPayModal(card);
    setPayForm({
      mode: 'cash',
      account: 'Axis Bank (Nagpur HQ)',
      refNo: `SAL-${Math.floor(1000 + Math.random() * 9000)}`,
    });
  };

  const handleConfirmPaySalary = (e) => {
    e.preventDefault();
    if (!payModal) return;

    const createdAt = new Date().toLocaleString('en-IN');
    const accountLabel =
      payForm.mode === 'bank'
        ? `Bank · ${payForm.account.trim() || 'Primary Bank'}`
        : 'Cash Drawer';
    const refNo =
      (payForm.refNo || '').trim().toUpperCase() ||
      `SAL-${Date.now().toString().slice(-4)}`;

    const record = {
      id: `sal-${Date.now()}`,
      empId: payModal.emp.id,
      empCode: payModal.emp.empCode,
      employeeName: payModal.emp.name,
      cycleIndex: payModal.cycleIndex,
      cycleLabel: payModal.cycleLabel,
      nextCycleLabel: payModal.nextCycleLabel,
      baseSalary: payModal.baseSalary,
      workingDays: payModal.workingDays,
      perDaySalary: payModal.perDaySalary,
      absentDays: payModal.absentDays,
      halfDays: payModal.halfDays,
      grantedLeaveDays: payModal.grantedLeaveDays,
      deductionAmount: payModal.deductionAmount,
      allowance: payModal.allowance,
      allowanceNote: payModal.allowanceNote,
      finalPayable: payModal.finalPayable,
      mode: payForm.mode,
      account: accountLabel,
      refNo,
      createdAt,
      createdBy: actor,
    };

    const nextCycles = {
      ...(payrollStore.completedCycles || {}),
      [payModal.emp.id]: payModal.cycleIndex,
    };
    const nextDrafts = { ...(payrollStore.drafts || {}) };
    delete nextDrafts[payModal.emp.id];

    persistPayrollStore({
      completedCycles: nextCycles,
      drafts: nextDrafts,
      history: [record, ...(payrollStore.history || [])],
    });

    try {
      const existingCb = safeReadJson(CASH_BANK_KEY, []);
      localStorage.setItem(
        CASH_BANK_KEY,
        JSON.stringify([
          {
            id: `cb-${Date.now()}`,
            type: 'debit',
            source: 'Salary Payment',
            refNo,
            partyName: payModal.emp.name,
            mode: payForm.mode,
            account: accountLabel,
            amount: payModal.finalPayable,
            createdAt,
            createdBy: actor,
          },
          ...(Array.isArray(existingCb) ? existingCb : []),
        ])
      );

      const existingExp = safeReadJson(EXPENSES_KEY, []);
      localStorage.setItem(
        EXPENSES_KEY,
        JSON.stringify([
          {
            id: `exp-sal-${Date.now()}`,
            category: 'Staff Salaries',
            title: `Salary Cycle #${payModal.cycleIndex} · ${payModal.emp.name}`,
            vendorName: payModal.emp.name,
            mode: payForm.mode,
            account: accountLabel,
            amount: payModal.finalPayable,
            refNo,
            notes: payModal.allowanceNote || `Cycle ${payModal.cycleLabel}`,
            createdAt,
            createdBy: actor,
          },
          ...(Array.isArray(existingExp) ? existingExp : []),
        ])
      );
    } catch {
      // Ignore
    }

    appendPayLog(
      refNo,
      `Paid salary ${formatINR(payModal.finalPayable)} to ${payModal.emp.name}`,
      `${accountLabel} · Next cycle: ${payModal.nextCycleLabel}`,
      actor
    );

    setPayModal(null);
    showToast(
      `Salary ${formatINR(payModal.finalPayable)} paid to ${payModal.emp.name}. Next cycle: ${payModal.nextCycleLabel}.`
    );
  };

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Employee',
      'Cycle',
      'Eligible',
      'Base Salary',
      'Working Days',
      'Per Day',
      'Absent',
      'Half Days',
      'Granted Leave',
      'Deduction',
      'Allowance',
      'Final Payable',
      'Next Cycle',
    ];
    const lines = [
      headers.join(','),
      ...filteredCards.map((c) =>
        [
          c.emp.empCode,
          c.emp.name,
          c.cycleLabel,
          c.isEligible ? 'YES' : 'LOCKED',
          c.baseSalary,
          c.workingDays,
          c.perDaySalary,
          c.absentDays,
          c.halfDays,
          c.grantedLeaveDays,
          c.deductionAmount,
          c.allowance,
          c.finalPayable,
          c.nextCycleLabel,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported payroll CSV.');
  };

  return (
    <section className="ims-pay-page" style={themeStyle}>
      <div className="ims-pay-header">
        <div>
          <h1 className="ims-pay-title">Payroll</h1>
          <p className="ims-pay-subtitle">
            Cards unlock after completing 1 full month from joining. Per-day &amp; final salaries are always rounded to whole ₹.
          </p>
        </div>

        <div className="ims-pay-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-pay-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-pay-toast">{toast}</div>}

      <div className="ims-pay-stats">
        <div className="ims-pay-stat">
          <p className="ims-pay-stat-label">Employees</p>
          <p className="ims-pay-stat-value">{stats.totalEmployees}</p>
          <p className="ims-pay-stat-meta">Active roster</p>
        </div>
        <div className="ims-pay-stat">
          <p className="ims-pay-stat-label">Due Cards Ready</p>
          <p className="ims-pay-stat-value">{stats.eligibleCount}</p>
          <p className="ims-pay-stat-meta">Completed 1+ month cycle</p>
        </div>
        <div className="ims-pay-stat">
          <p className="ims-pay-stat-label">Pending Payroll</p>
          <p className="ims-pay-stat-value">{formatINR(stats.totalPayable)}</p>
          <p className="ims-pay-stat-meta">After leaves &amp; allowances</p>
        </div>
        <div className="ims-pay-stat">
          <p className="ims-pay-stat-label">Total Paid</p>
          <p className="ims-pay-stat-value">{formatINR(stats.totalPaid)}</p>
          <p className="ims-pay-stat-meta">
            {(payrollStore.history || []).length} payout(s)
          </p>
        </div>
      </div>

      <div className="ims-pay-toolbar">
        <div className="ims-pay-pills">
          {[
            { key: 'all', label: 'All Cards' },
            { key: 'eligible', label: 'Ready to Pay' },
            { key: 'locked', label: 'In First Month' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`ims-pay-pill ${filter === tab.key ? 'is-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ims-pay-search-wrap">
          <Search size={14} className="ims-pay-search-icon" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee..."
            className="ims-pay-search"
          />
        </div>
      </div>

      <div className="ims-pay-grid">
        {filteredCards.map((card) => (
          <div
            key={card.emp.id}
            className={`ims-pay-card ${card.isEligible ? '' : 'is-locked'}`}
          >
            <div className="ims-pay-card-head">
              <div>
                <h2 className="ims-pay-card-title">
                  Payment of {card.emp.name}
                </h2>
                <div className="ims-pay-mono text-slate-500">
                  {card.emp.empCode} · Joined {card.emp.joiningDate} · Cycle #{card.cycleIndex}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Period: {card.cycleLabel} · Next Cycle:{' '}
                  <strong>{card.nextCycleLabel}</strong>
                </div>
              </div>

              {card.isEligible ? (
                <span className="ims-pay-badge is-ready">
                  <CheckCircle2 size={12} />
                  <span>Due for Payout</span>
                </span>
              ) : (
                <span className="ims-pay-badge is-locked">
                  <Lock size={12} />
                  <span>1-Month Pending</span>
                </span>
              )}
            </div>

            <div className="ims-pay-calc-grid">
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Base Salary</div>
                <div className="ims-pay-calc-val">
                  {formatINR(card.baseSalary)}
                </div>
              </div>
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Working Days</div>
                <div className="ims-pay-calc-val">
                  {card.workingDays}d (HOL {card.holidayDays})
                </div>
              </div>
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Per-Day Rate</div>
                <div className="ims-pay-calc-val">
                  {formatINR(card.perDaySalary)}
                </div>
              </div>
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Attendance</div>
                <div className="ims-pay-calc-val">
                  P {card.presentDays} · A {card.absentDays} · H {card.halfDays}
                </div>
              </div>
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Leave Deduction</div>
                <div className="ims-pay-calc-val">
                  -{formatINR(card.deductionAmount)}
                </div>
              </div>
              <div className="ims-pay-calc-box">
                <div className="ims-pay-calc-label">Earned Salary</div>
                <div className="ims-pay-calc-val">
                  {formatINR(card.earnedSalary)}
                </div>
              </div>
            </div>

            <div className="ims-pay-controls">
              <div className="ims-pay-field">
                <label>
                  <Gift size={11} style={{ display: 'inline', marginRight: 4 }} />
                  Grant Leave Days (No Cut)
                </label>
                <input
                  type="number"
                  min="0"
                  max={card.totalLeaveUnits}
                  step="0.5"
                  value={card.grantedLeaveDays}
                  onChange={(e) =>
                    updateDraft(card.emp.id, {
                      grantedLeaveDays: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>

              <div className="ims-pay-field">
                <label>Allowance (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={card.allowance}
                  onChange={(e) =>
                    updateDraft(card.emp.id, {
                      allowance: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  placeholder="0"
                />
              </div>

              <div className="ims-pay-field is-full">
                <label>Allowance Details / Remarks</label>
                <input
                  type="text"
                  value={card.allowanceNote}
                  onChange={(e) =>
                    updateDraft(card.emp.id, { allowanceNote: e.target.value })
                  }
                  placeholder="e.g. Travel allowance, bonus, incentive..."
                />
              </div>
            </div>

            <div className="ims-pay-summary-row">
              <div>
                <div className="text-[10.5px] uppercase tracking-wider opacity-80 font-bold">
                  Final Payable (Round ₹)
                </div>
                <div className="text-lg font-black">
                  {formatINR(card.finalPayable)}
                </div>
              </div>

              <button
                type="button"
                disabled={!card.isEligible}
                onClick={() => openPayModal(card)}
                className="ims-pay-btn-accent"
              >
                <span>Pay Salary</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {payModal && (
        <div
          className="ims-pay-modal-backdrop"
          onClick={() => setPayModal(null)}
        >
          <div
            className="ims-pay-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-pay-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Pay Salary · {payModal.emp.name}
              </h2>
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="ims-pay-btn-secondary"
                style={{ height: 30, padding: '0 8px' }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleConfirmPaySalary}>
              <div className="flex flex-col gap-3">
                <div className="ims-pay-calc-box">
                  <div className="text-xs text-slate-600">
                    Cycle #{payModal.cycleIndex} ({payModal.cycleLabel})
                  </div>
                  <div className="text-lg font-black text-slate-900 mt-1">
                    {formatINR(payModal.finalPayable)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Next Salary Cycle unlocks:{' '}
                    <strong>{payModal.nextCycleLabel}</strong>
                  </div>
                </div>

                <div className="ims-pay-field">
                  <label>Payment Method *</label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPayForm((p) => ({ ...p, mode: 'cash' }))}
                      className={
                        payForm.mode === 'cash'
                          ? 'ims-pay-btn-primary'
                          : 'ims-pay-btn-secondary'
                      }
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      <Wallet size={14} />
                      <span>Cash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayForm((p) => ({ ...p, mode: 'bank' }))}
                      className={
                        payForm.mode === 'bank'
                          ? 'ims-pay-btn-primary'
                          : 'ims-pay-btn-secondary'
                      }
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      <Landmark size={14} />
                      <span>Bank</span>
                    </button>
                  </div>
                </div>

                {payForm.mode === 'bank' && (
                  <div className="ims-pay-field">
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

                <div className="ims-pay-field">
                  <label>Reference / UTR No.</label>
                  <input
                    type="text"
                    value={payForm.refNo}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, refNo: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="ims-pay-modal-footer">
                <button
                  type="button"
                  onClick={() => setPayModal(null)}
                  className="ims-pay-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-pay-btn-accent">
                  Confirm &amp; Pay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}