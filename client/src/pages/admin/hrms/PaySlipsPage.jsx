import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Download,
  Search,
  FileText,
  Save,
} from 'lucide-react';
import '../../../styles/hrms-payslips.css';

const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const EMPLOYEES_KEY = 'apphive_ims_employees_v1';
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const NOTES_STORAGE_KEY = 'apphive_ims_payslip_notes_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const FALLBACK_SLIPS = [
  {
    id: 'sal-demo-1',
    empId: 'emp-1',
    empCode: 'EMP-1001',
    employeeName: 'Rohan Deshmukh',
    role: 'Billing Executive',
    department: 'Billing & POS',
    cycleIndex: 1,
    cycleLabel: '2026-11-01 → 2026-12-01',
    slipMonth: 'November 2026',
    baseSalary: 30000,
    workingDays: 27,
    perDaySalary: 1111,
    absentDays: 2,
    halfDays: 0,
    grantedLeaveDays: 0,
    deductionAmount: 2222,
    allowance: 0,
    allowanceNote: '',
    finalPayable: 27778,
    mode: 'bank',
    account: 'Bank · Axis Bank (Nagpur HQ)',
    refNo: 'SAL-4012',
    createdAt: '01/12/2026, 11:30:00 am',
  },
];

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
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

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

function deriveSlipMonth(slip) {
  if (slip.slipMonth) return slip.slipMonth;
  const startIso = String(slip.cycleLabel || '').split('→')[0]?.trim();
  if (startIso) {
    const dt = new Date(startIso);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }
  }
  return `Cycle #${slip.cycleIndex || 1}`;
}

