import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Wallet,
  Landmark,
  CreditCard,
  Barcode,
  UserPlus,
  X,
  Save,
  Printer,
  Usb,
} from 'lucide-react';
import '../../../styles/billing.css';

const CATALOG_STORAGE_KEY = 'apphive_ims_catalog_v1';
const CUSTOMERS_STORAGE_KEY = 'apphive_ims_customers_v1';
const SALES_INVOICES_KEY = 'apphive_ims_sales_invoices_v1';
const SALES_BATCHES_KEY = 'apphive_ims_sales_batches_v1';
const CUSTOMER_CREDITS_KEY = 'apphive_ims_customer_credits_v1';
const CASH_BANK_KEY = 'apphive_ims_cash_bank_v1';
const PRINT_LAYOUT_KEY = 'apphive_ims_print_layout_v1';
const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';
const CONFIG_STORAGE_KEY = 'apphive_ims_config_v1';
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

const PRINT_LAYOUTS = [
  { key: 'a4', label: 'A4 Full Page', meta: 'Standard invoice sheet' },
  { key: 'a5', label: 'Half A4 (A5)', meta: 'Compact counter invoice' },
  { key: 'thermal', label: 'Thermal 80mm', meta: 'POS receipt roll' },
];

function generateInvoiceNumber() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `INV-${y}${m}${d}-${rand}`;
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

function appendBillingLog(docNo, title, detail, actor) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [
      {
        id: `n-${Date.now()}`,
        type: 'sales',
        docNo,
        title,
        detail,
        createdBy: actor,
        time: 'Just now',
        read: false,
        to: '/admin/sales/sales-invoice',
      },
      ...(Array.isArray(list) ? list : []),
    ];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
  } catch {
    // Ignore
  }
}

