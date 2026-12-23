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
import '../../../styles/invoice-report.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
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

export default function InvoiceReportPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [invoices, setInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));

  const [modeFilter, setModeFilter] = useState('all'); // all | cash | bank | credit
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('latest'); // latest | high | low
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
      if (e.key === SALES_INVOICES_KEY) setInvoices(safeReadArray(SALES_INVOICES_KEY));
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

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = invoices
      .map((inv, idx) => {
        const dt = parseDocDate(inv.createdAt);
        const iso = toIsoDate(dt);
        const mode = String(inv.paymentType || 'cash').toLowerCase();
        const subtotal = Number(inv.subtotal ?? inv.totalAmount ?? 0) || 0;
        const gstAmount = Number(inv.gstAmount ?? 0) || 0;
        const totalAmount = Number(inv.totalAmount ?? subtotal + gstAmount) || 0;
        return {
          id: inv.id || `inv-${idx}`,
          invoiceNo: inv.invoiceNo || `INV-${idx + 1}`,
          customerName: inv.customerName || 'Walk-in Customer',
          gstin: inv.customer?.gstin || '',
          createdAt: inv.createdAt || '—',
          ts: dt ? dt.getTime() : 0,
          iso,
          mode,
          subtotal,
          gstAmount,
          totalAmount,
          itemsCount: (inv.items || []).length,
        };
      })
      .filter((r) => {
        if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
        if (fromDate && r.iso && r.iso < fromDate) return false;
        if (toDate && r.iso && r.iso > toDate) return false;
        if (!q) return true;
        return (
          r.invoiceNo.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.mode.toLowerCase().includes(q)
        );
      });

    if (sortBy === 'high') list.sort((a, b) => b.totalAmount - a.totalAmount);
    else if (sortBy === 'low') list.sort((a, b) => a.totalAmount - b.totalAmount);
    else list.sort((a, b) => b.ts - a.ts);

    return list;
  }, [invoices, modeFilter, fromDate, toDate, sortBy, search]);

  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let totalGst = 0;
    let cashTotal = 0;
    let bankTotal = 0;
    let creditTotal = 0;

    for (const r of filteredInvoices) {
      totalRevenue += r.totalAmount;
      totalGst += r.gstAmount;
      if (r.mode === 'bank') bankTotal += r.totalAmount;
      else if (r.mode === 'credit') creditTotal += r.totalAmount;
      else cashTotal += r.totalAmount;
    }

    return {
      count: filteredInvoices.length,
      totalRevenue,
      totalGst,
      avgValue: filteredInvoices.length ? totalRevenue / filteredInvoices.length : 0,
      cashTotal,
      bankTotal,
      creditTotal,
    };
  }, [filteredInvoices]);

  const trendPoints = useMemo(() => {
    const chrono = [...filteredInvoices].sort((a, b) => a.ts - b.ts).slice(-12);
    if (!chrono.length) return [];
    const maxVal = Math.max(...chrono.map((c) => c.totalAmount), 1);
    return chrono.map((c, i) => {
      const x = chrono.length === 1 ? 260 : 40 + (i * 440) / (chrono.length - 1);
      const y = 145 - (c.totalAmount / maxVal) * 110;
      return { ...c, x, y };
    });
  }, [filteredInvoices]);

  const buildModeChartSvg = () => {
    const maxMode = Math.max(
      metrics.cashTotal,
      metrics.bankTotal,
      metrics.creditTotal,
      1
    );
    const bars = [
      { label: 'Cash', val: metrics.cashTotal, color: '#16a34a' },
      { label: 'Bank', val: metrics.bankTotal, color: '#2563eb' },
      { label: 'Credit', val: metrics.creditTotal, color: '#d97706' },
    ];
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        <line x1="40" y1="145" x2="495" y2="145" stroke="#cbd5e1" stroke-width="1.5" />
        ${bars
          .map((b, i) => {
            const h = Math.max(4, (b.val / maxMode) * 105);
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

  const buildTrendChartSvg = () => {
    if (!trendPoints.length) {
      return `<svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg"><text x="260" y="95" text-anchor="middle" font-size="12" fill="#64748b">No invoice data in selected filter</text></svg>`;
    }
    const linePts = trendPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPts = `${trendPoints[0].x.toFixed(1)},145 ${linePts} ${trendPoints[
      trendPoints.length - 1
    ].x.toFixed(1)},145`;

    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        <line x1="40" y1="145" x2="495" y2="145" stroke="#cbd5e1" stroke-width="1.5" />
        <polygon points="${areaPts}" fill="${brandConfig.accentColor}" fill-opacity="0.18" />
        <polyline points="${linePts}" fill="none" stroke="${brandConfig.primaryColor}" stroke-width="3" />
        ${trendPoints
          .map(
            (p) =>
              `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${brandConfig.accentColor}" />`
          )
          .join('')}
      </svg>
    `;
  };

  const buildReportHtml = ({ autoPrint = false } = {}) => {
    const filterSummary = [
      `Mode: ${modeFilter.toUpperCase()}`,
      fromDate ? `From: ${fromDate}` : null,
      toDate ? `To: ${toDate}` : null,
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
  <title>Invoice Report - ${escapeHtml(brandConfig.companyName)}</title>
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
      <div style="font-weight:900;color:${brandConfig.primaryColor};font-size:13px;">INVOICE REPORT</div>
      <div>${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
    </div>
  </div>
  <div class="meta"><strong>Active Filters:</strong> ${escapeHtml(filterSummary)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-l">Invoices</div><div class="kpi-v">${metrics.count}</div></div>
    <div class="kpi"><div class="kpi-l">Total Revenue</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.totalRevenue)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Total GST</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.totalGst)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Avg. Invoice</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.avgValue)
    )}</div></div>
  </div>
  <div class="charts">
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Revenue by Payment Mode</div>${buildModeChartSvg()}</div>
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Invoice Value Trend</div>${buildTrendChartSvg()}</div>
  </div>
  <table>
    <thead>
      <tr><th>Invoice No.</th><th>Date</th><th>Customer</th><th>Mode</th><th>Items</th><th>GST</th><th>Total</th></tr>
    </thead>
    <tbody>
      ${filteredInvoices
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.invoiceNo)}</td><td>${escapeHtml(
              r.createdAt
            )}</td><td>${escapeHtml(r.customerName)}</td><td>${escapeHtml(
              r.mode.toUpperCase()
            )}</td><td>${r.itemsCount}</td><td>${escapeHtml(
              formatINR(r.gstAmount)
            )}</td><td><strong>${escapeHtml(formatINR(r.totalAmount))}</strong></td></tr>`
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
    showToast('Opened PDF export sheet with logo, address, phone & graphs.');
  };

  const handleDownloadReportWithGraphs = () => {
    const html = buildReportHtml({ autoPrint: false });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-report-${modeFilter}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded filtered Invoice Report with graphs.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Invoice No',
      'Date',
      'Customer',
      'Mode',
      'Items',
      'Subtotal',
      'GST',
      'Total',
    ];
    const lines = [
      headers.join(','),
      ...filteredInvoices.map((r) =>
        [
          r.invoiceNo,
          r.createdAt,
          r.customerName,
          r.mode.toUpperCase(),
          r.itemsCount,
          r.subtotal.toFixed(2),
          r.gstAmount.toFixed(2),
          r.totalAmount.toFixed(2),
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredInvoices.length} invoice row(s).`);
  };

  const resetFilters = () => {
    setModeFilter('all');
    setFromDate('');
    setToDate('');
    setSortBy('latest');
    setSearch('');
  };

  return (
    <section className="ims-ir-page" style={brandConfig.themeStyle}>
      <div className="ims-ir-header">
        <div>
          <h1 className="ims-ir-title">Invoice Report</h1>
          <p className="ims-ir-subtitle">
            {brandConfig.companyName} · {brandConfig.address} · {brandConfig.phone}
          </p>
        </div>

        <div className="ims-ir-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-ir-btn-secondary"
          >
            <FileSpreadsheet size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReportWithGraphs}
            className="ims-ir-btn-secondary"
          >
            <Download size={14} />
            <span>HTML + Graphs</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="ims-ir-btn-primary"
          >
            <FileDown size={14} />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-ir-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-ir-toast">{toast}</div>}

      <div className="ims-ir-stats">
        <div className="ims-ir-stat">
          <p className="ims-ir-stat-label">Filtered Invoices</p>
          <p className="ims-ir-stat-value">{metrics.count}</p>
          <p className="ims-ir-stat-meta">Matching active filters</p>
        </div>
        <div className="ims-ir-stat">
          <p className="ims-ir-stat-label">Total Revenue</p>
          <p className="ims-ir-stat-value">{formatINR(metrics.totalRevenue)}</p>
          <p className="ims-ir-stat-meta">Incl. GST</p>
        </div>
        <div className="ims-ir-stat">
          <p className="ims-ir-stat-label">Total GST</p>
          <p className="ims-ir-stat-value">{formatINR(metrics.totalGst)}</p>
          <p className="ims-ir-stat-meta">Output tax in selection</p>
        </div>
        <div className="ims-ir-stat">
          <p className="ims-ir-stat-label">Avg. Invoice</p>
          <p className="ims-ir-stat-value">{formatINR(metrics.avgValue)}</p>
          <p className="ims-ir-stat-meta">Per bill average</p>
        </div>
      </div>

      <div className="ims-ir-card">
        <div className="ims-ir-filters">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="ims-ir-select"
            aria-label="Filter by payment mode"
          >
            <option value="all">All Modes</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
            <option value="credit">Credit</option>
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="ims-ir-date"
            aria-label="From date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="ims-ir-date"
            aria-label="To date"
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="ims-ir-select"
            aria-label="Sort invoices"
          >
            <option value="latest">Latest First</option>
            <option value="high">Highest Amount</option>
            <option value="low">Lowest Amount</option>
          </select>

          <div className="ims-ir-search-wrap">
            <Search size={14} className="ims-ir-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice no. or customer..."
              className="ims-ir-search"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="ims-ir-btn-secondary"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="ims-ir-table-wrap">
          <table className="ims-ir-table">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Mode</th>
                <th>Items</th>
                <th>GST</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No invoices match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((r) => (
                  <tr key={r.id}>
                    <td className="ims-ir-mono">{r.invoiceNo}</td>
                    <td className="text-xs text-slate-600">{r.createdAt}</td>
                    <td className="font-bold">{r.customerName}</td>
                    <td>
                      <span
                        className={`ims-ir-badge ${
                          r.mode === 'bank'
                            ? 'is-bank'
                            : r.mode === 'credit'
                              ? 'is-credit'
                              : 'is-cash'
                        }`}
                      >
                        {r.mode}
                      </span>
                    </td>
                    <td className="ims-ir-mono">{r.itemsCount}</td>
                    <td className="ims-ir-mono">{formatINR(r.gstAmount)}</td>
                    <td className="ims-ir-mono font-bold">
                      {formatINR(r.totalAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ims-ir-charts">
        <div className="ims-ir-chart-box">
          <h2 className="ims-ir-chart-title">
            <BarChart3 size={14} style={{ display: 'inline', marginRight: 6 }} />
            Revenue by Payment Mode (Filtered)
          </h2>
          <div
            className="ims-ir-svg"
            dangerouslySetInnerHTML={{ __html: buildModeChartSvg() }}
          />
        </div>

        <div className="ims-ir-chart-box">
          <h2 className="ims-ir-chart-title">
            Invoice Value Trend (Last {trendPoints.length} Bills)
          </h2>
          <div
            className="ims-ir-svg"
            dangerouslySetInnerHTML={{ __html: buildTrendChartSvg() }}
          />
        </div>
      </div>

      <div className="ims-ir-print-footer">
        Powered by apphivesolution.com
      </div>
    </section>
  );
}