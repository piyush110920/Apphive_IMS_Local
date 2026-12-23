import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Printer,
  Search,
  BarChart3,
  FileSpreadsheet,
  FileDown,
  RotateCcw,
} from 'lucide-react';
import '../../../styles/purchase-report.css';

const PURCHASE_INVOICES_KEY = 'apphive_ims_purchase_invoices_v1';
const PURCHASE_RETURNS_KEY = 'apphive_ims_purchase_returns_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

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

function readLocalConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    return raw ? JSON.parse(raw) || {} : {};
  } catch {
    return {};
  }
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function parseDocDate(raw) {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return new Date(parsed);
  const match = String(raw).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    const d = Number(match[1]);
    const m = Number(match[2]) - 1;
    const y = Number(match[3]);
    const dt = new Date(y, m, d);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

function toIsoDate(dt) {
  if (!dt) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function PurchaseReportPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [purchases, setPurchases] = useState(() => safeReadArray(PURCHASE_INVOICES_KEY));
  const [returnsList, setReturnsList] = useState(() => safeReadArray(PURCHASE_RETURNS_KEY));

  const [statusFilter, setStatusFilter] = useState('all'); // all | delivered | pending | cancelled
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('latest'); // latest | high | low
  const [deductReturns, setDeductReturns] = useState(true);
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
      if (e.key === PURCHASE_INVOICES_KEY)
        setPurchases(safeReadArray(PURCHASE_INVOICES_KEY));
      if (e.key === PURCHASE_RETURNS_KEY)
        setReturnsList(safeReadArray(PURCHASE_RETURNS_KEY));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const brandConfig = useMemo(() => {
    const localCfg = readLocalConfig();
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
      address: merged.address || 'Nagpur, Maharashtra, India',
      phone: merged.phone || merged.phoneNumber || '+91 98230 00000',
      gstin: merged.gstin || '',
      primaryColor: primary,
      accentColor: accent,
      themeStyle: {
        '--ims-primary': primary,
        '--ims-accent': accent,
        '--ims-accent-dark': accentDark,
      },
    };
  }, [config, backendCfg]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const returnsBySupplier = useMemo(() => {
    const map = new Map();
    for (const r of returnsList) {
      const dt = parseDocDate(r.createdAt);
      const iso = toIsoDate(dt);
      if (fromDate && iso && iso < fromDate) continue;
      if (toDate && iso && iso > toDate) continue;
      const key = String(r.supplierName || '').trim().toLowerCase();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + (Number(r.totalAmount || 0) || 0));
    }
    return map;
  }, [returnsList, fromDate, toDate]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = purchases
      .map((inv, idx) => {
        const rawDate = inv.deliveredAt || inv.orderedAt || inv.createdAt;
        const dt = parseDocDate(rawDate);
        const iso = toIsoDate(dt);
        const status = String(inv.deliveryStatus || 'delivered').toLowerCase();
        const subtotal = Number(inv.subtotal ?? inv.totalAmount ?? 0) || 0;
        const gstAmount = Number(inv.gstAmount ?? 0) || 0;
        const grossAmount = Number(inv.totalAmount ?? subtotal + gstAmount) || 0;
        const supplierName = inv.supplierName || 'Supplier';
        const returnedAmt = deductReturns
          ? returnsBySupplier.get(supplierName.trim().toLowerCase()) || 0
          : 0;
        const netAmount = Math.max(0, grossAmount - returnedAmt);

        return {
          id: inv.id || `pur-${idx}`,
          invoiceNo: inv.invoiceNo || `PUR-${idx + 1}`,
          supplierName,
          gstin: inv.supplierGstin || '',
          dateLabel: rawDate || '—',
          ts: dt ? dt.getTime() : 0,
          iso,
          status,
          gstAmount,
          grossAmount,
          returnedAmt,
          netAmount,
        };
      })
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (fromDate && r.iso && r.iso < fromDate) return false;
        if (toDate && r.iso && r.iso > toDate) return false;
        if (!q) return true;
        return (
          r.invoiceNo.toLowerCase().includes(q) ||
          r.supplierName.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q)
        );
      });

    if (sortBy === 'high') list.sort((a, b) => b.netAmount - a.netAmount);
    else if (sortBy === 'low') list.sort((a, b) => a.netAmount - b.netAmount);
    else list.sort((a, b) => b.ts - a.ts);

    return list;
  }, [
    purchases,
    deductReturns,
    returnsBySupplier,
    statusFilter,
    fromDate,
    toDate,
    sortBy,
    search,
  ]);

  const metrics = useMemo(() => {
    let grossPurchases = 0;
    let totalReturns = 0;
    let netPurchases = 0;
    let totalItc = 0;
    let deliveredTotal = 0;
    let pendingTotal = 0;
    let cancelledTotal = 0;

    for (const r of filteredPurchases) {
      grossPurchases += r.grossAmount;
      totalReturns += r.returnedAmt;
      netPurchases += r.netAmount;
      if (r.status === 'delivered') {
        totalItc += r.gstAmount;
        deliveredTotal += r.netAmount;
      } else if (r.status === 'cancelled') {
        cancelledTotal += r.netAmount;
      } else {
        pendingTotal += r.netAmount;
      }
    }

    return {
      count: filteredPurchases.length,
      grossPurchases,
      totalReturns,
      netPurchases,
      totalItc,
      deliveredTotal,
      pendingTotal,
      cancelledTotal,
    };
  }, [filteredPurchases]);

  const topSuppliers = useMemo(() => {
    const map = new Map();
    for (const r of filteredPurchases) {
      map.set(r.supplierName, (map.get(r.supplierName) || 0) + r.netAmount);
    }
    return Array.from(map.entries())
      .map(([name, val]) => ({ name, val }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 4);
  }, [filteredPurchases]);

  const buildStatusChartSvg = () => {
    const maxVal = Math.max(
      metrics.deliveredTotal,
      metrics.pendingTotal,
      metrics.cancelledTotal,
      1
    );
    const bars = [
      { label: 'Delivered', val: metrics.deliveredTotal, color: '#16a34a' },
      { label: 'Pending', val: metrics.pendingTotal, color: '#d97706' },
      { label: 'Cancelled', val: metrics.cancelledTotal, color: '#dc2626' },
    ];
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        <line x1="40" y1="145" x2="495" y2="145" stroke="#cbd5e1" stroke-width="1.5" />
        ${bars
          .map((b, i) => {
            const h = Math.max(4, (b.val / maxVal) * 105);
            const x = 80 + i * 140;
            const y = 145 - h;
            return `
              <rect x="${x}" y="${y}" width="72" height="${h}" rx="6" fill="${b.color}" />
              <text x="${x + 36}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${escapeHtml(
                formatINR(b.val)
              )}</text>
              <text x="${x + 36}" y="164" text-anchor="middle" font-size="12" font-weight="700" fill="#475569">${b.label}</text>
            `;
          })
          .join('')}
      </svg>
    `;
  };

  const buildSupplierChartSvg = () => {
    if (!topSuppliers.length) {
      return `<svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg"><text x="260" y="95" text-anchor="middle" font-size="12" fill="#64748b">No purchase data for selected filter</text></svg>`;
    }
    const maxVal = Math.max(...topSuppliers.map((c) => c.val), 1);
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        ${topSuppliers
          .map((c, i) => {
            const y = 20 + i * 38;
            const barW = Math.max(8, (c.val / maxVal) * 250);
            return `
              <text x="12" y="${y + 16}" font-size="11.5" font-weight="700" fill="#0f172a">${escapeHtml(
                c.name.slice(0, 22)
              )}</text>
              <rect x="180" y="${y + 2}" width="${barW}" height="20" rx="5" fill="${
                i === 0 ? brandConfig.primaryColor : brandConfig.accentColor
              }" />
              <text x="${188 + barW}" y="${y + 16}" font-size="11" font-weight="700" fill="#334155">${escapeHtml(
                formatINR(c.val)
              )}</text>
            `;
          })
          .join('')}
      </svg>
    `;
  };

  const buildReportHtml = ({ autoPrint = false } = {}) => {
    const filterSummary = [
      `Status: ${statusFilter.toUpperCase()}`,
      fromDate ? `From: ${fromDate}` : null,
      toDate ? `To: ${toDate}` : null,
      deductReturns ? 'Returns Deducted' : 'Gross Purchases',
      search.trim() ? `Search: "${search.trim()}"` : null,
      `Sort: ${sortBy.toUpperCase()}`,
    ]
      .filter(Boolean)
      .join(' · ');

    const logoBlock = brandConfig.logoUrl
      ? `<img src="${escapeHtml(brandConfig.logoUrl)}" alt="${escapeHtml(
          brandConfig.companyName
        )}" style="max-height:52px;max-width:160px;object-fit:contain;border-radius:8px;" />`
      : '';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Purchase Report - ${escapeHtml(brandConfig.companyName)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; color: #0f172a; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 14px; border-bottom: 3px solid ${brandConfig.primaryColor}; padding-bottom: 12px; margin-bottom: 14px; }
    .brand-row { display: flex; align-items: center; gap: 12px; }
    .brand { font-size: 20px; font-weight: 900; color: ${brandConfig.primaryColor}; }
    .addr { font-size: 11.5px; color: #475569; margin-top: 2px; }
    .meta { font-size: 11.5px; color: #475569; margin-bottom: 14px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 11px; background: #f8fafc; }
    .kpi-l { font-size: 10px; text-transform: uppercase; font-weight: 800; color: #64748b; }
    .kpi-v { font-size: 15px; font-weight: 900; margin-top: 4px; }
    .charts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 16px; }
    .chart { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; }
    th { background: ${brandConfig.primaryColor}; color: #fff; font-size: 10px; text-transform: uppercase; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px dashed #94a3b8; text-align: center; font-size: 10.5px; font-weight: 700; color: #64748b; }
  </style>
</head>
<body>
  <div class="head">
    <div class="brand-row">
      ${logoBlock}
      <div>
        <div class="brand">${escapeHtml(brandConfig.companyName)}</div>
        <div class="addr">${escapeHtml(brandConfig.address)}</div>
        <div class="addr">Phone: ${escapeHtml(brandConfig.phone)}${
      brandConfig.gstin ? ` · GSTIN: ${escapeHtml(brandConfig.gstin)}` : ''
    }</div>
      </div>
    </div>
    <div style="text-align:right;font-size:11.5px;color:#475569;">
      <div style="font-weight:900;color:${brandConfig.primaryColor};font-size:13px;">PURCHASE REPORT</div>
      <div>${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
    </div>
  </div>
  <div class="meta"><strong>Active Filters:</strong> ${escapeHtml(filterSummary)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-l">Invoices</div><div class="kpi-v">${metrics.count}</div></div>
    <div class="kpi"><div class="kpi-l">Gross Purchases</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.grossPurchases)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Returns</div><div class="kpi-v">-${escapeHtml(
      formatINR(metrics.totalReturns)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Net Purchases</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.netPurchases)
    )}</div></div>
  </div>
  <div class="charts">
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Purchases by Status</div>${buildStatusChartSvg()}</div>
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Top Suppliers</div>${buildSupplierChartSvg()}</div>
  </div>
  <table>
    <thead>
      <tr><th>Invoice No.</th><th>Date</th><th>Supplier</th><th>Status</th><th>Gross</th><th>Returns</th><th>Net Purchases</th></tr>
    </thead>
    <tbody>
      ${filteredPurchases
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.invoiceNo)}</td><td>${escapeHtml(
              r.dateLabel
            )}</td><td>${escapeHtml(r.supplierName)}</td><td>${escapeHtml(
              r.status.toUpperCase()
            )}</td><td>${escapeHtml(formatINR(r.grossAmount))}</td><td>-${escapeHtml(
              formatINR(r.returnedAmt)
            )}</td><td><strong>${escapeHtml(formatINR(r.netAmount))}</strong></td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  <div class="footer">Powered by apphivesolution.com</div>
  ${
    autoPrint
      ? `<script>window.onload = function () { setTimeout(function () { window.print(); }, 180); };</script>`
      : ''
  }
</body>
</html>`;
  };

  const handleDownloadPdf = () => {
    const html = buildReportHtml({ autoPrint: true });
    const win = window.open('', '_blank', 'width=960,height=760');
    if (!win) {
      showToast('Pop-up blocked — use Print to save as PDF.');
      window.print();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    showToast('Opened Purchase Report PDF sheet with logo, address, phone & graphs.');
  };

  const handleDownloadReportWithGraphs = () => {
    const html = buildReportHtml({ autoPrint: false });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `purchase-report-${statusFilter}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded filtered Purchase Report with graphs.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Invoice No',
      'Date',
      'Supplier',
      'GSTIN',
      'Status',
      'Gross Purchases',
      'Returns',
      'Net Purchases',
      'GST / ITC',
    ];
    const lines = [
      headers.join(','),
      ...filteredPurchases.map((r) =>
        [
          r.invoiceNo,
          r.dateLabel,
          r.supplierName,
          r.gstin,
          r.status.toUpperCase(),
          r.grossAmount.toFixed(2),
          r.returnedAmt.toFixed(2),
          r.netAmount.toFixed(2),
          r.gstAmount.toFixed(2),
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `purchase-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredPurchases.length} purchase row(s).`);
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
    setSortBy('latest');
    setDeductReturns(true);
    setSearch('');
  };

  return (
    <section className="ims-pr-page" style={brandConfig.themeStyle}>
      <div className="ims-pr-header">
        <div>
          <h1 className="ims-pr-title">Purchase Report</h1>
          <p className="ims-pr-subtitle">
            {brandConfig.companyName} · {brandConfig.address} · {brandConfig.phone}
          </p>
        </div>

        <div className="ims-pr-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-pr-btn-secondary"
          >
            <FileSpreadsheet size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReportWithGraphs}
            className="ims-pr-btn-secondary"
          >
            <Download size={14} />
            <span>HTML + Graphs</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="ims-pr-btn-primary"
          >
            <FileDown size={14} />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-pr-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-pr-toast">{toast}</div>}

      <div className="ims-pr-stats">
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Invoices in Filter</p>
          <p className="ims-pr-stat-value">{metrics.count}</p>
          <p className="ims-pr-stat-meta">Matching active filters</p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Gross Purchases</p>
          <p className="ims-pr-stat-value">{formatINR(metrics.grossPurchases)}</p>
          <p className="ims-pr-stat-meta">Before debit-note returns</p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Purchase Returns</p>
          <p className="ims-pr-stat-value">-{formatINR(metrics.totalReturns)}</p>
          <p className="ims-pr-stat-meta">
            {deductReturns ? 'Deducted from Net' : 'Excluded from Net'}
          </p>
        </div>
        <div className="ims-pr-stat">
          <p className="ims-pr-stat-label">Net Purchases</p>
          <p className="ims-pr-stat-value">{formatINR(metrics.netPurchases)}</p>
          <p className="ims-pr-stat-meta">Eligible ITC: {formatINR(metrics.totalItc)}</p>
        </div>
      </div>

      <div className="ims-pr-card">
        <div className="ims-pr-filters">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ims-pr-select"
            aria-label="Filter by delivery status"
          >
            <option value="all">All Statuses</option>
            <option value="delivered">Delivered</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="ims-pr-date"
            aria-label="From date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="ims-pr-date"
            aria-label="To date"
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="ims-pr-select"
            aria-label="Sort purchases"
          >
            <option value="latest">Latest First</option>
            <option value="high">Highest Net Purchase</option>
            <option value="low">Lowest Net Purchase</option>
          </select>

          <label className="ims-pr-toggle">
            <input
              type="checkbox"
              checked={deductReturns}
              onChange={(e) => setDeductReturns(e.target.checked)}
            />
            <span>Deduct Returns</span>
          </label>

          <div className="ims-pr-search-wrap">
            <Search size={14} className="ims-pr-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice no. or supplier..."
              className="ims-pr-search"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="ims-pr-btn-secondary"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="ims-pr-table-wrap">
          <table className="ims-pr-table">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Date</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Gross</th>
                <th>Returns</th>
                <th>Net Purchases</th>
              </tr>
            </thead>
            <tbody>
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No purchase invoices match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((r) => (
                  <tr key={r.id}>
                    <td className="ims-pr-mono">{r.invoiceNo}</td>
                    <td className="text-xs text-slate-600">{r.dateLabel}</td>
                    <td className="font-bold">{r.supplierName}</td>
                    <td>
                      <span
                        className={`ims-pr-badge ${
                          r.status === 'delivered'
                            ? 'is-delivered'
                            : r.status === 'cancelled'
                              ? 'is-cancelled'
                              : 'is-pending'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="ims-pr-mono">{formatINR(r.grossAmount)}</td>
                    <td className="ims-pr-mono">-{formatINR(r.returnedAmt)}</td>
                    <td className="ims-pr-mono font-bold">
                      {formatINR(r.netAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ims-pr-charts">
        <div className="ims-pr-chart-box">
          <h2 className="ims-pr-chart-title">
            <BarChart3 size={14} style={{ display: 'inline', marginRight: 6 }} />
            Purchases by Status (Filtered)
          </h2>
          <div
            className="ims-pr-svg"
            dangerouslySetInnerHTML={{ __html: buildStatusChartSvg() }}
          />
        </div>

        <div className="ims-pr-chart-box">
          <h2 className="ims-pr-chart-title">
            Top Suppliers by Net Purchase
          </h2>
          <div
            className="ims-pr-svg"
            dangerouslySetInnerHTML={{ __html: buildSupplierChartSvg() }}
          />
        </div>
      </div>

      <div className="ims-pr-print-footer">
        Powered by apphivesolution.com
      </div>
    </section>
  );
}