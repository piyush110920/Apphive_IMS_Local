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
import '../../../styles/finance-report.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const PURCHASE_INVOICES_KEY = 'apphive_ims_purchase_invoices_v1';
const PURCHASE_RETURNS_KEY = 'apphive_ims_purchase_returns_v1';
const EXPENSES_KEY = 'apphive_ims_expenses_v1';
const INCOME_KEY = 'apphive_ims_income_v1';
const PAYROLL_STORAGE_KEY = 'apphive_ims_payroll_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const CASH_BANK_SETTINGS_KEY = 'apphive_ims_cash_bank_settings_v1';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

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

function getCurrentFyStartYear() {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() + 1 >= 4 ? y : y - 1;
}

function getFyRange(fyStartYear) {
  return {
    startIso: `${fyStartYear}-04-01`,
    endIso: `${fyStartYear + 1}-03-31`,
  };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function FinanceReportPage({ config }) {
  const currentFyStart = getCurrentFyStartYear();

  const [backendCfg, setBackendCfg] = useState(null);
  const [salesInvoices, setSalesInvoices] = useState(() =>
    safeReadJson(SALES_INVOICES_KEY, [])
  );
  const [salesReturns, setSalesReturns] = useState(() =>
    safeReadJson(SALES_RETURNS_KEY, [])
  );
  const [purchaseInvoices, setPurchaseInvoices] = useState(() =>
    safeReadJson(PURCHASE_INVOICES_KEY, [])
  );
  const [purchaseReturns, setPurchaseReturns] = useState(() =>
    safeReadJson(PURCHASE_RETURNS_KEY, [])
  );
  const [expenses, setExpenses] = useState(() => safeReadJson(EXPENSES_KEY, []));
  const [otherIncome, setOtherIncome] = useState(() => safeReadJson(INCOME_KEY, []));
  const [payrollData, setPayrollData] = useState(() =>
    safeReadJson(PAYROLL_STORAGE_KEY, { history: [] })
  );
  const [cashBank, setCashBank] = useState(() => safeReadJson(CASH_BANK_KEY, []));
  const [cbSettings, setCbSettings] = useState(() =>
    safeReadJson(CASH_BANK_SETTINGS_KEY, { acceptCash: true, acceptBank: true, banks: [] })
  );

  const [flowFilter, setFlowFilter] = useState('all'); // all | inflow | outflow
  const [modeFilter, setModeFilter] = useState('all'); // all | cash | bank
  const [cycleFilter, setCycleFilter] = useState(`fy-${currentFyStart}`); // fy-YYYY | custom | all
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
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
      if (e.key === SALES_INVOICES_KEY)
        setSalesInvoices(safeReadJson(SALES_INVOICES_KEY, []));
      if (e.key === SALES_RETURNS_KEY)
        setSalesReturns(safeReadJson(SALES_RETURNS_KEY, []));
      if (e.key === PURCHASE_INVOICES_KEY)
        setPurchaseInvoices(safeReadJson(PURCHASE_INVOICES_KEY, []));
      if (e.key === PURCHASE_RETURNS_KEY)
        setPurchaseReturns(safeReadJson(PURCHASE_RETURNS_KEY, []));
      if (e.key === EXPENSES_KEY) setExpenses(safeReadJson(EXPENSES_KEY, []));
      if (e.key === INCOME_KEY) setOtherIncome(safeReadJson(INCOME_KEY, []));
      if (e.key === PAYROLL_STORAGE_KEY)
        setPayrollData(safeReadJson(PAYROLL_STORAGE_KEY, { history: [] }));
      if (e.key === CASH_BANK_KEY) setCashBank(safeReadJson(CASH_BANK_KEY, []));
      if (e.key === CASH_BANK_SETTINGS_KEY)
        setCbSettings(
          safeReadJson(CASH_BANK_SETTINGS_KEY, {
            acceptCash: true,
            acceptBank: true,
            banks: [],
          })
        );
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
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

  const activeRange = useMemo(() => {
    if (cycleFilter === 'all') return { startIso: '', endIso: '' };
    if (cycleFilter === 'custom') return { startIso: fromDate, endIso: toDate };
    const startYear = Number(cycleFilter.replace('fy-', '')) || currentFyStart;
    return getFyRange(startYear);
  }, [cycleFilter, fromDate, toDate, currentFyStart]);

  const inRange = (iso) => {
    if (!iso) return true;
    if (activeRange.startIso && iso < activeRange.startIso) return false;
    if (activeRange.endIso && iso > activeRange.endIso) return false;
    return true;
  };

  const entries = useMemo(() => {
    const rows = [];

    const pushRow = (item) => {
      const dt = parseDocDate(item.createdAt);
      const iso = toIsoDate(dt);
      if (!inRange(iso)) return;
      rows.push({
        id: item.id,
        refNo: item.refNo || '—',
        dateLabel: item.createdAt || '—',
        ts: dt ? dt.getTime() : 0,
        category: item.category,
        party: item.party || '—',
        mode: item.mode === 'bank' ? 'bank' : 'cash',
        flow: item.flow, // 'inflow' | 'outflow'
        amount: Math.max(0, Number(item.amount || 0) || 0),
      });
    };

    for (const inv of salesInvoices) {
      pushRow({
        id: `si-${inv.id || inv.invoiceNo}`,
        refNo: inv.invoiceNo,
        createdAt: inv.createdAt,
        category: 'Sales Billing',
        party: inv.customerName || 'Walk-in Customer',
        mode: String(inv.paymentType || 'cash').toLowerCase(),
        flow: 'inflow',
        amount: inv.totalAmount ?? inv.subtotal ?? 0,
      });
    }

    for (const ret of salesReturns) {
      pushRow({
        id: `sr-${ret.id || ret.returnNo}`,
        refNo: ret.returnNo || ret.invoiceNo,
        createdAt: ret.createdAt,
        category: 'Sales Return',
        party: ret.customerName || 'Customer',
        mode: 'cash',
        flow: 'outflow',
        amount: ret.totalAmount ?? 0,
      });
    }

    for (const inc of otherIncome) {
      pushRow({
        id: `inc-${inc.id}`,
        refNo: inc.refNo || 'INC',
        createdAt: inc.createdAt,
        category: inc.category || 'Other Income',
        party: inc.source || inc.title || 'Income',
        mode: String(inc.mode || 'bank').toLowerCase(),
        flow: 'inflow',
        amount: inc.amount ?? 0,
      });
    }

    for (const pur of purchaseInvoices) {
      if (pur.deliveryStatus === 'cancelled') continue;
      pushRow({
        id: `pi-${pur.id || pur.invoiceNo}`,
        refNo: pur.invoiceNo,
        createdAt: pur.deliveredAt || pur.orderedAt || pur.createdAt,
        category: 'Purchase Invoice',
        party: pur.supplierName || 'Supplier',
        mode: String(pur.paymentMode || 'bank').toLowerCase(),
        flow: 'outflow',
        amount: pur.totalAmount ?? pur.subtotal ?? 0,
      });
    }

    for (const pret of purchaseReturns) {
      pushRow({
        id: `pr-${pret.id || pret.returnNo}`,
        refNo: pret.returnNo || pret.invoiceNo,
        createdAt: pret.createdAt,
        category: 'Purchase Return',
        party: pret.supplierName || 'Supplier',
        mode: 'bank',
        flow: 'inflow',
        amount: pret.totalAmount ?? 0,
      });
    }

    for (const exp of expenses) {
      pushRow({
        id: `exp-${exp.id}`,
        refNo: exp.refNo || 'EXP',
        createdAt: exp.createdAt,
        category: exp.category || 'Operating Expense',
        party: exp.vendorName || exp.title || 'Expense',
        mode: String(exp.mode || 'cash').toLowerCase(),
        flow: 'outflow',
        amount: exp.amount ?? 0,
      });
    }

    for (const sal of payrollData?.history || []) {
      pushRow({
        id: `sal-${sal.id}`,
        refNo: sal.refNo,
        createdAt: sal.createdAt,
        category: 'Payroll Payout',
        party: sal.employeeName || 'Employee',
        mode: String(sal.mode || 'cash').toLowerCase(),
        flow: 'outflow',
        amount: sal.finalPayable ?? 0,
      });
    }

    // Include standalone Cash & Bank ledger adjustments that are not duplicates of above
    const knownRefs = new Set(rows.map((r) => String(r.refNo || '').toUpperCase()));
    for (const cb of cashBank) {
      const refUpper = String(cb.refNo || '').toUpperCase();
      if (refUpper && knownRefs.has(refUpper)) continue;
      pushRow({
        id: `cb-${cb.id}`,
        refNo: cb.refNo || 'CB',
        createdAt: cb.createdAt,
        category: cb.source || 'Cash & Bank Entry',
        party: cb.partyName || 'Ledger',
        mode: String(cb.mode || 'cash').toLowerCase(),
        flow: cb.type === 'credit' ? 'inflow' : 'outflow',
        amount: cb.amount ?? 0,
      });
    }

    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (flowFilter !== 'all' && r.flow !== flowFilter) return false;
        if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
        if (!q) return true;
        return (
          r.refNo.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.party.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.ts - a.ts);
  }, [
    salesInvoices,
    salesReturns,
    otherIncome,
    purchaseInvoices,
    purchaseReturns,
    expenses,
    payrollData,
    cashBank,
    activeRange,
    flowFilter,
    modeFilter,
    search,
  ]);

  const metrics = useMemo(() => {
    let totalInflow = 0;
    let totalOutflow = 0;
    let cashNet = 0;
    let bankNet = 0;

    for (const r of entries) {
      const signed = r.flow === 'inflow' ? r.amount : -r.amount;
      if (r.flow === 'inflow') totalInflow += r.amount;
      else totalOutflow += r.amount;
      if (r.mode === 'bank') bankNet += signed;
      else cashNet += signed;
    }

    return {
      count: entries.length,
      totalInflow,
      totalOutflow,
      netCashflow: totalInflow - totalOutflow,
      cashNet,
      bankNet,
      banksCount: (cbSettings?.banks || []).length,
    };
  }, [entries, cbSettings]);

  const headBreakdown = useMemo(() => {
    const map = new Map();
    for (const r of entries) {
      map.set(r.category, (map.get(r.category) || 0) + r.amount);
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4);
  }, [entries]);

  const buildFlowChartSvg = () => {
    const maxVal = Math.max(metrics.totalInflow, metrics.totalOutflow, 1);
    const bars = [
      { label: 'Inflows', val: metrics.totalInflow, color: '#16a34a' },
      { label: 'Outflows', val: metrics.totalOutflow, color: '#dc2626' },
      { label: 'Cash Net', val: Math.max(0, metrics.cashNet), color: '#d97706' },
      { label: 'Bank Net', val: Math.max(0, metrics.bankNet), color: '#2563eb' },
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

  const buildHeadChartSvg = () => {
    if (!headBreakdown.length) {
      return `<svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg"><text x="260" y="95" text-anchor="middle" font-size="12" fill="#64748b">No finance entries in selected filter</text></svg>`;
    }
    const maxVal = Math.max(...headBreakdown.map((c) => c.amount), 1);
    return `
      <svg viewBox="0 0 520 180" width="100%" height="180" xmlns="http://www.w3.org/2000/svg">
        ${headBreakdown
          .map((c, i) => {
            const y = 20 + i * 38;
            const barW = Math.max(8, (c.amount / maxVal) * 240);
            return `
              <text x="12" y="${y + 16}" font-size="11.5" font-weight="700" fill="#0f172a">${escapeHtml(
                c.category.slice(0, 22)
              )}</text>
              <rect x="180" y="${y + 2}" width="${barW}" height="20" rx="5" fill="${
                i === 0 ? brandConfig.primaryColor : brandConfig.accentColor
              }" />
              <text x="${188 + barW}" y="${y + 16}" font-size="11" font-weight="700" fill="#334155">${escapeHtml(
                formatINR(c.amount)
              )}</text>
            `;
          })
          .join('')}
      </svg>
    `;
  };

  const buildReportHtml = ({ autoPrint = false } = {}) => {
    const filterSummary = [
      `Cycle: ${cycleFilter.toUpperCase()}`,
      `Flow: ${flowFilter.toUpperCase()}`,
      `Mode: ${modeFilter.toUpperCase()}`,
      search.trim() ? `Search: "${search.trim()}"` : null,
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
  <title>Finance Report - ${escapeHtml(brandConfig.companyName)}</title>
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
      <div style="font-weight:900;color:${brandConfig.primaryColor};font-size:13px;">FINANCE REPORT</div>
      <div>${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
    </div>
  </div>
  <div class="meta"><strong>Active Filters:</strong> ${escapeHtml(filterSummary)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-l">Total Inflows</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.totalInflow)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Total Outflows</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.totalOutflow)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Net Cashflow</div><div class="kpi-v">${escapeHtml(
      formatINR(metrics.netCashflow)
    )}</div></div>
    <div class="kpi"><div class="kpi-l">Cash / Bank Net</div><div class="kpi-v">${escapeHtml(
      `${formatINR(metrics.cashNet)} / ${formatINR(metrics.bankNet)}`
    )}</div></div>
  </div>
  <div class="charts">
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Cashflow &amp; Channel Summary</div>${buildFlowChartSvg()}</div>
    <div class="chart"><div style="font-weight:800;font-size:11.5px;margin-bottom:6px;">Top Finance Heads</div>${buildHeadChartSvg()}</div>
  </div>
  <table>
    <thead>
      <tr><th>Ref No.</th><th>Date</th><th>Category</th><th>Party</th><th>Mode</th><th>Flow</th><th>Amount</th></tr>
    </thead>
    <tbody>
      ${entries
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.refNo)}</td><td>${escapeHtml(
              r.dateLabel
            )}</td><td>${escapeHtml(r.category)}</td><td>${escapeHtml(
              r.party
            )}</td><td>${escapeHtml(r.mode.toUpperCase())}</td><td>${escapeHtml(
              r.flow.toUpperCase()
            )}</td><td><strong>${r.flow === 'inflow' ? '+' : '-'}${escapeHtml(
              formatINR(r.amount)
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
    showToast('Opened Finance Report PDF sheet with logo, address, phone & graphs.');
  };

  const handleDownloadReportWithGraphs = () => {
    const html = buildReportHtml({ autoPrint: false });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-report-${cycleFilter}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded filtered Finance Report with graphs.');
  };

  const handleExportCsv = () => {
    const headers = ['Ref No', 'Date', 'Category', 'Party', 'Mode', 'Flow', 'Amount'];
    const lines = [
      headers.join(','),
      ...entries.map((r) =>
        [
          r.refNo,
          r.dateLabel,
          r.category,
          r.party,
          r.mode.toUpperCase(),
          r.flow.toUpperCase(),
          r.flow === 'inflow' ? r.amount : -r.amount,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${entries.length} finance row(s).`);
  };

  const resetFilters = () => {
    setFlowFilter('all');
    setModeFilter('all');
    setCycleFilter(`fy-${currentFyStart}`);
    setFromDate('');
    setToDate('');
    setSearch('');
  };

  return (
    <section className="ims-fr-page" style={brandConfig.themeStyle}>
      <div className="ims-fr-header">
        <div>
          <h1 className="ims-fr-title">Finance Report</h1>
          <p className="ims-fr-subtitle">
            {brandConfig.companyName} · {brandConfig.address} · {brandConfig.phone}
          </p>
        </div>

        <div className="ims-fr-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-fr-btn-secondary"
          >
            <FileSpreadsheet size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReportWithGraphs}
            className="ims-fr-btn-secondary"
          >
            <Download size={14} />
            <span>HTML + Graphs</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="ims-fr-btn-primary"
          >
            <FileDown size={14} />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="ims-fr-btn-accent"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-fr-toast">{toast}</div>}

      <div className="ims-fr-stats">
        <div className="ims-fr-stat">
          <p className="ims-fr-stat-label">Total Inflows</p>
          <p className="ims-fr-stat-value is-pos">
            +{formatINR(metrics.totalInflow)}
          </p>
          <p className="ims-fr-stat-meta">Sales, income &amp; credits</p>
        </div>
        <div className="ims-fr-stat">
          <p className="ims-fr-stat-label">Total Outflows</p>
          <p className="ims-fr-stat-value is-neg">
            -{formatINR(metrics.totalOutflow)}
          </p>
          <p className="ims-fr-stat-meta">Purchases, expenses &amp; payroll</p>
        </div>
        <div className="ims-fr-stat">
          <p className="ims-fr-stat-label">Net Cashflow</p>
          <p
            className={`ims-fr-stat-value ${
              metrics.netCashflow >= 0 ? 'is-pos' : 'is-neg'
            }`}
          >
            {formatINR(metrics.netCashflow)}
          </p>
          <p className="ims-fr-stat-meta">{metrics.count} ledger entries</p>
        </div>
        <div className="ims-fr-stat">
          <p className="ims-fr-stat-label">Cash / Bank Net</p>
          <p className="ims-fr-stat-value">{formatINR(metrics.cashNet)}</p>
          <p className="ims-fr-stat-meta">
            Bank Net: {formatINR(metrics.bankNet)} ({metrics.banksCount} banks)
          </p>
        </div>
      </div>

      <div className="ims-fr-card">
        <div className="ims-fr-filters">
          <select
            value={cycleFilter}
            onChange={(e) => setCycleFilter(e.target.value)}
            className="ims-fr-select"
            aria-label="Financial cycle"
          >
            <option value={`fy-${currentFyStart}`}>
              FY {currentFyStart}-{String(currentFyStart + 1).slice(-2)} (Apr–Mar)
            </option>
            <option value={`fy-${currentFyStart - 1}`}>
              FY {currentFyStart - 1}-{String(currentFyStart).slice(-2)} (Apr–Mar)
            </option>
            <option value="custom">Custom Dates</option>
            <option value="all">All Time</option>
          </select>

          <select
            value={flowFilter}
            onChange={(e) => setFlowFilter(e.target.value)}
            className="ims-fr-select"
            aria-label="Flow filter"
          >
            <option value="all">All Flows</option>
            <option value="inflow">Inflows Only</option>
            <option value="outflow">Outflows Only</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="ims-fr-select"
            aria-label="Payment mode filter"
          >
            <option value="all">Cash &amp; Bank</option>
            <option value="cash">Cash Only</option>
            <option value="bank">Bank Only</option>
          </select>

          {cycleFilter === 'custom' && (
            <>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="ims-fr-date"
                aria-label="From date"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="ims-fr-date"
                aria-label="To date"
              />
            </>
          )}

          <div className="ims-fr-search-wrap">
            <Search size={14} className="ims-fr-search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, category, party..."
              className="ims-fr-search"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="ims-fr-btn-secondary"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="ims-fr-table-wrap">
          <table className="ims-fr-table">
            <thead>
              <tr>
                <th>Ref No.</th>
                <th>Date</th>
                <th>Category</th>
                <th>Party</th>
                <th>Mode</th>
                <th>Flow</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    No finance entries match the selected filters.
                  </td>
                </tr>
              ) : (
                entries.map((r) => (
                  <tr key={r.id}>
                    <td className="ims-fr-mono">{r.refNo}</td>
                    <td className="text-xs text-slate-600">{r.dateLabel}</td>
                    <td className="font-bold">{r.category}</td>
                    <td>{r.party}</td>
                    <td>
                      <span
                        className={`ims-fr-badge ${
                          r.mode === 'bank' ? 'is-bank' : 'is-cash'
                        }`}
                      >
                        {r.mode}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`ims-fr-badge ${
                          r.flow === 'inflow' ? 'is-inflow' : 'is-outflow'
                        }`}
                      >
                        {r.flow}
                      </span>
                    </td>
                    <td className="ims-fr-mono font-bold">
                      {r.flow === 'inflow' ? '+' : '-'}
                      {formatINR(r.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ims-fr-charts">
        <div className="ims-fr-chart-box">
          <h2 className="ims-fr-chart-title">
            <BarChart3 size={14} style={{ display: 'inline', marginRight: 6 }} />
            Cashflow &amp; Channel Summary (Filtered)
          </h2>
          <div
            className="ims-fr-svg"
            dangerouslySetInnerHTML={{ __html: buildFlowChartSvg() }}
          />
        </div>

        <div className="ims-fr-chart-box">
          <h2 className="ims-fr-chart-title">
            Top Finance Heads
          </h2>
          <div
            className="ims-fr-svg"
            dangerouslySetInnerHTML={{ __html: buildHeadChartSvg() }}
          />
        </div>
      </div>

      <div className="ims-fr-print-footer">
        Powered by apphivesolution.com
      </div>
    </section>
  );
}