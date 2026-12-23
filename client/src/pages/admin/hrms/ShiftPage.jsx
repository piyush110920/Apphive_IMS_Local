import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Save,
  Download,
  Search,
  AlertTriangle,
  Users,
  Shuffle,
} from 'lucide-react';
import '../../../styles/hrms-shifts.css';

const EMPLOYEES_KEY = 'apphive_ims_employees_v1';
const USERS_STORAGE_KEYS = [
  'apphive_ims_users_v1',
  'apphive_ims_admin_users_v1',
];
const HR_META_STORAGE_KEY = 'apphive_ims_employee_hr_meta_v1';
const SHIFTS_STORAGE_KEY = 'apphive_ims_shifts_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_SHIFTS = [
  {
    id: 'shift_1',
    label: 'Shift 1',
    enabled: true,
    startTime: '09:00',
    endTime: '17:00',
    breakMins: 45,
    graceMins: 10,
  },
  {
    id: 'shift_2',
    label: 'Shift 2',
    enabled: true,
    startTime: '14:00',
    endTime: '22:00',
    breakMins: 45,
    graceMins: 10,
  },
  {
    id: 'shift_3',
    label: 'Shift 3',
    enabled: false,
    startTime: '22:00',
    endTime: '06:00',
    breakMins: 45,
    graceMins: 15,
  },
];

const DEFAULT_DUMMY_EMPLOYEES = [
  { id: 'emp-1', empCode: 'EMP-1001', name: 'Rohan Deshmukh', department: 'Billing & POS', role: 'Billing Executive', status: 'active' },
  { id: 'emp-2', empCode: 'EMP-1002', name: 'Sneha Kulkarni', department: 'Telecaller', role: 'Telecaller CRM', status: 'active' },
  { id: 'emp-3', empCode: 'EMP-1003', name: 'Vikram Joshi', department: 'Inventory', role: 'Inventory Supervisor', status: 'active' },
  { id: 'emp-4', empCode: 'EMP-1004', name: 'Pooja Nair', department: 'Accounts & Finance', role: 'Accounts Assistant', status: 'active' },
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

function loadRoster() {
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
      status: meta.status || u.status || 'active',
    });
  });
  return out;
}

function computeShiftHours(startTime, endTime, breakMins = 0) {
  const [sh, sm] = String(startTime || '09:00').split(':').map(Number);
  const [eh, em] = String(endTime || '17:00').split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;

  let startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) endMin += 24 * 60; // Overnight shift
  const net = Math.max(0, endMin - startMin - (Number(breakMins) || 0));
  return Math.round((net / 60) * 10) / 10;
}

function readShiftStore() {
  const stored = safeReadJson(SHIFTS_STORAGE_KEY, null);
  if (!stored || typeof stored !== 'object') {
    return {
      effectiveFrom: new Date().toISOString().slice(0, 10),
      shifts: DEFAULT_SHIFTS,
      assignments: {}, // { [empId]: 'shift_1' | 'shift_2' | 'shift_3' }
    };
  }
  const mergedShifts = DEFAULT_SHIFTS.map((def) => {
    const found = (stored.shifts || []).find((s) => s.id === def.id);
    return found ? { ...def, ...found } : def;
  });
  return {
    effectiveFrom: stored.effectiveFrom || new Date().toISOString().slice(0, 10),
    shifts: mergedShifts,
    assignments:
      stored.assignments && typeof stored.assignments === 'object'
        ? stored.assignments
        : {},
  };
}

