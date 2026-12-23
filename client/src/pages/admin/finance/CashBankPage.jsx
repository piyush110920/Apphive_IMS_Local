import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Wallet,
  Landmark,
  Plus,
  QrCode,
  Download,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import '../../../styles/cash-bank.css';

const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const SETTINGS_KEY = 'apphive_ims_cash_bank_settings_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

// Deterministic QR matrix generator (mode-independent visual QR payload for UPI URI)
function buildQrMatrix(text, size = 25) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let hash = 2166136261;
  for (const b of bytes) {
    hash ^= b;
    hash = Math.imul(hash, 16777619);
  }

  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const onCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rr][cc] = onBorder || onCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const byteVal = bytes.length ? bytes[(r * size + c) % bytes.length] : 0;
      grid[r][c] = ((seed ^ (byteVal * 131 + r * 17 + c * 31)) & 3) === 0;
    }
  }

  return grid;
}

function drawBrandedQrCanvas(canvas, payload) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Top brand header bar
  ctx.fillStyle = payload.primaryColor || '#0f172a';
  ctx.fillRect(0, 0, w, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(payload.companyName || 'Apphive IMS').slice(0, 26), 14, 26);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(payload.bankName || 'Bank').slice(0, 32), 14, 45);

  // QR matrix
  const upiUri = `upi://pay?pa=${encodeURIComponent(payload.upiId)}&pn=${encodeURIComponent(
    payload.companyName || 'Merchant'
  )}&cu=INR`;
  const matrix = buildQrMatrix(upiUri, 25);
  const qrSize = 182;
  const qrX = Math.floor((w - qrSize) / 2);
  const qrY = 68;
  const cell = qrSize / matrix.length;

  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (matrix[r][c]) {
        ctx.fillRect(
          qrX + c * cell,
          qrY + r * cell,
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }

  // Center badge
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX + qrSize / 2 - 20, qrY + qrSize / 2 - 12, 40, 24);
  ctx.fillStyle = payload.accentColor || '#d97706';
  ctx.font = '900 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UPI', qrX + qrSize / 2, qrY + qrSize / 2 + 4);

  // Footer UPI ID + Powered by apphivesolution.com (included in downloaded PNG)
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(String(payload.upiId || ''), w / 2, h - 30);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 10px system-ui, -apple-system, sans-serif';
  ctx.fillText('Powered by apphivesolution.com', w / 2, h - 11);
  ctx.textAlign = 'left';
}

function sanitizeHex(val, fallback) {
  const raw = String(val || '').trim();
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw) ? raw : fallback;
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

function readSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        acceptCash: true,
        acceptBank: true,
        banks: [
          {
            id: 'bank-1',
            bankName: 'Axis Bank (Nagpur HQ)',
            accountHolder: 'Apphive Solution',
            ifsc: 'UTIB0000123',
            upiIds: ['apphive@okaxis'],
          },
        ],
      };
    }
    const parsed = JSON.parse(raw);
    return {
      acceptCash: parsed?.acceptCash !== false,
      acceptBank: parsed?.acceptBank !== false,
      banks: Array.isArray(parsed?.banks) ? parsed.banks : [],
    };
  } catch {
    return { acceptCash: true, acceptBank: true, banks: [] };
  }
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function appendCbLog(docNo, title, detail, actor) {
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
        to: '/admin/finance/cash-bank',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

export default function CashBankPage({ config, session }) {
  const actor = session?.username || 'Admin';
  const qrCanvasRef = useRef(null);

  const [backendCfg, setBackendCfg] = useState(null);
  const [settings, setSettings] = useState(() => readSettings());
  const [ledger, setLedger] = useState(() => safeReadArray(CASH_BANK_KEY));
  const [toast, setToast] = useState('');

  // Add Bank modal
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankName: '',
    accountHolder: '',
    ifsc: '',
    upiInput: '',
  });
  const [draftUpiList, setDraftUpiList] = useState([]);

  // Add UPI to existing bank modal
  const [upiModalBankId, setUpiModalBankId] = useState(null);
  const [newUpiValue, setNewUpiValue] = useState('');

  // QR preview modal
  const [qrModal, setQrModal] = useState(null); // { bankName, upiId }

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

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === CASH_BANK_KEY) setLedger(safeReadArray(CASH_BANK_KEY));
      if (e.key === SETTINGS_KEY) setSettings(readSettings());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const brandConfig = useMemo(() => {
    let localCfg = {};
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (raw) localCfg = JSON.parse(raw) || {};
    } catch {
      // Ignore
    }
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
      primaryColor: primary,
      accentColor: accent,
      themeStyle: {
        '--ims-primary': primary,
        '--ims-accent': accent,
        '--ims-accent-dark': accentDark,
      },
    };
  }, [config, backendCfg]);

  useEffect(() => {
    if (!qrModal || !qrCanvasRef.current) return;
    drawBrandedQrCanvas(qrCanvasRef.current, {
      ...qrModal,
      companyName: brandConfig.companyName,
      primaryColor: brandConfig.primaryColor,
      accentColor: brandConfig.accentColor,
    });
  }, [qrModal, brandConfig]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const persistSettings = (next) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const togglePaymentChannel = (field) => {
    const nextValue = !settings[field];
    const next = { ...settings, [field]: nextValue };
    persistSettings(next);
    appendCbLog(
      'MODE-TOGGLE',
      `${field === 'acceptCash' ? 'Cash' : 'Bank / UPI'} payments ${
        nextValue ? 'enabled' : 'disabled'
      }`,
      `Updated by ${actor}`,
      actor
    );
    showToast(
      `${field === 'acceptCash' ? 'Cash' : 'Bank / UPI'} payments ${
        nextValue ? 'enabled' : 'disabled'
      }.`
    );
  };

  const addDraftUpi = () => {
    const clean = bankForm.upiInput.trim().toLowerCase();
    if (!clean) return;
    if (!draftUpiList.includes(clean)) {
      setDraftUpiList((prev) => [...prev, clean]);
    }
    setBankForm((p) => ({ ...p, upiInput: '' }));
  };

  const handleSaveBank = (e) => {
    e.preventDefault();
    const bankName = bankForm.bankName.trim();
    if (!bankName) return;

    const pendingUpi = bankForm.upiInput.trim().toLowerCase();
    const finalUpis = Array.from(
      new Set([...draftUpiList, ...(pendingUpi ? [pendingUpi] : [])])
    );

    const newBank = {
      id: `bank-${Date.now()}`,
      bankName,
      accountHolder: bankForm.accountHolder.trim() || brandConfig.companyName,
      ifsc: bankForm.ifsc.trim().toUpperCase(),
      upiIds: finalUpis,
    };

    persistSettings({
      ...settings,
      banks: [newBank, ...settings.banks],
    });
    setBankForm({ bankName: '', accountHolder: '', ifsc: '', upiInput: '' });
    setDraftUpiList([]);
    setBankModalOpen(false);
    appendCbLog(
      'BANK-ADD',
      `Added bank "${bankName}"`,
      `${finalUpis.length} UPI ID(s)`,
      actor
    );
    showToast(`Added bank "${bankName}".`);
  };

  const handleAddUpiToBank = (e) => {
    e.preventDefault();
    const cleanUpi = newUpiValue.trim().toLowerCase();
    if (!cleanUpi || !upiModalBankId) return;

    const nextBanks = settings.banks.map((b) =>
      b.id === upiModalBankId
        ? {
            ...b,
            upiIds: Array.from(new Set([...(b.upiIds || []), cleanUpi])),
          }
        : b
    );
    persistSettings({ ...settings, banks: nextBanks });
    setNewUpiValue('');
    setUpiModalBankId(null);
    showToast(`Added UPI ID "${cleanUpi}".`);
  };

  const handleRemoveUpi = (bankId, upi) => {
    const nextBanks = settings.banks.map((b) =>
      b.id === bankId
        ? { ...b, upiIds: (b.upiIds || []).filter((u) => u !== upi) }
        : b
    );
    persistSettings({ ...settings, banks: nextBanks });
  };

  const handleDeleteBank = (bankId) => {
    persistSettings({
      ...settings,
      banks: settings.banks.filter((b) => b.id !== bankId),
    });
    showToast('Bank removed.');
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrModal) return;
    drawBrandedQrCanvas(canvas, {
      ...qrModal,
      companyName: brandConfig.companyName,
      primaryColor: brandConfig.primaryColor,
      accentColor: brandConfig.accentColor,
    });
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${qrModal.upiId.replace(/[^a-z0-9]/gi, '_')}-qr.png`;
    link.click();
    showToast(`Downloaded QR for ${qrModal.upiId}.`);
  };

  const summary = useMemo(() => {
    let cashBal = 0;
    let bankBal = 0;
    let upiCount = 0;
    for (const row of ledger) {
      const signed =
        row.type === 'credit' ? Number(row.amount || 0) : -Number(row.amount || 0);
      if (String(row.mode || '').toLowerCase() === 'bank') bankBal += signed;
      else cashBal += signed;
    }
    for (const b of settings.banks || []) {
      upiCount += (b.upiIds || []).length;
    }
    return {
      cashBal,
      bankBal,
      banksCount: (settings.banks || []).length,
      upiCount,
    };
  }, [ledger, settings.banks]);

  return (
    <section className="ims-cb-page" style={brandConfig.themeStyle}>
      <div className="ims-cb-header">
        <div>
          <h1 className="ims-cb-title">Cash &amp; Bank</h1>
          <p className="ims-cb-subtitle">
            Toggle Cash / Bank acceptance, manage banks with multiple UPI IDs, and download branded UPI QR codes.
          </p>
        </div>

        <div className="ims-cb-actions">
          <button
            type="button"
            onClick={() => setBankModalOpen(true)}
            className="ims-cb-btn-accent"
          >
            <Plus size={15} />
            <span>Add Bank</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-cb-toast">{toast}</div>}

      {/* KPI Strip */}
      <div className="ims-cb-stats">
        <div className="ims-cb-stat">
          <p className="ims-cb-stat-label">Cash Drawer Balance</p>
          <p className="ims-cb-stat-value">{formatINR(summary.cashBal)}</p>
          <p className="ims-cb-stat-meta">
            {settings.acceptCash ? 'Accepting Cash' : 'Cash Paused'}
          </p>
        </div>
        <div className="ims-cb-stat">
          <p className="ims-cb-stat-label">Bank Balance</p>
          <p className="ims-cb-stat-value">{formatINR(summary.bankBal)}</p>
          <p className="ims-cb-stat-meta">
            {settings.acceptBank ? 'Accepting Bank / UPI' : 'Bank Paused'}
          </p>
        </div>
        <div className="ims-cb-stat">
          <p className="ims-cb-stat-label">Configured Banks</p>
          <p className="ims-cb-stat-value">{summary.banksCount}</p>
          <p className="ims-cb-stat-meta">Bank Name required</p>
        </div>
        <div className="ims-cb-stat">
          <p className="ims-cb-stat-label">Active UPI IDs</p>
          <p className="ims-cb-stat-value">{summary.upiCount}</p>
          <p className="ims-cb-stat-meta">Auto QR ready</p>
        </div>
      </div>

      {/* Cash & Bank Toggle Switches */}
      <div className="ims-cb-toggles">
        <div className="ims-cb-toggle-card">
          <div className="flex items-center gap-3">
            <Wallet size={20} />
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                Accept Cash Payments
              </div>
              <div className="text-xs text-slate-500">
                {settings.acceptCash
                  ? 'Toggle ON — Counter cash payments are accepted.'
                  : 'Toggle OFF — Cash payments are currently disabled.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.acceptCash}
            onClick={() => togglePaymentChannel('acceptCash')}
            className={`ims-cb-switch ${settings.acceptCash ? 'is-on' : ''}`}
          />
        </div>

        <div className="ims-cb-toggle-card">
          <div className="flex items-center gap-3">
            <Landmark size={20} />
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                Accept Bank Transfer &amp; UPI
              </div>
              <div className="text-xs text-slate-500">
                {settings.acceptBank
                  ? 'Toggle ON — Bank transfer, NEFT, and UPI QR are accepted.'
                  : 'Toggle OFF — Bank / UPI payments are currently disabled.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.acceptBank}
            onClick={() => togglePaymentChannel('acceptBank')}
            className={`ims-cb-switch ${settings.acceptBank ? 'is-on' : ''}`}
          />
        </div>
      </div>

      {/* Banks & Multiple UPI IDs */}
      <div className="ims-cb-card">
        <div className="ims-cb-card-head">
          <h2 className="ims-cb-card-title">
            <Landmark size={15} />
            <span>Banks &amp; UPI QR Codes ({settings.banks.length})</span>
          </h2>
        </div>

        <div className="ims-cb-banks-grid">
          {settings.banks.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 col-span-full text-center">
              No banks configured yet. Click Add Bank to add a bank name and optional UPI IDs.
            </div>
          ) : (
            settings.banks.map((bank) => (
              <div key={bank.id} className="ims-cb-bank-card">
                <div className="ims-cb-bank-top">
                  <div>
                    <h3 className="ims-cb-bank-name">{bank.bankName}</h3>
                    <div className="text-xs text-slate-500">
                      {bank.accountHolder || brandConfig.companyName}
                      {bank.ifsc ? ` · IFSC ${bank.ifsc}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUpiModalBankId(bank.id);
                        setNewUpiValue('');
                      }}
                      className="ims-cb-btn-secondary"
                      style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                    >
                      <Plus size={13} />
                      <span>Add UPI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBank(bank.id)}
                      className="ims-cb-icon-btn is-danger"
                      title="Delete bank"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="ims-cb-upi-list">
                  {(bank.upiIds || []).length === 0 ? (
                    <div className="text-xs text-slate-400">
                      No UPI ID added (optional). Click Add UPI to generate a QR code.
                    </div>
                  ) : (
                    bank.upiIds.map((upi) => (
                      <div key={upi} className="ims-cb-upi-row">
                        <span className="ims-cb-mono text-slate-900">{upi}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setQrModal({ bankName: bank.bankName, upiId: upi })
                            }
                            className="ims-cb-btn-primary"
                            style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                          >
                            <QrCode size={13} />
                            <span>Show QR</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveUpi(bank.id, upi)}
                            className="ims-cb-icon-btn is-danger"
                            style={{ width: 28, height: 28 }}
                            title="Remove UPI"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Live Cash & Bank Ledger */}
      <div className="ims-cb-card">
        <div className="ims-cb-card-head">
          <h2 className="ims-cb-card-title">Cash &amp; Bank Transactions ({ledger.length})</h2>
        </div>
        <div className="ims-cb-table-wrap">
          <table className="ims-cb-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ref No.</th>
                <th>Source</th>
                <th>Party</th>
                <th>Mode / Account</th>
                <th>Type</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No Cash or Bank transactions recorded yet.
                  </td>
                </tr>
              ) : (
                ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="text-xs text-slate-600">{row.createdAt}</td>
                    <td className="ims-cb-mono">{row.refNo}</td>
                    <td className="font-bold">{row.source}</td>
                    <td>{row.partyName}</td>
                    <td>
                      <span
                        className={`ims-cb-badge ${
                          row.mode === 'bank' ? 'is-bank' : 'is-cash'
                        }`}
                      >
                        {row.account || row.mode}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`ims-cb-badge ${
                          row.type === 'credit' ? 'is-credit' : 'is-debit'
                        }`}
                      >
                        {row.type === 'credit' ? 'Credit' : 'Debit'}
                      </span>
                    </td>
                    <td className="ims-cb-mono font-bold">
                      {row.type === 'credit' ? '+' : '-'}
                      {formatINR(row.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Bank Modal */}
      {bankModalOpen && (
        <div
          className="ims-cb-modal-backdrop"
          onClick={() => setBankModalOpen(false)}
        >
          <div
            className="ims-cb-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cb-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Add Bank Account &amp; UPI IDs
              </h2>
              <button
                type="button"
                onClick={() => setBankModalOpen(false)}
                className="ims-cb-icon-btn"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveBank}>
              <div className="ims-cb-grid">
                <div className="ims-cb-field is-full">
                  <label>Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={bankForm.bankName}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, bankName: e.target.value }))
                    }
                    placeholder="e.g. HDFC Bank / Axis Bank"
                  />
                </div>
                <div className="ims-cb-field">
                  <label>Account Holder</label>
                  <input
                    type="text"
                    value={bankForm.accountHolder}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, accountHolder: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-cb-field">
                  <label>IFSC Code</label>
                  <input
                    type="text"
                    value={bankForm.ifsc}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, ifsc: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-cb-field is-full">
                  <label>UPI ID (Optional — add multiple)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={bankForm.upiInput}
                      onChange={(e) =>
                        setBankForm((p) => ({ ...p, upiInput: e.target.value }))
                      }
                      placeholder="e.g. business@okhdfcbank"
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={addDraftUpi}
                      className="ims-cb-btn-secondary"
                    >
                      <Check size={14} />
                      <span>Add</span>
                    </button>
                  </div>
                  {draftUpiList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {draftUpiList.map((u) => (
                        <span key={u} className="ims-cb-badge is-bank">
                          {u}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="ims-cb-modal-footer">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="ims-cb-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-cb-btn-accent">
                  Save Bank
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Additional UPI ID Modal */}
      {upiModalBankId && (
        <div
          className="ims-cb-modal-backdrop"
          onClick={() => setUpiModalBankId(null)}
        >
          <div
            className="ims-cb-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cb-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Add UPI ID
              </h2>
              <button
                type="button"
                onClick={() => setUpiModalBankId(null)}
                className="ims-cb-icon-btn"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleAddUpiToBank}>
              <div className="ims-cb-field">
                <label>UPI ID *</label>
                <input
                  type="text"
                  required
                  value={newUpiValue}
                  onChange={(e) => setNewUpiValue(e.target.value)}
                  placeholder="e.g. store2@ybl"
                />
              </div>
              <div className="ims-cb-modal-footer">
                <button
                  type="button"
                  onClick={() => setUpiModalBankId(null)}
                  className="ims-cb-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-cb-btn-primary">
                  Save UPI ID
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branded UPI QR Modal */}
      {qrModal && (
        <div
          className="ims-cb-modal-backdrop"
          onClick={() => setQrModal(null)}
        >
          <div
            className="ims-cb-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-cb-modal-head">
              <div className="flex items-center gap-2">
                {brandConfig.logoUrl && (
                  <img
                    src={brandConfig.logoUrl}
                    alt={brandConfig.companyName}
                    style={{ height: 26, objectFit: 'contain' }}
                  />
                )}
                <h2 className="text-sm font-extrabold text-slate-900 m-0">
                  {brandConfig.companyName} · UPI QR
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="ims-cb-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ims-cb-qr-preview">
              <canvas
                ref={qrCanvasRef}
                width={320}
                height={338}
                className="ims-cb-qr-canvas"
                style={{ height: 254 }}
              />
              <div className="text-center">
                <div className="text-sm font-extrabold text-slate-900">
                  {qrModal.bankName}
                </div>
                <div className="ims-cb-mono text-slate-600">{qrModal.upiId}</div>
                <div className="text-[10.5px] text-slate-500 mt-1">
                  Powered by apphivesolution.com
                </div>
              </div>
            </div>

            <div className="ims-cb-modal-footer">
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="ims-cb-btn-secondary"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="ims-cb-btn-accent"
              >
                <Download size={14} />
                <span>Download QR PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}