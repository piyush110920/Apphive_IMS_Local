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
import '../../../styles/expiry-report.css';

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const PURCHASE_INVOICES_KEY = 'apphive_ims_purchase_invoices_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const FALLBACK_EXPIRY_ITEMS = [
  {
    id: 'exp-demo-1',
    productName: 'Royal Canin Maxi Adult 10kg',
    sku: 'PET-RC-10',
    batchNo: 'B-2601',
    supplierName: 'Nagpur Pet Distributors',
    qty: 6,
    unitCost: 4800,
    expiryDate: '2026-12-15',
  },
  {
    id: 'exp-demo-2',
    productName: 'NexGard Chewable Tick Pack',
    sku: 'MED-NG-03',
    batchNo: 'B-2609',
    supplierName: 'VetCare Pharma',
    qty: 18,
    unitCost: 820,
    expiryDate: '2027-01-12',
  },
  {
    id: 'exp-demo-3',
    productName: 'Himalaya Erina-EP Shampoo',
    sku: 'GRO-HE-200',
    batchNo: 'B-2614',
    supplierName: 'Central FMCG Supply',
    qty: 24,
    unitCost: 240,
    expiryDate: '2027-03-05',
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

function readLocalConfig() {
  return safeReadJson(CONFIG_STORAGE_KEY, {});
}

function formatINR(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function parseIsoDate(raw) {
  if (!raw) return null;
  const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return null;
  const dt = new Date(ts);
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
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

function classifyBucket(daysLeft) {
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 30) return 'critical';
  if (daysLeft <= 90) return 'warning';
  return 'safe';
}

export default function ExpiryReportPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [catalog, setCatalog] = useState(() => safeReadJson(CATALOG_STORAGE_KEY, {}));
  const [purchases, setPurchases] = useState(() =>
    safeReadJson(PURCHASE_INVOICES_KEY, [])
  );

  const [bucketFilter, setBucketFilter] = useState('all'); // all | expired | critical | warning | safe
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('soonest'); // soonest | value_desc | qty_desc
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
      if (e.key === CATALOG_STORAGE_KEY) {
        setCatalog(safeReadJson(CATALOG_STORAGE_KEY, {}));
      }
      if (e.key === PURCHASE_INVOICES_KEY) {
        setPurchases(safeReadJson(PURCHASE_INVOICES_KEY, []));
      }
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

  const allExpiryItems = useMemo(() => {
    const collected = [];

    const products = Array.isArray(catalog?.products) ? catalog.products : [];
    for (const p of products) {
      const batches = Array.isArray(p.batches) && p.batches.length ? p.batches : [p];
      batches.forEach((b, i) => {
        const expRaw = b.expiryDate || b.expiresAt || p.expiryDate;
        if (!expRaw) return;
        const qty = Number(b.stock ?? b.qty ?? p.stock ?? 0) || 0;
        const unitCost = Number(b.purchasePrice ?? b.costPrice ?? p.purchasePrice ?? 0) || 0;
        collected.push({
          id: `cat-${p.id || p.sku || i}-${i}`,
          productName: p.name || b.name || 'Product',
          sku: p.sku || b.sku || 'SKU',
          batchNo: b.batchNo || b.batch || `B-${i + 1}`,
          supplierName: b.supplierName || p.supplierName || 'Catalog Stock',
          qty,
          unitCost,
          expiryDate: expRaw,
        });
      });
    }

    if (Array.isArray(purchases)) {
      purchases.forEach((inv, idx) => {
        for (const it of inv.items || []) {
          const expRaw = it.expiryDate || it.expiresAt;
          if (!expRaw) continue;
          const qty = (Number(it.qty) || 1) * (Number(it.packs) || 1);
          const unitCost = Number(it.rate ?? it.price ?? 0) || 0;
          collected.push({
            id: `pur-${inv.id || idx}-${it.productName || idx}`,
            productName: it.productName || 'Item',
            sku: it.sku || inv.invoiceNo || 'PUR',
            batchNo: it.batchNo || inv.invoiceNo || `INV-${idx + 1}`,
            supplierName: inv.supplierName || 'Supplier',
            qty,
            unitCost,
            expiryDate: expRaw,
          });
        }
      });
    }

    const source = collected.length ? collected : FALLBACK_EXPIRY_ITEMS;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    return source
      .map((item) => {
        const dt = parseIsoDate(item.expiryDate);
        const iso = dt ? toIsoDate(dt) : String(item.expiryDate || '');
        const daysLeft = dt
          ? Math.round((dt.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24))
          : 9999;
        const bucket = classifyBucket(daysLeft);
        const stockValue = Math.max(0, item.qty * item.unitCost);
        return {
          ...item,
          iso,
          daysLeft,
          bucket,
          stockValue,
        };
      })
      .filter((item) => Boolean(item.iso));
  }, [catalog, purchases]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allExpiryItems.filter((item) => {
      if (bucketFilter !== 'all' && item.bucket !== bucketFilter) return false;
      if (fromDate && item.iso < fromDate) return false;
      if (toDate && item.iso > toDate) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.batchNo.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'value_desc') list.sort((a, b) => b.stockValue - a.stockValue);
    else if (sortBy === 'qty_desc') list.sort((a, b) => b.qty - a.qty);
    else list.sort((a, b) => a.daysLeft - b.daysLeft);

    return list;
  }, [allExpiryItems, bucketFilter, fromDate, toDate, sortBy, search]);

  const metrics = useMemo(() => {
    let expiredValue = 0;
    let criticalValue = 0;
    let warningValue = 0;
    let safeValue = 0;
    let expiredCount = 0;
    let criticalCount = 0;

    for (const item of filteredItems) {
      if (item.bucket === 'expired') {
        expiredValue += item.stockValue;
        expiredCount += 1;
      } else if (item.bucket === 'critical') {
        criticalValue += item.stockValue;
        criticalCount += 1;
      } else if (item.bucket === 'warning') {
        warningValue += item.stockValue;
      } else {
        safeValue += item.stockValue;
      }
    }

    return {
      totalBatches: filteredItems.length,
      expiredCount,
      criticalCount,
      atRiskValue: expiredValue + criticalValue,
      expiredValue,
      criticalValue,
      warningValue,
      safeValue,
    };
  }, [filteredItems]);

  const topAtRisk = useMemo(() => {
    return [...filteredItems]
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 4);
  }, [filteredItems]);

  const buildBucketChartSvg = () => {
    const maxVal = Math.max(
      metrics.expiredValue,
      metrics.criticalValue,
      metrics.warningValue,
      metrics.safeValue,
      1
    );
    const bars = [
      { label: 'Expired', val: metrics.expiredValue, color: '#dc2626' },
      { label: '≤30d', val: metrics.criticalValue, color: '#ea580c' },
      { label: '≤90d', val: metrics.warningValue, color: '#d97706' },
      { label: 'Safe', val: metrics.safeValue, color: '#16a34a' },
    ];
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        <line x1="36" y1="145" x2="498" y2="145" stroke="#cbd5e1" stroke-width="1.5" />
        ${bars
          .map((b, i) => {
            const h = Math.max(4, (b.val / maxVal) * 102);
            const x = 62 + i * 112;
            const y = 145 - h;
            return `
              <rect x="${x}" y="${y}" width="64" height="${h}" rx="6" fill="${b.color}" />
              <text x="${x + 32}" y="${y - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${escapeHtml(
                formatINR(b.val)
              )}</text>
              <text x="${x + 32}" y="164" text-anchor="middle" font-size="11.5" font-weight="700" fill="#475569">${b.label}</text>
            `;
          })
          .join('')}
      </svg>
    `;
  };

  const buildTopRiskChartSvg = () => {
    if (!topAtRisk.length) {
      return `<svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg"><text x="260" y="95" text-anchor="middle" font-size="12" fill="#64748b">No expiry batches match this filter</text></svg>`;
    }
    const maxVal = Math.max(...topAtRisk.map((c) => c.stockValue), 1);
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        ${topAtRisk
          .map((c, i) => {
            const y = 20 + i * 38;
            const barW = Math.max(8, (c.stockValue / maxVal) * 240);
            return `
              <text x="12" y="${y + 16}" font-size="11.5" font-weight="700" fill="#0f172a">${escapeHtml(
                c.productName.slice(0, 22)
              )}</text>
              <rect x="180" y="${y + 2}" width="${barW}" height="20" rx="5" fill="${
                c.bucket === 'expired' ? '#dc2626' : brandConfig.accentColor
              }" />
              <text x="${188 + barW}" y="${y + 16}" font-size="11" font-weight="700" fill="#334155">${escapeHtml(
                formatINR(c.stockValue)
              )}</text>
            `;
          })
          .join('')}
      </svg>
    `;
  };

  const buildReportHtml = ({ autoPrint = false } = {}) => {
    const filterSummary = [
      `Bucket: ${bucketFilter.toUpperCase()}`,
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
  <title>Expiry Report - ${escapeHtml(brandConfig.companyName)}</title>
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
      <div style="font-weight:900;color:${brandConfig.primaryColor};font-size:13px;">EXPIRY REPORT</div>
      <div>${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
    </div>
  </div>
  <div class="meta"><strong>Active Filters:</strong> ${escapeHtml(filterSummary)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-l">Batches</div><div class="kpi-v">${metrics.totalBatches}</div></div>
    <div class="kpi"><div class="kpi-l">Expired</div><div class="kpi-v">${metrics.expiredCount}</div></div>
    <div class="kpi"><div class="kpi-l">Expiring ≤30d</div><div class="kpi-v">${metrics.criticalCount}</div></div>
    <div class="kpi"><div class="kpi-l">Value at Risk</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.atRiskValue)
    )}</div></div>
  </div>
  <div class="charts">
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Stock Value by Expiry Bucket</div>${buildBucketChartSvg()}</div>
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Top Expiring Batches</div>${buildTopRiskChartSvg()}</div>
  </div>
  <table>
    <thead>
      <tr><th>Product</th><th>SKU / Batch</th><th>Supplier</th><th>Expiry</th><th>Days</th><th>Qty</th><th>Stock Value</th></tr>
    </thead>
    <tbody>
      ${filteredItems
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.productName)}</td><td>${escapeHtml(
              `${r.sku} · ${r.batchNo}`
            )}</td><td>${escapeHtml(r.supplierName)}</td><td>${escapeHtml(
              r.iso
            )}</td><td>${
              r.daysLeft < 0 ? `${Math.abs(r.daysLeft)}d ago` : `${r.daysLeft}d`
            }</td><td>${r.qty}</td><td><strong>${escapeHtml(
              formatINR(r.stockValue)
            )}</strong></td></tr>`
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
    showToast('Opened Expiry Report PDF sheet with logo, address, phone & graphs.');
  };

  const handleDownloadReportWithGraphs = () => {
    const html = buildReportHtml({ autoPrint: false });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expiry-report-${bucketFilter}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded filtered Expiry Report with graphs.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Product',
      'SKU',
      'Batch No',
      'Supplier',
      'Expiry Date',
      'Days Left',
      'Status',
      'Qty',
      'Unit Cost',
      'Stock Value',
    ];
    const lines = [
      headers.join(','),
      ...filteredItems.map((r) =>
        [
          r.productName,
          r.sku,
          r.batchNo,
          r.supplierName,
          r.iso,
          r.daysLeft,
          r.bucket.toUpperCase(),
          r.qty,
          r.unitCost.toFixed(2),
          r.stockValue.toFixed(2),
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expiry-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredItems.length} expiry row(s).`);
  };

  const resetFilters = () => {
    setBucketFilter('all');
    setFromDate('');
    setToDate('');
    setSortBy('soonest');
    setSearch('');
  };

  return (
    <section className="ims-er-page" style={brandConfig.themeStyle}>
      <div className="ims-er-header">
        <div>
          <h1 className="ims-er-title">Expiry Report</h1>
          <p className="ims-er-subtitle">
            {brandConfig.companyName} · {brandConfig.address} · {brandConfig.phone}
          </p>
        </div>

        <div className="ims-er-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-er-btn-secondary"
          >
            <FileSpreadsheet size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReportWithGraphs}
            className="ims-er-btn-secondary"
          >
            <Download size={14} />
            <span>HTML + Graphs</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="ims-er-btn-primary"
          >
            <FileDown size={14} />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-er-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-er-toast">{toast}</div>}

      <div className="ims-er-stats">
        <div className="ims-er-stat">
          <p className="ims-er-stat-label">Tracked Batches</p>
          <p className="ims-er-stat-value">{metrics.totalBatches}</p>
          <p className="ims-er-stat-meta">Matching active filters</p>
        </div>
        <div className="ims-er-stat">
          <p className="ims-er-stat-label">Expired Stock</p>
          <p className="ims-er-stat-value">{metrics.expiredCount}</p>
          <p className="ims-er-stat-meta">Value: {formatINR(metrics.expiredValue)}</p>
        </div>
        <div className="ims-er-stat">
          <p className="ims-er-stat-label">Expiring ≤ 30 Days</p>
          <p className="ims-er-stat-value">{metrics.criticalCount}</p>
          <p className="ims-er-stat-meta">Value: {formatINR(metrics.criticalValue)}</p>
        </div>
        <div className="ims-er-stat">
          <p className="ims-er-stat-label">Total Value at Risk</p>
          <p className="ims-er-stat-value">{formatINR(metrics.atRiskValue)}</p>
          <p className="ims-er-stat-meta">Expired + ≤ 30 days</p>
        </div>
      </div>

      <div className="ims-er-card">
        <div className="ims-er-filters">
          <select
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            className="ims-er-select"
            aria-label="Filter by expiry bucket"
          >
            <option value="all">All Buckets</option>
            <option value="expired">Expired</option>
            <option value="critical">Expiring ≤ 30 Days</option>
            <option value="warning">Expiring ≤ 90 Days</option>
            <option value="safe">Safe (&gt; 90 Days)</option>
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="ims-er-date"
            aria-label="Expiry from date"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="ims-er-date"
            aria-label="Expiry to date"
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="ims-er-select"
            aria-label="Sort expiry items"
          >
            <option value="soonest">Soonest Expiry</option>
            <option value="value_desc">Highest Stock Value</option>
            <option value="qty_desc">Highest Qty</option>
          </select>

          <div className="ims-er-search-wrap">
            <Search size={14} className="ims-er-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, SKU, batch, supplier..."
              className="ims-er-search"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="ims-er-btn-secondary"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="ims-er-table-wrap">
          <table className="ims-er-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU / Batch</th>
                <th>Supplier</th>
                <th>Expiry Date</th>
                <th>Status</th>
                <th>Qty</th>
                <th>Stock Value</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No expiring batches match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((r) => (
                  <tr key={r.id}>
                    <td className="font-bold">{r.productName}</td>
                    <td className="ims-er-mono text-slate-600">
                      {r.sku} · {r.batchNo}
                    </td>
                    <td>{r.supplierName}</td>
                    <td className="ims-er-mono">{r.iso}</td>
                    <td>
                      <span
                        className={`ims-er-badge ${
                          r.bucket === 'expired'
                            ? 'is-expired'
                            : r.bucket === 'critical'
                              ? 'is-critical'
                              : r.bucket === 'warning'
                                ? 'is-warning'
                                : 'is-safe'
                        }`}
                      >
                        {r.bucket === 'expired'
                          ? `Expired (${Math.abs(r.daysLeft)}d)`
                          : `${r.daysLeft}d left`}
                      </span>
                    </td>
                    <td className="ims-er-mono">{r.qty}</td>
                    <td className="ims-er-mono font-bold">
                      {formatINR(r.stockValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ims-er-charts">
        <div className="ims-er-chart-box">
          <h2 className="ims-er-chart-title">
            <BarChart3 size={14} style={{ display: 'inline', marginRight: 6 }} />
            Stock Value by Expiry Bucket (Filtered)
          </h2>
          <div
            className="ims-er-svg"
            dangerouslySetInnerHTML={{ __html: buildBucketChartSvg() }}
          />
        </div>

        <div className="ims-er-chart-box">
          <h2 className="ims-er-chart-title">
            Top Expiring Batches by Value
          </h2>
          <div
            className="ims-er-svg"
            dangerouslySetInnerHTML={{ __html: buildTopRiskChartSvg() }}
          />
        </div>
      </div>

      <div className="ims-er-print-footer">
        Powered by apphivesolution.com
      </div>
    </section>
  );
}