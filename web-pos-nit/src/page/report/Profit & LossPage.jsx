import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Input, message, Table } from "antd";
import {
  MdAccountBalanceWallet,
  MdAttachMoney,
  MdDownload,
  MdInventory2,
  MdReceiptLong,
  MdTrendingUp,
} from "react-icons/md";
import { Chart } from "react-google-charts";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./Profit & LossPage.css";

const DAY_MS = 24 * 60 * 60 * 1000;

const toDateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");

const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const shiftDate = (value, days) => {
  const date = parseDateKey(value);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
};

const getDateKey = (value) => {
  const match = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toDateKey(date);
};

const formatDate = (
  value,
  options = { month: "2-digit", day: "2-digit", year: "numeric" }
) => parseDateKey(value).toLocaleDateString("en-US", options);

const formatMoney = (value) => `$${Number(value || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const getMonthRange = () => {
  const endDate = toDateKey(new Date());
  return { startDate: `${endDate.slice(0, 7)}-01`, endDate };
};

const getRange = (preset) => {
  const today = toDateKey(new Date());
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "yesterday") {
    const yesterday = shiftDate(today, -1);
    return { startDate: yesterday, endDate: yesterday };
  }
  const days = preset === "11days" ? 11 : 30;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round(
    (parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS
  ) + 1;
  return {
    startDate: shiftDate(startDate, -days),
    endDate: shiftDate(endDate, -days),
  };
};

const getChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const loadList = async (resource, data = {}) => {
  const response = await request(resource, "GET", data);
  if (!response || response.error || !Array.isArray(response.list)) {
    return null;
  }
  return response.list;
};

const summarizeRange = (orders, expenses, costMap, startDate, endDate) => {
  const byDate = new Map();
  const start = parseDateKey(startDate);
  const end = parseDateKey(endDate);

  for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const dateKey = toDateKey(date);
    byDate.set(dateKey, {
      date: dateKey,
      sales: 0,
      costOfGoodsSold: 0,
      expenses: 0,
    });
  }

  orders.forEach((order) => {
    const date = getDateKey(order.create_at);
    const row = byDate.get(date);
    if (!row) return;

    row.sales += Number(order.total_amount) || 0;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const quantity = Number(item.quantity ?? item.qty) || 0;
      const itemCost = Number(item.cost);
      const fallbackCost = costMap.get(String(item.product_id));
      const unitCost =
        item.cost !== null && item.cost !== undefined && Number.isFinite(itemCost)
          ? itemCost
          : Number(fallbackCost) || 0;
      row.costOfGoodsSold += quantity * unitCost;
    });
  });

  expenses.forEach((expense) => {
    const date = getDateKey(expense.expense_date || expense.date || expense.create_at);
    const row = byDate.get(date);
    if (row) row.expenses += Number(expense.amount) || 0;
  });

  return Array.from(byDate.values()).map((row) => {
    const grossProfit = row.sales - row.costOfGoodsSold;
    return {
      ...row,
      grossProfit,
      netProfit: grossProfit - row.expenses,
    };
  });
};

const sumRows = (rows) => rows.reduce(
  (totals, row) => ({
    sales: totals.sales + row.sales,
    costOfGoodsSold: totals.costOfGoodsSold + row.costOfGoodsSold,
    grossProfit: totals.grossProfit + row.grossProfit,
    expenses: totals.expenses + row.expenses,
    netProfit: totals.netProfit + row.netProfit,
  }),
  { sales: 0, costOfGoodsSold: 0, grossProfit: 0, expenses: 0, netProfit: 0 }
);

function Sparkline({ values, color }) {
  const width = 48;
  const height = 25;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const span = max - min || 1;
  const points = values.map((value, index) => {
    const x = values.length < 2 ? width / 2 : (index / (values.length - 1)) * width;
    const y = height - 2 - (((value || 0) - min) / span) * (height - 5);
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg className="sale-summary-sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function MetricCard({ title, value, change, color, tint, icon: Icon, sparkValues }) {
  return (
    <article className="sale-summary-metric" style={{ "--metric-color": color, "--metric-tint": tint }}>
      <div className="sale-summary-metric-top">
        <span>{title}</span>
        <span className="sale-summary-metric-icon"><Icon /></span>
      </div>
      <div className="sale-summary-metric-bottom">
        <strong>{formatMoney(value)}</strong>
        <div className="sale-summary-metric-trend">
          {change === null ? (
            <span className="sale-summary-change-neutral">No comparison</span>
          ) : (
            <span className={`sale-summary-change ${change >= 0 ? "is-positive" : "is-negative"}`}>
              <MdTrendingUp /> {change >= 0 ? "+" : ""}{change.toFixed(1)}%
            </span>
          )}
          <Sparkline values={sparkValues} color={color} />
        </div>
      </div>
    </article>
  );
}

function ProfitLossPage() {
  const initialRange = useMemo(getMonthRange, []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [appliedRange, setAppliedRange] = useState(initialRange);
  const [activePreset, setActivePreset] = useState("month");
  const [orders, setOrders] = useState([]);
  const [previousOrders, setPreviousOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRange = useCallback(async (range) => {
    const previousRange = getPreviousRange(range.startDate, range.endDate);
    setLoading(true);
    const current = await loadList("order", {
      start_date: range.startDate,
      end_date: range.endDate,
    });
    const previous = current
      ? await loadList("order", {
        start_date: previousRange.startDate,
        end_date: previousRange.endDate,
      })
      : null;

    if (!current || !previous) {
      message.error("Could not load orders for the selected profit and loss period.");
    } else {
      setOrders(current);
      setPreviousOrders(previous);
      setAppliedRange(range);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const previousRange = getPreviousRange(initialRange.startDate, initialRange.endDate);

    Promise.all([
      loadList("order", { start_date: initialRange.startDate, end_date: initialRange.endDate }),
      loadList("expanse"),
      loadList("product"),
    ]).then(async ([current, expenseList, productList]) => {
      if (!active) return;
      const previous = current
        ? await loadList("order", {
          start_date: previousRange.startDate,
          end_date: previousRange.endDate,
        })
        : null;
      if (!active) return;
      if (!current || !previous || !expenseList || !productList) {
        message.error("Could not load all profit and loss report data.");
      } else {
        setOrders(current);
        setPreviousOrders(previous);
        setExpenses(expenseList);
        setProducts(productList);
      }
      setLoading(false);
    });

    return () => { active = false; };
  }, [initialRange]);

  const productCostMap = useMemo(
    () => new Map(products.map((product) => [
      String(product.id),
      Number(product.cost ?? product.purchase_price ?? product.buy_price) || 0,
    ])),
    [products]
  );

  const currentRows = useMemo(
    () => summarizeRange(orders, expenses, productCostMap, appliedRange.startDate, appliedRange.endDate),
    [orders, expenses, productCostMap, appliedRange]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedRange.startDate, appliedRange.endDate),
    [appliedRange]
  );
  const previousRows = useMemo(
    () => summarizeRange(previousOrders, expenses, productCostMap, previousRange.startDate, previousRange.endDate),
    [previousOrders, expenses, productCostMap, previousRange]
  );
  const totals = useMemo(() => sumRows(currentRows), [currentRows]);
  const previousTotals = useMemo(() => sumRows(previousRows), [previousRows]);
  const rangeLabel = `${currentRows.length} Days (${formatDate(appliedRange.startDate, { month: "short", day: "2-digit" })} – ${formatDate(appliedRange.endDate, { month: "short", day: "2-digit", year: "numeric" })})`;
  const averageNetProfit = currentRows.length ? totals.netProfit / currentRows.length : 0;

  const metricRows = [
    { key: "sales", label: "Sales Revenue", value: totals.sales, color: "#5b4bd8", tint: "#f0edff", icon: MdAttachMoney },
    { key: "costOfGoodsSold", label: "Cost of Goods Sold", value: totals.costOfGoodsSold, color: "#e19b36", tint: "#fff5e3", icon: MdInventory2 },
    { key: "grossProfit", label: "Gross Profit", value: totals.grossProfit, color: "#2b9b79", tint: "#e8f7f1", icon: MdTrendingUp },
    { key: "expenses", label: "Operating Expenses", value: totals.expenses, color: "#e46e58", tint: "#fff0ed", icon: MdReceiptLong },
    { key: "netProfit", label: "Net Profit", value: totals.netProfit, color: "#339eaa", tint: "#e8f8f8", icon: MdAccountBalanceWallet },
  ];

  const statementRows = metricRows.map((metric) => {
    const change = getChange(metric.value, previousTotals[metric.key]);
    const revenuePercent = totals.sales ? (metric.value / totals.sales) * 100 : 0;
    const status = change === null
      ? "No comparison"
      : metric.key === "costOfGoodsSold" || metric.key === "expenses"
        ? change <= 0 ? "Optimal" : "Increased"
        : change >= 0 ? "Upward trend" : "Downward trend";
    return { ...metric, change, revenuePercent, status };
  });

  const chartData = useMemo(() => [
    ["Date", "Sales Revenue", "Operating Expenses", "Net Profit"],
    ...currentRows.map((row) => [
      formatDate(row.date, { month: "short", day: "2-digit" }),
      row.sales,
      row.expenses,
      row.netProfit,
    ]),
  ], [currentRows]);

  const chartOptions = {
    curveType: "function",
    seriesType: "line",
    series: {
      0: { color: "#5b4bd8", lineWidth: 3 },
      1: { color: "#e19b36", lineWidth: 3 },
      2: { type: "area", color: "#2b9b79", lineWidth: 3, areaOpacity: 0.1 },
    },
    legend: { position: "none" },
    backgroundColor: "transparent",
    chartArea: { left: 70, top: 20, right: 24, bottom: 56, width: "90%", height: "78%" },
    hAxis: {
      textStyle: { color: "#737d8c", fontSize: 10 },
      baselineColor: "#e1e5eb",
      gridlines: { color: "transparent" },
    },
    vAxis: {
      format: "$#,##0",
      textStyle: { color: "#737d8c", fontSize: 10 },
      baselineColor: "#e1e5eb",
      gridlines: { count: 5, color: "#e7eaf0" },
      minorGridlines: { count: 0 },
    },
    tooltip: { textStyle: { fontSize: 11 } },
  };

  const columns = [
    {
      title: "Metrics",
      dataIndex: "label",
      key: "label",
      render: (value, row) => <span className="profit-loss-metric-label" style={{ "--metric-color": row.color }}>{value}</span>,
    },
    { title: "Period Total", dataIndex: "value", key: "value", align: "right", render: formatMoney },
    {
      title: "% of Revenue",
      dataIndex: "revenuePercent",
      key: "revenuePercent",
      align: "right",
      render: (value) => `${value.toFixed(1)}%`,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status, row) => (
        <span className={`profit-loss-status ${row.change === null ? "is-neutral" : ["Downward trend", "Increased"].includes(status) ? "is-down" : ""}`}>
          {status}
        </span>
      ),
    },
  ];

  const applyFilter = () => {
    if (!startDate || !endDate) {
      message.warning("Select both start and end dates.");
      return;
    }
    if (startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }
    setActivePreset(null);
    fetchRange({ startDate, endDate });
  };

  const applyPreset = (preset) => {
    const range = preset === "month" ? getMonthRange() : getRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setActivePreset(preset);
    fetchRange(range);
  };

  const exportCsv = () => {
    const rows = [
      ["Financial Statement Summary", `${appliedRange.startDate} to ${appliedRange.endDate}`],
      ["Metrics", "Period Total", "% of Revenue", "Status"],
      ...statementRows.map((row) => [
        row.label,
        row.value.toFixed(2),
        `${row.revenuePercent.toFixed(1)}%`,
        row.status,
      ]),
      [],
      ["Date", "Sales Revenue", "Cost of Goods Sold", "Gross Profit", "Operating Expenses", "Net Profit"],
      ...currentRows.map((row) => [
        row.date,
        row.sales.toFixed(2),
        row.costOfGoodsSold.toFixed(2),
        row.grossProfit.toFixed(2),
        row.expenses.toFixed(2),
        row.netProfit.toFixed(2),
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `profit-loss-${appliedRange.startDate}-${appliedRange.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Profit & Loss", 40, 40);
    doc.setFontSize(9);
    doc.text(`${appliedRange.startDate} to ${appliedRange.endDate}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Metrics", "Period Total", "% of Revenue", "Status"]],
      body: statementRows.map((row) => [
        row.label,
        formatMoney(row.value),
        `${row.revenuePercent.toFixed(1)}%`,
        row.status,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [91, 75, 216] },
    });
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 18,
      head: [["Date", "Sales Revenue", "COGS", "Gross Profit", "Expenses", "Net Profit"]],
      body: currentRows.map((row) => [
        row.date,
        formatMoney(row.sales),
        formatMoney(row.costOfGoodsSold),
        formatMoney(row.grossProfit),
        formatMoney(row.expenses),
        formatMoney(row.netProfit),
      ]),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [91, 75, 216] },
    });
    doc.save(`profit-loss-${appliedRange.startDate}-${appliedRange.endDate}.pdf`);
  };

  const exportMenu = {
    items: [
      { key: "csv", label: "Export CSV", icon: <MdDownload /> },
      { key: "pdf", label: "Export PDF", icon: <MdDownload /> },
    ],
    onClick: ({ key }) => (key === "csv" ? exportCsv() : exportPdf()),
  };

  return (
    <MainPage>
      <div className="sale-summary-page profit-loss-theme">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Profit &amp; Loss</div>
          <div className="sale-summary-title-row">
            <h1>Profit &amp; Loss</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Profit and loss overview">
          {metricRows.map((metric) => (
            <MetricCard
              key={metric.key}
              title={metric.label}
              value={metric.value}
              change={getChange(metric.value, previousTotals[metric.key])}
              color={metric.color}
              tint={metric.tint}
              icon={metric.icon}
              sparkValues={currentRows.map((row) => row[metric.key])}
            />
          ))}
        </section>

        <section className="sale-summary-filter-bar" aria-label="Profit and loss report filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            <Button onClick={() => applyPreset("month")} loading={loading}>This Month</Button>
            <Button type="primary" className="sale-summary-filter-button" onClick={applyFilter} loading={loading}>Filter</Button>
          </div>
          <div className="sale-summary-presets">
            <button type="button" className={activePreset === "today" ? "is-active" : ""} onClick={() => applyPreset("today")}>Today</button>
            <button type="button" className={activePreset === "yesterday" ? "is-active" : ""} onClick={() => applyPreset("yesterday")}>Yesterday</button>
            <button type="button" className={activePreset === "11days" ? "is-active" : ""} onClick={() => applyPreset("11days")}>Last 11 Days</button>
            <button type="button" className={activePreset === "30days" ? "is-active" : ""} onClick={() => applyPreset("30days")}>Last 30 Days</button>
          </div>
        </section>

        <section className="sale-summary-trend-panel">
          <div className="sale-summary-panel-heading">
            <div>
              <h2>Profit &amp; Loss Performance</h2>
              <p>Daily sales, expenses, and net profit for {rangeLabel}</p>
            </div>
            <div className="sale-summary-chart-actions profit-loss-chart-legend">
              <span><i className="is-sales" /> Sales Revenue</span>
              <span><i className="is-expenses" /> Expenses</span>
              <span><i className="is-profit" /> Net Profit</span>
              <Dropdown menu={exportMenu} trigger={["click"]}>
                <Button icon={<MdDownload />}>Export CSV/PDF</Button>
              </Dropdown>
            </div>
          </div>
          {loading ? (
            <div className="sale-summary-chart-placeholder">Loading profit and loss...</div>
          ) : currentRows.length ? (
            <div className="profit-loss-chart">
              <Chart chartType="ComboChart" width="100%" height="100%" data={chartData} options={chartOptions} />
            </div>
          ) : (
            <div className="sale-summary-chart-placeholder">No profit and loss data found for this period</div>
          )}
          <div className="profit-loss-chart-average">
            Average net profit per day: <strong>{formatMoney(averageNetProfit)}</strong>
          </div>
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Financial Statement Summary</h2>
            <span>{rangeLabel}</span>
          </div>
          <Table
            columns={columns}
            dataSource={statementRows}
            rowKey="key"
            loading={loading}
            pagination={false}
            scroll={{ x: 680 }}
            locale={{ emptyText: "No financial data found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ProfitLossPage;
