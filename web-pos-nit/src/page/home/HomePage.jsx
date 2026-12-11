import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Segmented, Space, Table, Tag, Typography } from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { request } from "../../util/helper";
import HomeGrid from "../../component/home/HomeGrid";
import "./HomePage.css";

const MONTHS = [
  { key: "january", label: "Jan" },
  { key: "february", label: "Feb" },
  { key: "march", label: "Mar" },
  { key: "april", label: "Apr" },
  { key: "may", label: "May" },
  { key: "june", label: "Jun" },
  { key: "july", label: "Jul" },
  { key: "august", label: "Aug" },
  { key: "september", label: "Sep" },
  { key: "october", label: "Oct" },
  { key: "november", label: "Nov" },
  { key: "december", label: "Dec" },
];

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const formatAmount = (value) => currencyFormatter.format(Number(value) || 0);

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const percentageChange = (current, previous) => {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
};

const metricConfig = {
  Sales: { key: "sales", color: "#319874" },
  Expenses: { key: "expenses", color: "#c75d62" },
  "Net Summary": { key: "net", color: "#637f74" },
};

function HomePage() {
  const navigate = useNavigate();
  const [home, setHome] = useState([]);
  const [salesByMonth, setSalesByMonth] = useState([]);
  const [expensesByMonth, setExpensesByMonth] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [topCategorySales, setTopCategorySales] = useState([]);
  const [metric, setMetric] = useState("Sales");
  const [period, setPeriod] = useState("Monthly");
  const [summaryTab, setSummaryTab] = useState("Net Summary");

  useEffect(() => {
    let active = true;
    request("dashboard", "get").then((response) => {
      if (!active) return;
      if (!response || response === false || response.error) {
        console.error("Could not load dashboard data:", response?.error || "Invalid response.");
        return;
      }

      setHome(Array.isArray(response.dashboard) ? response.dashboard : []);
      setSalesByMonth(
        Array.isArray(response.sale_summary_by_month)
          ? response.sale_summary_by_month
          : []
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
    const sales = new Map(
      salesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0])
    );
    const expenses = new Map(
      expensesByMonth.map((item) => [String(item.month).toLowerCase(), Number(item.total) || 0])
    );
    const lastMonth = new Date().getMonth();

    return MONTHS.slice(0, lastMonth + 1).map(({ key, label }) => {
      const salesTotal = sales.get(key) || 0;
      const expenseTotal = expenses.get(key) || 0;
      return {
        label,
        sales: salesTotal,
        expenses: expenseTotal,
        net: salesTotal - expenseTotal,
      };
    });
  }, [salesByMonth, expensesByMonth]);

  const quarterlyData = useMemo(() => [0, 1, 2, 3].map((quarter) => {
    const months = monthlyData.slice(quarter * 3, quarter * 3 + 3);
    return {
      label: `Q${quarter + 1}`,
      sales: months.reduce((sum, month) => sum + month.sales, 0),
      expenses: months.reduce((sum, month) => sum + month.expenses, 0),
      net: months.reduce((sum, month) => sum + month.net, 0),
    };
  }).filter((quarter) => {
    const quarterNumber = Number(quarter.label.slice(1));
    return monthlyData.length > (quarterNumber - 1) * 3;
  }), [monthlyData]);

  const chartData = useMemo(() => {
    const rows = period === "Monthly" ? monthlyData : quarterlyData;
    if (metric === "Net Summary") {
      return [
        ["Period", metric],
        ...rows.map((row) => [row.label, row.net]),
      ];
    }
    return [
      ["Period", "Sales", "Expenses"],
      ...rows.map((row) => [row.label, row.sales, row.expenses]),
    ];
  }, [metric, period, monthlyData, quarterlyData]);

  const selectedChartOptions = {
    colors: metric === "Net Summary"
      ? [metricConfig["Net Summary"].color]
      : ["#319874", "#c75d62"],
    areaOpacity: metric === "Net Summary" ? 0.12 : 0.09,
    lineWidth: 2,
    pointSize: 4,
    backgroundColor: "transparent",
    curveType: "function",
    legend: {
      position: metric === "Net Summary" ? "none" : "bottom",
      textStyle: { color: "#68746d", fontSize: 11 },
    },
    series: metric === "Net Summary"
      ? { 0: { lineWidth: 3, areaOpacity: 0.12 } }
      : {
        0: { lineWidth: metric === "Sales" ? 3 : 2 },
        1: { lineWidth: metric === "Expenses" ? 3 : 2 },
      },
    hAxis: {
      textStyle: { color: "#7a8580", fontSize: 11 },
      baselineColor: "#e5ebe7",
      gridlines: { color: "transparent" },
    },
    vAxis: {
      format: "$#,##0",
      gridlines: { count: 5, color: "#edf0ee" },
      minorGridlines: { count: 0 },
      textStyle: { color: "#87918b", fontSize: 10 },
      baselineColor: "#e5ebe7",
    },
    chartArea: { left: 62, top: 16, right: 16, bottom: 34, width: "90%", height: "82%" },
  };

  const latest = monthlyData[monthlyData.length - 1] || {
    sales: 0,
    expenses: 0,
    net: 0,
  };
  const previous = monthlyData[monthlyData.length - 2] || {
    sales: 0,
    expenses: 0,
    net: 0,
  };
  const expenseRatio = latest.sales > 0
    ? Math.min((latest.expenses / latest.sales) * 100, 100)
    : 0;
  const expenseComposition = [
    ["Category", "Amount"],
    ["Expenses", latest.expenses],
    ["Remaining revenue", Math.max(latest.sales - latest.expenses, 0)],
  ];
  const maxCategorySales = Math.max(
    0,
    ...topCategorySales.map((item) => Number(item.total_sales) || 0)
  );

  const netChartData = [
    ["Month", "Sales less expenses"],
    ...monthlyData.map((item) => [item.label, item.net]),
  ];
  const netChartOptions = {
    legend: { position: "none" },
    colors: ["#319874"],
    backgroundColor: "transparent",
    chartArea: { left: 56, top: 10, right: 12, bottom: 28, width: "90%", height: "82%" },
    hAxis: {
      textStyle: { color: "#7a8580", fontSize: 10 },
      baselineColor: "#e5ebe7",
      gridlines: { color: "transparent" },
    },
    vAxis: {
      format: "$#,##0",
      gridlines: { count: 4, color: "#edf0ee" },
      textStyle: { color: "#87918b", fontSize: 10 },
      baselineColor: "#e5ebe7",
    },
  };

  const orderColumns = [
    {
      title: "Order Name",
      dataIndex: "order_no",
      key: "order_no",
      render: (value, order) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{value || `#${order.id}`}</Typography.Text>
          <Typography.Text type="secondary">{formatDate(order.create_at)}</Typography.Text>
        </Space>
      ),
    },
    {
      title: "Description",
      key: "customer",
      render: (_, order) => (
        <Space direction="vertical" size={0}>
          <Typography.Text>{order.customer_name || "Walk-in Customer"}</Typography.Text>
          <Typography.Text className="home-order-items" type="secondary">
            {order.item_summary || "No item details"}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, order) => (
        <Button
          type="text"
          size="small"
          icon={<EyeOutlined />}
          aria-label={`View ${order.order_no || `order ${order.id}`}`}
        />
      ),
    },
  ];

  return (
    <main className="home-page">
      <HomeGrid data={home} monthlyData={monthlyData} />

      <section className="home-company-section">
        <div className="home-section-heading">
          <div>
            <Typography.Title level={5}>Company Performance</Typography.Title>
            <Typography.Text type="secondary">
              Sales, expenses and operating summary
            </Typography.Text>
          </div>
        </div>

        <div className="home-dashboard-grid">
          <article className="home-panel home-performance-panel">
            <div className="home-panel-heading">
              <div>
                <Typography.Text strong>Sales vs. Expenses Summary</Typography.Text>
                <Typography.Text className="home-panel-subtitle" type="secondary">
                  Performance overview
                </Typography.Text>
              </div>
              <div className="home-chart-controls">
                <Segmented
                  size="small"
                  value={metric}
                  onChange={setMetric}
                  options={["Sales", "Expenses", "Net Summary"]}
                  aria-label="Select performance metric"
                />
                <Segmented
                  size="small"
                  value={period}
                  onChange={setPeriod}
                  options={["Monthly", "Quarterly"]}
                  aria-label="Select chart period"
                />
              </div>
            </div>
            <Chart
              chartType="AreaChart"
              width="100%"
              height="246px"
              data={chartData}
              options={selectedChartOptions}
            />
          </article>

          <aside className="home-panel home-summary-panel">
            <div className="home-panel-heading">
              <div>
                <Typography.Text strong>Performance Insights</Typography.Text>
                <Typography.Text className="home-panel-subtitle" type="secondary">
                  Year-to-date performance
                </Typography.Text>
              </div>
            </div>
            <Segmented
              className="home-summary-tabs"
              size="small"
              value={summaryTab}
              onChange={setSummaryTab}
              options={["Net Summary", "Top Category Sales"]}
              aria-label="Select summary view"
            />
            {summaryTab === "Net Summary" ? (
              <>
                <div className="home-summary-stats">
                  <TrendTile
                    label="Sales vs. last month"
                    current={latest.sales}
                    previous={previous.sales}
                  />
                  <TrendTile
                    label="Expenses vs. last month"
                    current={latest.expenses}
                    previous={previous.expenses}
                    inverse
                  />
                </div>
                <div className="home-summary-result">
                  <span>Sales less recorded expenses</span>
                  <strong>{formatAmount(latest.net)}</strong>
                  <Typography.Text type="secondary">
                    Before product costs - this month
                  </Typography.Text>
                </div>
                <div className="home-expense-ratio">
                  <Chart
                    chartType="PieChart"
                    width="102px"
                    height="102px"
                    data={expenseComposition}
                    options={{
                      pieHole: 0.72,
                      pieSliceText: "none",
                      legend: { position: "none" },
                      chartArea: { width: "96%", height: "96%" },
                      colors: ["#c75d62", "#dcefe5"],
                      backgroundColor: "transparent",
                      tooltip: { trigger: "none" },
                    }}
                  />
                  <div>
                    <Typography.Text strong>Expense vs. revenue</Typography.Text>
                    <Typography.Title level={4}>
                      {latest.sales > 0 ? `${expenseRatio.toFixed(1)}%` : "—"}
                    </Typography.Title>
                    <Typography.Text type="secondary">This month</Typography.Text>
                  </div>
                </div>
              </>
            ) : (
              <div className="home-top-category-list">
                {topCategorySales.length ? topCategorySales.map((item, index) => {
                  const amount = Number(item.total_sales) || 0;
                  const width = maxCategorySales > 0
                    ? `${(amount / maxCategorySales) * 100}%`
                    : "0%";
                  return (
                    <div
                      className="home-top-category"
                      key={item.category_id ?? `${item.category_name}-${index}`}
                    >
                      <div className="home-top-category-label">
                        <span className="home-top-category-rank">{index + 1}</span>
                        <span>{item.category_name}</span>
                        <strong>{formatAmount(amount)}</strong>
                      </div>
                      <div className="home-top-category-track">
                        <span style={{ width }} />
                      </div>
                    </div>
                  );
                }) : (
                  <Typography.Text type="secondary">
                    No category sales recorded this year.
                  </Typography.Text>
                )}
              </div>
            )}
          </aside>

          <article className="home-panel home-recent-orders">
            <div className="home-panel-heading">
              <div>
                <Typography.Text strong>Recent Orders & Activity</Typography.Text>
                <Typography.Text className="home-panel-subtitle" type="secondary">
                  Latest sales across channels
                </Typography.Text>
              </div>
            </div>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              columns={orderColumns}
              dataSource={recentOrders}
              locale={{ emptyText: "No recent orders" }}
              scroll={{ x: 620 }}
            />
          </article>

          <article className="home-panel home-net-panel">
            <div className="home-panel-heading">
              <div>
                <Typography.Text strong>Monthly Net Summary</Typography.Text>
                <Typography.Text className="home-panel-subtitle" type="secondary">
                  Sales minus recorded expenses
                </Typography.Text>
              </div>
              <Tag color="green">This year</Tag>
            </div>
            <Chart
              chartType="ColumnChart"
              width="100%"
              height="210px"
              data={netChartData}
              options={netChartOptions}
            />
            <Typography.Text className="home-net-footnote" type="secondary">
              Operating expenses shown; product costs are not included.
            </Typography.Text>
          </article>
        </div>
      </section>
    </main>
  );
}

function TrendTile({ label, current, previous, inverse = false }) {
  const change = percentageChange(current, previous);
  const isPositive = change !== null && (inverse ? change <= 0 : change >= 0);
  const Icon = change >= 0 ? ArrowUpOutlined : ArrowDownOutlined;
  return (
    <div className={`home-summary-stat ${isPositive ? "home-summary-stat--good" : "home-summary-stat--bad"}`}>
      <strong>
        {change === null ? "—" : (
          <>
            <Icon />
            {change > 0 ? "+" : ""}{change.toFixed(1)}%
          </>
        )}
      </strong>
      <span>{change === null ? "No previous month" : label}</span>
    </div>
  );
}

export default HomePage;
