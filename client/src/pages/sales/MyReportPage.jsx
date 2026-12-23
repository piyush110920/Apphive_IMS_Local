import { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  CalendarCheck2,
  Receipt,
  Activity,
  Search,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import '../../styles/my-report.css';

const EMPLOYEES_STORAGE_KEY = 'apphive_ims_employees_v1';
const SALES_ACCOUNTS_STORAGE_KEY = 'apphive_ims_sales_accounts_v1';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const ATTENDANCE_STORAGE_KEY = 'apphive_ims_attendance_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const USER_ACTIVITY_LOG_KEY = 'apphive_ims_user_activity_logs_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';

const DEFAULT_EMPLOYEES = [
  {
    id: 'emp-1',
    empCode: 'EMP-1001',
    name: 'Rohan Deshmukh',
    username: 'rohan.pos',
    role: 'Billing Executive',
    department: 'Billing & POS',
    joiningDate: '2026-04-01',
    salary: 30000,
  },
  {
    id: 'emp-2',
    empCode: 'EMP-1002',
    name: 'Sneha Kulkarni',
    username: 'sneha.crm',
    role: 'Telecaller CRM',
    department: 'Telecaller',
    joiningDate: '2026-06-15',
    salary: 24000,
  },
];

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

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(val || 0)));
}

function normalizeStr(v) {
  return String(v || '').trim().toLowerCase();
}

