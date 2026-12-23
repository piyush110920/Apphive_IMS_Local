import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Download,
  Search,
  Save,
  Sparkles,
  Clock,
} from 'lucide-react';
import '../../../styles/hrms-attendance.css';

const USERS_STORAGE_KEYS = [
  'apphive_ims_users_v1',
  'apphive_ims_admin_users_v1',
  'apphive_ims_staff_users_v1',
];
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const EMPLOYEES_STORAGE_KEY = 'apphive_ims_employees_v1';
const SHIFTS_STORAGE_KEY = 'apphive_ims_shifts_v1';
const ATTENDANCE_STORAGE_KEY = 'apphive_ims_attendance_v1';
const HOLIDAYS_STORAGE_KEY = 'apphive_ims_holidays_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_DUMMY_USERS = [
  { id: 'usr-101', empCode: 'EMP-1001', fullName: 'Rohan Deshmukh', department: 'Billing & POS', status: 'active' },
  { id: 'usr-102', empCode: 'EMP-1002', fullName: 'Sneha Kulkarni', department: 'Telecaller', status: 'active' },
  { id: 'usr-103', empCode: 'EMP-1003', fullName: 'Vikram Joshi', department: 'Inventory', status: 'on_leave' },
  { id: 'usr-104', empCode: 'EMP-1004', fullName: 'Pooja Nair', department: 'Accounts & Finance', status: 'active' },
  { id: 'usr-105', empCode: 'EMP-1005', fullName: 'Arjun Patle', department: 'Operations', status: 'active' },
];

const DEFAULT_SHIFTS = [
  { id: 'shift_1', label: 'Shift 1', enabled: true, startTime: '09:00', endTime: '17:00' },
  { id: 'shift_2', label: 'Shift 2', enabled: true, startTime: '14:00', endTime: '22:00' },
  { id: 'shift_3', label: 'Shift 3', enabled: false, startTime: '22:00', endTime: '06:00' },
];

