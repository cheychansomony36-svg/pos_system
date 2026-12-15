import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import MainLayout from './component/layout/MainLayout'
import MainLayoutAuth from './component/layout/MainLayoutAuth'
import { pageLoaders } from './pageLoaders'

const appTheme = {
  token: {
    colorPrimary: '#198754',
    colorSuccess: '#21865e',
    colorInfo: '#21865e',
    colorLink: '#198754',
    colorLinkHover: '#157347',
    colorText: '#202a24',
    colorTextSecondary: '#68746d',
    colorBgLayout: '#f6f8f7',
    colorBgContainer: '#ffffff',
    colorBorder: '#e4e9e6',
    colorBorderSecondary: '#edf0ee',
    borderRadius: 8,
    borderRadiusLG: 12,
    controlHeight: 36,
    fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
  },
}

const HomePage = lazy(pageLoaders.dashboard)
const CustomerPage = lazy(pageLoaders.customer)
const CrmPage = lazy(pageLoaders.crm)
const EcommerceOrdersPage = lazy(pageLoaders.ecommerce)
const WarrantyPage = lazy(pageLoaders.warranty)
const PosPage = lazy(pageLoaders.pos)
const EmployeePage = lazy(pageLoaders.employee)
const PayrollPage = lazy(pageLoaders.payroll)
const ProductPage = lazy(pageLoaders.product)
const CategoryPage = lazy(pageLoaders.category)
const UserPage = lazy(pageLoaders.user)
const RolePage = lazy(pageLoaders.role)
const RolePermissionPage = lazy(pageLoaders.role_permission)
const SupplierPage = lazy(pageLoaders.supplier)
const PurchasePage = lazy(pageLoaders.purchase)
const PurchaseProductPage = lazy(pageLoaders.purchase_product)
const PurchaseReturnPage = lazy(pageLoaders.purchase_return)
const ExpansePage = lazy(pageLoaders.expanse)
const ExpanseTypePage = lazy(pageLoaders.expanse_type)
const LoginPage = lazy(pageLoaders.login)
const RegisterPage = lazy(pageLoaders.register)
const OrderPage = lazy(pageLoaders.order)
const ReportSaleSummaryPage = lazy(pageLoaders.sale_summary)
const ReportExpenseSummaryPage = lazy(pageLoaders.expense_summary)
const ReportPurchaseSummaryPage = lazy(pageLoaders.purchase_summary)
const ProfitLossPage = lazy(pageLoaders.profit_loss)
const ReportNewCustomerSummaryPage = lazy(pageLoaders.new_customer_summary)
const ReportTopSaleSummary = lazy(pageLoaders.top_sale_summary)
const CurrencyPage = lazy(pageLoaders.currency)
const LanguagePage = lazy(pageLoaders.language)
const GeneralSetting = lazy(pageLoaders.general_setting)
const BranchManagementPage = lazy(pageLoaders.branch_management)
const StockReportPage = lazy(pageLoaders.stock_report)
const ProductPackagePage = lazy(pageLoaders.product_package)
const StockManagementPage = lazy(pageLoaders.stock_management)
const StockAdjustmentPage = lazy(pageLoaders.stock_adjustment)
const StockTransferPage = lazy(pageLoaders.stock_transfer)

const renderPage = (Page, pageProps = {}) => (
  <Suspense fallback={<div className="route-loading" role="status">Loading page...</div>}>
    <Page {...pageProps} />
  </Suspense>
)

function App() {
  return (
    <ConfigProvider theme={appTheme}>
      <BrowserRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={renderPage(HomePage)} />
            <Route path="pos" element={renderPage(PosPage)} />
            <Route path="ecommerce" element={renderPage(EcommerceOrdersPage)} />
            <Route path="ecommerce/new" element={renderPage(PosPage, { salesChannel: "ecommerce" })} />
            <Route path="crm" element={renderPage(CrmPage)} />
            <Route path="warranty" element={renderPage(WarrantyPage)} />
            <Route path="customer" element={renderPage(CustomerPage)} />
            <Route path="order" element={renderPage(OrderPage)} />
            <Route path="sale_summary" element={renderPage(ReportSaleSummaryPage)} />
            <Route path="expense_summary" element={renderPage(ReportExpenseSummaryPage)} />
            <Route path="purchase_summary" element={renderPage(ReportPurchaseSummaryPage)} />
            <Route path="profit_loss" element={renderPage(ProfitLossPage)} />
            <Route path="new_customer_summary" element={renderPage(ReportNewCustomerSummaryPage)} />
            <Route path="top_sale" element={renderPage(ReportTopSaleSummary)} />
            <Route path="employee" element={renderPage(EmployeePage)} />
            <Route path="payroll" element={renderPage(PayrollPage)} />
            <Route path="product" element={renderPage(ProductPage)} />
            <Route path="product/product" element={renderPage(ProductPage)} />
            <Route path="product/category" element={renderPage(CategoryPage)} />
            <Route path="product/package" element={renderPage(ProductPackagePage)} />
            <Route path="product/stock" element={renderPage(StockManagementPage)} />
            <Route path="product/stock-adjustment" element={renderPage(StockAdjustmentPage)} />
            <Route path="product/stock-transfer" element={renderPage(StockTransferPage)} />
            <Route path="category" element={renderPage(CategoryPage)} />
            <Route path="user" element={renderPage(UserPage)} />
            <Route path="role" element={renderPage(RolePage)} />
            <Route path="role_permission" element={renderPage(RolePermissionPage)} />
            <Route path="supplier" element={renderPage(SupplierPage)} />
            <Route path="purchase" element={renderPage(PurchasePage)} />
            <Route path="purchase_product" element={renderPage(PurchaseProductPage)} />
            <Route path="purchase_return" element={renderPage(PurchaseReturnPage)} />
            <Route path="expanse" element={renderPage(ExpansePage)} />
            <Route path="expanse_type" element={renderPage(ExpanseTypePage)} />
            <Route path="currency" element={renderPage(CurrencyPage)} />
            <Route path="language" element={renderPage(LanguagePage)} />
            <Route path="general_setting" element={renderPage(GeneralSetting)} />
            <Route path="branch_management" element={renderPage(BranchManagementPage)} />
            <Route path="stock_report" element={renderPage(StockReportPage)} />
            <Route path="purchase/stock" element={renderPage(StockReportPage)} />
            <Route path="*" element={<h1>404 Not Found</h1>} />
          </Route>

          <Route element={<MainLayoutAuth />}>
            <Route path="login" element={renderPage(LoginPage)} />
            <Route path="register" element={renderPage(RegisterPage)} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App