export default function PaySlipsPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [payrollData] = useState(() =>
    safeReadJson(PAYROLL_STORAGE_KEY, { history: [] })
  );
  const [employees] = useState(() => safeReadJson(EMPLOYEES_KEY, []));
  const [hrMeta] = useState(() => safeReadJson(HR_META_STORAGE_KEY, {}));
  const [slipNotes, setSlipNotes] = useState(() =>
    safeReadJson(NOTES_STORAGE_KEY, {})
  );

  const [selectedId, setSelectedId] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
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
          const cfgObj = data?.config || data?.theme || data;
          if (active && cfgObj && typeof cfgObj === 'object') {
            setBackendCfg(cfgObj);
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

  const brandConfig = useMemo(() => {
    const localCfg = safeReadJson(CONFIG_STORAGE_KEY, {});
    const merged = { ...localCfg, ...(config || {}), ...(backendCfg || {}) };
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
      companyName:
        merged.companyName ||
        merged.brandName ||
        merged.businessName ||
        'Apphive IMS Local',
      logoUrl: merged.logoUrl || merged.brandLogo || merged.logo || '',
      phone: merged.phone || merged.phoneNumber || '+91 98230 00000',
      address: merged.address || 'Nagpur, Maharashtra, India',
      themeStyle: {
        '--ims-primary': primary,
        '--ims-accent': accent,
        '--ims-accent-dark': accentDark,
      },
    };
  }, [config, backendCfg]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const slips = useMemo(() => {
    const empById = new Map(
      (Array.isArray(employees) ? employees : []).map((e) => [String(e.id), e])
    );
    const rawHistory = Array.isArray(payrollData?.history)
      ? payrollData.history
      : [];
    const source = rawHistory.length ? rawHistory : FALLBACK_SLIPS;

    return source.map((item, idx) => {
      const emp = empById.get(String(item.empId)) || {};
      const meta = hrMeta[String(item.empId || '').toLowerCase()] || {};
      return {
        id: item.id || `slip-${idx}`,
        empId: item.empId || `emp-${idx}`,
        empCode: item.empCode || emp.empCode || `EMP-${1001 + idx}`,
        employeeName: item.employeeName || emp.name || 'Employee',
        role: item.role || meta.role || emp.role || 'Staff',
        department: item.department || meta.department || emp.department || 'Operations',
        cycleIndex: item.cycleIndex || 1,
        cycleLabel: item.cycleLabel || '—',
        slipMonth: deriveSlipMonth(item),
        baseSalary: Number(item.baseSalary ?? emp.salary ?? 0) || 0,
        workingDays: Number(item.workingDays ?? 26) || 26,
        perDaySalary: Number(item.perDaySalary ?? 0) || 0,
        absentDays: Number(item.absentDays ?? 0) || 0,
        halfDays: Number(item.halfDays ?? 0) || 0,
        grantedLeaveDays: Number(item.grantedLeaveDays ?? 0) || 0,
        deductionAmount: Number(item.deductionAmount ?? 0) || 0,
        allowance: Number(item.allowance ?? 0) || 0,
        allowanceNote: item.allowanceNote || '',
        finalPayable: Number(item.finalPayable ?? 0) || 0,
        mode: item.mode || 'cash',
        account: item.account || 'Cash Drawer',
        refNo: item.refNo || 'SAL-SLIP',
        createdAt: item.createdAt || '—',
      };
    });
  }, [payrollData, employees, hrMeta]);

  const employeeOptions = useMemo(() => {
    const map = new Map();
    for (const s of slips) map.set(s.empId, s.employeeName);
    return Array.from(map.entries());
  }, [slips]);

  const filteredSlips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slips.filter((s) => {
      if (employeeFilter !== 'all' && s.empId !== employeeFilter) return false;
      if (!q) return true;
      return (
        s.employeeName.toLowerCase().includes(q) ||
        s.empCode.toLowerCase().includes(q) ||
        s.slipMonth.toLowerCase().includes(q) ||
        s.refNo.toLowerCase().includes(q)
      );
    });
  }, [slips, employeeFilter, search]);

  const activeSlip = useMemo(
    () => filteredSlips.find((s) => s.id === selectedId) || filteredSlips[0] || null,
    [filteredSlips, selectedId]
  );

  useEffect(() => {
    if (!activeSlip) return;
    setNoteDraft(slipNotes[activeSlip.id] ?? activeSlip.allowanceNote ?? '');
  }, [activeSlip, slipNotes]);

  const handleSaveNote = () => {
    if (!activeSlip) return;
    const next = { ...slipNotes, [activeSlip.id]: noteDraft };
    setSlipNotes(next);
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    showToast(`Saved note for ${activeSlip.employeeName} (${activeSlip.slipMonth}).`);
  };

  const handleExportCsv = () => {
    const headers = [
      'Ref No',
      'Employee ID',
      'Employee Name',
      'Role',
      'Salary Slip Month',
      'Base Salary',
      'Deduction',
      'Allowance',
      'Final Paid',
      'Mode',
      'Note',
    ];
    const lines = [
      headers.join(','),
      ...filteredSlips.map((s) =>
        [
          s.refNo,
          s.empCode,
          s.employeeName,
          s.role,
          s.slipMonth,
          s.baseSalary,
          s.deductionAmount,
          s.allowance,
          s.finalPayable,
          s.mode.toUpperCase(),
          slipNotes[s.id] ?? s.allowanceNote ?? '',
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslips-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredSlips.length} pay slip(s).`);
  };

  return (
    <section className="ims-ps-page" style={brandConfig.themeStyle}>
      <div className="ims-ps-header">
        <div>
          <h1 className="ims-ps-title">Pay Slips</h1>
          <p className="ims-ps-subtitle">
            All employee salary payment histories with branded headers, breakdown, notes, and print support.
          </p>
        </div>

        <div className="ims-ps-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-ps-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-ps-btn-accent"
          >
            <Printer size={14} />
            <span>Print Pay Slip</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-ps-toast">{toast}</div>}

      <div className="ims-ps-layout">
        {/* Left: All Employees Payment History */}
        <aside className="ims-ps-card">
          <div className="ims-ps-card-head">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm font-extrabold text-slate-900">
                <FileText size={14} style={{ display: 'inline', marginRight: 6 }} />
                Payment History ({filteredSlips.length})
              </strong>
            </div>

            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="ims-ps-select"
            >
              <option value="all">All Employees</option>
              {employeeOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <div className="ims-ps-search-wrap">
              <Search size={14} className="ims-ps-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, month..."
                className="ims-ps-search"
              />
            </div>
          </div>

          <div className="ims-ps-list">
            {filteredSlips.map((slip) => {
              const isSelected = activeSlip?.id === slip.id;
              return (
                <button
                  key={slip.id}
                  type="button"
                  onClick={() => setSelectedId(slip.id)}
                  className={`ims-ps-item ${isSelected ? 'is-selected' : ''}`}
                >
                  <div className="ims-ps-item-top">
                    <span className="ims-ps-item-name">{slip.employeeName}</span>
                    <span className="ims-ps-mono">{formatINR(slip.finalPayable)}</span>
                  </div>
                  <div className="ims-ps-item-sub">
                    {slip.slipMonth} · {slip.empCode} · {slip.mode.toUpperCase()}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Branded Pay Slip Detail */}
        <div className="ims-ps-card">
          {activeSlip ? (
            <div className="ims-ps-sheet">
              {/* Company Header */}
              <div className="ims-ps-slip-head">
                <div className="ims-ps-brand-row">
                  {brandConfig.logoUrl && (
                    <img
                      src={brandConfig.logoUrl}
                      alt={brandConfig.companyName}
                      className="ims-ps-logo"
                    />
                  )}
                  <div>
                    <h2 className="ims-ps-brand-name">{brandConfig.companyName}</h2>
                    <div className="text-xs text-slate-600">{brandConfig.address}</div>
                    <div className="text-xs text-slate-600">
                      Phone: {brandConfig.phone}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Salary Slip
                  </div>
                  <div className="text-sm font-black text-slate-900">
                    {activeSlip.slipMonth}
                  </div>
                  <div className="ims-ps-mono text-slate-500">
                    Ref: {activeSlip.refNo}
                  </div>
                </div>
              </div>

              {/* Employee & Slip Metadata */}
              <div className="ims-ps-meta-grid">
                <div className="ims-ps-meta-box">
                  <div className="ims-ps-meta-label">Employee Details</div>
                  <div>
                    <strong>Name:</strong> {activeSlip.employeeName}
                  </div>
                  <div>
                    <strong>Role:</strong> {activeSlip.role} ({activeSlip.department})
                  </div>
                  <div className="ims-ps-mono mt-0.5">
                    Employee ID: {activeSlip.empCode}
                  </div>
                </div>

                <div className="ims-ps-meta-box">
                  <div className="ims-ps-meta-label">Payment Details</div>
                  <div>
                    <strong>Salary Slip Month:</strong> {activeSlip.slipMonth}
                  </div>
                  <div>
                    <strong>Cycle:</strong> {activeSlip.cycleLabel}
                  </div>
                  <div>
                    <strong>Paid Via:</strong> {activeSlip.account} ({activeSlip.createdAt})
                  </div>
                </div>
              </div>

              {/* Salary Breakdown */}
              <table className="ims-ps-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Details</th>
                    <th style={{ textAlign: 'right' }}>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-bold">Base Salary</td>
                    <td className="text-xs text-slate-600">
                      {activeSlip.workingDays} working days · {formatINR(activeSlip.perDaySalary)}/day
                    </td>
                    <td className="ims-ps-mono" style={{ textAlign: 'right' }}>
                      {formatINR(activeSlip.baseSalary)}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-bold">Leave Deduction</td>
                    <td className="text-xs text-slate-600">
                      Absent: {activeSlip.absentDays} · Half Day: {activeSlip.halfDays} · Granted Leave: {activeSlip.grantedLeaveDays}
                    </td>
                    <td className="ims-ps-mono" style={{ textAlign: 'right' }}>
                      -{formatINR(activeSlip.deductionAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-bold">Allowance / Bonus</td>
                    <td className="text-xs text-slate-600">
                      {activeSlip.allowanceNote || 'Standard allowances'}
                    </td>
                    <td className="ims-ps-mono" style={{ textAlign: 'right' }}>
                      +{formatINR(activeSlip.allowance)}
                    </td>
                  </tr>
                  <tr className="is-total">
                    <td>Salary Paid ({activeSlip.slipMonth})</td>
                    <td className="text-xs font-semibold">
                      Settled via {activeSlip.mode.toUpperCase()}
                    </td>
                    <td className="ims-ps-mono" style={{ textAlign: 'right' }}>
                      {formatINR(activeSlip.finalPayable)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Custom Note Before Footer */}
              <div className="ims-ps-note-box">
                <label htmlFor="ims-ps-note">Note (Shown on Pay Slip)</label>
                <textarea
                  id="ims-ps-note"
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Write a remark or acknowledgment note for this salary slip..."
                />
                <div className="ims-ps-note-print">
                  <strong>Note:</strong> {noteDraft || '—'}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    className="ims-ps-btn-primary"
                    style={{ height: 32, fontSize: 12 }}
                  >
                    <Save size={13} />
                    <span>Save Note</span>
                  </button>
                </div>
              </div>

              <div className="ims-ps-footer">
                Powered by apphivesolution.com
              </div>
            </div>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              No pay slips match the current filter.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}