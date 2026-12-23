import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Search, FileSpreadsheet } from 'lucide-react';
import '../../../styles/gst-report.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const PURCHASE_INVOICES_KEY = 'apphive_ims_purchase_invoices_v1';
const PURCHASE_RETURNS_KEY = 'apphive_ims_purchase_returns_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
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

function getCurrentFyLabel() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= 4 ? `FY ${y}-${String(y + 1).slice(-2)}` : `FY ${y - 1}-${String(y).slice(-2)}`;
}

function splitGst(totalGst, isInterState = false) {
  const g = Number(totalGst || 0) || 0;
  if (isInterState) {
    return { cgst: 0, sgst: 0, igst: Math.round(g * 100) / 100 };
  }
  const half = Math.round((g / 2) * 100) / 100;
  return { cgst: half, sgst: Math.round((g - half) * 100) / 100, igst: 0 };
}

export default function GstReportPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [salesInvoices, setSalesInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));
  const [purchaseInvoices, setPurchaseInvoices] = useState(() =>
    safeReadArray(PURCHASE_INVOICES_KEY)
  );
  const [purchaseReturns, setPurchaseReturns] = useState(() =>
    safeReadArray(PURCHASE_RETURNS_KEY)
  );
  const [salesReturns, setSalesReturns] = useState(() => safeReadArray(SALES_RETURNS_KEY));

  const [tab, setTab] = useState('gstr1'); // gstr1 | itc | hsn | gstr3b
  const [supplyType, setSupplyType] = useState('all'); // all | intra | inter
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
      if (e.key === SALES_INVOICES_KEY) setSalesInvoices(safeReadArray(SALES_INVOICES_KEY));
      if (e.key === PURCHASE_INVOICES_KEY)
        setPurchaseInvoices(safeReadArray(PURCHASE_INVOICES_KEY));
      if (e.key === PURCHASE_RETURNS_KEY)
        setPurchaseReturns(safeReadArray(PURCHASE_RETURNS_KEY));
      if (e.key === SALES_RETURNS_KEY) setSalesReturns(safeReadArray(SALES_RETURNS_KEY));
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
    const homeStateCode = String(merged.gstStateCode || '27').trim();
    return {
      companyName:
        merged.companyName ||
        merged.brandName ||
        merged.businessName ||
        'Apphive IMS Local',
      logoUrl: merged.logoUrl || merged.brandLogo || merged.logo || '',
      address: merged.address || 'Nagpur, Maharashtra, India',
      phone: merged.phone || merged.phoneNumber || '',
      gstin: merged.gstin || '',
      homeStateCode,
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

  const isInterStateDoc = (gstin) => {
    const clean = String(gstin || '').trim();
    if (clean.length < 2) return false;
    return clean.slice(0, 2) !== brandConfig.homeStateCode;
  };

  // GSTR-1 Outward Rows
  const gstr1Rows = useMemo(() => {
    return salesInvoices
      .map((inv) => {
        const partyGstin = inv.customer?.gstin || '';
        const inter = isInterStateDoc(partyGstin);
        const taxable = Number(inv.subtotal ?? 0) || 0;
        const gst = Number(inv.gstAmount ?? 0) || 0;
        const total = Number(inv.totalAmount ?? taxable + gst) || 0;
        const taxSplit = splitGst(gst, inter);
        const avgRate =
          taxable > 0 ? Math.round(((gst / taxable) * 100) * 10) / 10 : 0;

        return {
          id: inv.id,
          docNo: inv.invoiceNo,
          date: inv.createdAt || '—',
          partyName: inv.customerName || 'Walk-in Customer',
          gstin: partyGstin || 'URP',
          supply: inter ? 'inter' : 'intra',
          gstRate: avgRate,
          taxable,
          ...taxSplit,
          total,
        };
      })
      .filter((r) => {
        if (supplyType !== 'all' && r.supply !== supplyType) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          String(r.docNo).toLowerCase().includes(q) ||
          String(r.partyName).toLowerCase().includes(q) ||
          String(r.gstin).toLowerCase().includes(q)
        );
      });
  }, [salesInvoices, supplyType, search, brandConfig.homeStateCode]);

  // GSTR-2B / ITC Inward Rows
  const itcRows = useMemo(() => {
    return purchaseInvoices
      .map((inv) => {
        const partyGstin = inv.supplierGstin || '';
        const inter = isInterStateDoc(partyGstin);
        const taxable = Number(inv.subtotal ?? 0) || 0;
        const gst = Number(inv.gstAmount ?? 0) || 0;
        const total = Number(inv.totalAmount ?? taxable + gst) || 0;
        const taxSplit = splitGst(gst, inter);

        return {
          id: inv.id,
          docNo: inv.invoiceNo,
          date: inv.deliveredAt || inv.orderedAt || '—',
          partyName: inv.supplierName || 'Supplier',
          gstin: partyGstin || '—',
          status: inv.deliveryStatus === 'delivered' ? 'ITC Eligible' : 'Pending',
          supply: inter ? 'inter' : 'intra',
          taxable,
          ...taxSplit,
          total,
        };
      })
      .filter((r) => {
        if (supplyType !== 'all' && r.supply !== supplyType) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          String(r.docNo).toLowerCase().includes(q) ||
          String(r.partyName).toLowerCase().includes(q) ||
          String(r.gstin).toLowerCase().includes(q)
        );
      });
  }, [purchaseInvoices, supplyType, search, brandConfig.homeStateCode]);

  // HSN Summary Rows (Sales + Purchase items)
  const hsnRows = useMemo(() => {
    const map = new Map();

    for (const inv of salesInvoices) {
      for (const it of inv.items || []) {
        const hsn = String(it.hsn || '9999').trim() || '9999';
        const qty = (Number(it.qty) || 1) * (Number(it.packs) || 1);
        const taxable =
          it.taxable != null
            ? Number(it.taxable) || 0
            : qty * (Number(it.price) || 0);
        const gstRate = Number(it.gstRate || 0) || 0;
        const gstAmt = (taxable * gstRate) / 100;

        if (!map.has(hsn)) {
          map.set(hsn, {
            hsn,
            description: it.productName || 'Item',
            uqc: it.unit || 'PCS',
            qty: 0,
            taxable: 0,
            gstAmt: 0,
            total: 0,
          });
        }
        const entry = map.get(hsn);
        entry.qty += qty;
        entry.taxable += taxable;
        entry.gstAmt += gstAmt;
        entry.total += taxable + gstAmt;
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter((r) => {
      if (!q) return true;
      return (
        r.hsn.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  }, [salesInvoices, search]);

  // Summary KPIs
  const summary = useMemo(() => {
    const outputTax = salesInvoices.reduce(
      (s, i) => s + (Number(i.gstAmount || 0) || 0),
      0
    );
    const salesReturnTax = salesReturns.reduce((s, r) => {
      const items = r.items || [];
      const docTax = items.reduce((acc, it) => {
        const rate = Number(it.gstRate || 0) || 0;
        const amt = Number(it.amount || 0) || 0;
        return acc + (rate > 0 ? amt - amt / (1 + rate / 100) : 0);
      }, 0);
      return s + docTax;
    }, 0);

    const itcAvailable = purchaseInvoices
      .filter((i) => i.deliveryStatus === 'delivered')
      .reduce((s, i) => s + (Number(i.gstAmount || 0) || 0), 0);

    const purchaseReturnReversal = purchaseReturns.reduce((s, r) => {
      const items = r.items || [];
      const docTax = items.reduce((acc, it) => {
        const rate = Number(it.gstRate || 0) || 0;
        const amt = Number(it.amount || 0) || 0;
        return acc + (rate > 0 ? amt - amt / (1 + rate / 100) : 0);
      }, 0);
      return s + docTax;
    }, 0);

    const netOutputTax = Math.max(0, outputTax - salesReturnTax);
    const netItc = Math.max(0, itcAvailable - purchaseReturnReversal);
    const netPayable = netOutputTax - netItc;

    return {
      outputTax,
      salesReturnTax,
      netOutputTax,
      itcAvailable,
      purchaseReturnReversal,
      netItc,
      netPayable,
    };
  }, [salesInvoices, salesReturns, purchaseInvoices, purchaseReturns]);

  const handleDownloadCsv = () => {
    let headers = [];
    let lines = [];

    if (tab === 'itc') {
      headers = [
        'Invoice No',
        'Date',
        'Supplier',
        'GSTIN',
        'Status',
        'Taxable',
        'CGST',
        'SGST',
        'IGST',
        'Total',
      ];
      lines = [
        headers.join(','),
        ...itcRows.map((r) =>
          [
            r.docNo,
            r.date,
            r.partyName,
            r.gstin,
            r.status,
            r.taxable,
            r.cgst,
            r.sgst,
            r.igst,
            r.total,
          ]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
    } else if (tab === 'hsn') {
      headers = ['HSN', 'Description', 'UQC', 'Qty', 'Taxable', 'GST Amount', 'Total'];
      lines = [
        headers.join(','),
        ...hsnRows.map((r) =>
          [r.hsn, r.description, r.uqc, r.qty, r.taxable, r.gstAmt, r.total]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
    } else {
      headers = [
        'Invoice No',
        'Date',
        'Customer',
        'GSTIN',
        'Supply',
        'Taxable',
        'CGST',
        'SGST',
        'IGST',
        'Total',
      ];
      lines = [
        headers.join(','),
        ...gstr1Rows.map((r) =>
          [
            r.docNo,
            r.date,
            r.partyName,
            r.gstin,
            r.supply.toUpperCase(),
            r.taxable,
            r.cgst,
            r.sgst,
            r.igst,
            r.total,
          ]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gst-report-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${tab.toUpperCase()} CSV report.`);
  };

  const handlePrint = () => {
    window.print();
  };

  const fyLabel = getCurrentFyLabel();

  return (
    <section className="ims-gst-page" style={brandConfig.themeStyle}>
      <div className="ims-gst-header">
        <div>
          <h1 className="ims-gst-title">GST Report ({fyLabel})</h1>
          <p className="ims-gst-subtitle">
            Output Tax (GSTR-1), Input Tax Credit (GSTR-2B), HSN summary, and Net GST Payable (GSTR-3B).
          </p>
        </div>

        <div className="ims-gst-actions">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="ims-gst-btn-secondary"
          >
            <Download size={14} />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="ims-gst-btn-accent"
          >
            <Printer size={14} />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-gst-toast">{toast}</div>}

      {/* KPI Strip */}
      <div className="ims-gst-stats">
        <div className="ims-gst-stat">
          <p className="ims-gst-stat-label">Output Tax (Sales)</p>
          <p className="ims-gst-stat-value is-out">
            {formatINR(summary.netOutputTax)}
          </p>
          <p className="ims-gst-stat-meta">
            After return reversal: -{formatINR(summary.salesReturnTax)}
          </p>
        </div>
        <div className="ims-gst-stat">
          <p className="ims-gst-stat-label">Input Tax Credit (ITC)</p>
          <p className="ims-gst-stat-value is-itc">
            {formatINR(summary.netItc)}
          </p>
          <p className="ims-gst-stat-meta">
            Purchase return adj.: -{formatINR(summary.purchaseReturnReversal)}
          </p>
        </div>
        <div className="ims-gst-stat">
          <p className="ims-gst-stat-label">Net GST Payable</p>
          <p className="ims-gst-stat-value is-net">
            {formatINR(Math.max(0, summary.netPayable))}
          </p>
          <p className="ims-gst-stat-meta">
            {summary.netPayable < 0
              ? `Carry-forward ITC: ${formatINR(Math.abs(summary.netPayable))}`
              : 'GSTR-3B liability'}
          </p>
        </div>
        <div className="ims-gst-stat">
          <p className="ims-gst-stat-label">HSN Codes</p>
          <p className="ims-gst-stat-value">{hsnRows.length}</p>
          <p className="ims-gst-stat-meta">
            {brandConfig.gstin ? `GSTIN: ${brandConfig.gstin}` : 'Configure GSTIN'}
          </p>
        </div>
      </div>

      {/* Report Tabs & Tables */}
      <div className="ims-gst-card">
        <div className="ims-gst-toolbar">
          <div className="ims-gst-pills">
            {[
              { key: 'gstr1', label: 'GSTR-1 (Sales)' },
              { key: 'itc', label: 'GSTR-2B (Purchase ITC)' },
              { key: 'hsn', label: 'HSN Summary' },
              { key: 'gstr3b', label: 'GSTR-3B Net Summary' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`ims-gst-pill ${tab === item.key ? 'is-active' : ''}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="ims-gst-filters">
            {(tab === 'gstr1' || tab === 'itc') && (
              <select
                value={supplyType}
                onChange={(e) => setSupplyType(e.target.value)}
                className="ims-gst-select"
              >
                <option value="all">All Supplies</option>
                <option value="intra">Intra-State (CGST+SGST)</option>
                <option value="inter">Inter-State (IGST)</option>
              </select>
            )}

            <div className="ims-gst-search-wrap">
              <Search size={14} className="ims-gst-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice, party, HSN..."
                className="ims-gst-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-gst-table-wrap">
          {tab === 'gstr1' && (
            <table className="ims-gst-table">
              <thead>
                <tr>
                  <th>Invoice No.</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>GSTIN</th>
                  <th>Type</th>
                  <th>Taxable</th>
                  <th>CGST</th>
                  <th>SGST</th>
                  <th>IGST</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {gstr1Rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-8 text-slate-500">
                      No outward sales invoices for this filter.
                    </td>
                  </tr>
                ) : (
                  gstr1Rows.map((r) => (
                    <tr key={r.id}>
                      <td className="ims-gst-mono">{r.docNo}</td>
                      <td className="text-xs text-slate-600">{r.date}</td>
                      <td className="font-bold">{r.partyName}</td>
                      <td className="ims-gst-mono">{r.gstin}</td>
                      <td>
                        <span className="ims-gst-badge">
                          {r.supply === 'inter' ? 'IGST' : 'CGST+SGST'}
                        </span>
                      </td>
                      <td className="ims-gst-mono">{formatINR(r.taxable)}</td>
                      <td className="ims-gst-mono">{formatINR(r.cgst)}</td>
                      <td className="ims-gst-mono">{formatINR(r.sgst)}</td>
                      <td className="ims-gst-mono">{formatINR(r.igst)}</td>
                      <td className="ims-gst-mono font-bold">{formatINR(r.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'itc' && (
            <table className="ims-gst-table">
              <thead>
                <tr>
                  <th>Purchase Inv</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>GSTIN</th>
                  <th>Eligibility</th>
                  <th>Taxable</th>
                  <th>CGST</th>
                  <th>SGST</th>
                  <th>IGST</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {itcRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-8 text-slate-500">
                      No inward purchase invoices for this filter.
                    </td>
                  </tr>
                ) : (
                  itcRows.map((r) => (
                    <tr key={r.id}>
                      <td className="ims-gst-mono">{r.docNo}</td>
                      <td className="text-xs text-slate-600">{r.date}</td>
                      <td className="font-bold">{r.partyName}</td>
                      <td className="ims-gst-mono">{r.gstin}</td>
                      <td>
                        <span className="ims-gst-badge">{r.status}</span>
                      </td>
                      <td className="ims-gst-mono">{formatINR(r.taxable)}</td>
                      <td className="ims-gst-mono">{formatINR(r.cgst)}</td>
                      <td className="ims-gst-mono">{formatINR(r.sgst)}</td>
                      <td className="ims-gst-mono">{formatINR(r.igst)}</td>
                      <td className="ims-gst-mono font-bold">{formatINR(r.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'hsn' && (
            <table className="ims-gst-table">
              <thead>
                <tr>
                  <th>HSN Code</th>
                  <th>Description</th>
                  <th>UQC</th>
                  <th>Qty</th>
                  <th>Taxable Value</th>
                  <th>GST Amount</th>
                  <th>Total Value</th>
                </tr>
              </thead>
              <tbody>
                {hsnRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-500">
                      No HSN line items recorded yet.
                    </td>
                  </tr>
                ) : (
                  hsnRows.map((r) => (
                    <tr key={r.hsn}>
                      <td className="ims-gst-mono">{r.hsn}</td>
                      <td className="font-bold">{r.description}</td>
                      <td className="ims-gst-mono">{r.uqc}</td>
                      <td className="ims-gst-mono">{r.qty}</td>
                      <td className="ims-gst-mono">{formatINR(r.taxable)}</td>
                      <td className="ims-gst-mono">{formatINR(r.gstAmt)}</td>
                      <td className="ims-gst-mono font-bold">{formatINR(r.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'gstr3b' && (
            <table className="ims-gst-table">
              <thead>
                <tr>
                  <th>Particulars</th>
                  <th>Gross Tax</th>
                  <th>Return Adjustment</th>
                  <th>Net Tax</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-bold">Outward Tax Liability (Sales)</td>
                  <td className="ims-gst-mono">{formatINR(summary.outputTax)}</td>
                  <td className="ims-gst-mono">-{formatINR(summary.salesReturnTax)}</td>
                  <td className="ims-gst-mono font-bold">
                    {formatINR(summary.netOutputTax)}
                  </td>
                </tr>
                <tr>
                  <td className="font-bold">Eligible Input Tax Credit (Purchases)</td>
                  <td className="ims-gst-mono">{formatINR(summary.itcAvailable)}</td>
                  <td className="ims-gst-mono">
                    -{formatINR(summary.purchaseReturnReversal)}
                  </td>
                  <td className="ims-gst-mono font-bold">
                    -{formatINR(summary.netItc)}
                  </td>
                </tr>
                <tr>
                  <td className="font-extrabold">Net Cash GST Payable</td>
                  <td className="ims-gst-mono">—</td>
                  <td className="ims-gst-mono">—</td>
                  <td className="ims-gst-mono font-extrabold">
                    {formatINR(Math.max(0, summary.netPayable))}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Printable GST Report Sheet */}
      <div className="ims-gst-print-sheet" style={brandConfig.themeStyle}>
        <div className="ims-gst-print-head">
          <div>
            <div className="ims-gst-print-brand">{brandConfig.companyName}</div>
            <div className="text-xs text-slate-600">{brandConfig.address}</div>
            {brandConfig.gstin && (
              <div className="text-xs font-mono">GSTIN: {brandConfig.gstin}</div>
            )}
          </div>
          {brandConfig.logoUrl && (
            <img
              src={brandConfig.logoUrl}
              alt={brandConfig.companyName}
              className="ims-gst-print-logo"
            />
          )}
        </div>

        <div className="flex justify-between text-xs mb-2">
          <div>
            <strong>Report:</strong> GST Report ({tab.toUpperCase()})
            <br />
            <strong>Period:</strong> {fyLabel}
          </div>
          <div className="text-right">
            <strong>Generated:</strong> {new Date().toLocaleString('en-IN')}
          </div>
        </div>

        <table className="ims-gst-print-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Output Tax (After Sales Returns)</td>
              <td>{formatINR(summary.netOutputTax)}</td>
            </tr>
            <tr>
              <td>Input Tax Credit (After Purchase Returns)</td>
              <td>{formatINR(summary.netItc)}</td>
            </tr>
            <tr>
              <td>Net GST Payable</td>
              <td>{formatINR(Math.max(0, summary.netPayable))}</td>
            </tr>
          </tbody>
        </table>

        <div className="ims-gst-print-footer">
          <FileSpreadsheet size={12} style={{ display: 'inline', marginRight: 4 }} />
          Powered by apphivesolution.com
        </div>
      </div>
    </section>
  );
}