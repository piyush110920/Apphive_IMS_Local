import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('client/src');

const MODULES = {
  dashboard: ['DashboardPage'],
  pos: ['QuickPosBillingPage'],
  inventory: [
    'ProductsPage',
    'CategoriesPage',
    'BrandsManufacturersPage',
    'BatchManagementPage',
    'StockManagementPage',
    'StockTransfersPage',
    'StockAdjustmentsPage',
    'StockReconciliationPage',
    'ExpiryManagementPage',
    'BarcodeManagementPage',
    'ExcelImportPage',
  ],
  purchase: [
    'SuppliersPage',
    'PurchaseOrdersPage',
    'PurchaseQuotationsPage',
    'GoodsReceiptPage',
    'PurchaseInvoicesPage',
    'PurchaseReturnsPage',
    'SupplierPaymentsPage',
    'PurchaseSuggestionsPage',
  ],
  sales: [
    'CustomersPage',
    'BillingPage',
    'SalesInvoicesPage',
    'SalesReturnsPage',
    'ExchangeManagementPage',
    'CustomerPaymentsPage',
    'CreditManagementPage',
  ],
  finance: [
    'ExpensesPage',
    'IncomePage',
    'CashBankPage',
    'GstReportsPage',
    'LedgerPage',
    'ProfitLossPage',
  ],
  hrms: [
    'EmployeesPage',
    'DepartmentsPage',
    'DesignationsPage',
    'AttendancePage',
    'ShiftsPage',
    'LeaveManagementPage',
    'PayrollPage',
    'PayslipsPage',
  ],
  reports: [
    'InventoryReportsPage',
    'SalesReportsPage',
    'PurchaseReportsPage',
    'ExpiryReportsPage',
    'HrReportsPage',
    'FinancialReportsPage',
  ],
  admin: [
    'UserManagementPage',
    'RolesPermissionsPage',
    'BranchWarehousePage',
    'CompanySettingsPage',
    'ApprovalRulesPage',
    'NotificationCentrePage',
    'BackupRestorePage',
    'AuditLogsPage',
  ],
};

const ROLE_ACCESS = {
  dashboard: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER', 'INVENTORY_STAFF', 'SALES_STAFF', 'ACCOUNTANT', 'HR_MANAGER', 'EMPLOYEE'],
  pos: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER', 'SALES_STAFF'],
  inventory: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER', 'INVENTORY_STAFF'],
  purchase: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER'],
  sales: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER', 'SALES_STAFF', 'ACCOUNTANT'],
  finance: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'ACCOUNTANT'],
  hrms: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'HR_MANAGER', 'EMPLOYEE'],
  reports: ['SUPER_ADMIN', 'BUSINESS_OWNER', 'MANAGER', 'ACCOUNTANT', 'HR_MANAGER'],
  admin: ['SUPER_ADMIN', 'BUSINESS_OWNER'],
};

const toKebab = (name) =>
  name
    .replace(/Page$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();

const toTitle = (name) =>
  name
    .replace(/Page$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2');

const entries = [];

for (const [mod, pages] of Object.entries(MODULES)) {
  const dir = path.join(ROOT, 'pages', mod);
  fs.mkdirSync(dir, { recursive: true });

  for (const page of pages) {
    const filePath = path.join(dir, `${page}.jsx`);
    const title = toTitle(page);
    const content = `export default function ${page}() {
  return (
    <section className="p-6">
      <h1 className="text-xl font-semibold">${title}</h1>
    </section>
  );
}
`;
    fs.writeFileSync(filePath, content, 'utf8');

    const slug = toKebab(page);
    const routePath = mod === 'dashboard' ? '/' : `/${mod}/${slug}`;
    entries.push({
      module: mod,
      component: page,
      title,
      path: routePath,
      importPath: `../pages/${mod}/${page}.jsx`,
      roles: ROLE_ACCESS[mod],
    });
  }
}

fs.mkdirSync(path.join(ROOT, 'routes'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, 'routes/erpManifest.js'),
  `export const ERP_ROUTES = ${JSON.stringify(entries, null, 2)};\n`,
  'utf8'
);

console.log(`Generated ${entries.length} ERP pages and routes/erpManifest.js`);
