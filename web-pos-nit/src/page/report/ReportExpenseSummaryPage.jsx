import { useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Input, message, Select, Table } from "antd";
import {
  MdAttachMoney,
  MdDownload,
  MdReceiptLong,
  MdTrendingUp,
} from "react-icons/md";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportExpenseSummaryPage.css";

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

const formatDate = (value, options = { month: "2-digit", day: "2-digit", year: "numeric" }) =>
  parseDateKey(value).toLocaleDateString("en-US", options);

const formatMoney = (value) => `$${Number(value || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const getRange = (preset) => {
  const today = toDateKey(new Date());
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "yesterday") {
    const yesterday = shiftDate(today, -1);
    return { startDate: yesterday, endDate: yesterday };
  }
  const days = preset === "7days" ? 7 : 30;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

const getPercentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const loadList = async (endpoint, label) => {
  try {
    const response = await request(endpoint, "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || `Could not load ${label}.`);
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || `Could not load ${label}.`);
    return null;
  }
};

const getStatusLabel = (expense) => {
  const status = expense.status ?? expense.approval_status;
  return typeof status === "string" && status.trim() ? status : "Recorded";
};

const summarizeExpenses = (expenses, startDate, endDate, type) => {
  const byDate = new Map();
  const selectedType = String(type ?? "").trim().toLowerCase();

  expenses.forEach((expense) => {
    const date = getDateKey(expense.expense_date || expense.date || expense.create_at);
    const name = String(expense.expense_type_name || expense.type || "Uncategorized").trim();
    if (!date || date < startDate || date > endDate) return;
    if (selectedType && name.toLowerCase() !== selectedType) return;

    const row = byDate.get(date) || {
      date,
      count: 0,
      amount: 0,
      categoryAmounts: new Map(),
      statuses: new Set(),
    };
    const amount = Number(expense.amount) || 0;
    row.count += 1;
    row.amount += amount;
    row.categoryAmounts.set(name, (row.categoryAmounts.get(name) || 0) + amount);
    row.statuses.add(getStatusLabel(expense));
    byDate.set(date, row);
  });

  return [...byDate.values()].sort((first, second) => first.date.localeCompare(second.date)).map((row) => {
    const [topCategory, topAmount] = [...row.categoryAmounts.entries()]
      .sort((first, second) => second[1] - first[1])[0] || ["Uncategorized", 0];
    return {
      ...row,
      categoryShare: row.amount > 0 ? (topAmount / row.amount) * 100 : 0,
      topCategory,
      status: row.statuses.size === 1 ? [...row.statuses][0] : "Mixed",
    };
  });
};

const fillChartDays = (rows) => {
  if (!rows.length) return [];
  const rowByDate = new Map(rows.map((row) => [row.date, row]));
  const filled = [];
  for (let date = rows[0].date; date <= rows[rows.length - 1].date; date = shiftDate(date, 1)) {
    filled.push(rowByDate.get(date) || { date, count: 0, amount: 0 });
  }
  return filled;
};

function Sparkline({ values, color }) {
  const points = values.length ? values : [0, 0];
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const spread = max - min || 1;
  const path = points.map((value, index) => {
    const x = points.length === 1 ? 2 : 2 + (index / (points.length - 1)) * 54;
    const y = 24 - ((value - min) / spread) * 20;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");
  return <svg className="sale-summary-sparkline" viewBox="0 0 58 28" aria-hidden="true"><path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" /></svg>;
}

function ExpenseTrendChart({ rows, average }) {
  const width = 1000;
  const height = 220;
  const left = 60;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maximum = Math.max(...rows.map((row) => row.amount), average, 1);
  const maxValue = Math.ceil(maximum / 500) * 500 || 500;
  const points = rows.map((row, index) => ({
    ...row,
    x: left + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth),
    y: top + plotHeight - (row.amount / maxValue) * plotHeight,
  }));
  const linePath = points.map((point, index) => {
    if (!index) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const middle = (previous.x + point.x) / 2;
    return `C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }).join(" ");
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
    : "";
  const peak = points.reduce((best, point) => point.amount > best.amount ? point : best, points[0] || { amount: 0, x: left, y: top });
  const labels = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length > 4) {
    for (let index = 0; index < 5; index += 1) labels.add(Math.round(index * (rows.length - 1) / 5));
  }

  if (!rows.length) return <div className="sale-summary-chart-placeholder">No expenses found for this period</div>;
  return (
    <div className="sale-summary-chart expense-summary-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily expense trend">
        <defs>
          <linearGradient id="expense-line-gradient" x1="0" x2="1">
            <stop offset="0%" stopColor="#31a77d" />
            <stop offset="100%" stopColor="#269f78" />
          </linearGradient>
          <linearGradient id="expense-area-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#39b98d" stopOpacity=".23" />
            <stop offset="100%" stopColor="#39b98d" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {Array.from({ length: 5 }, (_, index) => {
          const value = maxValue * (4 - index) / 4;
          const y = top + (plotHeight * index) / 4;
          return (
            <g key={index}>
              <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
              <text x={left - 8} y={y + 4} textAnchor="end" className="sale-summary-axis-label">{formatMoney(value).replace(".00", "")}</text>
            </g>
          );
        })}
        <line x1={left} x2={width - right} y1={top + plotHeight - (average / maxValue) * plotHeight} y2={top + plotHeight - (average / maxValue) * plotHeight} className="sale-summary-average-line" />
        <path d={areaPath} fill="url(#expense-area-gradient)" />
        <path d={linePath} fill="none" stroke="url(#expense-line-gradient)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        {points.map((point) => (
          <g key={point.date}>
            <title>{`${formatDate(point.date, { month: "short", day: "2-digit", year: "numeric" })}: ${formatMoney(point.amount)}`}</title>
            <line x1={point.x} x2={point.x} y1={point.y} y2={top + plotHeight} className="sale-summary-point-guide" />
            <circle cx={point.x} cy={point.y} r="5" className="sale-summary-point" />
          </g>
        ))}
        {peak.amount > 0 && (
          <g>
            <rect x={Math.min(Math.max(peak.x - 56, left), width - right - 112)} y={Math.max(peak.y - 36, 2)} width="112" height="27" rx="6" className="sale-summary-peak-box" />
            <text x={Math.min(Math.max(peak.x, left + 56), width - right - 56)} y={Math.max(peak.y - 18, 20)} textAnchor="middle" className="sale-summary-peak-label">{formatMoney(peak.amount)}</text>
          </g>
        )}
        {points.map((point, index) => labels.has(index) && (
          <text key={`date-${point.date}`} x={point.x} y={height - 10} textAnchor="middle" className="sale-summary-axis-label">
            {formatDate(point.date, { month: "2-digit", day: "2-digit", year: "numeric" })}
          </text>
        ))}
      </svg>
    </div>
  );
}

