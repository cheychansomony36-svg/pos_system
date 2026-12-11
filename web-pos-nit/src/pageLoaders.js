export const pageLoaders = {
  dashboard: () => import("./page/home/HomePage"),
  customer: () => import("./page/customer/CustomerPage"),
  crm: () => import("./page/crm/CrmPage"),
  ecommerce: () => import("./page/ecommerce/EcommerceOrdersPage"),
  warranty: () => import("./page/warranty/WarrantyPage"),
  pos: () => import("./page/POS/PosPage"),
  order: () => import("./page/order/OrderPage"),
  employee: () => import("./page/employee/EmployeePage"),
  payroll: () => import("./page/employee/PayrollPage"),
  product: () => import("./page/product/productPage"),
  product_package: () => import("./page/product/ProductPackagePage"),
  stock_management: () => import("./page/product/StockManagementPage"),
  stock_adjustment: () => import("./page/product/StockAdjustmentPage"),
  stock_transfer: () => import("./page/product/StockTransferPage"),
  category: () => import("./page/category/CategoryPage"),
  user: () => import("./page/user/UserPage"),
  role: () => import("./page/role/RolePage"),
  role_permission: () => import("./page/role/RolePermissionPage"),
  supplier: () => import("./page/purchase/SupplierPage"),
  purchase: () => import("./page/purchase/PurchasePage"),
  purchase_product: () => import("./page/purchase/PurchaseProductPage"),
  purchase_return: () => import("./page/purchase/PurchaseReturnPage"),
  expanse: () => import("./page/expanse/ExpansePage"),
  expanse_type: () => import("./page/expanse/ExpanseTypePage"),
  currency: () => import("./page/setting/CurrencyPage"),
  language: () => import("./page/setting/LangaugePage"),
  general_setting: () => import("./page/setting/GeneralSetting"),
  branch_management: () => import("./page/setting/BranchManagementPage"),
  sale_summary: () => import("./page/report/ReportSaleSummaryPage"),
  expense_summary: () => import("./page/report/ReportExpenseSummaryPage"),
  purchase_summary: () => import("./page/report/ReportPurchaseSummaryPage"),
  profit_loss: () => import("./page/report/Profit & LossPage"),
  new_customer_summary: () => import("./page/report/ReportNewCustomerSummaryPage"),
  top_sale_summary: () => import("./page/report/ReportTopSaleSummary"),
  stock_report: () => import("./page/report/StockReportPage"),
  login: () => import("./page/auth/LoginPage"),
  register: () => import("./page/auth/RegisterPage"),
};

export const preloadPage = (key) => {
  const loadPage = pageLoaders[key];
  if (!loadPage) return;

  loadPage().catch((error) => {
    console.error(`Could not preload the ${key} page:`, error);
  });
};