const MARK_CYCLE = ['P', 'A', 'H', 'HOL'];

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

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(refDate) {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const day = d.getDay(); // 0 = Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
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

function loadShiftConfig() {
  const stored = safeReadJson(SHIFTS_STORAGE_KEY, null);
  const shifts = DEFAULT_SHIFTS.map((def) => {
    const found = (stored?.shifts || []).find((s) => s.id === def.id);
    return found ? { ...def, ...found } : def;
  });
  const assignments =
    stored?.assignments && typeof stored.assignments === 'object'
      ? stored.assignments
      : {};
  return { shifts, assignments };
}

function loadEmployeesList() {
  const hrMeta = safeReadJson(HR_META_STORAGE_KEY, {});
  const rawEmployees = safeReadJson(EMPLOYEES_STORAGE_KEY, null);
  let source = Array.isArray(rawEmployees) && rawEmployees.length ? rawEmployees : [];

  if (!source.length) {
    for (const key of USERS_STORAGE_KEYS) {
      const parsed = safeReadJson(key, null);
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
  if (!source.length) source = DEFAULT_DUMMY_USERS;

  const seen = new Set();
  const out = [];
  source.forEach((u, idx) => {
    const rawId = String(u.id || u._id || u.empCode || u.username || u.email || `emp-${idx}`);
    const key = rawId.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const name = String(
      u.name || u.fullName || u.username || u.email || `User ${idx + 1}`
    ).trim();
    const meta = hrMeta[key] || hrMeta[name.toLowerCase()] || {};
    out.push({
      id: rawId,
      empCode: meta.empCode || u.empCode || `EMP-${1001 + idx}`,
      name,
      department: meta.department || u.department || 'Operations',
      status: meta.status || u.status || 'active',
    });
  });
  return out;
}

function appendAttLog(docNo, title, detail, actor) {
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
        to: '/admin/hrms/attendance',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function AttendancePage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [employees] = useState(() => loadEmployeesList());
  const [shiftConfig, setShiftConfig] = useState(() => loadShiftConfig());
  const [records, setRecords] = useState(() =>
    safeReadJson(ATTENDANCE_STORAGE_KEY, {})
  );
  const [holidays, setHolidays] = useState(() =>
    safeReadJson(HOLIDAYS_STORAGE_KEY, {})
  );

  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));
  const [shiftFilter, setShiftFilter] = useState('all'); // all | shift_1 | shift_2 | shift_3 | unassigned
  const [search, setSearch] = useState('');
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
          // Ignore
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === SHIFTS_STORAGE_KEY) setShiftConfig(loadShiftConfig());
      if (e.key === ATTENDANCE_STORAGE_KEY) {
        setRecords(safeReadJson(ATTENDANCE_STORAGE_KEY, {}));
      }
      if (e.key === HOLIDAYS_STORAGE_KEY) {
        setHolidays(safeReadJson(HOLIDAYS_STORAGE_KEY, {}));
      }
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

  const todayIso = toIsoDate(new Date());

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + i
      );
      const iso = toIsoDate(d);
      return {
        iso,
        weekday: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        isPastCompleted: iso < todayIso,
        isToday: iso === todayIso,
      };
    });
  }, [weekStart, todayIso]);

  // Auto-store completed days: if not marked by admin, default to 'P' (or 'HOL' if holiday)
  useEffect(() => {
    let changed = false;
    const nextRecords = { ...records };

    for (const day of weekDays) {
      if (!day.isPastCompleted) continue;
      const dayMap = { ...(nextRecords[day.iso] || {}) };
      const isHoliday = Boolean(holidays[day.iso]);
      let dayChanged = false;

      for (const emp of employees) {
        if (!dayMap[emp.id]) {
          dayMap[emp.id] = isHoliday ? 'HOL' : 'P';
          dayChanged = true;
        }
      }

      if (dayChanged) {
        nextRecords[day.iso] = dayMap;
        changed = true;
      }
    }

    if (changed) {
      setRecords(nextRecords);
      try {
        localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(nextRecords));
      } catch {
        // Ignore
      }
    }
  }, [weekDays, employees, holidays, records]);

  const persistRecords = (next) => {
    setRecords(next);
    try {
      localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistHolidays = (next) => {
    setHolidays(next);
    try {
      localStorage.setItem(HOLIDAYS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const getEmployeeShiftId = (emp) => {
    const direct =
      shiftConfig.assignments[emp.id] ||
      shiftConfig.assignments[emp.id.toLowerCase()] ||
      shiftConfig.assignments[emp.empCode?.toLowerCase?.()] ||
      '';
    const validIds = new Set(shiftConfig.shifts.map((s) => s.id));
    return validIds.has(direct) ? direct : 'unassigned';
  };

  const getCellMark = (iso, empId) => {
    const explicit = records[iso]?.[empId];
    if (explicit) return explicit;
    if (holidays[iso]) return 'HOL';
    if (iso < todayIso) return 'P';
    return '';
  };

  const handleCycleCell = (iso, empId) => {
    const current = getCellMark(iso, empId) || '—';
    const idx = MARK_CYCLE.indexOf(current);
    const nextMark = MARK_CYCLE[(idx + 1) % MARK_CYCLE.length];

    const nextRecords = {
      ...records,
      [iso]: {
        ...(records[iso] || {}),
        [empId]: nextMark,
      },
    };
    persistRecords(nextRecords);
  };

  const handleToggleDayHoliday = (iso) => {
    const nextIsHoliday = !holidays[iso];
    const nextHolidays = { ...holidays };
    if (nextIsHoliday) nextHolidays[iso] = true;
    else delete nextHolidays[iso];
    persistHolidays(nextHolidays);

    const nextRecords = { ...records };
    const dayMap = { ...(nextRecords[iso] || {}) };
    for (const emp of employees) {
      if (nextIsHoliday) {
        dayMap[emp.id] = 'HOL';
      } else if (dayMap[emp.id] === 'HOL') {
        dayMap[emp.id] = 'P';
      }
    }
    nextRecords[iso] = dayMap;
    persistRecords(nextRecords);

    appendAttLog(
      iso,
      `${nextIsHoliday ? 'Marked Holiday' : 'Removed Holiday'} on ${iso}`,
      `Updated by ${actor}`,
      actor
    );
    showToast(
      nextIsHoliday
        ? `Marked ${iso} as Company Holiday (HOL).`
        : `Removed Holiday mark for ${iso}.`
    );
  };

  const handleMarkCompletedDefaultPresent = () => {
    const nextRecords = { ...records };
    let count = 0;
    for (const day of weekDays) {
      if (day.iso > todayIso) continue;
      if (holidays[day.iso]) continue;
      const dayMap = { ...(nextRecords[day.iso] || {}) };
      for (const emp of employees) {
        if (!dayMap[emp.id]) {
          dayMap[emp.id] = 'P';
          count += 1;
        }
      }
      nextRecords[day.iso] = dayMap;
    }
    persistRecords(nextRecords);
    appendAttLog(
      'ATT-SYNC',
      'Committed default Present marks',
      `${count} unmarked slot(s) saved as P by ${actor}`,
      actor
    );
    showToast(`Saved ${count} unmarked slot(s) as Present (P).`);
  };

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.empCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    });
  }, [employees, search]);

  const shiftGroups = useMemo(() => {
    const groups = shiftConfig.shifts.map((sh) => ({
      id: sh.id,
      label: sh.label,
      timing: `${sh.startTime} – ${sh.endTime}`,
      enabled: sh.enabled,
      employees: [],
    }));
    const unassignedGroup = {
      id: 'unassigned',
      label: 'Unassigned Shift',
      timing: 'Configure in Shift Planning',
      enabled: true,
      employees: [],
    };

    const lookup = Object.fromEntries(groups.map((g) => [g.id, g]));
    for (const emp of filteredEmployees) {
      const sid = getEmployeeShiftId(emp);
      if (lookup[sid]) lookup[sid].employees.push(emp);
      else unassignedGroup.employees.push(emp);
    }

    const all = unassignedGroup.employees.length
      ? [...groups, unassignedGroup]
      : groups;

    if (shiftFilter === 'all') return all;
    return all.filter((g) => g.id === shiftFilter);
  }, [shiftConfig, filteredEmployees, shiftFilter]);

  const weekSummary = useMemo(() => {
    let p = 0;
    let a = 0;
    let h = 0;
    let hol = 0;

    for (const emp of filteredEmployees) {
      for (const day of weekDays) {
        const m = getCellMark(day.iso, emp.id);
        if (m === 'P') p += 1;
        else if (m === 'A') a += 1;
        else if (m === 'H') h += 1;
        else if (m === 'HOL') hol += 1;
      }
    }
    return { p, a, h, hol };
  }, [filteredEmployees, weekDays, records, holidays, todayIso]);

  const handleExportCsv = () => {
    const headers = [
      'Shift',
      'Timing',
      'Code',
      'Employee',
      'Department',
      ...weekDays.map((d) => `${d.iso}${holidays[d.iso] ? ' (HOL)' : ''}`),
    ];
    const lines = [headers.join(',')];
    for (const grp of shiftGroups) {
      for (const emp of grp.employees) {
        lines.push(
          [
            grp.label,
            grp.timing,
            emp.empCode,
            emp.name,
            emp.department,
            ...weekDays.map((d) => getCellMark(d.iso, emp.id) || '—'),
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(',')
        );
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-shiftwise-${weekDays[0]?.iso || 'week'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported shift-wise weekly attendance CSV.');
  };

  return (
    <section className="ims-att-page" style={themeStyle}>
      <div className="ims-att-header">
        <div>
          <h1 className="ims-att-title">Attendance Ledger (Shift-Wise)</h1>
          <p className="ims-att-subtitle">
            Employees grouped by Shift 1, Shift 2, and Shift 3 on a 7-day ledger (P = Present, A = Absent, H = Half Day, HOL = Holiday).
          </p>
        </div>

        <div className="ims-att-actions">
          <button
            type="button"
            onClick={() =>
              setWeekStart(
                (prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7)
              )
            }
            className="ims-att-btn-secondary"
          >
            <ChevronLeft size={15} />
            <span>Prev Week</span>
          </button>

          <button
            type="button"
            onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
            className="ims-att-btn-secondary"
          >
            <Calendar size={14} />
            <span>This Week</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setWeekStart(
                (prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7)
              )
            }
            className="ims-att-btn-secondary"
          >
            <span>Next Week</span>
            <ChevronRight size={15} />
          </button>

          <button
            type="button"
            onClick={handleMarkCompletedDefaultPresent}
            className="ims-att-btn-primary"
          >
            <Save size={14} />
            <span>Auto-Commit P</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-att-btn-accent"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-att-toast">{toast}</div>}

      <div className="ims-att-stats">
        <div className="ims-att-stat">
          <p className="ims-att-stat-label">Present (P)</p>
          <p className="ims-att-stat-value">{weekSummary.p}</p>
          <p className="ims-att-stat-meta">Week shifts</p>
        </div>
        <div className="ims-att-stat">
          <p className="ims-att-stat-label">Absent (A)</p>
          <p className="ims-att-stat-value">{weekSummary.a}</p>
          <p className="ims-att-stat-meta">Marked absent</p>
        </div>
        <div className="ims-att-stat">
          <p className="ims-att-stat-label">Half Day (H)</p>
          <p className="ims-att-stat-value">{weekSummary.h}</p>
          <p className="ims-att-stat-meta">0.5 day shifts</p>
        </div>
        <div className="ims-att-stat">
          <p className="ims-att-stat-label">Holidays (HOL)</p>
          <p className="ims-att-stat-value">{weekSummary.hol}</p>
          <p className="ims-att-stat-meta">Click any date header to toggle</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="ims-att-card">
        <div className="ims-att-toolbar">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Shifts' },
              ...shiftConfig.shifts.map((s) => ({ id: s.id, label: s.label })),
              { id: 'unassigned', label: 'Unassigned' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setShiftFilter(pill.id)}
                className={
                  shiftFilter === pill.id ? 'ims-att-btn-primary' : 'ims-att-btn-secondary'
                }
                style={{ height: 31, padding: '0 11px', fontSize: 11.5 }}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="ims-att-legend">
              <Sparkles size={14} />
              <span>P → A → H → HOL</span>
            </div>
            <div className="ims-att-search-wrap">
              <Search size={14} className="ims-att-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee..."
                className="ims-att-search"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Shift-Wise 7-Day Ledgers */}
      {shiftGroups.map((grp) => (
        <div key={grp.id} className="ims-att-card">
          <div className="ims-att-toolbar">
            <div className="flex flex-wrap items-center gap-2.5">
              <Clock size={15} />
              <strong className="text-sm text-slate-900">{grp.label}</strong>
              <span className="ims-att-mono text-xs text-slate-500">
                ({grp.timing})
              </span>
              <span className="ims-att-mono text-xs text-slate-600">
                · {grp.employees.length} staff
              </span>
              {!grp.enabled && grp.id !== 'unassigned' && (
                <span className="ims-att-mono text-[10.5px] text-amber-700">
                  [OFF in Shift Plan]
                </span>
              )}
            </div>
          </div>

          <div className="ims-att-table-wrap">
            <table className="ims-att-table">
              <thead>
                <tr>
                  <th className="is-sticky">Employee</th>
                  {weekDays.map((day) => {
                    const isHol = Boolean(holidays[day.iso]);
                    return (
                      <th key={day.iso}>
                        <button
                          type="button"
                          onClick={() => handleToggleDayHoliday(day.iso)}
                          className={`ims-att-day-btn ${isHol ? 'is-holiday' : ''} ${
                            day.isToday ? 'is-today' : ''
                          }`}
                          title="Click to mark or unmark Holiday for this date"
                        >
                          <span>{day.weekday}</span>
                          <span className="text-[10px] opacity-80">{day.label}</span>
                          {isHol && (
                            <span className="text-[9px] font-black uppercase">HOL</span>
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {grp.employees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-6 text-slate-500">
                      No employees assigned to {grp.label}.
                    </td>
                  </tr>
                ) : (
                  grp.employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="is-sticky">
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="ims-att-mono text-[10.5px] text-slate-500">
                          {emp.empCode} · {emp.department}
                        </div>
                      </td>
                      {weekDays.map((day) => {
                        const mark = getCellMark(day.iso, emp.id);
                        const cls =
                          mark === 'P'
                            ? 'is-p'
                            : mark === 'A'
                              ? 'is-a'
                              : mark === 'H'
                                ? 'is-h'
                                : mark === 'HOL'
                                  ? 'is-hol'
                                  : 'is-empty';
                        return (
                          <td key={day.iso}>
                            <button
                              type="button"
                              onClick={() => handleCycleCell(day.iso, emp.id)}
                              className={`ims-att-cell-btn ${cls}`}
                              title={`${emp.name} · ${grp.label} · ${day.iso} (Click to cycle P / A / H / HOL)`}
                            >
                              {mark || '·'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}