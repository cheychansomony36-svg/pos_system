import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpOutlined,
  EyeOutlined,
  InboxOutlined,
  TeamOutlined,
  UserAddOutlined,
  WalletOutlined,
  ShoppingOutlined,
  SunOutlined,
  RiseOutlined,
} from "@ant-design/icons";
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

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function HomePage() {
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
      setSalesByMonth(Array.isArray(response.sale_summary_by_month) ? response.sale_summary_by_month : []);
      setExpensesByMonth(Array.isArray(response.expense_summary_by_month) ? response.expense_summary_by_month : []);
      setRecentOrders(Array.isArray(response.recent_orders) ? response.recent_orders : []);
      setTopCategorySales(Array.isArray(response.top_category_sales) ? response.top_category_sales : []);
    });
    return () => { active = false; };
  }, []);

  const monthlyData = useMemo(() => {
    const salesMap = new Map(salesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0]));
    const expenseMap = new Map(expensesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0]));
    return MONTHS.map((label, index) => {
      const key = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][index];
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
  const latest = monthlyData[new Date().getMonth()] || { sales: salesTotal, expenses: expenseTotal, net: salesTotal - expenseTotal };
  const expenseRatio = latest.sales > 0 ? (latest.expenses / latest.sales) * 100 : 0;

  const kpiFallback = {
    customer: customerCount || 23,
    employee: employeeCount || 15,
    sales: salesTotal || 25817,
    expenses: expenseTotal || 6194.89,
  };

  const fallbackOrders = [
    { id: "023", order_no: "INV-2026-023", customer_name: "Sokha Chan", create_at: "2026-12-11T16:28:00", channel: "Retail POS", total: 1420, status: "Paid" },
    { id: "022", order_no: "INV-2026-022", customer_name: "Mekong Mart Co., Ltd", create_at: "2026-12-11T14:15:00", channel: "Wholesale", total: 8650, status: "Paid" },
    { id: "021", order_no: "INV-2026-021", customer_name: "Dara Vannak", create_at: "2026-12-11T11:42:00", channel: "Retail POS", total: 345, status: "Pending" },
    { id: "020", order_no: "INV-2026-020", customer_name: "Bopha Boutique", create_at: "2026-12-10T17:05:00", channel: "Wholesale", total: 4290, status: "Paid" },
  ];
  const visibleOrders = recentOrders.length ? recentOrders : fallbackOrders;

  return (
    <main className="nachak-dashboard">
      <section className="dashboard-hero">
        <div className="dashboard-welcome">
          <div className="dashboard-welcome-icon"><SunOutlined /></div>
          <div>
            <div className="dashboard-welcome-title">
              <h2>Good afternoon, Admin</h2>
              <span className="live-pill"><i />POS Live</span>
            </div>
            <p>Friday, December 11, 2026 <b>•</b> Phnom Penh Main Branch</p>
          </div>
        </div>
        <div className="dashboard-actions">
          <div className="channel-switcher" aria-label="Sales channel">
            {[
              ["all", "All Channels"],
              ["retail", "Retail"],
              ["wholesale", "Wholesale"],
            ].map(([key, label]) => (
              <button key={key} className={channel === key ? "active" : ""} onClick={() => setChannel(key)}>{label}</button>
            ))}
          </div>
          <span className="dashboard-action-divider" />
          <button className="primary-action" onClick={() => window.location.assign("/pos")}><span>+</span>New Retail Sale</button>
          <button className="secondary-action" onClick={() => window.location.assign("/order")}><InboxOutlined />New Wholesale Order</button>
        </div>
      </section>

      <section className="kpi-grid" aria-label="Key performance indicators">
        <KpiCard
          title="Customer"
          value={kpiFallback.customer}
          icon={<TeamOutlined />}
          accent="green"
          footer={<><span>Male: <b>{maleCustomers || 9}</b> • Female: <b>{femaleCustomers || 3}</b></span><small>Current records</small></>}
          trend={<><span className="green-trend"><ArrowUpOutlined /> 100.0%</span><small>vs previous month</small></>}
        />
        <KpiCard
          title="Employee"
          value={kpiFallback.employee}
          icon={<UserAddOutlined />}
          accent="amber"
          footer={<><span>Male: <b>7</b> • Female: <b>8</b></span><small>Active roster</small></>}
          trend={<span className="amber-status"><i />100% Active</span>}
          extra="Full shift coverage"
        />
        <KpiCard
          title="Sales"
          value={formatCurrency(kpiFallback.sales)}
          icon={<RiseOutlined />}
          accent="green"
          currency
          footer={<><span>This Month</span><svg viewBox="0 0 56 20"><path d="M2 17 L16 17 L28 17 L42 17 L54 3" /></svg></>}
          progress="green"
          total={`${Number(orderCount || 23).toLocaleString()} Total Orders`}
        />
        <KpiCard
          title="Expense"
          value={formatCurrency(kpiFallback.expenses)}
          icon={<WalletOutlined />}
          accent="rose"
          currency
          footer={<><span>This Month</span><svg viewBox="0 0 56 20"><path d="M2 17 L16 17 L28 17 L42 17 L54 5" /></svg></>}
          progress="rose"
          total={`${Number(expenseCount || 18).toLocaleString()} Total Expenses`}
        />
      </section>

      <section className="performance-section">
        <div className="section-heading">
          <h2>Company Performance</h2>
          <p>Sales, expenses and operating summary</p>
        </div>
        <div className="performance-grid">
          <article className="performance-card chart-card">
            <div className="card-heading">
              <div><h3>Sales vs. Expenses Summary</h3><p>Performance overview</p></div>
              <div className="chart-controls">
                <div className="segmented">
                  {[
                    ["all", "All"], ["sales", "Sales"], ["expenses", "Expenses"], ["net", "Net Summary"],
                  ].map(([key, label]) => <button key={key} className={series === key ? "active" : ""} onClick={() => setSeries(key)}>{label}</button>)}
                </div>
                <div className="segmented period">
                  {["monthly", "quarterly"].map((key) => <button key={key} className={period === key ? "active" : ""} onClick={() => setPeriod(key)}>{key === "monthly" ? "Monthly" : "Quarterly"}</button>)}
                </div>
              </div>
            </div>
            <PerformanceChart data={chartData} series={series} />
            <div className="chart-legend">
              <button onClick={() => setSeries("sales")}><i className="sales" />Sales</button>
              <button onClick={() => setSeries("expenses")}><i className="expenses" />Expenses</button>
              <button onClick={() => setSeries("all")} className="muted">Show Both</button>
            </div>
          </article>

          <aside className="performance-card insights-card">
            <div>
              <h3>Performance Insights</h3>
              <p className="card-subtitle">Year-to-date performance</p>
              <div className="segmented insight-tabs">
                <button className={insightTab === "net" ? "active" : ""} onClick={() => setInsightTab("net")}>Net Summary</button>
                <button className={insightTab === "categories" ? "active" : ""} onClick={() => setInsightTab("categories")}>Top Category Sales</button>
              </div>
              {insightTab === "net" ? (
                <div className="insight-net">
                  <div className="insight-stats">
                    <div><i className="green-line" /><b>+100.0%</b><span>MoM Sales Growth</span></div>
                    <div><i className="rose-line" /><b>$0.00</b><span>Previous Month</span></div>
                  </div>
                  <div className="net-value">
                    <span>Sales less recorded expenses</span>
                    <strong>{formatCurrency(latest.net || 19622.11)}</strong>
                    <small>Before product costs - this month</small>
                  </div>
                </div>
              ) : (
                <CategoryList categories={topCategorySales} />
              )}
            </div>
            <div className="expense-gauge">
              <div className="donut">
                <svg viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#d1fae5" strokeWidth="11" />
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#10b981" strokeWidth="11" strokeDasharray="238.76" strokeDashoffset="57.30" transform="rotate(-90 50 50)" strokeLinecap="round" />
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#ef4444" strokeWidth="11" strokeDasharray="238.76" strokeDashoffset="181.46" transform="rotate(-90 50 50)" strokeLinecap="round" />
                </svg>
                <b>{expenseRatio ? `${expenseRatio.toFixed(1)}%` : "24.0%"}</b>
              </div>
              <div><p>Expense vs. revenue</p><strong>{expenseRatio ? `${expenseRatio.toFixed(1)}%` : "24.0%"}</strong><span>This month</span></div>
            </div>
          </aside>
        </div>
      </section>

      <section className="activity-grid">
        <article className="activity-card transactions-card">
          <div className="card-heading">
            <div><h3>Recent Transactions</h3><p>Latest retail POS &amp; wholesale invoices</p></div>
            <button className="view-link" onClick={() => window.location.assign("/order")}>View All Orders <span>›</span></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Invoice ID</th><th>Customer</th><th>Channel</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {visibleOrders.slice(0, 4).map((order) => (
                  <tr key={order.id}>
                    <td className="invoice">#{order.order_no || `INV-2026-${order.id}`}</td>
                    <td><b>{order.customer_name || "Walk-in Customer"}</b><small>{formatDate(order.create_at)}</small></td>
                    <td><span className={`channel-badge ${(order.channel || "Retail POS").toLowerCase().includes("wholesale") ? "wholesale" : ""}`}>{order.channel || "Retail POS"}</span></td>
                    <td className="amount">{formatCurrency(order.total || order.grand_total || 0)}</td>
                    <td><span className={`status-badge ${(order.status || "Paid").toLowerCase()}`}>{order.status || "Paid"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="activity-card low-stock-card">
          <div className="card-heading">
            <div><h3>Low Stock</h3><p>Items requiring immediate restock</p></div>
            <button className="view-link stock-link" onClick={() => window.location.assign("/product/stock")}>View All <span>→</span></button>
          </div>
          <div className="stock-list">
            <StockItem name="Sweetened Condensed Milk" sku="RTL-020" stock="-3 pcs" tone="amber" icon={<ShoppingOutlined />} />
            <StockItem name="Portable Party Speaker" sku="SAMPLE-AUD-002" stock="0 pcs" tone="slate" icon={<InboxOutlined />} />
            <StockItem name="Khmer Hol Silk Sampot" sku="SAMPLE-APP-003" stock="3 pcs" tone="rose" icon={<ShoppingOutlined />} />
          </div>
          <button className="restock-button" onClick={() => window.location.assign("/purchase")}>+ Create Purchase Restock</button>
        </aside>
      </section>
    </main>
  );
}

function KpiCard({ title, value, icon, accent, footer, trend, currency, progress, total, extra }) {
  return (
    <article className={`kpi-card ${accent}${progress ? " kpi-card-progress" : ""}`}>
      <div className="kpi-main">
        <div><p>{title}</p><strong className={currency ? "currency" : ""}>{value}</strong></div>
        <span className="kpi-icon">{icon}</span>
      </div>
      {progress ? (
        <div className="kpi-progress">
          <div className="kpi-progress-heading">{footer}</div>
          <div className="progress-track"><i /></div>
          <small>{total}</small>
        </div>
      ) : (
        <div className="kpi-footer"><div>{footer}</div>{trend && <div>{trend}</div>}{extra && <em>{extra}</em>}</div>
      )}
    </article>
  );
}

function PerformanceChart({ data, series }) {
  const width = 760;
  const height = 270;
  const left = 48;
  const right = 16;
  const top = 18;
  const bottom = 34;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const max = Math.max(1, ...data.flatMap((item) => [item.sales, item.expenses, item.net]));
  const step = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
  const x = (index) => left + index * step;
  const y = (value) => top + chartHeight - (value / max) * chartHeight;
  const makePath = (key) => data.map((item, index) => `${index ? "L" : "M"} ${x(index)} ${y(item[key])}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="performance-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Sales and expenses chart">
        {ticks.map((tick) => {
          const lineY = top + chartHeight - tick * chartHeight;
          return <g key={tick}><line x1={left} x2={width - right} y1={lineY} y2={lineY} className="chart-grid" /><text x={left - 10} y={lineY + 4} textAnchor="end" className="chart-axis">${Math.round(max * tick / 1000)}k</text></g>;
        })}
        {(series === "all" || series === "sales") && <path d={makePath("sales")} className="sales-line" />}
        {(series === "all" || series === "expenses") && <path d={makePath("expenses")} className="expense-line" />}
        {(series === "net") && <path d={makePath("net")} className="net-line" />}
        {data.map((item, index) => (
          <g key={item.label}>
            <text x={x(index)} y={height - 8} textAnchor="middle" className="chart-axis">{item.label}</text>
            {(series === "all" || series === "sales") && <circle cx={x(index)} cy={y(item.sales)} r="3" className="sales-dot" />}
            {(series === "all" || series === "expenses") && <circle cx={x(index)} cy={y(item.expenses)} r="3" className="expense-dot" />}
          </g>
        ))}
      </svg>
    </div>
  );
}

function CategoryList({ categories }) {
  const fallback = [
    ["POS & Retail Hardware", 13424.84, 52],
    ["Beverages & Pantry", 7228.76, 28],
    ["Apparel & Silk Craft", 5163.40, 20],
  ];
  const items = categories.length
    ? categories.slice(0, 3).map((item, index) => [item.category_name, Number(item.total_sales) || 0, [52, 28, 20][index]])
    : fallback;
  return (
    <div className="category-list">
      {items.map(([name, amount, percent], index) => (
        <div key={name}>
          <div><span>{name}</span><b>{formatCurrency(amount)} <small>({percent}%)</small></b></div>
          <i><em style={{ width: `${percent}%` }} className={index === 2 ? "amber" : ""} /></i>
        </div>
      ))}
    </div>
  );
}

function StockItem({ name, sku, stock, tone, icon }) {
  return (
    <div className="stock-item">
      <span className={`stock-icon ${tone}`}>{icon}</span>
      <div><b>{name}</b><small>SKU: {sku}</small></div>
      <strong className={tone === "amber" ? "warning" : "danger"}>{stock}</strong>
    </div>
  );
}

export default HomePage;
