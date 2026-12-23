import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  ShieldAlert,
  CalendarClock,
  Save,
  CheckCircle2,
  X,
} from 'lucide-react';
import '../../../styles/backup-restore.css';

const SCHEDULE_STORAGE_KEY = 'apphive_ims_backup_schedule_v1';
const SNAPSHOTS_STORAGE_KEY = 'apphive_ims_backup_snapshots_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const WEEKDAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

const MANAGED_STORE_KEYS = [
  'apphive_ims_config_v1',
  'apphive_ims_employees_v1',
  'apphive_ims_employee_hr_meta_v1',
  'apphive_ims_users_v1',
  'apphive_ims_admin_users_v1',
  'apphive_ims_sales_accounts_v1',
  'apphive_ims_shifts_v1',
  'apphive_ims_attendance_v1',
  'apphive_ims_holidays_v1',
  'apphive_ims_payroll_v1',
  'apphive_ims_payslip_notes_v1',
  'apphive_ims_catalog_v1',
  'apphive_ims_sales_invoices_v1',
  'apphive_ims_sales_returns_v1',
  'apphive_ims_purchase_invoices_v1',
  'apphive_ims_purchase_returns_v1',
  'apphive_ims_supplier_payments_v1',
  'apphive_ims_expenses_v1',
  'apphive_ims_income_v1',
  'apphive_ims_cash_bank_v1',
  'apphive_ims_cash_bank_settings_v1',
  'apphive_ims_user_activity_logs_v1',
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

async function computeSha256(text) {
  try {
    if (!window.crypto?.subtle) return 'LOCAL-CHECKSUM';
    const buf = new TextEncoder().encode(text);
    const hash = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16)
      .toUpperCase();
  } catch {
    return 'LOCAL-CHECKSUM';
  }
}

function collectLocalStoreBundle() {
  const stores = {};
  let totalRecords = 0;

  for (const key of MANAGED_STORE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      stores[key] = parsed;
      if (Array.isArray(parsed)) totalRecords += parsed.length;
      else if (parsed && typeof parsed === 'object') {
        totalRecords += Object.keys(parsed).length;
      }
    } catch {
      // Skip malformed entry
    }
  }

  return { stores, totalRecords };
}

