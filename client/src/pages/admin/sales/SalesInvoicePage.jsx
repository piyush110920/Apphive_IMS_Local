import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Eye,
  Printer,
  Trash2,
  Download,
  Plus,
  X,
  Wallet,
  Landmark,
  CreditCard,
} from 'lucide-react';
import '../../../styles/sales-invoice.css';

const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const CUSTOMER_CREDITS_KEY = 'apphive_ims_customer_credits_v1';
const PRINT_LAYOUT_KEY = 'apphive_ims_print_layout_v1';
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

function computeInvoiceSaved(inv) {
  if (!inv) return 0;
  if (inv.totalSaved != null) return Number(inv.totalSaved) || 0;
  return (inv.items || []).reduce((sum, it) => {
    const gross = (Number(it.qty) || 1) * (Number(it.packs) || 1) * (Number(it.price) || 0);
    const discAmt =
      it.discAmt != null
        ? Number(it.discAmt)
        : it.discountType === '₹'
          ? Math.min(gross, Number(it.discount) || 0)
          : (gross * (Number(it.discount) || 0)) / 100;
    return sum + (Number.isFinite(discAmt) ? discAmt : 0);
  }, 0);
}

function getCustomerCreditBalance(customerName, customerId) {
  const credits = safeReadArray(CUSTOMER_CREDITS_KEY);
  const nameKey = String(customerName || '').trim().toLowerCase();
  return credits.reduce((sum, entry) => {
    const sameId = customerId && entry.customerId && entry.customerId === customerId;
    const sameName =
      nameKey &&
      String(entry.customerName || '').trim().toLowerCase() === nameKey;
    if (!sameId && !sameName) return sum;
    if (entry.status === 'closed' || entry.status === 'paid') return sum;
    return sum + (Number(entry.balanceDue ?? entry.amount ?? 0) || 0);
  }, 0);
}