function MetricCard({ title, value, change, color, tint, icon: Icon, sparkValues, note }) {
  return (
    <article className="sale-summary-metric" style={{ "--metric-color": color, "--metric-tint": tint }}>
      <div className="sale-summary-metric-top">
        <span>{title}</span>
        <span className="sale-summary-metric-icon"><Icon /></span>
      </div>
      <div className="sale-summary-metric-bottom">
        <strong>{value}</strong>
        <div className="sale-summary-metric-trend">
          {note ? <span className="expense-summary-share">{note}</span> : change === null ? (
            <span className="sale-summary-change-neutral">vs previous period</span>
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

function ReportExpenseSummaryPage() {
  const initialRange = useMemo(() => getRange("30days"), []);
  const [expenses, setExpenses] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [selectedType, setSelectedType] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: initialRange.startDate,
    endDate: initialRange.endDate,
    type: null,
  });
  const [activePreset, setActivePreset] = useState("30days");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([loadList("expanse", "expenses"), loadList("expanse_type", "expense types")])
      .then(([expenseList, typeList]) => {
        if (!active) return;
        if (expenseList) setExpenses(expenseList);
        if (typeList) setExpenseTypes(typeList);
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        message.error(error?.message || "Could not load expense summary.");
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const typeOptions = useMemo(() => {
    const names = new Map();
    [...expenseTypes.map((type) => type.name), ...expenses.map((expense) => expense.expense_type_name || expense.type)]
      .forEach((value) => {
        const label = String(value ?? "").trim();
        if (label && !names.has(label.toLowerCase())) names.set(label.toLowerCase(), { label, value: label });
      });
    return [...names.values()];
  }, [expenseTypes, expenses]);

  const currentRows = useMemo(
    () => summarizeExpenses(expenses, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.type),
    [expenses, appliedFilters]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedFilters.startDate, appliedFilters.endDate),
    [appliedFilters.startDate, appliedFilters.endDate]
  );
  const previousRows = useMemo(
    () => summarizeExpenses(expenses, previousRange.startDate, previousRange.endDate, appliedFilters.type),
    [expenses, previousRange, appliedFilters.type]
  );
  const chartRows = useMemo(() => fillChartDays(currentRows), [currentRows]);
  const metrics = useMemo(() => {
    const total = currentRows.reduce((summary, row) => ({
      amount: summary.amount + row.amount,
      count: summary.count + row.count,
    }), { amount: 0, count: 0 });
    const previous = previousRows.reduce((summary, row) => ({
      amount: summary.amount + row.amount,
      count: summary.count + row.count,
    }), { amount: 0, count: 0 });
    const categoryTotals = new Map();
    currentRows.forEach((row) => row.categoryAmounts.forEach((amount, name) => {
      categoryTotals.set(name, (categoryTotals.get(name) || 0) + amount);
    }));
    const [topCategory, topAmount] = [...categoryTotals.entries()]
      .sort((first, second) => second[1] - first[1])[0] || ["—", 0];
    return {
      ...total,
      average: total.count ? total.amount / total.count : 0,
      amountChange: getPercentChange(total.amount, previous.amount),
      countChange: getPercentChange(total.count, previous.count),
      averageChange: getPercentChange(
        total.count ? total.amount / total.count : 0,
        previous.count ? previous.amount / previous.count : 0
      ),
      topCategory,
      topAmount,
      categoryShare: total.amount ? (topAmount / total.amount) * 100 : 0,
    };
  }, [currentRows, previousRows]);

  const averagePerDay = chartRows.length
    ? chartRows.reduce((sum, row) => sum + row.amount, 0) / chartRows.length
    : 0;
  const tableData = useMemo(() => currentRows.map((row, index) => {
    const previous = index > 0 ? currentRows[index - 1].amount : null;
    return {
      ...row,
      growth: previous > 0 ? ((row.amount - previous) / previous) * 100 : null,
      categoryDisplay: `${row.topCategory} (${row.categoryShare.toFixed(1)}%)`,
    };
  }).reverse(), [currentRows]);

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
    setAppliedFilters({ startDate, endDate, type: selectedType });
  };

  const applyPreset = (preset) => {
    const range = getRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setSelectedType(null);
    setActivePreset(preset);
    setAppliedFilters({ ...range, type: null });
  };

  const resetFilters = () => {
    applyPreset("30days");
  };

  const exportCsv = () => {
    const data = [
      ["Group By Day", "Expense Count", "Expense Amount ($)", "Category Share", "Status"],
      ...tableData.map((row) => [
        row.date,
        row.count,
        row.amount.toFixed(2),
        row.categoryDisplay,
        row.status,
      ]),
    ];
    const csv = data.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `expense-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!tableData.length) {
      message.info("There are no expenses to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Expense Summary", 40, 40);
    doc.setFontSize(9);
    doc.text(`${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit", year: "numeric" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Group By Day", "Expense Count", "Expense Amount ($)", "Category Share", "Status"]],
      body: tableData.map((row) => [
        formatDate(row.date),
        row.count,
        formatMoney(row.amount),
        row.categoryDisplay,
        row.status,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [39, 157, 119] },
    });
    doc.save(`expense-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.pdf`);
  };

  const columns = [
    { title: "Group By Day", dataIndex: "date", key: "date", render: (value) => formatDate(value) },
    { title: "Expense Count", dataIndex: "count", key: "count", align: "right" },
    { title: "Expense Amount ($)", dataIndex: "amount", key: "amount", align: "right", render: formatMoney },
    { title: "Category Share", dataIndex: "categoryDisplay", key: "categoryShare" },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) => <span className="expense-summary-status">{status}</span>,
    },
  ];

  const rangeLabel = `${currentRows.length} Days (${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})`;
  const trendStart = chartRows[0]?.date || appliedFilters.startDate;
  const trendEnd = chartRows[chartRows.length - 1]?.date || appliedFilters.endDate;
  const exportMenu = {
    items: [
      { key: "csv", label: "Export CSV", icon: <MdDownload /> },
      { key: "pdf", label: "Export PDF", icon: <MdDownload /> },
    ],
    onClick: ({ key }) => (key === "csv" ? exportCsv() : exportPdf()),
  };

  return (
    <MainPage>
      <div className="sale-summary-page expense-summary-theme">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Expense Summary</div>
          <div className="sale-summary-title-row">
            <h1>Expense Summary</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Expense overview">
          <MetricCard title="Total Expenses" value={formatMoney(metrics.amount)} change={metrics.amountChange} color="#2b9b79" tint="#e8f7f1" icon={MdAttachMoney} sparkValues={chartRows.map((row) => row.amount)} />
          <MetricCard title="Transactions" value={`${metrics.count.toLocaleString("en-US")} expenses`} change={metrics.countChange} color="#339eaa" tint="#e8f8f8" icon={MdReceiptLong} sparkValues={chartRows.map((row) => row.count)} />
          <MetricCard title="Average Transaction" value={formatMoney(metrics.average)} change={metrics.averageChange} color="#8252bb" tint="#f5edff" icon={MdTrendingUp} sparkValues={chartRows.map((row) => row.count ? row.amount / row.count : 0)} />
          <MetricCard
            title="Top Category"
            value={`${metrics.topCategory} · ${formatMoney(metrics.topAmount)}`}
            color="#bd8c29"
            tint="#fff5dc"
            icon={MdAttachMoney}
            sparkValues={currentRows.map((row) => row.amount)}
            note={`${metrics.categoryShare.toFixed(1)}% of total`}
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Expense report filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => { setActivePreset(null); setStartDate(event.target.value); }} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => { setActivePreset(null); setEndDate(event.target.value); }} />
            <Select
              allowClear
              aria-label="Expense type"
              placeholder="Expense Type: All Types"
              value={selectedType ?? undefined}
              onChange={(value) => { setActivePreset(null); setSelectedType(value ?? null); }}
              options={typeOptions}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button type="primary" className="sale-summary-filter-button" onClick={applyFilter}>Filter</Button>
          </div>
          <div className="sale-summary-presets">
            <button type="button" className={activePreset === "today" ? "is-active" : ""} onClick={() => applyPreset("today")}>Today</button>
            <button type="button" className={activePreset === "yesterday" ? "is-active" : ""} onClick={() => applyPreset("yesterday")}>Yesterday</button>
            <button type="button" className={activePreset === "7days" ? "is-active" : ""} onClick={() => applyPreset("7days")}>Last 7 Days</button>
            <button type="button" className={activePreset === "30days" ? "is-active" : ""} onClick={() => applyPreset("30days")}>Last 30 Days</button>
          </div>
        </section>

        <section className="sale-summary-trend-panel">
          <div className="sale-summary-panel-heading">
            <div>
              <h2>Expense Trend ({formatDate(trendStart, { month: "short", day: "2-digit" })} – {formatDate(trendEnd, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily expenditure trajectory across {chartRows.length} days</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> Expense Amount ($)</span>
              <span className="sale-summary-average-label">Average: {formatMoney(averagePerDay)}</span>
              <Dropdown menu={exportMenu} trigger={["click"]}>
                <Button icon={<MdDownload />}>Export CSV/PDF</Button>
              </Dropdown>
            </div>
          </div>
          {loading ? <div className="sale-summary-chart-placeholder">Loading expense summary...</div> : <ExpenseTrendChart rows={chartRows} average={averagePerDay} />}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Expense Breakdown</h2>
            <span>{tableData.length.toLocaleString("en-US")} days with expenses</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="date"
            loading={loading}
            scroll={{ x: 760 }}
            pagination={{ pageSize: 10, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No expenses found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ReportExpenseSummaryPage;