function calcLineTotals(cleanQty, cleanPacks, cleanRate, cleanDisc, discType, gstRate) {
  const gross = cleanQty * cleanPacks * cleanRate;
  const discAmt =
    discType === '₹' ? Math.min(gross, cleanDisc) : (gross * cleanDisc) / 100;
  const taxable = Math.max(0, gross - discAmt);
  const gstAmt = (taxable * gstRate) / 100;
  return {
    discAmt: Math.round(discAmt * 100) / 100,
    taxable: Math.round(taxable * 100) / 100,
    gstAmt: Math.round(gstAmt * 100) / 100,
    lineTotal: Math.round((taxable + gstAmt) * 100) / 100,
  };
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

export default function BillingPage({ config, session }) {
  const actor = session?.username || 'Admin';
  const suggestRef = useRef(null);
  const barcodeInputRef = useRef(null);
  const scanBufferRef = useRef({ value: '', lastAt: 0 });
  const serialPortRef = useRef(null);
  const serialReaderRef = useRef(null);

  const [backendCfg, setBackendCfg] = useState(null);
  const [catalogProducts, setCatalogProducts] = useState(() => {
    try {
      const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return Array.isArray(parsed.products) ? parsed.products : [];
    } catch {
      return [];
    }
  });

  const [customers, setCustomers] = useState(() => safeReadArray(CUSTOMERS_STORAGE_KEY));
  const [step, setStep] = useState(1); // 1 = Items, 2 = Customer & Payment
  const [invoiceNo, setInvoiceNo] = useState(() => generateInvoiceNumber());
  const [toast, setToast] = useState('');

  // Barcode scanner controls
  const [barcodeScan, setBarcodeScan] = useState('');
  const [scannerArmed, setScannerArmed] = useState(true);
  const [serialConnected, setSerialConnected] = useState(false);

  // Quick product row builder
  const [prodQuery, setProdQuery] = useState('');
  const [pickedProduct, setPickedProduct] = useState(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [unit, setUnit] = useState('pcs');
  const [packs, setPacks] = useState(1);
  const [price, setPrice] = useState(0);
  const [qty, setQty] = useState(1);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('%');
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNo, setBatchNo] = useState('');

  const [items, setItems] = useState([]);
  const [notes, setNotes] = useState(
    '1. Goods once sold will not be returned or exchanged.\n2. Warranty strictly covered as per manufacturer policies.'
  );

  // Single customer lookup column
  const [customerQuery, setCustomerQuery] = useState('');
  const [matchedCustomer, setMatchedCustomer] = useState(null);
  const [paymentType, setPaymentType] = useState('cash'); // 'cash' | 'bank' | 'credit'
  const [bankAccount, setBankAccount] = useState('Axis Bank (Nagpur HQ)');

  // Persisted print layout (inline below Payment Type)
  const [printLayout, setPrintLayout] = useState(() => {
    try {
      const saved = localStorage.getItem(PRINT_LAYOUT_KEY);
      return ['a4', 'a5', 'thermal'].includes(saved) ? saved : 'a5';
    } catch {
      return 'a5';
    }
  });

  // Pending action after inline Add Customer popup ('save' | 'save_print')
  const [pendingSubmitMode, setPendingSubmitMode] = useState(null);
  const [addCustomerModalOpen, setAddCustomerModalOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    gstin: '',
  });

  const [lastCompletedBill, setLastCompletedBill] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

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
            try {
              const prev = readLocalConfig();
              localStorage.setItem(
                CONFIG_STORAGE_KEY,
                JSON.stringify({ ...prev, ...cfgObj })
              );
            } catch {
              // Ignore
            }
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
        try {
          const parsed = JSON.parse(localStorage.getItem(CATALOG_STORAGE_KEY) || '{}');
          if (Array.isArray(parsed.products)) setCatalogProducts(parsed.products);
        } catch {
          // Ignore
        }
      }
      if (e.key === CUSTOMERS_STORAGE_KEY) {
        setCustomers(safeReadArray(CUSTOMERS_STORAGE_KEY));
      }
    };
    const onOutside = (e) => {
      if (suggestRef.current && !suggestRef.current.contains(e.target)) {
        setSuggestOpen(false);
      }
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('mousedown', onOutside);
    };
  }, []);

  useEffect(() => {
    return () => {
      (async () => {
        try {
          await serialReaderRef.current?.cancel?.();
          await serialPortRef.current?.close?.();
        } catch {
          // Ignore
        }
      })();
    };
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

  const addOrIncrementProduct = useCallback(
    (prod, fallbackName = '') => {
      const name = (prod?.name || fallbackName || '').trim();
      if (!name) return;

      const cleanQty = Math.max(1, Number(qty) || 1);
      const cleanPacks = Math.max(1, Number(packs) || 1);
      const cleanRate = Math.max(0, Number(price) || 0);
      const cleanDisc = Math.max(0, Number(discount) || 0);
      const gstRate = Number(prod?.gstRate ?? 0) || 0;

      setItems((prev) => {
        const idx = prev.findIndex(
          (row) =>
            (prod?.id && row.productId === prod.id) ||
            (prod?.sku && row.sku && row.sku.toLowerCase() === prod.sku.toLowerCase())
        );

        if (idx >= 0) {
          const existing = prev[idx];
          const nextQty = existing.qty + cleanQty;
          const rate = cleanRate > 0 ? cleanRate : existing.price;
          const calc = calcLineTotals(
            nextQty,
            existing.packs,
            rate,
            existing.discount,
            existing.discountType,
            existing.gstRate
          );
          const copy = [...prev];
          copy[idx] = { ...existing, qty: nextQty, price: rate, ...calc };
          return copy;
        }

        const calc = calcLineTotals(
          cleanQty,
          cleanPacks,
          cleanRate,
          cleanDisc,
          discountType,
          gstRate
        );
        return [
          ...prev,
          {
            id: `bi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            productId: prod?.id || '',
            sku: prod?.sku || 'SKU-POS',
            barcode: prod?.barcode || '',
            hsn: prod?.hsn || '-',
            productName: name,
            unit,
            packs: cleanPacks,
            qty: cleanQty,
            price: cleanRate,
            discount: cleanDisc,
            discountType,
            gstRate,
            ...calc,
            batchNo: batchNo.trim().toUpperCase(),
            expiryDate,
          },
        ];
      });
    },
    [batchNo, discount, discountType, expiryDate, packs, price, qty, unit]
  );

  const handleBarcodeMatch = useCallback(
    (rawCode) => {
      const code = String(rawCode || '').trim().toLowerCase();
      if (!code) return false;
      const match = catalogProducts.find(
        (p) =>
          String(p.barcode || '').trim().toLowerCase() === code ||
          String(p.sku || '').trim().toLowerCase() === code
      );
      if (!match) {
        showToast(`No catalog product found for barcode/SKU "${rawCode.trim()}".`);
        return false;
      }
      addOrIncrementProduct(match);
      setBarcodeScan('');
      showToast(`Scanned: ${match.name} (${match.sku})`);
      return true;
    },
    [addOrIncrementProduct, catalogProducts, showToast]
  );

  // Rapid HID hardware scanner listener
  useEffect(() => {
    if (step !== 1 || !scannerArmed) return;
    const onKeyDown = (e) => {
      const target = e.target;
      const isOtherInput =
        target &&
        target !== barcodeInputRef.current &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isOtherInput) return;

      const now = Date.now();
      if (e.key === 'Enter') {
        if (scanBufferRef.current.value.length >= 4) {
          e.preventDefault();
          handleBarcodeMatch(scanBufferRef.current.value);
        }
        scanBufferRef.current = { value: '', lastAt: 0 };
        return;
      }
      if (e.key.length === 1) {
        const elapsed = now - scanBufferRef.current.lastAt;
        scanBufferRef.current = {
          value: elapsed < 90 ? scanBufferRef.current.value + e.key : e.key,
          lastAt: now,
        };
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBarcodeMatch, scannerArmed, step]);

  // Optional Web Serial USB-COM barcode scanner bridge
  const handleToggleSerialScanner = async () => {
    if (serialConnected) {
      try {
        await serialReaderRef.current?.cancel?.();
        await serialPortRef.current?.close?.();
      } catch {
        // Ignore
      }
      setSerialConnected(false);
      showToast('Disconnected serial barcode scanner.');
      return;
    }

    if (!('serial' in navigator)) {
      showToast('Web Serial not supported in this browser; use HID scan input.');
      barcodeInputRef.current?.focus();
      return;
    }

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      serialPortRef.current = port;
      setSerialConnected(true);
      showToast('Connected serial barcode scanner.');

      const decoder = new TextDecoder();
      let buffer = '';
      while (port.readable) {
        const reader = port.readable.getReader();
        serialReaderRef.current = reader;
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split(/[\r\n]+/);
            buffer = parts.pop() || '';
            for (const code of parts) {
              if (code.trim()) handleBarcodeMatch(code.trim());
            }
          }
        } finally {
          reader.releaseLock();
        }
      }
    } catch {
      setSerialConnected(false);
      showToast('Serial scanner connection cancelled or unavailable.');
    }
  };

  const productSuggestions = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    if (!q) return catalogProducts.slice(0, 20);
    const prefix = [];
    const sub = [];
    for (const p of catalogProducts) {
      const n = String(p.name || '').toLowerCase();
      const s = String(p.sku || '').toLowerCase();
      const b = String(p.barcode || '').toLowerCase();
      if (n.startsWith(q) || s.startsWith(q) || b.startsWith(q)) prefix.push(p);
      else if (n.includes(q) || s.includes(q) || b.includes(q)) sub.push(p);
      if (prefix.length >= 30) break;
    }
    return [...prefix, ...sub].slice(0, 30);
  }, [catalogProducts, prodQuery]);

  const handleAddItem = (e) => {
    e?.preventDefault?.();
    const name = (prodQuery.trim() || pickedProduct?.name || '').trim();
    if (!name) return;

    addOrIncrementProduct(pickedProduct, name);
    setProdQuery('');
    setPickedProduct(null);
    setQty(1);
    setPacks(1);
    setPrice(0);
    setDiscount(0);
    setBatchNo('');
    setExpiryDate('');
    setSuggestOpen(false);
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let totalSaved = 0;
    let gstAmount = 0;
    let grandTotal = 0;
    for (const it of items) {
      const gross = (Number(it.qty) || 1) * (Number(it.packs) || 1) * (Number(it.price) || 0);
      const discAmt =
        it.discAmt != null
          ? Number(it.discAmt)
          : it.discountType === '₹'
            ? Math.min(gross, Number(it.discount) || 0)
            : (gross * (Number(it.discount) || 0)) / 100;
      totalSaved += discAmt;
      subtotal += Number(it.taxable || 0);
      gstAmount += Number(it.gstAmt || 0);
      grandTotal += Number(it.lineTotal || 0);
    }
    return {
      totalSaved: Math.round(totalSaved * 100) / 100,
      subtotal: Math.round(subtotal * 100) / 100,
      gstAmount: Math.round(gstAmount * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  }, [items]);

  const findCustomerMatch = (text) => {
    const q = String(text || '').trim().toLowerCase();
    if (!q) return null;
    return (
      customers.find(
        (c) =>
          String(c.name || '').toLowerCase() === q ||
          String(c.phone || '').toLowerCase() === q ||
          String(c.email || '').toLowerCase() === q
      ) || null
    );
  };

  const handleCustomerLookupChange = (val) => {
    setCustomerQuery(val);
    setMatchedCustomer(findCustomerMatch(val));
  };

  const openAddCustomerPopup = (prefillName, mode) => {
    setPendingSubmitMode(mode);
    setNewCustomerForm({
      name: prefillName || customerQuery.trim(),
      phone: '',
      email: '',
      address: '',
      gstin: '',
    });
    setAddCustomerModalOpen(true);
  };

  const handleSelectPrintLayout = (nextLayout) => {
    setPrintLayout(nextLayout);
    try {
      localStorage.setItem(PRINT_LAYOUT_KEY, nextLayout);
    } catch {
      // Ignore
    }
  };

  const commitBill = (customerObj, shouldPrint) => {
    const nowLabel = new Date().toLocaleString('en-IN');
    const priorCredit = getCustomerCreditBalance(customerObj.name, customerObj.id);
    const updatedCreditAmount =
      paymentType === 'credit'
        ? Math.round((priorCredit + totals.grandTotal) * 100) / 100
        : Math.round(priorCredit * 100) / 100;

    const billRecord = {
      id: `bill-${Date.now()}`,
      invoiceNo,
      createdAt: nowLabel,
      createdBy: actor,
      customer: customerObj,
      customerName: customerObj.name,
      paymentType,
      paymentAccount:
        paymentType === 'bank'
          ? `Bank · ${bankAccount.trim() || 'Primary Bank'}`
          : paymentType === 'credit'
            ? `Credit Account (${customerObj.name})`
            : 'Cash Drawer',
      printLayout,
      totalSaved: totals.totalSaved,
      customerCreditAmount: updatedCreditAmount,
      subtotal: totals.subtotal,
      gstAmount: totals.gstAmount,
      totalAmount: totals.grandTotal,
      notes,
      items,
    };

    const existingInvoices = safeReadArray(SALES_INVOICES_KEY);
    localStorage.setItem(
      SALES_INVOICES_KEY,
      JSON.stringify([billRecord, ...existingInvoices])
    );

    const expiryRows = items
      .filter((it) => it.expiryDate)
      .map((it, idx) => ({
        id: `sales-batch-${invoiceNo}-${idx}-${Date.now()}`,
        invoiceNo,
        sku: it.sku,
        productName: it.productName,
        category: 'Sales Billing',
        batchNo: it.batchNo || `B-${idx + 1}`,
        expiryDate: it.expiryDate,
        qty: it.qty * it.packs,
        rate: it.price,
        addedBy: actor,
        source: 'Sales Billing',
      }));
    if (expiryRows.length) {
      const existingBatches = safeReadArray(SALES_BATCHES_KEY);
      localStorage.setItem(
        SALES_BATCHES_KEY,
        JSON.stringify([...expiryRows, ...existingBatches])
      );
    }

    if (paymentType === 'credit') {
      const existingCredits = safeReadArray(CUSTOMER_CREDITS_KEY);
      localStorage.setItem(
        CUSTOMER_CREDITS_KEY,
        JSON.stringify([
          {
            id: `cc-${Date.now()}`,
            invoiceNo,
            customerId: customerObj.id,
            customerName: customerObj.name,
            amount: totals.grandTotal,
            balanceDue: totals.grandTotal,
            createdAt: nowLabel,
            createdBy: actor,
            status: 'open',
          },
          ...existingCredits,
        ])
      );
    } else {
      const existingCashBank = safeReadArray(CASH_BANK_KEY);
      localStorage.setItem(
        CASH_BANK_KEY,
        JSON.stringify([
          {
            id: `cb-${Date.now()}`,
            type: 'credit',
            source: 'Sales Billing',
            refNo: invoiceNo,
            partyName: customerObj.name,
            mode: paymentType,
            account: billRecord.paymentAccount,
            amount: totals.grandTotal,
            createdAt: nowLabel,
            createdBy: actor,
          },
          ...existingCashBank,
        ])
      );
    }

    appendBillingLog(
      invoiceNo,
      `Bill ${invoiceNo} ${shouldPrint ? 'saved & printed' : 'saved'} (${paymentType.toUpperCase()})`,
      `${customerObj.name} · ${formatINR(totals.grandTotal)} · ${printLayout.toUpperCase()}`,
      actor
    );

    setLastCompletedBill(billRecord);

    const finishReset = () => {
      setItems([]);
      setCustomerQuery('');
      setMatchedCustomer(null);
      setInvoiceNo(generateInvoiceNumber());
      setStep(1);
      showToast(
        shouldPrint
          ? `Saved ${billRecord.invoiceNo} & printed (${printLayout.toUpperCase()}).`
          : `Saved ${billRecord.invoiceNo}.`
      );
    };

    if (shouldPrint) {
      setTimeout(() => {
        window.print();
        finishReset();
      }, 80);
    } else {
      finishReset();
    }
  };

  const handleSaveCustomerPopup = (e) => {
    e.preventDefault();
    const cleanName = newCustomerForm.name.trim();
    if (!cleanName) return;

    const created = {
      id: `cus-${Date.now()}`,
      name: cleanName,
      phone: newCustomerForm.phone.trim(),
      email: newCustomerForm.email.trim(),
      address: newCustomerForm.address.trim(),
      gstin: newCustomerForm.gstin.trim().toUpperCase(),
      source: 'manual',
    };

    const nextCustomers = [created, ...customers];
    setCustomers(nextCustomers);
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(nextCustomers));
    } catch {
      // Ignore
    }

    setCustomerQuery(created.name);
    setMatchedCustomer(created);
    setAddCustomerModalOpen(false);
    commitBill(created, pendingSubmitMode === 'save_print');
    setPendingSubmitMode(null);
  };

  const handleFinalize = (shouldPrint) => {
    if (!items.length) {
      showToast('Add at least one item before saving.');
      return;
    }

    const cleanCustomer = customerQuery.trim();
    if (!cleanCustomer) {
      showToast('Enter customer name/lookup first.');
      return;
    }

    const found = matchedCustomer || findCustomerMatch(cleanCustomer);
    const mode = shouldPrint ? 'save_print' : 'save';
    if (!found) {
      openAddCustomerPopup(cleanCustomer, mode);
      return;
    }

    setMatchedCustomer(found);
    commitBill(found, shouldPrint);
  };

  const activeBillForPrint = lastCompletedBill || {
    invoiceNo,
    createdAt: new Date().toLocaleString('en-IN'),
    customerName: customerQuery || 'Walk-in Customer',
    paymentType,
    paymentAccount:
      paymentType === 'bank'
        ? `Bank · ${bankAccount}`
        : paymentType === 'credit'
          ? `Credit Account (${customerQuery || 'Customer'})`
          : 'Cash Drawer',
    items,
    totalSaved: totals.totalSaved,
    customerCreditAmount:
      getCustomerCreditBalance(customerQuery, matchedCustomer?.id) +
      (paymentType === 'credit' ? totals.grandTotal : 0),
    subtotal: totals.subtotal,
    gstAmount: totals.gstAmount,
    totalAmount: totals.grandTotal,
    notes,
  };

  return (
    <section className="ims-bil-page" style={brandConfig.themeStyle}>
      <div className="ims-bil-header">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="ims-bil-title">Point of Sale / Commercial Billing</h1>
          <span className="ims-bil-inv-chip">{invoiceNo}</span>
        </div>

        <div className="ims-bil-stepper">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`ims-bil-step ${step === 1 ? 'is-active' : ''}`}
          >
            1. Items ({items.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!items.length) {
                showToast('Add at least one item first.');
                return;
              }
              setStep(2);
            }}
            className={`ims-bil-step ${step === 2 ? 'is-active' : ''}`}
          >
            2. Customer &amp; Payment
          </button>
        </div>
      </div>

      {toast && <div className="ims-bil-toast">{toast}</div>}

      {step === 1 ? (
        <div className="ims-bil-card">
          <div className="ims-bil-card-head">
            <h2 className="ims-bil-card-title">Quick Product Selection &amp; Barcode Scan</h2>
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleBarcodeMatch(barcodeScan);
                }}
                className="flex items-center gap-2"
              >
                <Barcode size={16} className="text-slate-600" />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  value={barcodeScan}
                  onChange={(e) => setBarcodeScan(e.target.value)}
                  placeholder="Scan barcode / SKU + Enter..."
                  className="ims-bil-scan-input"
                />
                <button
                  type="submit"
                  className="ims-bil-btn-secondary"
                  style={{ height: 34 }}
                >
                  Scan
                </button>
              </form>

              <button
                type="button"
                onClick={() => setScannerArmed((v) => !v)}
                className={`ims-bil-pay-chip ${scannerArmed ? 'is-active' : ''}`}
                style={{ height: 34 }}
              >
                <span>{scannerArmed ? 'HID Armed' : 'HID Off'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSerialScanner}
                className={`ims-bil-pay-chip ${serialConnected ? 'is-active' : ''}`}
                style={{ height: 34 }}
              >
                <Usb size={13} />
                <span>{serialConnected ? 'Serial On' : 'Serial Port'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleAddItem} className="ims-bil-quick-grid">
            <div className="ims-bil-field" ref={suggestRef}>
              <label>Product Description / Barcode *</label>
              <input
                type="text"
                required
                value={prodQuery}
                onFocus={() => setSuggestOpen(true)}
                onChange={(e) => {
                  setProdQuery(e.target.value);
                  setPickedProduct(null);
                  setSuggestOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !pickedProduct && prodQuery.trim()) {
                    if (handleBarcodeMatch(prodQuery)) {
                      e.preventDefault();
                      setProdQuery('');
                      setSuggestOpen(false);
                    }
                  }
                }}
                placeholder="Search product, SKU, or scan barcode..."
                autoComplete="off"
              />
              {suggestOpen && productSuggestions.length > 0 && (
                <div className="ims-bil-suggest">
                  {productSuggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPickedProduct(p);
                        setProdQuery(p.name);
                        setSuggestOpen(false);
                      }}
                      className="ims-bil-suggest-btn"
                    >
                      <span className="font-bold text-slate-900">{p.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {p.barcode || p.sku} · {p.gstRate ?? 0}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ims-bil-field">
              <label>Unit</label>
              <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>

            <div className="ims-bil-field">
              <label>Packs</label>
              <input
                type="number"
                min="1"
                value={packs}
                onChange={(e) => setPacks(e.target.value)}
              />
            </div>

            <div className="ims-bil-field">
              <label>Price (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>

            <div className="ims-bil-field">
              <label>Qty</label>
              <input
                type="number"
                min="1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </div>

            <div className="ims-bil-field">
              <label>Discount</label>
              <div className="flex gap-1">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  style={{ width: 66 }}
                />
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value)}
                  style={{ width: 48, padding: '0 4px' }}
                >
                  <option value="%">%</option>
                  <option value="₹">₹</option>
                </select>
              </div>
            </div>

            <button type="submit" className="ims-bil-btn-primary">
              <Plus size={15} />
              <span>Add</span>
            </button>
          </form>

          <div className="ims-bil-table-wrap">
            <table className="ims-bil-table">
              <thead>
                <tr>
                  <th>Product / Barcode</th>
                  <th>HSN</th>
                  <th>Unit / Packs</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>GST</th>
                  <th>Total</th>
                  <th>Remove</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-500">
                      No products added yet. Scan a barcode or search items above.
                    </td>
                  </tr>
                ) : (
                  items.map((it) => (
                    <tr key={it.id}>
                      <td>
                        <div className="font-bold text-slate-900">{it.productName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {it.barcode || it.sku}
                        </div>
                      </td>
                      <td className="font-mono text-xs">{it.hsn}</td>
                      <td>
                        {it.unit} × {it.packs}
                      </td>
                      <td className="font-semibold">{it.qty}</td>
                      <td>{formatINR(it.price)}</td>
                      <td>{it.gstRate}%</td>
                      <td className="font-bold">{formatINR(it.lineTotal)}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((x) => x.id !== it.id))
                          }
                          className="ims-bil-icon-btn"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="ims-bil-summary-bar">
            <div className="ims-bil-field" style={{ flex: '1 1 320px' }}>
              <label>Receipt Notes &amp; Return Terms</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-5">
              <div className="text-right">
                <div className="text-[11px] font-extrabold uppercase text-slate-500">
                  Items: {items.length} · Net Receivable
                </div>
                <div className="text-xl font-black text-slate-900">
                  {formatINR(totals.grandTotal)}
                </div>
              </div>
              <button
                type="button"
                disabled={!items.length}
                onClick={() => setStep(2)}
                className="ims-bil-btn-accent"
              >
                <span>Proceed to Customer</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="ims-bil-card">
          <div className="ims-bil-card-head">
            <h2 className="ims-bil-card-title">
              Customer Lookup &amp; Payment · {invoiceNo}
            </h2>
            <span className="text-xs text-slate-500">
              Saved layout: <strong className="uppercase">{printLayout}</strong>
            </span>
          </div>

          <div className="ims-bil-purchaser-grid">
            {/* Single Customer Column */}
            <div className="ims-bil-field is-full">
              <label>Customer (Name / Phone / Email Lookup) *</label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  list="ims-bil-customers"
                  required
                  value={customerQuery}
                  onChange={(e) => handleCustomerLookupChange(e.target.value)}
                  placeholder="Type customer name, phone, or email..."
                  style={{ flex: '1 1 300px' }}
                />
                <datalist id="ims-bil-customers">
                  {customers.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
                <button
                  type="button"
                  onClick={() => openAddCustomerPopup(customerQuery, 'save_print')}
                  className="ims-bil-btn-secondary"
                >
                  <UserPlus size={14} />
                  <span>Add New Customer</span>
                </button>
              </div>

              {matchedCustomer ? (
                <div className="ims-bil-matched-box">
                  Matched: <strong>{matchedCustomer.name}</strong>
                  {matchedCustomer.phone ? ` · ${matchedCustomer.phone}` : ''}
                  {matchedCustomer.gstin ? ` · GSTIN ${matchedCustomer.gstin}` : ''}
                </div>
              ) : (
                customerQuery.trim().length > 0 && (
                  <div className="text-xs text-amber-700 font-semibold">
                    Not found — saving or printing will open the Add Customer pop-up and continue billing.
                  </div>
                )
              )}
            </div>

            {/* Payment Type: Cash / Bank / Credit */}
            <div className="ims-bil-field is-full">
              <label>Payment Type *</label>
              <div className="ims-bil-pay-modes">
                <button
                  type="button"
                  onClick={() => setPaymentType('cash')}
                  className={`ims-bil-pay-chip ${paymentType === 'cash' ? 'is-active' : ''}`}
                >
                  <Wallet size={14} />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('bank')}
                  className={`ims-bil-pay-chip ${paymentType === 'bank' ? 'is-active' : ''}`}
                >
                  <Landmark size={14} />
                  <span>Bank</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('credit')}
                  className={`ims-bil-pay-chip ${paymentType === 'credit' ? 'is-active' : ''}`}
                >
                  <CreditCard size={14} />
                  <span>Credit (Customer Credit Account)</span>
                </button>
              </div>

              {paymentType === 'bank' && (
                <input
                  type="text"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  placeholder="Bank account name / UPI"
                  style={{ marginTop: 8, maxWidth: 340 }}
                />
              )}
            </div>

            {/* Print Layout directly below Payment Type (persisted) */}
            <div className="ims-bil-field is-full">
              <label>Print Layout (Saved Automatically)</label>
              <div className="ims-bil-layout-grid" style={{ marginBottom: 0 }}>
                {PRINT_LAYOUTS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectPrintLayout(opt.key)}
                    className={`ims-bil-layout-card ${
                      printLayout === opt.key ? 'is-active' : ''
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{opt.meta}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="ims-bil-summary-bar">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="ims-bil-btn-secondary"
            >
              <ArrowLeft size={15} />
              <span>Back to Items</span>
            </button>

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-[11px] font-extrabold uppercase text-slate-500">
                  Final Total ({paymentType.toUpperCase()} · {printLayout.toUpperCase()})
                </div>
                <div className="text-xl font-black text-slate-900">
                  {formatINR(totals.grandTotal)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleFinalize(false)}
                className="ims-bil-btn-secondary"
              >
                <Save size={15} />
                <span>Save</span>
              </button>

              <button
                type="button"
                onClick={() => handleFinalize(true)}
                className="ims-bil-btn-accent"
              >
                <Printer size={15} />
                <span>Save &amp; Print</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Add Customer Pop-up */}
      {addCustomerModalOpen && (
        <div
          className="ims-bil-modal-backdrop"
          onClick={() => setAddCustomerModalOpen(false)}
        >
          <div
            className="ims-bil-modal"
            style={brandConfig.themeStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ims-bil-modal-head">
              <h2 className="text-sm font-extrabold text-slate-900 m-0">
                Customer Not Found — Add &amp; Continue
              </h2>
              <button
                type="button"
                onClick={() => setAddCustomerModalOpen(false)}
                className="ims-bil-icon-btn"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveCustomerPopup}>
              <div className="ims-bil-purchaser-grid" style={{ padding: 0 }}>
                <div className="ims-bil-field">
                  <label>Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={newCustomerForm.name}
                    onChange={(e) =>
                      setNewCustomerForm((p) => ({ ...p, name: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-bil-field">
                  <label>Contact Number *</label>
                  <input
                    type="tel"
                    required
                    value={newCustomerForm.phone}
                    onChange={(e) =>
                      setNewCustomerForm((p) => ({ ...p, phone: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-bil-field">
                  <label>Email</label>
                  <input
                    type="email"
                    value={newCustomerForm.email}
                    onChange={(e) =>
                      setNewCustomerForm((p) => ({ ...p, email: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-bil-field">
                  <label>GSTIN Number</label>
                  <input
                    type="text"
                    value={newCustomerForm.gstin}
                    onChange={(e) =>
                      setNewCustomerForm((p) => ({ ...p, gstin: e.target.value }))
                    }
                  />
                </div>
                <div className="ims-bil-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Address</label>
                  <textarea
                    rows={2}
                    value={newCustomerForm.address}
                    onChange={(e) =>
                      setNewCustomerForm((p) => ({ ...p, address: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div
                className="ims-bil-summary-bar"
                style={{ background: 'transparent', borderTop: 0, padding: '16px 0 0' }}
              >
                <button
                  type="button"
                  onClick={() => setAddCustomerModalOpen(false)}
                  className="ims-bil-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="ims-bil-btn-primary">
                  {pendingSubmitMode === 'save_print'
                    ? 'Save Customer & Print'
                    : 'Save Customer & Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Backend-Themed Printable Invoice Sheet */}
      <div
        className={`ims-print-sheet is-${printLayout}`}
        style={brandConfig.themeStyle}
      >
        {/* Top: Logo, Company Name, Address, Phone Number */}
        <div className="ims-print-brand-bar">
          <div>
            <div className="ims-print-brand-name">{brandConfig.companyName}</div>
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
              className="ims-print-logo"
            />
          )}
        </div>

        <div className="flex justify-between text-xs mb-2">
          <div>
            <strong>Invoice:</strong> {activeBillForPrint.invoiceNo}
            <br />
            <strong>Customer:</strong> {activeBillForPrint.customerName}
          </div>
          <div className="text-right">
            <strong>Date:</strong> {activeBillForPrint.createdAt}
            <br />
            <strong>Payment:</strong> {activeBillForPrint.paymentAccount}
          </div>
        </div>

        <table className="ims-print-table">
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
            {(activeBillForPrint.items || []).map((it) => (
              <tr key={it.id}>
                <td>{it.productName}</td>
                <td>{it.qty * it.packs}</td>
                <td>{formatINR(it.price)}</td>
                <td>{it.gstRate}%</td>
                <td>{formatINR(it.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-right text-sm font-black mt-2">
          Total: {formatINR(activeBillForPrint.totalAmount)}
        </div>

        {/* Remarks */}
        {activeBillForPrint.notes && (
          <pre className="text-[11px] text-slate-600 whitespace-pre-wrap mt-3">
            {activeBillForPrint.notes}
          </pre>
        )}

        {/* Bottom Footer: Total Saved, Your Credit Amount, Thank You, Powered by */}
        <div
          className="mt-3 pt-2 border-t border-dashed border-slate-400 text-xs space-y-1"
        >
          <div className="flex justify-between font-semibold">
            <span>Total Saved:</span>
            <span>{formatINR(activeBillForPrint.totalSaved || 0)}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span>Your Credit Amount:</span>
            <span>{formatINR(activeBillForPrint.customerCreditAmount || 0)}</span>
          </div>
          <div className="text-center font-bold text-xs pt-2">
            Thank-you!
          </div>
          <div className="text-center text-[7px] text-slate-500 pt-0.5">
            Powered by apphivesolution.com
          </div>
        </div>
      </div>
    </section>
  );
}