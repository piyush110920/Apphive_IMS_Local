export const ERP_ROUTES = [
  {
    "module": "dashboard",
    "component": "DashboardPage",
    "title": "Dashboard",
    "path": "/",
    "importPath": "../pages/dashboard/DashboardPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF",
      "SALES_STAFF",
      "ACCOUNTANT",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "pos",
    "component": "QuickPosBillingPage",
    "title": "Quick Pos Billing",
    "path": "/pos/quick-pos-billing",
    "importPath": "../pages/pos/QuickPosBillingPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "ProductsPage",
    "title": "Products",
    "path": "/inventory/products",
    "importPath": "../pages/inventory/ProductsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "CategoriesPage",
    "title": "Categories",
    "path": "/inventory/categories",
    "importPath": "../pages/inventory/CategoriesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "BrandsManufacturersPage",
    "title": "Brands Manufacturers",
    "path": "/inventory/brands-manufacturers",
    "importPath": "../pages/inventory/BrandsManufacturersPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "BatchManagementPage",
    "title": "Batch Management",
    "path": "/inventory/batch-management",
    "importPath": "../pages/inventory/BatchManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "StockManagementPage",
    "title": "Stock Management",
    "path": "/inventory/stock-management",
    "importPath": "../pages/inventory/StockManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "StockTransfersPage",
    "title": "Stock Transfers",
    "path": "/inventory/stock-transfers",
    "importPath": "../pages/inventory/StockTransfersPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "StockAdjustmentsPage",
    "title": "Stock Adjustments",
    "path": "/inventory/stock-adjustments",
    "importPath": "../pages/inventory/StockAdjustmentsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "StockReconciliationPage",
    "title": "Stock Reconciliation",
    "path": "/inventory/stock-reconciliation",
    "importPath": "../pages/inventory/StockReconciliationPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "ExpiryManagementPage",
    "title": "Expiry Management",
    "path": "/inventory/expiry-management",
    "importPath": "../pages/inventory/ExpiryManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "BarcodeManagementPage",
    "title": "Barcode Management",
    "path": "/inventory/barcode-management",
    "importPath": "../pages/inventory/BarcodeManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "inventory",
    "component": "ExcelImportPage",
    "title": "Excel Import",
    "path": "/inventory/excel-import",
    "importPath": "../pages/inventory/ExcelImportPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "INVENTORY_STAFF"
    ]
  },
  {
    "module": "purchase",
    "component": "SuppliersPage",
    "title": "Suppliers",
    "path": "/purchase/suppliers",
    "importPath": "../pages/purchase/SuppliersPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "PurchaseOrdersPage",
    "title": "Purchase Orders",
    "path": "/purchase/purchase-orders",
    "importPath": "../pages/purchase/PurchaseOrdersPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "PurchaseQuotationsPage",
    "title": "Purchase Quotations",
    "path": "/purchase/purchase-quotations",
    "importPath": "../pages/purchase/PurchaseQuotationsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "GoodsReceiptPage",
    "title": "Goods Receipt",
    "path": "/purchase/goods-receipt",
    "importPath": "../pages/purchase/GoodsReceiptPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "PurchaseInvoicesPage",
    "title": "Purchase Invoices",
    "path": "/purchase/purchase-invoices",
    "importPath": "../pages/purchase/PurchaseInvoicesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "PurchaseReturnsPage",
    "title": "Purchase Returns",
    "path": "/purchase/purchase-returns",
    "importPath": "../pages/purchase/PurchaseReturnsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "SupplierPaymentsPage",
    "title": "Supplier Payments",
    "path": "/purchase/supplier-payments",
    "importPath": "../pages/purchase/SupplierPaymentsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "purchase",
    "component": "PurchaseSuggestionsPage",
    "title": "Purchase Suggestions",
    "path": "/purchase/purchase-suggestions",
    "importPath": "../pages/purchase/PurchaseSuggestionsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER"
    ]
  },
  {
    "module": "sales",
    "component": "CustomersPage",
    "title": "Customers",
    "path": "/sales/customers",
    "importPath": "../pages/sales/CustomersPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "BillingPage",
    "title": "Billing",
    "path": "/sales/billing",
    "importPath": "../pages/sales/BillingPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "SalesInvoicesPage",
    "title": "Sales Invoices",
    "path": "/sales/sales-invoices",
    "importPath": "../pages/sales/SalesInvoicesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "SalesReturnsPage",
    "title": "Sales Returns",
    "path": "/sales/sales-returns",
    "importPath": "../pages/sales/SalesReturnsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "ExchangeManagementPage",
    "title": "Exchange Management",
    "path": "/sales/exchange-management",
    "importPath": "../pages/sales/ExchangeManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "CustomerPaymentsPage",
    "title": "Customer Payments",
    "path": "/sales/customer-payments",
    "importPath": "../pages/sales/CustomerPaymentsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "sales",
    "component": "CreditManagementPage",
    "title": "Credit Management",
    "path": "/sales/credit-management",
    "importPath": "../pages/sales/CreditManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "SALES_STAFF",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "ExpensesPage",
    "title": "Expenses",
    "path": "/finance/expenses",
    "importPath": "../pages/finance/ExpensesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "IncomePage",
    "title": "Income",
    "path": "/finance/income",
    "importPath": "../pages/finance/IncomePage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "CashBankPage",
    "title": "Cash Bank",
    "path": "/finance/cash-bank",
    "importPath": "../pages/finance/CashBankPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "GstReportsPage",
    "title": "Gst Reports",
    "path": "/finance/gst-reports",
    "importPath": "../pages/finance/GstReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "LedgerPage",
    "title": "Ledger",
    "path": "/finance/ledger",
    "importPath": "../pages/finance/LedgerPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "finance",
    "component": "ProfitLossPage",
    "title": "Profit Loss",
    "path": "/finance/profit-loss",
    "importPath": "../pages/finance/ProfitLossPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "ACCOUNTANT"
    ]
  },
  {
    "module": "hrms",
    "component": "EmployeesPage",
    "title": "Employees",
    "path": "/hrms/employees",
    "importPath": "../pages/hrms/EmployeesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "DepartmentsPage",
    "title": "Departments",
    "path": "/hrms/departments",
    "importPath": "../pages/hrms/DepartmentsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "DesignationsPage",
    "title": "Designations",
    "path": "/hrms/designations",
    "importPath": "../pages/hrms/DesignationsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "AttendancePage",
    "title": "Attendance",
    "path": "/hrms/attendance",
    "importPath": "../pages/hrms/AttendancePage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "ShiftsPage",
    "title": "Shifts",
    "path": "/hrms/shifts",
    "importPath": "../pages/hrms/ShiftsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "LeaveManagementPage",
    "title": "Leave Management",
    "path": "/hrms/leave-management",
    "importPath": "../pages/hrms/LeaveManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "PayrollPage",
    "title": "Payroll",
    "path": "/hrms/payroll",
    "importPath": "../pages/hrms/PayrollPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "hrms",
    "component": "PayslipsPage",
    "title": "Payslips",
    "path": "/hrms/payslips",
    "importPath": "../pages/hrms/PayslipsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "HR_MANAGER",
      "EMPLOYEE"
    ]
  },
  {
    "module": "reports",
    "component": "InventoryReportsPage",
    "title": "Inventory Reports",
    "path": "/reports/inventory-reports",
    "importPath": "../pages/reports/InventoryReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "reports",
    "component": "SalesReportsPage",
    "title": "Sales Reports",
    "path": "/reports/sales-reports",
    "importPath": "../pages/reports/SalesReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "reports",
    "component": "PurchaseReportsPage",
    "title": "Purchase Reports",
    "path": "/reports/purchase-reports",
    "importPath": "../pages/reports/PurchaseReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "reports",
    "component": "ExpiryReportsPage",
    "title": "Expiry Reports",
    "path": "/reports/expiry-reports",
    "importPath": "../pages/reports/ExpiryReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "reports",
    "component": "HrReportsPage",
    "title": "Hr Reports",
    "path": "/reports/hr-reports",
    "importPath": "../pages/reports/HrReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "reports",
    "component": "FinancialReportsPage",
    "title": "Financial Reports",
    "path": "/reports/financial-reports",
    "importPath": "../pages/reports/FinancialReportsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER",
      "MANAGER",
      "ACCOUNTANT",
      "HR_MANAGER"
    ]
  },
  {
    "module": "admin",
    "component": "UserManagementPage",
    "title": "User Management",
    "path": "/admin/user-management",
    "importPath": "../pages/admin/UserManagementPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "RolesPermissionsPage",
    "title": "Roles Permissions",
    "path": "/admin/roles-permissions",
    "importPath": "../pages/admin/RolesPermissionsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "BranchWarehousePage",
    "title": "Branch Warehouse",
    "path": "/admin/branch-warehouse",
    "importPath": "../pages/admin/BranchWarehousePage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "CompanySettingsPage",
    "title": "Company Settings",
    "path": "/admin/company-settings",
    "importPath": "../pages/admin/CompanySettingsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "ApprovalRulesPage",
    "title": "Approval Rules",
    "path": "/admin/approval-rules",
    "importPath": "../pages/admin/ApprovalRulesPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "NotificationCentrePage",
    "title": "Notification Centre",
    "path": "/admin/notification-centre",
    "importPath": "../pages/admin/NotificationCentrePage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "BackupRestorePage",
    "title": "Backup Restore",
    "path": "/admin/backup-restore",
    "importPath": "../pages/admin/BackupRestorePage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  },
  {
    "module": "admin",
    "component": "AuditLogsPage",
    "title": "Audit Logs",
    "path": "/admin/audit-logs",
    "importPath": "../pages/admin/AuditLogsPage.jsx",
    "roles": [
      "SUPER_ADMIN",
      "BUSINESS_OWNER"
    ]
  }
];