export default function SalesInvoicePage({ config }) {
  const navigate = useNavigate();

  const [backendCfg, setBackendCfg] = useState(null);
  const [invoices, setInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));

  const [paymentFilter, setPaymentFilter] = useState('all'); // all | cash | bank | credit
  const [layoutFilter, setLayoutFilter] = useState('all'); // all | a4 | a5 | thermal
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [printLayout, setPrintLayout] = useState(() => {
    try {
      const saved = localStorage.getItem(PRINT_LAYOUT_KEY);
      return ['a4', 'a5', 'thermal'].includes(saved) ? saved : 'a5';
    } catch {
      return 'a5';
    }
  });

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
      if (e.key === SALES_INVOICES_KEY) {
        setInvoices(safeReadArray(SALES_INVOICES_KEY));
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
      phone:
        merged.phone ||
        merged.phoneNumber ||
        merged.contactNumber ||
        merged.mobile ||
        '',
      gstin: merged.gstin || '',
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

  const persistInvoices = (next) => {
    setInvoices(next);
    try {
      localStorage.setItem(SALES_INVOICES_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const mode = String(inv.paymentType || 'cash').toLowerCase();
      const layout = String(inv.printLayout || 'a5').toLowerCase();

      if (paymentFilter !== 'all' && mode !== paymentFilter) return false;
      if (layoutFilter !== 'all' && layout !== layoutFilter) return false;
      if (!q) return true;

      return (
        String(inv.invoiceNo || '').toLowerCase().includes(q) ||
        String(inv.customerName || '').toLowerCase().includes(q) ||
        String(inv.customer?.phone || '').toLowerCase().includes(q) ||
        String(inv.customer?.gstin || '').toLowerCase().includes(q) ||
        (inv.items || []).some((it) =>
          String(it.productName || '').toLowerCase().includes(q)
        )
      );
    });
  }, [invoices, paymentFilter, layoutFilter, search]);

  const stats = useMemo(() => {
    let totalSales = 0;
    let collected = 0;
    let creditSales = 0;

    for (const inv of invoices) {
      const amt = Number(inv.totalAmount || 0) || 0;
      totalSales += amt;
      if (String(inv.paymentType || '').toLowerCase() === 'credit') {
        creditSales += amt;
      } else {
        collected += amt;
      }
    }

    return {
      count: invoices.length,
      totalSales,
      collected,
      creditSales,
    };
  }, [invoices]);

  const handlePrintInvoice = (inv, layoutOverride) => {
    const layout = layoutOverride || inv.printLayout || printLayout || 'a5';
    setPrintLayout(layout);
    try {
      localStorage.setItem(PRINT_LAYOUT_KEY, layout);
    } catch {
      // Ignore
    }
    setSelectedInvoice(inv);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleDeleteInvoice = (id) => {
    persistInvoices(invoices.filter((i) => i.id !== id));
    if (selectedInvoice?.id === id) setSelectedInvoice(null);
    showToast('Sales invoice deleted.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Invoice No',
      'Date',
      'Customer',
      'GSTIN',
      'Payment Type',
      'Payment Account',
      'Layout',
      'Items',
      'Subtotal',
      'GST',
      'Total',
    ];
    const lines = [headers.join(',')];

    for (const inv of filteredInvoices) {
      const row = [
        inv.invoiceNo,
        inv.createdAt,
        inv.customerName,
        inv.customer?.gstin || '',
        inv.paymentType || 'cash',
        inv.paymentAccount || '',
        inv.printLayout || 'a5',
        (inv.items || []).length,
        inv.subtotal ?? 0,
        inv.gstAmount ?? 0,
        inv.totalAmount ?? 0,
      ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`);
      lines.push(row.join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredInvoices.length} sales invoice(s).`);
  };

  const renderPaymentBadge = (inv) => {
    const mode = String(inv.paymentType || 'cash').toLowerCase();
    if (mode === 'bank') {
      return (
        <span className="ims-si-badge is-bank">
          <Landmark size={12} />
          <span>Bank</span>
        </span>
      );
    }
    if (mode === 'credit') {
      return (
        <span className="ims-si-badge is-credit">
          <CreditCard size={12} />
          <span>Credit</span>
        </span>
      );
    }
    return (
      <span className="ims-si-badge is-cash">
        <Wallet size={12} />
        <span>Cash</span>
      </span>
    );
  };

  const printTarget = selectedInvoice || filteredInvoices[0] || null;
  const activePrintLayout = printTarget?.printLayout || printLayout || 'a5';
  const printTotalSaved = computeInvoiceSaved(printTarget);
  const printCreditAmount =
    printTarget?.customerCreditAmount != null
      ? Number(printTarget.customerCreditAmount) || 0
      : getCustomerCreditBalance(
          printTarget?.customerName,
          printTarget?.customer?.id
        );

  return (
    <section className="ims-si-page" style={brandConfig.themeStyle}>
      <div className="ims-si-header">
        <div>
          <h1 className="ims-si-title">Sales Invoices</h1>
          <p className="ims-si-subtitle">
            Complete sales billing history with payment mode, GST summary, detail view, and layout reprinting.
          </p>
        </div>

        <div className="ims-si-actions">
          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-si-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/sales/billing')}
            className="ims-si-btn-accent"
          >
            <Plus size={15} />
            <span>New Bill</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-si-toast">{toast}</div>}

      <div className="ims-si-stats">
        <div className="ims-si-stat">
          <p className="ims-si-stat-label">Total Invoices</p>
          <p className="ims-si-stat-value">{stats.count}</p>
        </div>
        <div className="ims-si-stat">
          <p className="ims-si-stat-label">Total Sales Value</p>
          <p className="ims-si-stat-value">{formatINR(stats.totalSales)}</p>
        </div>
        <div className="ims-si-stat">
          <p className="ims-si-stat-label">Cash &amp; Bank Collected</p>
          <p className="ims-si-stat-value">{formatINR(stats.collected)}</p>
        </div>
        <div className="ims-si-stat">
          <p className="ims-si-stat-label">Credit Sales</p>
          <p className="ims-si-stat-value">{formatINR(stats.creditSales)}</p>
        </div>
      </div>

      <div className="ims-si-card">
        <div className="ims-si-toolbar">
          <div className="ims-si-pills">
            {[
              { key: 'all', label: 'All' },
              { key: 'cash', label: 'Cash' },
              { key: 'bank', label: 'Bank' },
              { key: 'credit', label: 'Credit' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPaymentFilter(tab.key)}
                className={`ims-si-pill ${paymentFilter === tab.key ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ims-si-filters">
            <select
              value={layoutFilter}
              onChange={(e) => setLayoutFilter(e.target.value)}
              className="ims-si-select"
              aria-label="Filter by print layout"
            >
              <option value="all">All Layouts</option>
              <option value="a4">A4 Full Page</option>
              <option value="a5">Half A4 (A5)</option>
              <option value="thermal">Thermal 80mm</option>
            </select>

            <div className="ims-si-search-wrap">
              <Search size={14} className="ims-si-search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search INV, customer, item..."
                className="ims-si-search"
              />
            </div>
          </div>
        </div>

        <div className="ims-si-table-wrap">
          <table className="ims-si-table">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Date &amp; User</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Payment</th>
                <th>Layout</th>
                <th>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    No sales invoices match the current filter.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="ims-si-mono">{inv.invoiceNo}</td>
                    <td>
                      <div className="text-xs font-semibold text-slate-800">
                        {inv.createdAt || '—'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.createdBy || 'Admin'}
                      </div>
                    </td>
                    <td>
                      <div className="font-bold text-slate-900">
                        {inv.customerName || 'Walk-in Customer'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.customer?.phone || inv.customer?.gstin || '—'}
                      </div>
                    </td>
                    <td className="font-semibold">
                      {(inv.items || []).length} items
                    </td>
                    <td>
                      {renderPaymentBadge(inv)}
                      {inv.paymentAccount && (
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          {inv.paymentAccount}
                        </div>
                      )}
                    </td>
                    <td className="ims-si-mono uppercase text-slate-600">
                      {inv.printLayout || 'a5'}
                    </td>
                    <td>
                      <div className="font-extrabold text-slate-900">
                        {formatINR(inv.totalAmount)}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        GST {formatINR(inv.gstAmount)}
                      </div>
                    </td>
                    <td>
                      <div className="ims-si-row-actions">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="ims-si-icon-btn"
                          title="Inspect Invoice"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintInvoice(inv)}
                          className="ims-si-icon-btn"
                          title="Print Invoice"
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(inv.id)}
                          className="ims-si-icon-btn is-danger"
                          title="Delete Invoice"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <div
          className="ims-si-modal-backdrop"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            className="ims-si-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-si-modal-head">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 m-0">
                  Invoice {selectedInvoice.invoiceNo}
                </h2>
                <div className="text-xs text-slate-500 mt-0.5">
                  {selectedInvoice.createdAt} · By {selectedInvoice.createdBy || 'Admin'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="ims-si-icon-btn"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ims-si-meta-grid">
              <div className="ims-si-meta-box">
                <div className="ims-si-meta-label">Customer</div>
                <div className="ims-si-meta-val">
                  {selectedInvoice.customerName || 'Walk-in Customer'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {selectedInvoice.customer?.phone || '—'}
                </div>
              </div>

              <div className="ims-si-meta-box">
                <div className="ims-si-meta-label">Payment Mode</div>
                <div className="ims-si-meta-val">
                  {selectedInvoice.paymentAccount ||
                    String(selectedInvoice.paymentType || 'cash').toUpperCase()}
                </div>
              </div>

              <div className="ims-si-meta-box">
                <div className="ims-si-meta-label">GST / Tax Details</div>
                <div className="ims-si-meta-val">
                  {selectedInvoice.customer?.gstin || 'Unregistered'}
                </div>
              </div>
            </div>

            <div className="ims-si-table-wrap">
              <table className="ims-si-table">
                <thead>
                  <tr>
                    <th>Item / SKU</th>
                    <th>HSN</th>
                    <th>Batch / Exp</th>
                    <th>Qty</th>
                    <th>Rate</th>
                    <th>GST</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedInvoice.items || []).map((it) => (
                    <tr key={it.id || it.productName}>
                      <td>
                        <div className="font-bold text-slate-900">{it.productName}</div>
                        <div className="ims-si-mono text-slate-500">{it.sku}</div>
                      </td>
                      <td className="ims-si-mono">{it.hsn || '-'}</td>
                      <td className="text-xs text-slate-600">
                        {it.batchNo || '—'} · {it.expiryDate || '—'}
                      </td>
                      <td className="font-semibold">
                        {(Number(it.qty) || 1) * (Number(it.packs) || 1)} {it.unit || 'pcs'}
                      </td>
                      <td>{formatINR(it.price)}</td>
                      <td>{it.gstRate ?? 0}%</td>
                      <td className="font-bold">{formatINR(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ims-si-modal-footer">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={printLayout}
                  onChange={(e) => setPrintLayout(e.target.value)}
                  className="ims-si-select"
                  aria-label="Reprint layout"
                >
                  <option value="a4">A4 Full Page</option>
                  <option value="a5">Half A4 (A5)</option>
                  <option value="thermal">Thermal 80mm</option>
                </select>
                <button
                  type="button"
                  onClick={() => handlePrintInvoice(selectedInvoice, printLayout)}
                  className="ims-si-btn-accent"
                >
                  <Printer size={14} />
                  <span>Print ({printLayout.toUpperCase()})</span>
                </button>
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-500">
                  Subtotal: {formatINR(selectedInvoice.subtotal)} · GST:{' '}
                  {formatINR(selectedInvoice.gstAmount)}
                </div>
                <div className="text-base font-black text-slate-900">
                  Total: {formatINR(selectedInvoice.totalAmount)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Backend-Themed Printable Sales Invoice Sheet */}
      {printTarget && (
        <div
          className={`ims-si-print-sheet is-${activePrintLayout}`}
          style={brandConfig.themeStyle}
        >
          {/* Top: Logo, Company Name, Address, Phone Number */}
          <div className="ims-si-print-brand-bar">
            <div>
              <div className="ims-si-print-brand-name">
                {brandConfig.companyName}
              </div>
              <div className="text-xs text-slate-600">{brandConfig.address}</div>
              {brandConfig.phone && (
                <div className="text-xs text-slate-700">Ph: {brandConfig.phone}</div>
              )}
              {brandConfig.gstin && (
                <div className="text-xs font-mono">GSTIN: {brandConfig.gstin}</div>
              )}
            </div>
            {brandConfig.logoUrl && (
              <img
                src={brandConfig.logoUrl}
                alt={brandConfig.companyName}
                className="ims-si-print-logo"
              />
            )}
          </div>

          <div className="flex justify-between text-xs mb-2">
            <div>
              <strong>Invoice:</strong> {printTarget.invoiceNo}
              <br />
              <strong>Customer:</strong> {printTarget.customerName || 'Walk-in Customer'}
            </div>
            <div className="text-right">
              <strong>Date:</strong> {printTarget.createdAt}
              <br />
              <strong>Payment:</strong>{' '}
              {printTarget.paymentAccount ||
                String(printTarget.paymentType || 'cash').toUpperCase()}
            </div>
          </div>

          <table className="ims-si-print-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>GST</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {(printTarget.items || []).map((it) => (
                <tr key={it.id || it.productName}>
                  <td>{it.productName}</td>
                  <td>{(Number(it.qty) || 1) * (Number(it.packs) || 1)}</td>
                  <td>{formatINR(it.price)}</td>
                  <td>{it.gstRate ?? 0}%</td>
                  <td>{formatINR(it.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="text-right text-sm font-black mt-2">
            Total: {formatINR(printTarget.totalAmount)}
          </div>

          {/* Remarks */}
          {printTarget.notes && (
            <pre className="text-[11px] text-slate-600 whitespace-pre-wrap mt-3">
              {printTarget.notes}
            </pre>
          )}

          {/* Bottom Footer: Total Saved, Your Credit Amount, Thank You, Powered by */}
          <div className="mt-3 pt-2 border-t border-dashed border-slate-400 text-xs space-y-1">
            <div className="flex justify-between font-semibold">
              <span>Total Saved:</span>
              <span>{formatINR(printTotalSaved)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Your Credit Amount:</span>
              <span>{formatINR(printCreditAmount)}</span>
            </div>
            <div className="text-center font-bold text-xs pt-2">
              Thank-you!
            </div>
            <div className="text-center text-[7px] text-slate-500 pt-0.5">
              Powered by apphivesolution.com
            </div>
          </div>
        </div>
      )}
    </section>
  );
}