export default function MyReportPage({ config, session }) {
  const [employees] = useState(() =>
    safeReadJson(EMPLOYEES_STORAGE_KEY, DEFAULT_EMPLOYEES)
  );
  const [salesAccounts] = useState(() =>
    safeReadJson(SALES_ACCOUNTS_STORAGE_KEY, [])
  );
  const [payrollRaw] = useState(() =>
    safeReadJson(PAYROLL_STORAGE_KEY, { history: [] })
  );
  const [attendanceRaw] = useState(() =>
    safeReadJson(ATTENDANCE_STORAGE_KEY, [])
  );
  const [invoicesRaw] = useState(() =>
    safeReadJson(SALES_INVOICES_KEY, [])
  );
  const [activityLogsRaw] = useState(() =>
    safeReadJson(USER_ACTIVITY_LOG_KEY, [])
  );
  const [notifRaw] = useState(() => safeReadJson(NOTIF_STORAGE_KEY, []));

  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [tab, setTab] = useState('all'); // all | salary | attendance | activity
  const [monthFilter, setMonthFilter] = useState('');
  const [search, setSearch] = useState('');

  const themeStyle = useMemo(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    const merged = { ...local, ...(config || {}) };
    const primary = sanitizeHex(
      merged.primaryColor || merged.theme?.primaryColor,
      '#0f172a'
    );
    const accent = sanitizeHex(
      merged.accentColor || merged.theme?.accentColor,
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
  }, [config]);

  const roster = useMemo(() => {
    const list = Array.isArray(employees) && employees.length
      ? employees
      : DEFAULT_EMPLOYEES;
    return list.map((emp, idx) => {
      const acc = (Array.isArray(salesAccounts) ? salesAccounts : []).find(
        (a) =>
          String(a.employeeId) === String(emp.id) ||
          normalizeStr(a.empCode) === normalizeStr(emp.empCode)
      );
      return {
        id: String(emp.id || emp.empCode || `emp-${idx}`),
        empCode: emp.empCode || `EMP-${1001 + idx}`,
        name: emp.name || emp.fullName || `Employee ${idx + 1}`,
        username: acc?.loginId || emp.username || '',
        role: emp.role || emp.designation || 'Sales Staff',
        department: emp.department || 'Sales',
        joiningDate: emp.joiningDate || '—',
        salary: Number(emp.salary || 0) || 0,
      };
    });
  }, [employees, salesAccounts]);

  const matchedEmployee = useMemo(() => {
    if (selectedEmpId) {
      const found = roster.find((e) => String(e.id) === String(selectedEmpId));
      if (found) return found;
    }
    const ids = new Set(
      [
        session?.username,
        session?.salesLoginId,
        session?.empCode,
        session?.userId,
        session?.fullName,
      ]
        .map(normalizeStr)
        .filter(Boolean)
    );
    return (
      roster.find(
        (e) =>
          ids.has(normalizeStr(e.username)) ||
          ids.has(normalizeStr(e.empCode)) ||
          ids.has(normalizeStr(e.name))
      ) || roster[0]
    );
  }, [roster, selectedEmpId, session]);

  useEffect(() => {
    if (matchedEmployee && !selectedEmpId) {
      setSelectedEmpId(matchedEmployee.id);
    }
  }, [matchedEmployee, selectedEmpId]);

  const identitySet = useMemo(() => {
    return new Set(
      [
        matchedEmployee?.id,
        matchedEmployee?.empCode,
        matchedEmployee?.username,
        matchedEmployee?.name,
        session?.username,
        session?.empCode,
      ]
        .map(normalizeStr)
        .filter(Boolean)
    );
  }, [matchedEmployee, session]);

  const salaryHistory = useMemo(() => {
    const list = Array.isArray(payrollRaw)
      ? payrollRaw
      : Array.isArray(payrollRaw?.history)
        ? payrollRaw.history
        : [];
    return list
      .filter((p) => {
        const keys = [p.empId, p.employeeId, p.empCode, p.employeeName]
          .map(normalizeStr)
          .filter(Boolean);
        return keys.some((k) => identitySet.has(k));
      })
      .map((p, i) => ({
        id: p.id || `sal-${i}`,
        cycle: p.slipMonth || p.cycleLabel || p.month || 'Cycle',
        isoMonth: String(p.slipMonth || p.month || p.createdAt || '').slice(0, 7),
        gross: Number(p.grossEarnings ?? p.baseSalary ?? p.salary ?? 0) || 0,
        deductions: Number(p.totalDeductions ?? p.deductions ?? 0) || 0,
        finalPayable: Number(p.finalPayable ?? p.netPay ?? p.amount ?? 0) || 0,
        mode: p.mode || p.paymentMode || 'Bank Transfer',
        account: p.account || '—',
        refNo: p.refNo || p.txnRef || '—',
        createdAt: p.createdAt || '—',
      }));
  }, [payrollRaw, identitySet]);

  const attendanceRecords = useMemo(() => {
    const list = Array.isArray(attendanceRaw)
      ? attendanceRaw
      : Array.isArray(attendanceRaw?.records)
        ? attendanceRaw.records
        : [];
    return list
      .filter((r) => {
        const keys = [r.empId, r.employeeId, r.empCode, r.employeeName, r.username]
          .map(normalizeStr)
          .filter(Boolean);
        return keys.some((k) => identitySet.has(k));
      })
      .map((r, i) => ({
        id: r.id || `att-${i}`,
        date: r.date || r.attendanceDate || '—',
        status: String(r.status || 'present').toLowerCase(),
        shift: r.shiftName || r.shift || 'General Shift',
        inTime: r.checkIn || r.inTime || '—',
        outTime: r.checkOut || r.outTime || '—',
        remarks: r.remarks || r.note || '—',
      }));
  }, [attendanceRaw, identitySet]);

  const activityHistory = useMemo(() => {
    const rows = [];

    for (const inv of Array.isArray(invoicesRaw) ? invoicesRaw : []) {
      const creator = normalizeStr(inv.createdBy || inv.salesperson);
      if (creator && identitySet.has(creator)) {
        rows.push({
          id: `inv-${inv.id || inv.invoiceNo}`,
          kind: 'BILLING',
          refNo: inv.invoiceNo || 'INV',
          title: `Sales Invoice ${inv.invoiceNo || ''} · ${formatINR(inv.totalAmount)}`,
          detail: `Customer: ${inv.customerName || 'Walk-in'} · Mode: ${
            inv.paymentType || 'cash'
          }`,
          createdAt: inv.createdAt || '—',
        });
      }
    }

    for (const l of Array.isArray(activityLogsRaw) ? activityLogsRaw : []) {
      const keys = [l.employeeId, l.employeeName, l.actor]
        .map(normalizeStr)
        .filter(Boolean);
      if (keys.some((k) => identitySet.has(k))) {
        rows.push({
          id: `act-${l.id}`,
          kind: l.action || 'LOG',
          refNo: l.employeeId || 'LOG',
          title: l.detail || l.action || 'User Activity',
          detail: `By ${l.actor || 'System'}`,
          createdAt: l.createdAt || '—',
        });
      }
    }

    for (const n of Array.isArray(notifRaw) ? notifRaw : []) {
      const targets = [
        ...(Array.isArray(n.targetUsers) ? n.targetUsers : []),
        n.createdBy,
      ]
        .map(normalizeStr)
        .filter(Boolean);
      if (targets.some((t) => identitySet.has(t))) {
        rows.push({
          id: `notif-${n.id}`,
          kind: 'ALERT',
          refNo: n.docNo || 'NOTIF',
          title: n.title || 'Notification',
          detail: n.detail || '',
          createdAt: n.createdAt || n.time || '—',
        });
      }
    }

    return rows;
  }, [invoicesRaw, activityLogsRaw, notifRaw, identitySet]);

  const filteredSalary = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salaryHistory.filter((s) => {
      if (monthFilter && !s.isoMonth.startsWith(monthFilter)) return false;
      if (!q) return true;
      return (
        s.cycle.toLowerCase().includes(q) ||
        s.refNo.toLowerCase().includes(q) ||
        s.mode.toLowerCase().includes(q)
      );
    });
  }, [salaryHistory, monthFilter, search]);

  const filteredAttendance = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendanceRecords.filter((a) => {
      if (monthFilter && !String(a.date).startsWith(monthFilter)) return false;
      if (!q) return true;
      return (
        a.date.toLowerCase().includes(q) ||
        a.status.toLowerCase().includes(q) ||
        a.shift.toLowerCase().includes(q) ||
        a.remarks.toLowerCase().includes(q)
      );
    });
  }, [attendanceRecords, monthFilter, search]);

  const filteredActivity = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityHistory.filter((r) => {
      if (monthFilter && !String(r.createdAt).startsWith(monthFilter)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q) ||
        r.refNo.toLowerCase().includes(q)
      );
    });
  }, [activityHistory, monthFilter, search]);

  const stats = useMemo(() => {
    const totalCredited = salaryHistory.reduce((sum, s) => sum + s.finalPayable, 0);
    const presentDays = attendanceRecords.filter((a) =>
      ['present', 'p', 'half-day', 'half_day', 'late'].includes(a.status)
    ).length;
    const absentDays = attendanceRecords.filter((a) =>
      ['absent', 'a'].includes(a.status)
    ).length;
    return {
      totalCredited,
      creditsCount: salaryHistory.length,
      presentDays,
      absentDays,
      billingCount: activityHistory.filter((a) => a.kind === 'BILLING').length,
      logsCount: activityHistory.length,
    };
  }, [salaryHistory, attendanceRecords, activityHistory]);

  const handleExportCsv = () => {
    const rows = [
      ['Section', 'Date / Cycle', 'Reference', 'Title / Status', 'Amount / Details'],
      ...filteredSalary.map((s) => [
        'SALARY_CREDIT',
        s.cycle,
        s.refNo,
        s.mode,
        formatINR(s.finalPayable),
      ]),
      ...filteredAttendance.map((a) => [
        'ATTENDANCE',
        a.date,
        a.shift,
        a.status.toUpperCase(),
        `${a.inTime} - ${a.outTime} (${a.remarks})`,
      ]),
      ...filteredActivity.map((r) => [
        r.kind,
        r.createdAt,
        r.refNo,
        r.title,
        r.detail,
      ]),
    ];
    const csv = rows
      .map((line) =>
        line.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-report-${matchedEmployee?.empCode || 'user'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderStatusBadge = (status) => {
    if (status === 'present' || status === 'p') {
      return <span className="ims-mr-badge is-present">Present</span>;
    }
    if (status === 'half-day' || status === 'half_day' || status === 'late') {
      return <span className="ims-mr-badge is-half">{status}</span>;
    }
    if (status === 'absent' || status === 'a') {
      return <span className="ims-mr-badge is-absent">Absent</span>;
    }
    return <span className="ims-mr-badge is-neutral">{status}</span>;
  };

  return (
    <section className="ims-mr-page" style={themeStyle}>
      <div className="ims-mr-header">
        <div>
          <h1 className="ims-mr-title">My Report</h1>
          <p className="ims-mr-subtitle">
            Previous salary credit history, attendance records, billing count, and activity logs.
          </p>
        </div>

        <div className="ims-mr-actions">
          {session?.role === 'admin' && roster.length > 1 && (
            <select
              value={matchedEmployee?.id || ''}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="ims-mr-select"
              aria-label="Select employee"
            >
              {roster.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.empCode})
                </option>
              ))}
            </select>
          )}

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="ims-mr-month"
            aria-label="Filter by month"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-mr-btn-primary"
          >
            <FileSpreadsheet size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="ims-mr-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {matchedEmployee && (
        <div className="ims-mr-profile-banner">
          <div>
            <div className="ims-mr-meta-label">Employee</div>
            <div className="ims-mr-meta-val">
              {matchedEmployee.name} ({matchedEmployee.empCode})
            </div>
          </div>
          <div>
            <div className="ims-mr-meta-label">Role &amp; Department</div>
            <div className="ims-mr-meta-val">
              {matchedEmployee.role} · {matchedEmployee.department}
            </div>
          </div>
          <div>
            <div className="ims-mr-meta-label">Login ID &amp; Joining</div>
            <div className="ims-mr-meta-val ims-mr-mono">
              {matchedEmployee.username || '—'} · {matchedEmployee.joiningDate}
            </div>
          </div>
          <div>
            <div className="ims-mr-meta-label">Base Salary</div>
            <div className="ims-mr-meta-val">
              {formatINR(matchedEmployee.salary)}
            </div>
          </div>
        </div>
      )}

      <div className="ims-mr-stats">
        <div className="ims-mr-stat">
          <p className="ims-mr-stat-label">
            <Wallet size={12} style={{ display: 'inline', marginRight: 5 }} />
            Total Salary Credited
          </p>
          <p className="ims-mr-stat-value">{formatINR(stats.totalCredited)}</p>
          <p className="ims-mr-stat-meta">{stats.creditsCount} credit entry(s)</p>
        </div>
        <div className="ims-mr-stat">
          <p className="ims-mr-stat-label">
            <CalendarCheck2 size={12} style={{ display: 'inline', marginRight: 5 }} />
            Attendance Present
          </p>
          <p className="ims-mr-stat-value">{stats.presentDays}</p>
          <p className="ims-mr-stat-meta">Absent: {stats.absentDays}</p>
        </div>
        <div className="ims-mr-stat">
          <p className="ims-mr-stat-label">
            <Receipt size={12} style={{ display: 'inline', marginRight: 5 }} />
            Invoices Billed
          </p>
          <p className="ims-mr-stat-value">{stats.billingCount}</p>
          <p className="ims-mr-stat-meta">Personal sales trail</p>
        </div>
        <div className="ims-mr-stat">
          <p className="ims-mr-stat-label">
            <Activity size={12} style={{ display: 'inline', marginRight: 5 }} />
            Activity Logs
          </p>
          <p className="ims-mr-stat-value">{stats.logsCount}</p>
          <p className="ims-mr-stat-meta">Billing, logs &amp; alerts</p>
        </div>
      </div>

      <div className="ims-mr-card">
        <div className="ims-mr-toolbar">
          <div className="ims-mr-pills">
            {[
              { key: 'all', label: 'All Records' },
              { key: 'salary', label: `Salary Credits (${filteredSalary.length})` },
              { key: 'attendance', label: `Attendance (${filteredAttendance.length})` },
              { key: 'activity', label: `Billing & Logs (${filteredActivity.length})` },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setTab(pill.key)}
                className={`ims-mr-pill ${tab === pill.key ? 'is-active' : ''}`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="ims-mr-search-wrap">
            <Search size={14} className="ims-mr-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cycle, ref, status..."
              className="ims-mr-search"
            />
          </div>
        </div>

        {/* Salary Credit History */}
        {(tab === 'all' || tab === 'salary') && (
          <div className="ims-mr-table-wrap">
            <table className="ims-mr-table">
              <thead>
                <tr>
                  <th>Salary Cycle</th>
                  <th>Gross</th>
                  <th>Deductions</th>
                  <th>Credited Amount</th>
                  <th>Mode / Account</th>
                  <th>Ref No</th>
                  <th>Credited At</th>
                </tr>
              </thead>
              <tbody>
                {filteredSalary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-6 text-slate-500">
                      No previous salary credit records found.
                    </td>
                  </tr>
                ) : (
                  filteredSalary.map((row) => (
                    <tr key={row.id}>
                      <td className="font-bold">{row.cycle}</td>
                      <td className="ims-mr-mono">{formatINR(row.gross)}</td>
                      <td className="ims-mr-mono text-rose-700">
                        {formatINR(row.deductions)}
                      </td>
                      <td className="ims-mr-mono text-emerald-700">
                        {formatINR(row.finalPayable)}
                      </td>
                      <td>
                        {row.mode} · <span className="text-slate-500">{row.account}</span>
                      </td>
                      <td className="ims-mr-mono">{row.refNo}</td>
                      <td className="text-xs text-slate-600">{row.createdAt}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Attendance Records */}
        {(tab === 'all' || tab === 'attendance') && (
          <div className="ims-mr-table-wrap" style={{ borderTop: '1px solid #e2e8f0' }}>
            <table className="ims-mr-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Shift</th>
                  <th>Check-In</th>
                  <th>Check-Out</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-slate-500">
                      No attendance records found for this period.
                    </td>
                  </tr>
                ) : (
                  filteredAttendance.map((row) => (
                    <tr key={row.id}>
                      <td className="ims-mr-mono">{row.date}</td>
                      <td>{renderStatusBadge(row.status)}</td>
                      <td>{row.shift}</td>
                      <td className="ims-mr-mono">{row.inTime}</td>
                      <td className="ims-mr-mono">{row.outTime}</td>
                      <td className="text-slate-600">{row.remarks}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Billing & Activity Logs */}
        {(tab === 'all' || tab === 'activity') && (
          <div className="ims-mr-table-wrap" style={{ borderTop: '1px solid #e2e8f0' }}>
            <table className="ims-mr-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Reference</th>
                  <th>Activity &amp; Details</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filteredActivity.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-6 text-slate-500">
                      No billing or activity logs found.
                    </td>
                  </tr>
                ) : (
                  filteredActivity.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="ims-mr-badge is-neutral">{row.kind}</span>
                      </td>
                      <td className="ims-mr-mono">{row.refNo}</td>
                      <td>
                        <div className="font-bold text-slate-900">{row.title}</div>
                        {row.detail && (
                          <div className="text-[11.5px] text-slate-500">
                            {row.detail}
                          </div>
                        )}
                      </td>
                      <td className="text-xs text-slate-600">{row.createdAt}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="ims-mr-footer">Powered by apphivesolution.com</div>
      </div>
    </section>
  );
}