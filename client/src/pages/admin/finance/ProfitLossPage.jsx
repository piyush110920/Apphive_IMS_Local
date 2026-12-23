import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  Search,
  Package,
} from 'lucide-react';
import '../../../styles/profit-loss.css';

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SALES_RETURNS_KEY = 'apphive_ims_sales_returns_v1';
const PURCHASE_INVOICES_KEY = 'apphive_ims_purchase_invoices_v1';
const PURCHASE_RETURNS_KEY = 'apphive_ims_purchase_returns_v1';
const SUPPLIER_PAYMENTS_KEY = 'apphive_ims_supplier_payments_v1';
const EXPENSES_KEY = 'apphive_ims_expenses_v1';
const INCOME_KEY = 'apphive_ims_income_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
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

function readCatalogProducts() {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.products) ? parsed.products : [];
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

function getFyRange(fyStartYear) {
  const start = new Date(fyStartYear, 3, 1, 0, 0, 0, 0);
  const end = new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999);
  return { start, end };
}

function getCurrentFyStartYear() {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() + 1 >= 4 ? y : y - 1;
}

export default function ProfitLossPage({ config }) {
  const [backendCfg, setBackendCfg] = useState(null);
  const [catalogProducts, setCatalogProducts] = useState(() => readCatalogProducts());
  const [salesInvoices, setSalesInvoices] = useState(() => safeReadArray(SALES_INVOICES_KEY));
  const [salesReturns, setSalesReturns] = useState(() => safeReadArray(SALES_RETURNS_KEY));
  const [purchaseInvoices, setPurchaseInvoices] = useState(() =>
    safeReadArray(PURCHASE_INVOICES_KEY)
  );
  const [purchaseReturns, setPurchaseReturns] = useState(() =>
    safeReadArray(PURCHASE_RETURNS_KEY)
  );
  const [supplierPayments, setSupplierPayments] = useState(() =>
    safeReadArray(SUPPLIER_PAYMENTS_KEY)
  );
  const [expenses, setExpenses] = useState(() => safeReadArray(EXPENSES_KEY));
  const [otherIncome, setOtherIncome] = useState(() => safeReadArray(INCOME_KEY));
  const [cashBank, setCashBank] = useState(() => safeReadArray(CASH_BANK_KEY));

  const currentFyStart = getCurrentFyStartYear();
  const [period, setPeriod] = useState(`fy-${currentFyStart}`);
  const [viewTab, setViewTab] = useState('statement'); // statement | products | breakdown | cashflow | monthly
  const [productFilter, setProductFilter] = useState('all'); // all | profit | loss
  const [productSearch, setProductSearch] = useState('');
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
      if (e.key === CATALOG_STORAGE_KEY) setCatalogProducts(readCatalogProducts());
      if (e.key === SALES_INVOICES_KEY) setSalesInvoices(safeReadArray(SALES_INVOICES_KEY));
      if (e.key === SALES_RETURNS_KEY) setSalesReturns(safeReadArray(SALES_RETURNS_KEY));
      if (e.key === PURCHASE_INVOICES_KEY)
        setPurchaseInvoices(safeReadArray(PURCHASE_INVOICES_KEY));
      if (e.key === PURCHASE_RETURNS_KEY)
        setPurchaseReturns(safeReadArray(PURCHASE_RETURNS_KEY));
      if (e.key === SUPPLIER_PAYMENTS_KEY)
        setSupplierPayments(safeReadArray(SUPPLIER_PAYMENTS_KEY));
      if (e.key === EXPENSES_KEY) setExpenses(safeReadArray(EXPENSES_KEY));
      if (e.key === INCOME_KEY) setOtherIncome(safeReadArray(INCOME_KEY));
      if (e.key === CASH_BANK_KEY) setCashBank(safeReadArray(CASH_BANK_KEY));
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
      phone: merged.phone || merged.phoneNumber || '',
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

  const inSelectedPeriod = (rawDate) => {
    if (period === 'all') return true;
    const dt = parseDocDate(rawDate);
    if (!dt) return true;

    if (period.startsWith('fy-')) {
      const startYear = Number(period.replace('fy-', ''));
      const { start, end } = getFyRange(startYear);
      return dt >= start && dt <= end;
    }

    if (period.startsWith('month-')) {
      const [, yStr, mStr] = period.split('-');
      return (
        dt.getFullYear() === Number(yStr) &&
        dt.getMonth() + 1 === Number(mStr)
      );
    }
    return true;
  };

  // Company-level Profit & Loss
  const pnl = useMemo(() => {
    const filteredSales = salesInvoices.filter((i) => inSelectedPeriod(i.createdAt));
    const filteredSalesReturns = salesReturns.filter((r) =>
      inSelectedPeriod(r.createdAt)
    );
    const filteredPurchases = purchaseInvoices.filter((p) =>
      inSelectedPeriod(p.deliveredAt || p.orderedAt || p.createdAt)
    );
    const filteredPurchaseReturns = purchaseReturns.filter((r) =>
      inSelectedPeriod(r.createdAt)
    );
    const filteredSupplierPayments = supplierPayments.filter((sp) =>
      inSelectedPeriod(sp.createdAt)
    );

    const expenseIds = new Set(expenses.map((e) => e.id));
    const filteredExpenses = expenses.filter((e) => inSelectedPeriod(e.createdAt));
    const cbExpenseDebits = cashBank.filter(
      (c) =>
        c.source === 'Expense' &&
        !(c.expenseId && expenseIds.has(c.expenseId)) &&
        inSelectedPeriod(c.createdAt)
    );

    const cbSupplierDebits = cashBank.filter(
      (c) =>
        c.type === 'debit' &&
        (String(c.source || '').toLowerCase().includes('supplier') ||
          String(c.source || '').toLowerCase().includes('purchase')) &&
        inSelectedPeriod(c.createdAt)
    );

    const incomeIds = new Set(otherIncome.map((i) => i.id));
    const filteredOtherIncome = otherIncome.filter((i) =>
      inSelectedPeriod(i.createdAt)
    );
    const cbOtherCredits = cashBank.filter(
      (c) =>
        c.type === 'credit' &&
        ![
          'Sales Billing',
          'Customer Payment',
          'Credit Settlement',
          'Purchase Return Credit',
        ].includes(c.source) &&
        !(c.incomeId && incomeIds.has(c.incomeId)) &&
        inSelectedPeriod(c.createdAt)
    );

    const grossSales = filteredSales.reduce(
      (s, i) => s + (Number(i.subtotal ?? i.totalAmount ?? 0) || 0),
      0
    );
    const salesReturnsTotal = filteredSalesReturns.reduce(
      (s, r) => s + (Number(r.totalAmount || 0) || 0),
      0
    );
    const netSales = Math.max(0, grossSales - salesReturnsTotal);

    const purchaseCogs = filteredPurchases
      .filter((p) => p.deliveryStatus !== 'cancelled')
      .reduce((s, p) => s + (Number(p.subtotal ?? p.totalAmount ?? 0) || 0), 0);
    const purchaseReturnsTotal = filteredPurchaseReturns.reduce(
      (s, r) => s + (Number(r.totalAmount || 0) || 0),
      0
    );
    const netCogs = Math.max(0, purchaseCogs - purchaseReturnsTotal);

    const supplierPaymentsFromRecords = filteredSupplierPayments.reduce((s, sp) => {
      const amt = Number(sp.amount || 0) || 0;
      return s + (sp.entryType === 'refund_from_supplier' ? -amt : amt);
    }, 0);
    const supplierPaymentsFromInvoices = filteredPurchases.reduce(
      (s, p) => s + (Number(p.paidAmount ?? p.paymentAmount ?? 0) || 0),
      0
    );
    const supplierPaymentsFromCb = cbSupplierDebits.reduce(
      (s, c) => s + (Number(c.amount || 0) || 0),
      0
    );
    const totalSupplierPayments = Math.max(
      supplierPaymentsFromRecords + supplierPaymentsFromInvoices,
      supplierPaymentsFromCb
    );

    const grossProfit = netSales - netCogs;
    const grossMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

    const expMap = new Map();
    for (const exp of filteredExpenses) {
      const cat = exp.category || 'Miscellaneous';
      expMap.set(cat, (expMap.get(cat) || 0) + (Number(exp.amount || 0) || 0));
    }
    for (const cb of cbExpenseDebits) {
      const cat = cb.source || 'Miscellaneous';
      expMap.set(cat, (expMap.get(cat) || 0) + (Number(cb.amount || 0) || 0));
    }

    const totalOperatingExpenses = Array.from(expMap.values()).reduce(
      (s, v) => s + v,
      0
    );

    const otherIncomeTotal =
      filteredOtherIncome.reduce((s, i) => s + (Number(i.amount || 0) || 0), 0) +
      cbOtherCredits.reduce((s, c) => s + (Number(c.amount || 0) || 0), 0);

    const netProfit = grossProfit - totalOperatingExpenses + otherIncomeTotal;
    const netMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

    const cashInflow = cashBank
      .filter((c) => c.type === 'credit' && inSelectedPeriod(c.createdAt))
      .reduce((s, c) => s + (Number(c.amount || 0) || 0), 0);
    const cashOutflow = cashBank
      .filter((c) => c.type !== 'credit' && inSelectedPeriod(c.createdAt))
      .reduce((s, c) => s + (Number(c.amount || 0) || 0), 0);

    const expenseBreakdown = Array.from(expMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        share:
          totalOperatingExpenses > 0
            ? (amount / totalOperatingExpenses) * 100
            : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      grossSales,
      salesReturnsTotal,
      netSales,
      purchaseCogs,
      purchaseReturnsTotal,
      netCogs,
      totalSupplierPayments,
      grossProfit,
      grossMargin,
      totalOperatingExpenses,
      otherIncomeTotal,
      netProfit,
      netMargin,
      cashInflow,
      cashOutflow,
      netCashFlow: cashInflow - cashOutflow,
      expenseBreakdown,
    };
  }, [
    salesInvoices,
    salesReturns,
    purchaseInvoices,
    purchaseReturns,
    supplierPayments,
    expenses,
    otherIncome,
    cashBank,
    period,
  ]);

  // Item-wise Product Profit & Loss (filtered by selected period)
  const productRows = useMemo(() => {
    const map = new Map();
    const unitCostMap = new Map();

    const ensure = (name, sku = '') => {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          productName: clean,
          sku: sku || 'SKU',
          soldQty: 0,
          returnedQty: 0,
          netQty: 0,
          salesRevenue: 0,
          returnAmount: 0,
          netSales: 0,
          unitCost: 0,
          cogs: 0,
          profitLoss: 0,
          marginPct: 0,
        });
      }
      return map.get(key);
    };

    for (const p of catalogProducts) {
      const entry = ensure(p.name, p.sku);
      if (!entry) continue;
      const cost = Number(p.purchasePrice ?? p.costPrice ?? p.mrp ?? 0) || 0;
      if (cost > 0) unitCostMap.set(entry.key, cost);
    }

    for (const pInv of purchaseInvoices) {
      for (const it of pInv.items || []) {
        const entry = ensure(it.productName, it.sku);
        if (!entry) continue;
        const rate = Number(it.rate ?? it.price ?? 0) || 0;
        if (rate > 0) unitCostMap.set(entry.key, rate);
      }
    }

    for (const inv of salesInvoices) {
      if (!inSelectedPeriod(inv.createdAt)) continue;
      for (const it of inv.items || []) {
        const entry = ensure(it.productName, it.sku);
        if (!entry) continue;
        const qty = (Number(it.qty) || 1) * (Number(it.packs) || 1);
        const amt =
          it.lineTotal != null
            ? Number(it.lineTotal) || 0
            : qty * (Number(it.price) || 0);
        entry.soldQty += qty;
        entry.salesRevenue += amt;
      }
    }

    for (const ret of salesReturns) {
      if (!inSelectedPeriod(ret.createdAt)) continue;
      for (const it of ret.items || []) {
        const entry = ensure(it.productName, it.sku);
        if (!entry) continue;
        const rQty = Number(it.returnQty) || 0;
        const rAmt = Number(it.amount) || 0;
        entry.returnedQty += rQty;
        entry.returnAmount += rAmt;
      }
    }

    return Array.from(map.values())
      .map((row) => {
        const netQty = Math.max(0, row.soldQty - row.returnedQty);
        const netSales = Math.max(0, row.salesRevenue - row.returnAmount);
        const unitCost = unitCostMap.get(row.key) || 0;
        const cogs = netQty * unitCost;
        const profitLoss = netSales - cogs;
        const marginPct = netSales > 0 ? (profitLoss / netSales) * 100 : 0;
        return {
          ...row,
          netQty,
          netSales,
          unitCost,
          cogs,
          profitLoss,
          marginPct,
        };
      })
      .sort((a, b) => b.profitLoss - a.profitLoss);
  }, [catalogProducts, purchaseInvoices, salesInvoices, salesReturns, period]);

  const filteredProductRows = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return productRows.filter((r) => {
      if (productFilter === 'profit' && r.profitLoss < 0) return false;
      if (productFilter === 'loss' && r.profitLoss >= 0) return false;
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q)
      );
    });
  }, [productRows, productFilter, productSearch]);

  const productTotals = useMemo(() => {
    let netSales = 0;
    let cogs = 0;
    let profitLoss = 0;
    let lossProducts = 0;
    for (const r of productRows) {
      netSales += r.netSales;
      cogs += r.cogs;
      profitLoss += r.profitLoss;
      if (r.profitLoss < 0) lossProducts += 1;
    }
    const marginPct = netSales > 0 ? (profitLoss / netSales) * 100 : 0;
    return { netSales, cogs, profitLoss, marginPct, lossProducts };
  }, [productRows]);

  const monthlyRows = useMemo(() => {
    const map = new Map();
    const ensure = (key, label) => {
      if (!map.has(key)) {
        map.set(key, {
          key,
          label,
          sales: 0,
          cogs: 0,
          supplierPaid: 0,
          expenses: 0,
          net: 0,
        });
      }
      return map.get(key);
    };

    const addBucket = (rawDate, field, amt) => {
      const dt = parseDocDate(rawDate);
      if (!dt) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
      });
      const row = ensure(key, label);
      row[field] += Number(amt || 0) || 0;
    };

    for (const inv of salesInvoices)
      addBucket(inv.createdAt, 'sales', inv.subtotal ?? inv.totalAmount);
    for (const ret of salesReturns)
      addBucket(ret.createdAt, 'sales', -(ret.totalAmount || 0));
    for (const p of purchaseInvoices)
      addBucket(
        p.deliveredAt || p.orderedAt || p.createdAt,
        'cogs',
        p.subtotal ?? p.totalAmount
      );
    for (const sp of supplierPayments)
      addBucket(sp.createdAt, 'supplierPaid', sp.amount);
    for (const exp of expenses) addBucket(exp.createdAt, 'expenses', exp.amount);

    return Array.from(map.values())
      .map((r) => ({ ...r, net: r.sales - r.cogs - r.expenses }))
      .sort((a, b) => b.key.localeCompare(a.key));
  }, [salesInvoices, salesReturns, purchaseInvoices, supplierPayments, expenses]);

  const periodLabel = useMemo(() => {
    if (period === 'all') return 'All Time';
    if (period.startsWith('fy-')) {
      const y = Number(period.replace('fy-', ''));
      return `FY ${y}-${String(y + 1).slice(-2)} (Apr 1 – Mar 31)`;
    }
    return period.replace('month-', 'Month ');
  }, [period]);

  const handleExportCsv = () => {
    let lines = [];
    let filename = `profit-and-loss-${period}-${new Date().toISOString().slice(0, 10)}.csv`;

    if (viewTab === 'products') {
      const headers = [
        'Product',
        'SKU',
        'Net Qty',
        'Net Sales',
        'Unit Cost',
        'COGS',
        'Profit / Loss',
        'Margin %',
      ];
      lines = [
        headers.join(','),
        ...filteredProductRows.map((r) =>
          [
            r.productName,
            r.sku,
            r.netQty,
            r.netSales.toFixed(2),
            r.unitCost.toFixed(2),
            r.cogs.toFixed(2),
            r.profitLoss.toFixed(2),
            r.marginPct.toFixed(1),
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
      filename = `product-profit-loss-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      lines = [
        ['Line Item', 'Amount (INR)'].join(','),
        ['Gross Sales', pnl.grossSales].join(','),
        ['Less: Sales Returns', -pnl.salesReturnsTotal].join(','),
        ['Net Sales', pnl.netSales].join(','),
        ['Purchase Invoices (COGS)', pnl.purchaseCogs].join(','),
        ['Less: Purchase Returns', -pnl.purchaseReturnsTotal].join(','),
        ['Net Cost of Goods Sold', -pnl.netCogs].join(','),
        ['Gross Profit', pnl.grossProfit].join(','),
        ['Less: Operating Expenses', -pnl.totalOperatingExpenses].join(','),
        ['Add: Other Income', pnl.otherIncomeTotal].join(','),
        ['Net Profit / Loss', pnl.netProfit].join(','),
        ['Payments to Suppliers (Cashflow)', pnl.totalSupplierPayments].join(','),
        ['Cash/Bank Inflow', pnl.cashInflow].join(','),
        ['Cash/Bank Outflow', pnl.cashOutflow].join(','),
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      viewTab === 'products'
        ? 'Exported Product Profit & Loss CSV.'
        : 'Exported Profit & Loss CSV.'
    );
  };

  const now = new Date();
  const currentMonthKey = `month-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  return (
    <section className="ims-pl-page" style={brandConfig.themeStyle}>
      <div className="ims-pl-header">
        <div>
          <h1 className="ims-pl-title">Profit &amp; Loss Statement</h1>
          <p className="ims-pl-subtitle">
            {periodLabel} · Live revenue, COGS, supplier payments, product margins, operating expenses, and net margin.
          </p>
        </div>

        <div className="ims-pl-actions">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="ims-pl-select"
            aria-label="Select financial period"
          >
            <option value={`fy-${currentFyStart}`}>
              FY {currentFyStart}-{String(currentFyStart + 1).slice(-2)} (Apr–Mar)
            </option>
            <option value={`fy-${currentFyStart - 1}`}>
              FY {currentFyStart - 1}-{String(currentFyStart).slice(-2)} (Apr–Mar)
            </option>
            <option value={currentMonthKey}>Current Month</option>
            <option value="all">All Time</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ims-pl-btn-secondary"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="ims-pl-btn-accent"
          >
            <Printer size={14} />
            <span>Print P&amp;L</span>
          </button>
        </div>
      </div>

      {toast && <div className="ims-pl-toast">{toast}</div>}

      {/* KPI Strip (switches cleanly when viewing Product P&L) */}
      {viewTab === 'products' ? (
        <div className="ims-pl-stats">
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Net Product Sales</p>
            <p className="ims-pl-stat-value">{formatINR(productTotals.netSales)}</p>
            <p className="ims-pl-stat-meta">{productRows.length} products</p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Total Cost Basis</p>
            <p className="ims-pl-stat-value">{formatINR(productTotals.cogs)}</p>
            <p className="ims-pl-stat-meta">Purchase / catalog rate</p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Product Profit / Loss</p>
            <p
              className={`ims-pl-stat-value ${
                productTotals.profitLoss >= 0 ? 'is-profit' : 'is-loss'
              }`}
            >
              {formatINR(productTotals.profitLoss)}
            </p>
            <p className="ims-pl-stat-meta">
              Loss items: {productTotals.lossProducts}
            </p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Avg. Profit Margin</p>
            <p className="ims-pl-stat-value">
              {productTotals.marginPct.toFixed(1)}%
            </p>
            <p className="ims-pl-stat-meta">Net margin ratio</p>
          </div>
        </div>
      ) : (
        <div className="ims-pl-stats">
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Net Sales</p>
            <p className="ims-pl-stat-value">{formatINR(pnl.netSales)}</p>
            <p className="ims-pl-stat-meta">
              Returns: -{formatINR(pnl.salesReturnsTotal)}
            </p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Gross Profit</p>
            <p className="ims-pl-stat-value">{formatINR(pnl.grossProfit)}</p>
            <p className="ims-pl-stat-meta">
              COGS: -{formatINR(pnl.netCogs)} · {pnl.grossMargin.toFixed(1)}%
            </p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Supplier Payments</p>
            <p className="ims-pl-stat-value">
              {formatINR(pnl.totalSupplierPayments)}
            </p>
            <p className="ims-pl-stat-meta">
              Expenses: -{formatINR(pnl.totalOperatingExpenses)}
            </p>
          </div>
          <div className="ims-pl-stat">
            <p className="ims-pl-stat-label">Net Profit / Loss</p>
            <p
              className={`ims-pl-stat-value ${
                pnl.netProfit >= 0 ? 'is-profit' : 'is-loss'
              }`}
            >
              {pnl.netProfit >= 0 ? (
                <TrendingUp size={18} style={{ display: 'inline', marginRight: 6 }} />
              ) : (
                <TrendingDown size={18} style={{ display: 'inline', marginRight: 6 }} />
              )}
              {formatINR(pnl.netProfit)}
            </p>
            <p className="ims-pl-stat-meta">
              Net Margin: {pnl.netMargin.toFixed(1)}%
            </p>
          </div>
        </div>
      )}

      {/* Tabs & Content */}
      <div className="ims-pl-card">
        <div className="ims-pl-toolbar">
          <div className="ims-pl-pills">
            {[
              { key: 'statement', label: 'P&L Statement' },
              { key: 'products', label: 'Product P&L' },
              { key: 'breakdown', label: 'Expense Breakdown' },
              { key: 'cashflow', label: 'Cash & Supplier Flow' },
              { key: 'monthly', label: 'Monthly Trend' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setViewTab(item.key)}
                className={`ims-pl-pill ${viewTab === item.key ? 'is-active' : ''}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {viewTab === 'products' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="ims-pl-pills">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'profit', label: 'In Profit' },
                  { key: 'loss', label: 'In Loss' },
                ].map((pf) => (
                  <button
                    key={pf.key}
                    type="button"
                    onClick={() => setProductFilter(pf.key)}
                    className={`ims-pl-pill ${
                      productFilter === pf.key ? 'is-active' : ''
                    }`}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Search size={14} className="text-slate-500" />
                <input
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search product or SKU..."
                  className="ims-pl-select"
                  style={{ fontWeight: 500, width: 200 }}
                />
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-500 font-semibold">
              {periodLabel}
            </span>
          )}
        </div>

        <div className="ims-pl-table-wrap">
          {viewTab === 'statement' && (
            <table className="ims-pl-table">
              <thead>
                <tr>
                  <th>Particulars</th>
                  <th style={{ textAlign: 'right' }}>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="ims-pl-row-section">
                  <td colSpan={2}>Revenue</td>
                </tr>
                <tr>
                  <td>Gross Sales</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.grossSales)}
                  </td>
                </tr>
                <tr>
                  <td>Less: Sales Returns</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    -{formatINR(pnl.salesReturnsTotal)}
                  </td>
                </tr>
                <tr className="ims-pl-row-subtotal">
                  <td>Net Sales</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.netSales)}
                  </td>
                </tr>

                <tr className="ims-pl-row-section">
                  <td colSpan={2}>Cost of Goods Sold &amp; Gross Profit</td>
                </tr>
                <tr>
                  <td>Purchase Invoices (Inward)</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.purchaseCogs)}
                  </td>
                </tr>
                <tr>
                  <td>Less: Purchase Returns (Debit Notes)</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    -{formatINR(pnl.purchaseReturnsTotal)}
                  </td>
                </tr>
                <tr className="ims-pl-row-subtotal">
                  <td>Gross Profit ({pnl.grossMargin.toFixed(1)}%)</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.grossProfit)}
                  </td>
                </tr>

                <tr className="ims-pl-row-section">
                  <td colSpan={2}>Operating Expenses &amp; Other Income</td>
                </tr>
                <tr>
                  <td>Less: Operating Expenses</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    -{formatINR(pnl.totalOperatingExpenses)}
                  </td>
                </tr>
                <tr>
                  <td>Add: Other Income</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    +{formatINR(pnl.otherIncomeTotal)}
                  </td>
                </tr>

                <tr className="ims-pl-row-final">
                  <td>
                    Net {pnl.netProfit >= 0 ? 'Profit' : 'Loss'} (
                    {pnl.netMargin.toFixed(1)}%)
                  </td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.netProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}

          {viewTab === 'products' && (
            <table className="ims-pl-table">
              <thead>
                <tr>
                  <th>Product / SKU</th>
                  <th style={{ textAlign: 'right' }}>Net Qty</th>
                  <th style={{ textAlign: 'right' }}>Net Sales</th>
                  <th style={{ textAlign: 'right' }}>Unit Cost</th>
                  <th style={{ textAlign: 'right' }}>COGS</th>
                  <th style={{ textAlign: 'right' }}>Profit / Loss</th>
                  <th style={{ textAlign: 'right' }}>Margin %</th>
                </tr>
              </thead>
              <tbody>
                {filteredProductRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-500">
                      No product profit/loss records match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredProductRows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <div className="font-bold text-slate-900">
                          <Package
                            size={13}
                            style={{
                              display: 'inline',
                              marginRight: 6,
                              verticalAlign: '-2px',
                            }}
                          />
                          {row.productName}
                        </div>
                        <div className="ims-pl-mono text-slate-500">{row.sku}</div>
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {row.netQty}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.netSales)}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.unitCost)}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.cogs)}
                      </td>
                      <td
                        className="ims-pl-mono font-bold"
                        style={{
                          textAlign: 'right',
                          color: row.profitLoss >= 0 ? '#047857' : '#b91c1c',
                        }}
                      >
                        {formatINR(row.profitLoss)}
                      </td>
                      <td
                        className="ims-pl-mono font-bold"
                        style={{
                          textAlign: 'right',
                          color: row.marginPct >= 0 ? '#047857' : '#b91c1c',
                        }}
                      >
                        {row.marginPct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {viewTab === 'breakdown' && (
            <table className="ims-pl-table">
              <thead>
                <tr>
                  <th>Expense Category</th>
                  <th>Share</th>
                  <th style={{ textAlign: 'right' }}>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                {pnl.expenseBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center py-8 text-slate-500">
                      No operating expenses recorded for this period.
                    </td>
                  </tr>
                ) : (
                  pnl.expenseBreakdown.map((row) => (
                    <tr key={row.category}>
                      <td className="font-bold">{row.category}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="ims-pl-bar-wrap">
                            <div
                              className="ims-pl-bar-fill"
                              style={{ width: `${Math.min(100, row.share)}%` }}
                            />
                          </div>
                          <span className="ims-pl-mono text-slate-600">
                            {row.share.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {viewTab === 'cashflow' && (
            <table className="ims-pl-table">
              <thead>
                <tr>
                  <th>Cash &amp; Supplier Flow Item</th>
                  <th style={{ textAlign: 'right' }}>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-bold">Cash &amp; Bank Inflow (Sales + Collections)</td>
                  <td
                    className="ims-pl-mono"
                    style={{ textAlign: 'right', color: '#047857' }}
                  >
                    +{formatINR(pnl.cashInflow)}
                  </td>
                </tr>
                <tr>
                  <td className="font-bold">Payments to Suppliers (Cash / Bank)</td>
                  <td
                    className="ims-pl-mono"
                    style={{ textAlign: 'right', color: '#b91c1c' }}
                  >
                    -{formatINR(pnl.totalSupplierPayments)}
                  </td>
                </tr>
                <tr>
                  <td className="font-bold">
                    Total Cash &amp; Bank Outflow (Incl. Refunds &amp; Expenses)
                  </td>
                  <td
                    className="ims-pl-mono"
                    style={{ textAlign: 'right', color: '#b91c1c' }}
                  >
                    -{formatINR(pnl.cashOutflow)}
                  </td>
                </tr>
                <tr className="ims-pl-row-subtotal">
                  <td>Net Cash &amp; Bank Flow</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(pnl.netCashFlow)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}

          {viewTab === 'monthly' && (
            <table className="ims-pl-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th style={{ textAlign: 'right' }}>Net Sales</th>
                  <th style={{ textAlign: 'right' }}>COGS</th>
                  <th style={{ textAlign: 'right' }}>Supplier Paid</th>
                  <th style={{ textAlign: 'right' }}>Expenses</th>
                  <th style={{ textAlign: 'right' }}>Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {monthlyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-500">
                      No dated monthly entries found yet.
                    </td>
                  </tr>
                ) : (
                  monthlyRows.map((row) => (
                    <tr key={row.key}>
                      <td className="font-bold">{row.label}</td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.sales)}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.cogs)}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.supplierPaid)}
                      </td>
                      <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                        {formatINR(row.expenses)}
                      </td>
                      <td
                        className="ims-pl-mono font-bold"
                        style={{
                          textAlign: 'right',
                          color: row.net >= 0 ? '#047857' : '#b91c1c',
                        }}
                      >
                        {formatINR(row.net)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Printable Sheet (prints active Product P&L or Statement) */}
      <div className="ims-pl-print-sheet" style={brandConfig.themeStyle}>
        <div className="ims-pl-print-head">
          <div>
            <div className="ims-pl-print-brand">{brandConfig.companyName}</div>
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
              className="ims-pl-print-logo"
            />
          )}
        </div>

        <div className="flex justify-between text-xs mb-3">
          <div>
            <strong>Statement:</strong>{' '}
            {viewTab === 'products' ? 'Product Profit & Loss' : 'Profit & Loss'}
            <br />
            <strong>Period:</strong> {periodLabel}
          </div>
          <div className="text-right">
            <strong>Generated:</strong> {new Date().toLocaleString('en-IN')}
          </div>
        </div>

        {viewTab === 'products' ? (
          <table className="ims-pl-table">
            <thead>
              <tr>
                <th>Product</th>
                <th style={{ textAlign: 'right' }}>Net Sales</th>
                <th style={{ textAlign: 'right' }}>COGS</th>
                <th style={{ textAlign: 'right' }}>Profit / Loss</th>
                <th style={{ textAlign: 'right' }}>Margin</th>
              </tr>
            </thead>
            <tbody>
              {filteredProductRows.map((row) => (
                <tr key={row.key}>
                  <td>{row.productName}</td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(row.netSales)}
                  </td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(row.cogs)}
                  </td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {formatINR(row.profitLoss)}
                  </td>
                  <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                    {row.marginPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="ims-pl-table">
            <tbody>
              <tr>
                <td>Net Sales</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  {formatINR(pnl.netSales)}
                </td>
              </tr>
              <tr>
                <td>Less: Cost of Goods Sold</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  -{formatINR(pnl.netCogs)}
                </td>
              </tr>
              <tr className="ims-pl-row-subtotal">
                <td>Gross Profit</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  {formatINR(pnl.grossProfit)}
                </td>
              </tr>
              <tr>
                <td>Less: Operating Expenses</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  -{formatINR(pnl.totalOperatingExpenses)}
                </td>
              </tr>
              <tr>
                <td>Add: Other Income</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  +{formatINR(pnl.otherIncomeTotal)}
                </td>
              </tr>
              <tr>
                <td>Payments to Suppliers (Cashflow)</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  {formatINR(pnl.totalSupplierPayments)}
                </td>
              </tr>
              <tr className="ims-pl-row-final">
                <td>Net {pnl.netProfit >= 0 ? 'Profit' : 'Loss'}</td>
                <td className="ims-pl-mono" style={{ textAlign: 'right' }}>
                  {formatINR(pnl.netProfit)}
                </td>
              </tr>
            </tbody>
          </table>
        )}

        <div className="ims-pl-print-footer">
          Powered by apphivesolution.com
        </div>
      </div>
    </section>
  );
}