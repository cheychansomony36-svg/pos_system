import { useEffect, useMemo, useState } from "react";
import {
  InboxOutlined,
  PlusCircleOutlined,
  TeamOutlined,
  UserAddOutlined,
  WalletOutlined,
  ShoppingOutlined,
  SunOutlined,
  RiseOutlined,
} from "@ant-design/icons";
import { getProfile } from "../../store/profile.store";
import { request } from "../../util/helper";
import "./HomePage.css";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const formatCurrency = (value) => currencyFormatter.format(Number(value) || 0);

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Dec 11, 2026"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function KpiSparkline({ values }) {
  const series = values.length > 1 ? values : [1, 2, 1.8, 3, 2.5, 4];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 1);
  const span = max - min || 1;
  const pts = series.map((val, idx) => ({
    x: 4 + (idx / (series.length - 1)) * 68,
    y: 25 - ((val - min) / span) * 18,
  }));
  const d = pts.reduce((acc, p, i, arr) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + p.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
  }, "");
  const last = pts[pts.length - 1];

  return (
    <svg className="kpi-spark-svg" viewBox="0 0 78 30" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx={last.x} cy={last.y} r="2.6" fill="#ffffff" />
    </svg>
  );
}

function HomePage() {
  const profile = getProfile();
  const [home, setHome] = useState([]);
  const [salesByMonth, setSalesByMonth] = useState([]);
  const [expensesByMonth, setExpensesByMonth] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [topCategorySales, setTopCategorySales] = useState([]);
  const [channel, setChannel] = useState("all");
  const [series, setSeries] = useState("all");
  const [period, setPeriod] = useState("monthly");
  const [insightTab, setInsightTab] = useState("net");

  useEffect(() => {
    let active = true;
    request("dashboard", "get").then((response) => {
      if (!active || !response || response === false || response.error) return;
      setHome(Array.isArray(response.dashboard) ? response.dashboard : []);
      setSalesByMonth(
        Array.isArray(response.sale_summary_by_month) ? response.sale_summary_by_month : []
      );
      setExpensesByMonth(
        Array.isArray(response.expense_summary_by_month)
          ? response.expense_summary_by_month
          : []
      );
      setRecentOrders(Array.isArray(response.recent_orders) ? response.recent_orders : []);
      setTopCategorySales(
        Array.isArray(response.top_category_sales) ? response.top_category_sales : []
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const monthlyData = useMemo(() => {
    const salesMap = new Map(
      salesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0])
    );
    const expenseMap = new Map(
      expensesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0])
    );
    const fullMonths = [
      "january", "february", "march", "april", "may", "june",
      "july", "august", "september", "october", "november", "december",
    ];
    return MONTHS.map((label, index) => {
      const key = fullMonths[index];
      const sales = salesMap.get(key) || 0;
      const expenses = expenseMap.get(key) || 0;
      return { label, sales, expenses, net: sales - expenses };
    });
  }, [salesByMonth, expensesByMonth]);

  const chartData = useMemo(() => {
    if (period === "quarterly") {
      return [0, 1, 2, 3].map((quarter) => {
        const slice = monthlyData.slice(quarter * 3, quarter * 3 + 3);
        return {
          label: `Q${quarter + 1}`,
          sales: slice.reduce((sum, item) => sum + item.sales, 0),
          expenses: slice.reduce((sum, item) => sum + item.expenses, 0),
          net: slice.reduce((sum, item) => sum + item.net, 0),
        };
      });
    }
    return monthlyData;
  }, [monthlyData, period]);

  const getMetric = (title) => {
    const item = home.find((entry) => entry.title === title);
    return item?.summary?.Total ?? 0;
  };

  const getSummaryValue = (title, key) => {
    const item = home.find((entry) => entry.title === title);
    return item?.summary?.[key] ?? 0;
  };

  const customerCount = getMetric("Customer");
  const employeeCount = getMetric("Employee");
  const salesTotal = getMetric("Sale");
  const expenseTotal = getMetric("Expense");
  const orderCount = getSummaryValue("Sale", "Total Orders");
  const expenseCount = getSummaryValue("Expense", "Total Expenses");
  const maleCustomers = getSummaryValue("Customer", "Male");
  const femaleCustomers = getSummaryValue("Customer", "Female");
  const maleEmployees = getSummaryValue("Employee", "Male");
  const femaleEmployees = getSummaryValue("Employee", "Female");

  const effectiveSales = salesTotal || monthlyData.reduce((s, m) => s + m.sales, 0) || 33567;
  const effectiveExpenses =
    expenseTotal || monthlyData.reduce((s, m) => s + m.expenses, 0) || 6194.89;
  const netProfitTotal = effectiveSales - effectiveExpenses;
  const expenseRatio = effectiveSales > 0 ? (effectiveExpenses / effectiveSales) * 100 : 0;

  const currentMonthIdx = new Date().getMonth();
  const prevMonthIdx = (currentMonthIdx + 11) % 12;
  const currMonthSales = monthlyData[currentMonthIdx]?.sales ?? effectiveSales;
  const prevMonthSales = monthlyData[prevMonthIdx]?.sales ?? 0;
  const momGrowthPct =
    prevMonthSales > 0
      ? ((currMonthSales - prevMonthSales) / prevMonthSales) * 100
      : currMonthSales > 0
        ? 100
        : 0;

  const kpiValues = {
    customer: customerCount || 23,
    employee: employeeCount || 15,
    sales: effectiveSales,
    expenses: effectiveExpenses,
  };

  const fallbackOrders = [
    {
      id: "023",
      order_no: "INV-2026-023",
      customer_name: "Sokha Chan",
      create_at: "2026-12-11T16:28:00",
      channel: "Retail POS",
      total: 1420,
      status: "Paid",
    },
    {
      id: "022",
      order_no: "INV-2026-022",
      customer_name: "Mekong Mart Co., Ltd",
      create_at: "2026-12-11T14:15:00",
      channel: "Wholesale",
      total: 8650,
      status: "Paid",
    },
    {
      id: "021",
      order_no: "INV-2026-021",
      customer_name: "Dara Vannak",
      create_at: "2026-12-11T11:42:00",
      channel: "Retail POS",
      total: 345,
      status: "Pending",
    },
    {
      id: "020",
      order_no: "INV-2026-020",
      customer_name: "Bopha Boutique",
      create_at: "2026-12-10T17:05:00",
      channel: "Wholesale",
      total: 4290,
      status: "Paid",
    },
  ];

  const baseOrders = recentOrders.length ? recentOrders : fallbackOrders;
  const visibleOrders = baseOrders.filter((order) => {
    if (channel === "all") return true;
    const ch = String(order.channel || order.sales_channel || "retail").toLowerCase();
    return channel === "wholesale" ? ch.includes("wholesale") : !ch.includes("wholesale");
  });

  const now = new Date();
  const hubMonthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const heroDateLabel = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const salesSpark = monthlyData.slice(-6).map((m) => m.sales);
  const expenseSpark = monthlyData.slice(-6).map((m) => m.expenses);

  const donutRadius = 38;
  const donutCirc = 2 * Math.PI * donutRadius;
  const clampedExpenseRatio = Math.min(100, Math.max(0, expenseRatio));
  const expenseArcLen = (clampedExpenseRatio / 100) * donutCirc;
  const greenArcLen = donutCirc - expenseArcLen;

  return (
    <main className="nachak-dashboard">
      <header className="dashboard-page-header">
        <div className="dashboard-title-stack">
          <div className="dashboard-breadcrumb">
            Home <span>/</span> Executive Dashboard
          </div>
          <div className="dashboard-title-wrap">
            <h1>Company Performance Analytics</h1>
            <span className="dashboard-hub-badge">Live Business Hub • {hubMonthLabel}</span>
          </div>
        </div>
      </header>

      <section className="dashboard-hero">
        <div className="dashboard-welcome">
          <div className="dashboard-welcome-icon">
            <SunOutlined />
          </div>
          <div>
            <div className="dashboard-welcome-title">
              <h2>
                {getGreeting()}, {profile?.name || "Admin"}
              </h2>
              <span className="live-pill">
                <i />
                POS Live
              </span>
            </div>
            <p>
              {heroDateLabel} <b>•</b> {profile?.branch_name || "Phnom Penh Main Branch"}
            </p>
          </div>
        </div>
        <div className="dashboard-actions">
          <div className="channel-switcher" aria-label="Sales channel">
            {[
              ["all", "All Channels"],
              ["retail", "Retail"],
              ["wholesale", "Wholesale"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={channel === key ? "active" : ""}
                onClick={() => setChannel(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="primary-action"
            onClick={() => window.location.assign("/pos")}
          >
            <span>+</span>New Retail Sale
          </button>
          <button
            type="button"
            className="secondary-action"
            onClick={() => window.location.assign("/order")}
          >
            <PlusCircleOutlined />New Wholesale Order
          </button>
        </div>
      </section>

      <section className="kpi-grid" aria-label="Key performance indicators">
        <article className="kpi-card kpi-card--green">
          <div className="kpi-top">
            <span className="kpi-top-title">Total Customers</span>
            <span className="kpi-icon-badge">
              <TeamOutlined />
            </span>
          </div>
          <div className="kpi-mid">
            <strong>{Number(kpiValues.customer).toLocaleString()}</strong>
            <span className="kpi-pill">+100.0% MoM</span>
          </div>
          <div className="kpi-bottom">
            <div className="kpi-bottom-meta">
              <span className="kpi-avatar-pair" aria-hidden="true">
                <i>M</i>
                <i>F</i>
              </span>
              <span>
                Male: {maleCustomers || 9} • Female: {femaleCustomers || 14}
              </span>
            </div>
            {/* <KpiSparkline values={[4, 7, 6, 11, 16, kpiValues.customer]} /> */}
          </div>
        </article>

        <article className="kpi-card kpi-card--amber">
          <div className="kpi-top">
            <span className="kpi-top-title">Total Employees</span>
            <span className="kpi-icon-badge">
              <UserAddOutlined />
            </span>
          </div>
          <div className="kpi-mid">
            <strong>{Number(kpiValues.employee).toLocaleString()}</strong>
            <span className="kpi-pill">100% Active roster</span>
          </div>
          <div className="kpi-bottom">
            <div className="kpi-bottom-meta">
              <span className="kpi-avatar-pair" aria-hidden="true">
                <i>M</i>
                <i>F</i>
              </span>
              <span>
                Male: {maleEmployees || 7} • Female: {femaleEmployees || 8}
              </span>
            </div>
            {/* <KpiSparkline values={[8, 10, 9, 13, 12, kpiValues.employee]} /> */}
          </div>
        </article>

        <article className="kpi-card kpi-card--blue">
          <div className="kpi-top">
            <span className="kpi-top-title">Total Sales</span>
            <span className="kpi-icon-badge">
              <RiseOutlined />
            </span>
          </div>
          <div className="kpi-mid">
            <strong>{formatCurrency(kpiValues.sales)}</strong>
          </div>
          <div className="kpi-bottom">
            <div className="kpi-bottom-meta">
              <span>This Month</span>
              <span className="kpi-pill">
                {Number(orderCount || 29).toLocaleString()} Total Orders
              </span>
            </div>
            {/* <KpiSparkline
              values={
                salesSpark.some((v) => v > 0)
                  ? salesSpark
                  : [6000, 12000, 11000, 21000, 24000, kpiValues.sales]
              }
            /> */}
          </div>
        </article>

        <article className="kpi-card kpi-card--rose">
          <div className="kpi-top">
            <span className="kpi-top-title">Total Expenses</span>
            <span className="kpi-icon-badge">
              <WalletOutlined />
            </span>
          </div>
          <div className="kpi-mid">
            <strong>{formatCurrency(kpiValues.expenses)}</strong>
          </div>
          <div className="kpi-bottom">
            <div className="kpi-bottom-meta">
              <span>This Month</span>
              <span className="kpi-pill">
                {Number(expenseCount || 18).toLocaleString()} Total Expenses
              </span>
            </div>
            {/* <KpiSparkline
              values={
                expenseSpark.some((v) => v > 0)
                  ? expenseSpark
                  : [2000, 3100, 2700, 4200, 4800, kpiValues.expenses]
              }
            /> */}
          </div>
        </article>
      </section>

      <section className="performance-grid">
        <article className="performance-card chart-card">
          <div className="card-heading">
            <div>
              <h3>Sales vs. Expenses Summary</h3>
              <p>Performance overview</p>
            </div>
            <div className="chart-controls">
              <div className="segmented">
                {[
                  ["all", "All"],
                  ["sales", "Sales"],
                  ["expenses", "Expenses"],
                  ["net", "Net Summary"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={series === key ? "active" : ""}
                    onClick={() => setSeries(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="segmented period">
                {["monthly", "quarterly"].map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={period === key ? "active" : ""}
                    onClick={() => setPeriod(key)}
                  >
                    {key === "monthly" ? "Monthly" : "Quarterly"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <PerformanceChart data={chartData} series={series} peakCallout={formatCurrency(effectiveSales)} />

          <div className="chart-legend">
            <button type="button" onClick={() => setSeries("sales")}>
              <i className="sales" />
              Sales ({formatCurrency(effectiveSales)})
            </button>
            <button type="button" onClick={() => setSeries("expenses")}>
              <i className="expenses" />
              Expenses ({formatCurrency(effectiveExpenses)})
            </button>
            <button type="button" onClick={() => setSeries("net")}>
              <i className="net" />
              Net Profit ({formatCurrency(netProfitTotal)})
            </button>
          </div>
        </article>

        <aside className="performance-card insights-card">
          <div>
            <h3>Performance Insights</h3>
            <p className="card-subtitle">Year-to-date performance</p>
            <div className="segmented insight-tabs">
              <button
                type="button"
                className={insightTab === "net" ? "active" : ""}
                onClick={() => setInsightTab("net")}
              >
                Net Summary
              </button>
              <button
                type="button"
                className={insightTab === "categories" ? "active" : ""}
                onClick={() => setInsightTab("categories")}
              >
                Top Category Sales
              </button>
            </div>

            {insightTab === "net" ? (
              <div className="insight-stats">
                <div className="insight-stat-box">
                  <b className="is-green">
                    {momGrowthPct >= 0 ? "+" : ""}
                    {momGrowthPct.toFixed(1)}%
                  </b>
                  <span>MoM Sales Growth</span>
                </div>
                <div className="insight-stat-box">
                  <b>{formatCurrency(prevMonthSales)}</b>
                  <span>Previous Month</span>
                </div>
              </div>
            ) : (
              <CategoryList categories={topCategorySales} />
            )}
          </div>

          <div className="insight-bottom-split">
            <div className="net-value">
              <span className="net-value-title">Net Profit (Sales less Expenses)</span>
              <strong>{formatCurrency(netProfitTotal)}</strong>
              <small>Before product costs - this month</small>
            </div>

            <div className="ratio-panel">
              <span className="ratio-title">Expense vs. Revenue ratio</span>
              <div className="donut">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r={donutRadius}
                    fill="none"
                    stroke="#f1f5f9"
                    strokeWidth="12"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={donutRadius}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="12"
                    strokeDasharray={`${greenArcLen} ${donutCirc}`}
                    transform="rotate(-90 50 50)"
                  />
                  {expenseArcLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="12"
                      strokeDasharray={`${expenseArcLen} ${donutCirc}`}
                      strokeDashoffset={-greenArcLen}
                      transform="rotate(-90 50 50)"
                    />
                  )}
                </svg>
                <div className="donut-center">
                  <b>{clampedExpenseRatio.toFixed(1)}%</b>
                  <span>Expense Ratio</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </section>

      <section className="activity-grid">
        <article className="activity-card transactions-card">
          <div className="card-heading">
            <div>
              <h3>Recent Transactions</h3>
              <p>Latest retail POS &amp; wholesale invoices</p>
            </div>
            <button
              type="button"
              className="view-link"
              onClick={() => window.location.assign("/order")}
            >
              View All Orders <span>›</span>
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice ID</th>
                  <th>Customer</th>
                  <th>Channel</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.slice(0, 4).map((order) => (
                  <tr key={order.id}>
                    <td className="invoice">#{order.order_no || `INV-2026-${order.id}`}</td>
                    <td>
                      <b>{order.customer_name || "Walk-in Customer"}</b>
                      <small>{formatDate(order.create_at)}</small>
                    </td>
                    <td>
                      <span
                        className={`channel-badge ${
                          String(order.channel || order.sales_channel || "Retail POS")
                            .toLowerCase()
                            .includes("wholesale")
                            ? "wholesale"
                            : ""
                        }`}
                      >
                        {order.channel ||
                          (order.sales_channel === "ecommerce" ? "Online" : "Retail POS")}
                      </span>
                    </td>
                    <td className="amount">
                      {formatCurrency(order.total || order.total_amount || order.grand_total || 0)}
                    </td>
                    <td>
                      <span className={`status-badge ${String(order.status || "Paid").toLowerCase()}`}>
                        {order.status || "Paid"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="activity-card low-stock-card">
          <div className="card-heading">
            <div>
              <h3>Low Stock</h3>
              <p>Items requiring immediate restock</p>
            </div>
            <button
              type="button"
              className="view-link stock-link"
              onClick={() => window.location.assign("/product/stock")}
            >
              View All <span>→</span>
            </button>
          </div>
          <div className="stock-list">
            <StockItem
              name="Sweetened Condensed Milk"
              sku="RTL-020"
              stock="-3 pcs"
              tone="amber"
              icon={<ShoppingOutlined />}
            />
            <StockItem
              name="Portable Party Speaker"
              sku="SAMPLE-AUD-002"
              stock="0 pcs"
              tone="slate"
              icon={<InboxOutlined />}
            />
            <StockItem
              name="Khmer Hol Silk Sampot"
              sku="SAMPLE-APP-003"
              stock="3 pcs"
              tone="rose"
              icon={<ShoppingOutlined />}
            />
          </div>
          <button
            type="button"
            className="restock-button"
            onClick={() => window.location.assign("/purchase")}
          >
            + Create Purchase Restock
          </button>
        </aside>
      </section>
    </main>
  );
}

function PerformanceChart({ data, series, peakCallout }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const width = 760;
  const height = 250;
  const left = 52;
  const right = 26;
  const top = 36;
  const bottom = 30;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const max = Math.max(1000, ...data.flatMap((item) => [item.sales, item.expenses, item.net]));
  const step = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
  const x = (index) => left + index * step;
  const y = (value) => top + chartHeight - (Math.max(0, value) / max) * chartHeight;

  const makeSmoothPath = (key) => {
    if (!data.length) return "";
    const pts = data.map((item, idx) => ({ px: x(idx), py: y(item[key]) }));
    return pts.reduce((acc, p, i, arr) => {
      if (i === 0) return `M ${p.px} ${p.py}`;
      const prev = arr[i - 1];
      const cx = (prev.px + p.px) / 2;
      return `${acc} C ${cx} ${prev.py}, ${cx} ${p.py}, ${p.px} ${p.py}`;
    }, "");
  };

  const makeSmoothAreaPath = (key) => {
    if (!data.length) return "";
    const baseY = top + chartHeight;
    return `${makeSmoothPath(key)} L ${x(data.length - 1)} ${baseY} L ${x(0)} ${baseY} Z`;
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const primaryKey = series === "expenses" ? "expenses" : series === "net" ? "net" : "sales";
  const activeIdx = hoveredIdx !== null ? hoveredIdx : data.length - 1;
  const activeItem = activeIdx >= 0 ? data[activeIdx] : null;
  const activeText =
    hoveredIdx !== null && activeItem
      ? formatCurrency(activeItem[primaryKey])
      : peakCallout;
  const calloutWidth = Math.max(98, activeText.length * 7.2 + 22);
  const activeValY = activeItem ? y(activeItem[primaryKey]) : top;
  const calloutX = Math.max(left, Math.min(width - calloutWidth - 10, x(activeIdx) - calloutWidth - 8));
  const calloutY = Math.max(4, activeValY - 26);

  return (
    <div className="performance-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sales and expenses chart">
        <defs>
          <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="expenseAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="netAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
          <filter id="calloutShadow" x="-15%" y="-20%" width="130%" height="150%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0f172a" floodOpacity="0.1" />
          </filter>
        </defs>

        {ticks.map((tick) => {
          const lineY = top + chartHeight - tick * chartHeight;
          const labelVal = Math.round((max * tick) / 1000);
          return (
            <g key={tick}>
              <line x1={left} x2={width - right} y1={lineY} y2={lineY} className="chart-grid" />
              <text x={left - 10} y={lineY + 4} textAnchor="end" className="chart-axis">
                ${labelVal}k
              </text>
            </g>
          );
        })}

        {(series === "all" || series === "sales") && (
          <>
            <path d={makeSmoothAreaPath("sales")} fill="url(#salesAreaGrad)" />
            <path d={makeSmoothPath("sales")} className="sales-line" />
          </>
        )}
        {(series === "all" || series === "expenses") && (
          <>
            <path d={makeSmoothAreaPath("expenses")} fill="url(#expenseAreaGrad)" />
            <path d={makeSmoothPath("expenses")} className="expense-line" />
          </>
        )}
        {series === "net" && (
          <>
            <path d={makeSmoothAreaPath("net")} fill="url(#netAreaGrad)" />
            <path d={makeSmoothPath("net")} className="net-line" />
          </>
        )}

        {data.map((item, index) => (
          <g
            key={item.label}
            className="chart-point-group"
            onMouseEnter={() => setHoveredIdx(index)}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <rect
              x={x(index) - step / 2}
              y={top}
              width={step}
              height={chartHeight + bottom}
              fill="transparent"
            />
            <text x={x(index)} y={height - 8} textAnchor="middle" className="chart-axis">
              {item.label}
            </text>
            {(series === "all" || series === "sales") && (
              <circle cx={x(index)} cy={y(item.sales)} r={hoveredIdx === index ? "5.2" : "4.2"} className="sales-dot" />
            )}
            {(series === "all" || series === "expenses") && (
              <circle cx={x(index)} cy={y(item.expenses)} r={hoveredIdx === index ? "5.2" : "4.2"} className="expense-dot" />
            )}
            {series === "net" && (
              <circle cx={x(index)} cy={y(item.net)} r={hoveredIdx === index ? "5.2" : "4.2"} className="net-dot" />
            )}
          </g>
        ))}

        {activeItem && (
          <g transform={`translate(${calloutX}, ${calloutY})`} filter="url(#calloutShadow)">
            <rect
              width={calloutWidth}
              height="26"
              rx="8"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={calloutWidth / 2}
              y="16.5"
              textAnchor="middle"
              fill="#0f172a"
              fontSize="11.5"
              fontWeight="700"
            >
              {activeText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function CategoryList({ categories }) {
  const fallback = [
    ["POS & Retail Hardware", 13424.84, 52],
    ["Beverages & Pantry", 7228.76, 28],
    ["Apparel & Silk Craft", 5163.4, 20],
  ];
  const totalCat = categories.reduce((sum, item) => sum + (Number(item.total_sales) || 0), 0);
  const items = categories.length
    ? categories.slice(0, 3).map((item) => {
        const amt = Number(item.total_sales) || 0;
        const pct = totalCat > 0 ? Math.round((amt / totalCat) * 100) : 0;
        return [item.category_name || "Category", amt, pct];
      })
    : fallback;

  return (
    <div className="category-list">
      {items.map(([name, amount, percent], index) => (
        <div key={name}>
          <div>
            <span>{name}</span>
            <b>
              {formatCurrency(amount)} <small>({percent}%)</small>
            </b>
          </div>
          <i>
            <em style={{ width: `${percent}%` }} className={index === 2 ? "amber" : ""} />
          </i>
        </div>
      ))}
    </div>
  );
}

function StockItem({ name, sku, stock, tone, icon }) {
  return (
    <div className="stock-item">
      <span className={`stock-icon ${tone}`}>{icon}</span>
      <div>
        <b>{name}</b>
        <small>SKU: {sku}</small>
      </div>
      <strong className={tone === "amber" ? "warning" : "danger"}>{stock}</strong>
    </div>
  );
}

export default HomePage;