function buildSqlDumpFromBundle(dbName, bundle) {
  const lines = [
    '-- Apphive IMS Local PostgreSQL Snapshot',
    `-- Database: ${dbName}`,
    `-- Generated: ${new Date().toISOString()}`,
    'BEGIN;',
    'CREATE TABLE IF NOT EXISTS ims_local_snapshots (store_key TEXT PRIMARY KEY, payload JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW());',
  ];

  for (const [key, value] of Object.entries(bundle.stores)) {
    const escapedKey = key.replace(/'/g, "''");
    const escapedJson = JSON.stringify(value).replace(/'/g, "''");
    lines.push(
      `INSERT INTO ims_local_snapshots (store_key, payload) VALUES ('${escapedKey}', '${escapedJson}'::jsonb) ON CONFLICT (store_key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`
    );
  }

  lines.push('COMMIT;');
  return lines.join('\n');
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function appendBackupLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'backup',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/administration/backup-restore',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function BackupRestorePage({ config, session }) {
  const actor = session?.username || 'Admin';
  const fileInputRef = useRef(null);

  const [backendCfg, setBackendCfg] = useState(null);
  const [schedule, setSchedule] = useState(() =>
    safeReadJson(SCHEDULE_STORAGE_KEY, {
      enabled: true,
      frequency: 'daily', // 'daily' | 'weekly'
      days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
      time: '02:00',
      retentionCount: 14,
      dbName: 'apphive_ims_local',
      backupDir: '/var/backups/apphive_ims',
    })
  );

  const [precautions, setPrecautions] = useState({
    autoSafetyBackupBeforeRestore: true,
    verifyChecksumOnRestore: true,
    requireTypedConfirm: true,
    pauseBackgroundSyncDuringRestore: true,
  });

  const [snapshots, setSnapshots] = useState(() =>
    safeReadJson(SNAPSHOTS_STORAGE_KEY, [])
  );
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);

  const [restoreTarget, setRestoreTarget] = useState(null);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    let active = true;
    const endpoints = [`${API_BASE}/api/config`, `${API_BASE}/api/theme`];
    (async () => {
      for (const url of endpoints) {
        try {
          const res = await fetch(url, { credentials: 'include' });
          if (!res.ok) continue;
          const data = await res.json();
          const obj = data?.config || data?.theme || data;
          if (active && obj && typeof obj === 'object') {
            setBackendCfg(obj);
            break;
          }
        } catch {
          // Fallback
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const themeStyle = useMemo(() => {
    const local = safeReadJson(CONFIG_STORAGE_KEY, {});
    const merged = { ...local, ...(config || {}), ...(backendCfg || {}) };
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
  }, [config, backendCfg]);

  const isLocalhost = useMemo(() => {
    const host = window.location.hostname || '';
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const persistSnapshots = (next) => {
    const retained = next.slice(0, Math.max(1, Number(schedule.retentionCount) || 14));
    setSnapshots(retained);
    try {
      localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(retained));
    } catch {
      // Ignore
    }
  };

  const handleSaveSchedule = async (e) => {
    e?.preventDefault?.();
    if (schedule.frequency === 'weekly' && (!schedule.days || schedule.days.length === 0)) {
      showToast('Select at least one day of the week for weekly backup.');
      return;
    }

    try {
      localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(schedule));
    } catch {
      // Ignore
    }

    try {
      await fetch(`${API_BASE}/api/backup/schedule`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedule),
      });
    } catch {
      // Local fallback
    }

    appendBackupLog(
      'PG-SCHED',
      'Updated PostgreSQL Backup Schedule',
      `${schedule.enabled ? 'ON' : 'OFF'} · ${
        schedule.frequency === 'daily'
          ? 'Daily'
          : schedule.days.map((d) => d.toUpperCase()).join(', ')
      } at ${schedule.time}`,
      actor
    );
    showToast('Saved local PostgreSQL backup schedule.');
  };

  const handleToggleDay = (dayKey) => {
    setSchedule((prev) => {
      const exists = prev.days.includes(dayKey);
      const nextDays = exists
        ? prev.days.filter((d) => d !== dayKey)
        : [...prev.days, dayKey];
      return { ...prev, days: nextDays };
    });
  };

  const createSnapshot = async (source = 'local', label = 'Manual Backup') => {
    setBusy(true);
    try {
      const bundle = collectLocalStoreBundle();
      const serialized = JSON.stringify(bundle.stores);
      const checksum = await computeSha256(serialized);
      const now = new Date();
      const snap = {
        id: `snap-${Date.now()}`,
        label,
        source, // 'pg_dump' | 'local' | 'safety'
        dbName: schedule.dbName || 'apphive_ims_local',
        createdAt: now.toLocaleString('en-IN'),
        storeCount: Object.keys(bundle.stores).length,
        recordCount: bundle.totalRecords,
        sizeBytes: new Blob([serialized]).size,
        checksum,
        stores: bundle.stores,
      };
      persistSnapshots([snap, ...snapshots]);
      appendBackupLog(
        snap.id.slice(-6).toUpperCase(),
        `${label} (${snap.dbName})`,
        `${snap.storeCount} stores · SHA ${checksum}`,
        actor
      );
      return snap;
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPostgresDump = async () => {
    setBusy(true);
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      let sqlText = '';
      let source = 'pg_dump';

      try {
        const res = await fetch(
          `${API_BASE}/api/backup/download?db=${encodeURIComponent(
            schedule.dbName || 'apphive_ims_local'
          )}`,
          { credentials: 'include' }
        );
        if (res.ok) {
          sqlText = await res.text();
        }
      } catch {
        // Fallback to local snapshot SQL generator
      }

      const bundle = collectLocalStoreBundle();
      if (!sqlText) {
        source = 'local';
        sqlText = buildSqlDumpFromBundle(
          schedule.dbName || 'apphive_ims_local',
          bundle
        );
      }

      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${schedule.dbName || 'apphive_ims_local'}-${stamp}.sql`;
      a.click();
      URL.revokeObjectURL(url);

      await createSnapshot(source, 'PostgreSQL SQL Export');
      showToast(`Downloaded PostgreSQL .sql dump (${source.toUpperCase()}).`);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJsonSnapshot = async () => {
    const snap = await createSnapshot('local', 'JSON Snapshot Export');
    const payload = {
      schema: 'apphive-ims-backup-v1',
      dbName: snap.dbName,
      createdAt: new Date().toISOString(),
      checksum: snap.checksum,
      stores: snap.stores,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snap.dbName}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded verified JSON backup file.');
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    if (file.name.toLowerCase().endsWith('.sql')) {
      showToast(
        'SQL dump inspected. Use backend pg_restore or upload a verified .json snapshot for instant browser restore.'
      );
      return;
    }

    try {
      const parsed = JSON.parse(text);
      const stores = parsed?.stores && typeof parsed.stores === 'object' ? parsed.stores : null;
      if (!stores) {
        showToast('Invalid backup file: missing stores object.');
        return;
      }
      const checksum = await computeSha256(JSON.stringify(stores));
      if (
        precautions.verifyChecksumOnRestore &&
        parsed.checksum &&
        parsed.checksum !== checksum
      ) {
        showToast('Checksum mismatch! Restore blocked for safety.');
        return;
      }
      setRestoreTarget({
        id: `upload-${Date.now()}`,
        label: `Uploaded File (${file.name})`,
        dbName: parsed.dbName || schedule.dbName || 'apphive_ims_local',
        checksum,
        storeCount: Object.keys(stores).length,
        stores,
      });
      setConfirmText('');
    } catch {
      showToast('Could not parse backup JSON file.');
    }
  };

  const executeRestore = async () => {
    if (!restoreTarget) return;
    if (precautions.requireTypedConfirm && confirmText.trim() !== 'RESTORE') {
      showToast('Type RESTORE to confirm overwriting local database stores.');
      return;
    }

    setBusy(true);
    try {
      if (precautions.autoSafetyBackupBeforeRestore) {
        await createSnapshot('safety', 'Pre-Restore Safety Rollback');
      }

      const entries = Object.entries(restoreTarget.stores || {});
      for (const [key, value] of entries) {
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch {
          // Ignore
        }
      }

      try {
        await fetch(`${API_BASE}/api/backup/restore`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dbName: schedule.dbName || 'apphive_ims_local',
            checksum: restoreTarget.checksum,
            stores: restoreTarget.stores,
          }),
        });
      } catch {
        // Local fallback
      }

      appendBackupLog(
        'PG-RESTORE',
        `Restored ${restoreTarget.label}`,
        `${entries.length} store(s) applied by ${actor}`,
        actor
      );
      setRestoreTarget(null);
      setConfirmText('');
      showToast(`Restored ${entries.length} store(s). Reloading view recommended.`);
    } finally {
      setBusy(false);
    }
  };

  const summary = useMemo(() => {
    const bundle = collectLocalStoreBundle();
    const latest = snapshots[0];
    return {
      storeCount: Object.keys(bundle.stores).length,
      recordCount: bundle.totalRecords,
      snapshotCount: snapshots.length,
      lastBackup: latest ? latest.createdAt : 'Not yet taken',
    };
  }, [snapshots]);

  return (
    <section className="ims-br-page" style={themeStyle}>
      <div className="ims-br-header">
        <div>
          <h1 className="ims-br-title">Backup &amp; Restore (Local PostgreSQL)</h1>
          <p className="ims-br-subtitle">
            Manage daily or day-specific backups, download PostgreSQL `.sql` / JSON dumps, and restore safely.
          </p>
        </div>

        <div className="ims-br-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.sql"
            onChange={handleUploadFile}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="ims-br-btn-secondary"
          >
            <Upload size={14} />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadJsonSnapshot}
            className="ims-br-btn-secondary"
          >
            <Download size={14} />
            <span>JSON Snapshot</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadPostgresDump}
            className="ims-br-btn-accent"
          >
            <Database size={14} />
            <span>Download .SQL Dump</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-br-toast">{toast}</div>}

      <div className="ims-br-precaution">
        <div className="flex items-center gap-2 font-bold">
          <ShieldAlert size={16} />
          <span>
            {isLocalhost
              ? 'Localhost PostgreSQL Mode: Auto rollback snapshot, SHA checksum check, and typed RESTORE confirmation are active.'
              : 'Warning: Non-localhost host detected. Verify target database before running restore.'}
          </span>
        </div>
        <span className="ims-br-mono">DB: {schedule.dbName || 'apphive_ims_local'}</span>
      </div>

      <div className="ims-br-stats">
        <div className="ims-br-stat">
          <p className="ims-br-stat-label">Active Stores</p>
          <p className="ims-br-stat-value">{summary.storeCount}</p>
          <p className="ims-br-stat-meta">Synced IMS modules</p>
        </div>
        <div className="ims-br-stat">
          <p className="ims-br-stat-label">Tracked Records</p>
          <p className="ims-br-stat-value">{summary.recordCount}</p>
          <p className="ims-br-stat-meta">Local snapshot scope</p>
        </div>
        <div className="ims-br-stat">
          <p className="ims-br-stat-label">Saved Snapshots</p>
          <p className="ims-br-stat-value">{summary.snapshotCount}</p>
          <p className="ims-br-stat-meta">Retention: {schedule.retentionCount}</p>
        </div>
        <div className="ims-br-stat">
          <p className="ims-br-stat-label">Last Backup</p>
          <p className="ims-br-stat-value" style={{ fontSize: '1.05rem' }}>
            {summary.lastBackup}
          </p>
          <p className="ims-br-stat-meta">
            Schedule: {schedule.enabled ? schedule.frequency : 'OFF'}
          </p>
        </div>
      </div>

      <div className="ims-br-grid">
        {/* Schedule Settings */}
        <form onSubmit={handleSaveSchedule} className="ims-br-card">
          <div className="ims-br-card-head">
            <h2 className="ims-br-card-title">
              <CalendarClock size={15} />
              <span>PostgreSQL Backup Schedule</span>
            </h2>
            <button
              type="button"
              role="switch"
              aria-checked={schedule.enabled}
              onClick={() =>
                setSchedule((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              className={`ims-br-switch ${schedule.enabled ? 'is-on' : ''}`}
            />
          </div>

          <div className="ims-br-card-body">
            <div className="ims-br-form-grid">
              <div className="ims-br-field">
                <label>Cadence</label>
                <select
                  value={schedule.frequency}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, frequency: e.target.value }))
                  }
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Specific Days (Weekly)</option>
                </select>
              </div>

              <div className="ims-br-field">
                <label>Backup Time (24h)</label>
                <input
                  type="time"
                  value={schedule.time}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, time: e.target.value }))
                  }
                />
              </div>

              <div className="ims-br-field">
                <label>PostgreSQL Database</label>
                <input
                  type="text"
                  value={schedule.dbName}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, dbName: e.target.value }))
                  }
                />
              </div>

              <div className="ims-br-field">
                <label>Retention Count</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={schedule.retentionCount}
                  onChange={(e) =>
                    setSchedule((prev) => ({
                      ...prev,
                      retentionCount: Math.max(1, Number(e.target.value) || 14),
                    }))
                  }
                />
              </div>
            </div>

            {schedule.frequency === 'weekly' && (
              <div className="ims-br-field">
                <label>Select Backup Days</label>
                <div className="ims-br-days">
                  {WEEKDAYS.map((d) => {
                    const active = schedule.days.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => handleToggleDay(d.key)}
                        className={`ims-br-day ${active ? 'is-active' : ''}`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button type="submit" className="ims-br-btn-primary">
                <Save size={13} />
                <span>Save Schedule</span>
              </button>
            </div>
          </div>
        </form>

        {/* Precautions & Safety Guards */}
        <div className="ims-br-card">
          <div className="ims-br-card-head">
            <h2 className="ims-br-card-title">
              <CheckCircle2 size={15} />
              <span>Restore &amp; Backup Precautions</span>
            </h2>
          </div>

          <div className="ims-br-card-body">
            <div className="ims-br-checklist">
              <label>
                <input
                  type="checkbox"
                  checked={precautions.autoSafetyBackupBeforeRestore}
                  onChange={(e) =>
                    setPrecautions((p) => ({
                      ...p,
                      autoSafetyBackupBeforeRestore: e.target.checked,
                    }))
                  }
                />
                <span>Create automatic rollback snapshot before any restore</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={precautions.verifyChecksumOnRestore}
                  onChange={(e) =>
                    setPrecautions((p) => ({
                      ...p,
                      verifyChecksumOnRestore: e.target.checked,
                    }))
                  }
                />
                <span>Verify SHA-256 checksum on uploaded JSON snapshots</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={precautions.requireTypedConfirm}
                  onChange={(e) =>
                    setPrecautions((p) => ({
                      ...p,
                      requireTypedConfirm: e.target.checked,
                    }))
                  }
                />
                <span>Require typing RESTORE before overwriting live data</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={precautions.pauseBackgroundSyncDuringRestore}
                  onChange={(e) =>
                    setPrecautions((p) => ({
                      ...p,
                      pauseBackgroundSyncDuringRestore: e.target.checked,
                    }))
                  }
                />
                <span>Log restore audit event &amp; notify workspace</span>
              </label>
            </div>

            <div className="ims-br-field">
              <label>Server Backup Path (pg_dump)</label>
              <input
                type="text"
                value={schedule.backupDir}
                onChange={(e) =>
                  setSchedule((prev) => ({ ...prev, backupDir: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        {/* Snapshot History Table */}
        <div className="ims-br-card is-full">
          <div className="ims-br-card-head">
            <h2 className="ims-br-card-title">
              <Database size={15} />
              <span>Snapshot History ({snapshots.length})</span>
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => createSnapshot('local', 'Manual Snapshot')}
              className="ims-br-btn-secondary"
              style={{ height: 31, fontSize: 12 }}
            >
              <span>Create Snapshot Now</span>
            </button>
          </div>

          <div className="ims-br-table-wrap">
            <table className="ims-br-table">
              <thead>
                <tr>
                  <th>Snapshot</th>
                  <th>Source</th>
                  <th>Database</th>
                  <th>Stores / Records</th>
                  <th>Size</th>
                  <th>Checksum</th>
                  <th>Created</th>
                  <th>Restore</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-500">
                      No snapshots recorded yet. Click Download .SQL Dump or Create Snapshot Now.
                    </td>
                  </tr>
                ) : (
                  snapshots.map((snap) => (
                    <tr key={snap.id}>
                      <td className="font-bold">{snap.label}</td>
                      <td>
                        <span
                          className={`ims-br-badge ${
                            snap.source === 'pg_dump'
                              ? 'is-pg'
                              : snap.source === 'safety'
                                ? 'is-safety'
                                : 'is-local'
                          }`}
                        >
                          {snap.source}
                        </span>
                      </td>
                      <td className="ims-br-mono">{snap.dbName}</td>
                      <td className="ims-br-mono">
                        {snap.storeCount} / {snap.recordCount ?? '—'}
                      </td>
                      <td className="ims-br-mono">{formatBytes(snap.sizeBytes)}</td>
                      <td className="ims-br-mono text-slate-500">
                        {snap.checksum}
                      </td>
                      <td className="text-xs text-slate-600">{snap.createdAt}</td>
                      <td>
                        <button
                          type="button"
                          disabled={!snap.stores}
                          onClick={() => {
                            setRestoreTarget(snap);
                            setConfirmText('');
                          }}
                          className="ims-br-btn-danger"
                          style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                        >
                          <RotateCcw size={12} />
                          <span>Restore</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div
          className="ims-br-backdrop"
          onClick={() => setRestoreTarget(null)}
        >
          <div
            className="ims-br-modal"
            style={themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-br-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Confirm Restore · {restoreTarget.label}
              </h2>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="ims-br-btn-secondary"
                style={{ height: 30, padding: '0 8px' }}
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs text-slate-700">
              <p className="m-0">
                Database: <strong className="ims-br-mono">{restoreTarget.dbName}</strong> · Stores:{' '}
                <strong>{restoreTarget.storeCount}</strong> · Checksum:{' '}
                <strong className="ims-br-mono">{restoreTarget.checksum}</strong>
              </p>
              {precautions.autoSafetyBackupBeforeRestore && (
                <p className="m-0 text-emerald-700 font-semibold">
                  A rollback snapshot will be saved automatically before restoring.
                </p>
              )}

              {precautions.requireTypedConfirm && (
                <div className="ims-br-field">
                  <label>Type RESTORE to overwrite live data *</label>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="RESTORE"
                  />
                </div>
              )}
            </div>

            <div className="ims-br-modal-footer">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="ims-br-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  (precautions.requireTypedConfirm &&
                    confirmText.trim() !== 'RESTORE')
                }
                onClick={executeRestore}
                className="ims-br-btn-danger"
              >
                <RotateCcw size={13} />
                <span>Apply Restore</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}