function appendShiftLog(docNo, title, detail, actor) {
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
        to: '/admin/hrms/shifts',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function ShiftsPage({ config, session }) {
  const actor = session?.username || 'Admin';

  const [backendTheme, setBackendTheme] = useState(null);
  const [roster] = useState(() => loadRoster());
  const [store, setStore] = useState(() => readShiftStore());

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

  const themeStyle = useMemo(
    () => resolveThemeVars(config, backendTheme),
    [config, backendTheme]
  );

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const enabledShiftIds = useMemo(
    () => new Set(store.shifts.filter((s) => s.enabled).map((s) => s.id)),
    [store.shifts]
  );

  const handleToggleShift = (shiftId) => {
    const target = store.shifts.find((s) => s.id === shiftId);
    if (!target) return;
    const nextEnabled = !target.enabled;

    // Prevent disabling the last active shift
    const activeCount = store.shifts.filter((s) => s.enabled).length;
    if (!nextEnabled && activeCount <= 1) {
      showToast('At least one shift (Shift 1, Shift 2, or Shift 3) must remain ON.');
      return;
    }

    const nextShifts = store.shifts.map((s) =>
      s.id === shiftId ? { ...s, enabled: nextEnabled } : s
    );
    setStore((prev) => ({ ...prev, shifts: nextShifts }));
    showToast(`${target.label} ${nextEnabled ? 'enabled' : 'disabled'}.`);
  };

  const handleShiftField = (shiftId, field, value) => {
    const nextShifts = store.shifts.map((s) =>
      s.id === shiftId ? { ...s, [field]: value } : s
    );
    setStore((prev) => ({ ...prev, shifts: nextShifts }));
  };

  const handleAssignEmployee = (empId, shiftId) => {
    setStore((prev) => ({
      ...prev,
      assignments: {
        ...prev.assignments,
        [empId]: shiftId,
      },
    }));
  };

  // Universal shift balancing helper: assigns any unassigned/invalid employees evenly across enabled shifts
  const handleAutoBalanceUnassigned = () => {
    const enabled = store.shifts.filter((s) => s.enabled);
    if (!enabled.length) return;

    const counts = Object.fromEntries(enabled.map((s) => [s.id, 0]));
    const nextAssignments = { ...store.assignments };

    for (const emp of roster) {
      const cur = nextAssignments[emp.id];
      if (cur && enabledShiftIds.has(cur)) {
        counts[cur] = (counts[cur] || 0) + 1;
      }
    }

    let balanced = 0;
    for (const emp of roster) {
      const cur = nextAssignments[emp.id];
      if (!cur || !enabledShiftIds.has(cur)) {
        const minShift = enabled.reduce((best, s) =>
          (counts[s.id] || 0) < (counts[best.id] || 0) ? s : best
        );
        nextAssignments[emp.id] = minShift.id;
        counts[minShift.id] = (counts[minShift.id] || 0) + 1;
        balanced += 1;
      }
    }

    setStore((prev) => ({ ...prev, assignments: nextAssignments }));
    showToast(
      balanced > 0
        ? `Assigned ${balanced} employee(s) evenly across active shifts.`
        : 'All employees are already assigned to active shifts.'
    );
  };

  const coverage = useMemo(() => {
    const unassigned = [];
    const perShift = Object.fromEntries(store.shifts.map((s) => [s.id, []]));

    for (const emp of roster) {
      const assigned = store.assignments[emp.id];
      if (!assigned || !enabledShiftIds.has(assigned)) {
        unassigned.push(emp);
      } else {
        perShift[assigned].push(emp);
      }
    }

    return {
      unassigned,
      perShift,
      assignedCount: roster.length - unassigned.length,
    };
  }, [roster, store.assignments, store.shifts, enabledShiftIds]);

  const handleSaveRoster = () => {
    if (coverage.unassigned.length > 0) {
      showToast(
        `Assign all employees to an active shift first (${coverage.unassigned.length} pending).`
      );
      return;
    }

    try {
      localStorage.setItem(SHIFTS_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore
    }

    appendShiftLog(
      'SHF-ROSTER',
      `Saved Shift Roster (${store.effectiveFrom})`,
      `${roster.length} employees scheduled across ${enabledShiftIds.size} active shift(s)`,
      actor
    );
    showToast(`Saved shift roster for ${roster.length} employee(s).`);
  };

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.empCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [roster, search]);

  const handleExportCsv = () => {
    const shiftLookup = Object.fromEntries(store.shifts.map((s) => [s.id, s]));
    const headers = [
      'Code',
      'Employee',
      'Department',
      'Shift',
      'Timing',
      'Status',
    ];
    const lines = [
      headers.join(','),
      ...filteredRoster.map((emp) => {
        const sid = store.assignments[emp.id];
        const sh = sid && enabledShiftIds.has(sid) ? shiftLookup[sid] : null;
        return [
          emp.empCode,
          emp.name,
          emp.department,
          sh ? sh.label : 'UNASSIGNED',
          sh ? `${sh.startTime} - ${sh.endTime}` : '—',
          sh ? 'Scheduled' : 'Pending',
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-roster-${store.effectiveFrom || 'plan'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported shift roster CSV.');
  };

  const totalWeeklyHours = useMemo(() => {
    const shiftMap = Object.fromEntries(store.shifts.map((s) => [s.id, s]));
    return roster.reduce((sum, emp) => {
      const sid = store.assignments[emp.id];
      const sh = sid && enabledShiftIds.has(sid) ? shiftMap[sid] : null;
      if (!sh) return sum;
      return sum + computeShiftHours(sh.startTime, sh.endTime, sh.breakMins) * 6;
    }, 0);
  }, [roster, store.assignments, store.shifts, enabledShiftIds]);

  return (
    <section className="ims-shf-page" style={themeStyle}>
      <div className="ims-shf-header">
        <div>
          <h1 className="ims-shf-title">Shift Planning</h1>
          <p className="ims-shf-subtitle">
            Toggle Shift 1, Shift 2, or Shift 3, configure timings, and assign every employee to an active shift.
          </p>
        </div>

        <div className="ims-shf-actions">
          <div className="ims-shf-field" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <label htmlFor="ims-shf-date" style={{ margin: 0 }}>Effective</label>
            <input
              id="ims-shf-date"
              type="date"
              value={store.effectiveFrom}
              onChange={(e) =>
                setStore((prev) => ({ ...prev, effectiveFrom: e.target.value }))
              }
            />
          </div>

          <button
            type="button"
            onClick={handleAutoBalanceUnassigned}
            className="ims-shf-btn-secondary"
          >
            <Shuffle size={14} />
            <span>Auto-Assign Pending</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-shf-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={coverage.unassigned.length > 0}
            onClick={handleSaveRoster}
            className="ims-shf-btn-accent"
          >
            <Save size={14} />
            <span>Save Shift Plan</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-shf-toast">{toast}</div>}

      {coverage.unassigned.length > 0 && (
        <div className="ims-shf-alert">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>
              {coverage.unassigned.length} employee(s) are not assigned to an active shift yet:{' '}
              {coverage.unassigned.map((e) => e.name).join(', ')}.
            </span>
          </div>
          <button
            type="button"
            onClick={handleAutoBalanceUnassigned}
            className="ims-shf-btn-primary"
            style={{ height: 30, fontSize: 11.5 }}
          >
            Balance Now
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="ims-shf-stats">
        <div className="ims-shf-stat">
          <p className="ims-shf-stat-label">Active Shifts</p>
          <p className="ims-shf-stat-value">{enabledShiftIds.size} / 3</p>
          <p className="ims-shf-stat-meta">Shift 1, Shift 2, Shift 3</p>
        </div>
        <div className="ims-shf-stat">
          <p className="ims-shf-stat-label">Roster Coverage</p>
          <p className="ims-shf-stat-value">
            {coverage.assignedCount} / {roster.length}
          </p>
          <p className="ims-shf-stat-meta">
            {coverage.unassigned.length === 0
              ? '100% employees assigned'
              : `${coverage.unassigned.length} pending`}
          </p>
        </div>
        <div className="ims-shf-stat">
          <p className="ims-shf-stat-label">Est. Weekly Hours</p>
          <p className="ims-shf-stat-value">{totalWeeklyHours.toFixed(0)}h</p>
          <p className="ims-shf-stat-meta">6-day net shift hours</p>
        </div>
        <div className="ims-shf-stat">
          <p className="ims-shf-stat-label">Effective Date</p>
          <p className="ims-shf-stat-value ims-shf-mono">{store.effectiveFrom}</p>
          <p className="ims-shf-stat-meta">Roster cycle start</p>
        </div>
      </div>

      {/* Shift 1 / Shift 2 / Shift 3 Cards */}
      <div className="ims-shf-shifts-grid">
        {store.shifts.map((shift) => {
          const assignedEmp = coverage.perShift[shift.id] || [];
          const netHours = computeShiftHours(
            shift.startTime,
            shift.endTime,
            shift.breakMins
          );

          return (
            <div
              key={shift.id}
              className={`ims-shf-card ${shift.enabled ? '' : 'is-disabled'}`}
            >
              <div className="ims-shf-card-head">
                <h2 className="ims-shf-card-title">
                  <Clock size={15} />
                  <span>{shift.label}</span>
                </h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={shift.enabled}
                  onClick={() => handleToggleShift(shift.id)}
                  className={`ims-shf-switch ${shift.enabled ? 'is-on' : ''}`}
                />
              </div>

              <div className="ims-shf-card-body">
                <div className="ims-shf-time-grid">
                  <div className="ims-shf-field">
                    <label>Start Time</label>
                    <input
                      type="time"
                      disabled={!shift.enabled}
                      value={shift.startTime}
                      onChange={(e) =>
                        handleShiftField(shift.id, 'startTime', e.target.value)
                      }
                    />
                  </div>

                  <div className="ims-shf-field">
                    <label>End Time</label>
                    <input
                      type="time"
                      disabled={!shift.enabled}
                      value={shift.endTime}
                      onChange={(e) =>
                        handleShiftField(shift.id, 'endTime', e.target.value)
                      }
                    />
                  </div>

                  <div className="ims-shf-field">
                    <label>Break (mins)</label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      disabled={!shift.enabled}
                      value={shift.breakMins}
                      onChange={(e) =>
                        handleShiftField(shift.id, 'breakMins', Number(e.target.value) || 0)
                      }
                    />
                  </div>

                  <div className="ims-shf-field">
                    <label>Grace (mins)</label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      disabled={!shift.enabled}
                      value={shift.graceMins}
                      onChange={(e) =>
                        handleShiftField(shift.id, 'graceMins', Number(e.target.value) || 0)
                      }
                    />
                  </div>
                </div>

                <div className="ims-shf-meta-bar">
                  <span>
                    Net: <strong>{netHours}h</strong>
                  </span>
                  <span>
                    Assigned: <strong>{assignedEmp.length}</strong> staff
                  </span>
                </div>

                <div className="ims-shf-chip-list">
                  {assignedEmp.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      {shift.enabled ? 'No employees assigned yet' : 'Shift OFF'}
                    </span>
                  ) : (
                    assignedEmp.map((emp) => (
                      <span key={emp.id} className="ims-shf-emp-chip">
                        {emp.name}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Employee-to-Shift Assignment Matrix */}
      <div className="ims-shf-card">
        <div className="ims-shf-toolbar">
          <h2 className="ims-shf-card-title">
            <Users size={15} />
            <span>Employee Shift Assignments ({filteredRoster.length})</span>
          </h2>

          <div className="ims-shf-search-wrap">
            <Search size={14} className="ims-shf-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee or dept..."
              className="ims-shf-search"
            />
          </div>
        </div>

        <div className="ims-shf-table-wrap">
          <table className="ims-shf-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Employee</th>
                <th>Department</th>
                <th>Assign Shift *</th>
                <th>Timing</th>
                <th>Coverage</th>
              </tr>
            </thead>
            <tbody>
              {filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    No employees match the search filter.
                  </td>
                </tr>
              ) : (
                filteredRoster.map((emp) => {
                  const assignedId = store.assignments[emp.id] || '';
                  const isValid = Boolean(assignedId && enabledShiftIds.has(assignedId));
                  const activeShift = isValid
                    ? store.shifts.find((s) => s.id === assignedId)
                    : null;

                  return (
                    <tr key={emp.id}>
                      <td className="ims-shf-mono">{emp.empCode}</td>
                      <td>
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="text-[11px] text-slate-500">{emp.role}</div>
                      </td>
                      <td className="text-slate-700">{emp.department}</td>
                      <td>
                        <select
                          value={isValid ? assignedId : ''}
                          onChange={(e) => handleAssignEmployee(emp.id, e.target.value)}
                          className="ims-shf-select"
                          aria-label={`Shift for ${emp.name}`}
                        >
                          <option value="">Select active shift...</option>
                          {store.shifts.map((sh) => (
                            <option key={sh.id} value={sh.id} disabled={!sh.enabled}>
                              {sh.label} ({sh.startTime}–{sh.endTime})
                              {!sh.enabled ? ' [OFF]' : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="ims-shf-mono text-slate-600">
                        {activeShift
                          ? `${activeShift.startTime} – ${activeShift.endTime}`
                          : '—'}
                      </td>
                      <td>
                        <span
                          className={`ims-shf-badge ${isValid ? 'is-ok' : 'is-warn'}`}
                        >
                          {isValid ? activeShift.label : 'Unassigned'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}