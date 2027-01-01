import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, message, Table } from "antd";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  MdAccountBalanceWallet,
  MdApps,
  MdAttachMoney,
  MdCalendarToday,
  MdLocalOffer,
  MdPictureAsPdf,
  MdReceiptLong,
  MdTableView,
  MdTrendingUp,
} from "react-icons/md";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportSaleSummaryPage.css";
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

const formatDate = (value, options = { month: "short", day: "2-digit", year: "numeric" }) =>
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
  const days = preset === "30days" ? 30 : 7;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

const getChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const loadList = async (resource) => {
  try {
    const response = await request(resource, "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || `Could not load ${resource === "expanse" ? "expenses" : "expense types"}.`);
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || `Could not load ${resource === "expanse" ? "expenses" : "expense types"}.`);
    return null;
  }
};

const summarizeByDay = (expenses, startDate, endDate, typeName) => {
  const byDate = new Map();
  expenses.forEach((expense) => {
    const date = getDateKey(expense.expense_date || expense.date || expense.create_at);
    const category = String(expense.expense_type_name ?? "").trim() || "Uncategorized";
    if (!date || date < startDate || date > endDate) return;
    if (typeName && category.toLowerCase() !== typeName.toLowerCase()) return;

    const row = byDate.get(date) || { date, count: 0, amount: 0, categories: new Set() };
    row.count += 1;
    row.amount += Number(expense.amount) || 0;
    row.categories.add(category);
    byDate.set(date, row);
  });

  const rows = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    const row = byDate.get(date) || { date, count: 0, amount: 0, categories: new Set() };
    rows.push({ ...row, categoryCount: row.categories.size });
  }
  return rows;
};

function Sparkline({ values, id }) {
  const points = values.length > 1 ? values : [0, ...(values.length ? values : [0]), 1];
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const spread = max - min || 1;
  const coords = points.map((value, index) => [
    3 + (index / (points.length - 1)) * 72,
    26 - ((value - min) / spread) * 20,
  ]);
  const path = coords.map(([x, y], index) => {
    if (!index) return `M ${x} ${y}`;
    const [previousX, previousY] = coords[index - 1];
    const midpoint = (previousX + x) / 2;
    return `C ${midpoint} ${previousY}, ${midpoint} ${y}, ${x} ${y}`;
  }).join(" ");
  const last = coords[coords.length - 1];

  return (
    <svg className="sale-summary-sparkline" viewBox="0 0 78 32" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <path d={`${path} L ${last[0]} 30 L ${coords[0][0]} 30 Z`} fill={`url(#${id})`} />
      <path d={path} fill="none" stroke="rgba(255,255,255,0.92)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2.8" fill="#ffffff" />
    </svg>
  );
}

function MetricCard({ title, value, change, tone, icon: Icon, sparkValues, sparkId }) {
  return (
    <article className={`sale-summary-metric expense-metric-${tone}`}>
      <div className="sale-summary-metric-top">
        <div className="sale-summary-metric-title-wrap">
          <span className="sale-summary-metric-icon"><Icon aria-hidden="true" /></span>
          <span>{title}</span>
        </div>
        <span className={change === null ? "sale-summary-change-neutral" : "sale-summary-change"}>
          {change === null ? "Selected" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
        </span>
      </div>
      <div className="sale-summary-metric-bottom">
        <strong>{value}</strong>
        <Sparkline values={sparkValues} id={sparkId} />
      </div>
    </article>
  );
}

function ExpenseTrendChart({ rows, average }) {
  const width = 940;
  const height = 248;
  const left = 58;
  const right = 22;
  const top = 34;
  const bottom = 34;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxAmount = Math.max(...rows.map((row) => row.amount), average, 1);
  const maxValue = Math.ceil(maxAmount / 100) * 100 || 100;
  const points = rows.map((row, index) => ({
    ...row,
    x: left + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth),
    y: top + plotHeight - (row.amount / maxValue) * plotHeight,
  }));
  const linePath = points.map((point, index) => {
    if (!index) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const midpoint = (previous.x + point.x) / 2;
    return `C ${midpoint} ${previous.y}, ${midpoint} ${point.y}, ${point.x} ${point.y}`;
  }).join(" ");
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
    : "";
  const peak = points.reduce((best, point) => point.amount > best.amount ? point : best, points[0] || { amount: 0, x: left, y: top });
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length <= 14) rows.forEach((_, index) => labelIndexes.add(index));
  else {
    for (let index = 0; index < 6; index += 1) {
      labelIndexes.add(Math.round(index * (rows.length - 1) / 5));
    }
  }
  const compactMoney = (value) => value >= 1000
    ? `$${Number((value / 1000).toFixed(1))}k`
    : `$${Math.round(value)}`;

  return (
    <div className="sale-summary-chart">
      {!rows.length ? (
        <div className="sale-summary-chart-placeholder">No expenses found for this period</div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily expense trend">
          <defs>
            <linearGradient id="expense-area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f97316" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {Array.from({ length: 5 }, (_, index) => {
            const value = (maxValue * (4 - index)) / 4;
            const y = top + (plotHeight * index) / 4;
            return (
              <g key={index}>
                <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
                <text x={left - 10} y={y + 4} textAnchor="end" className="sale-summary-axis-label">{compactMoney(value)}</text>
              </g>
            );
          })}
          <line
            x1={left}
            x2={width - right}
            y1={top + plotHeight - (average / maxValue) * plotHeight}
            y2={top + plotHeight - (average / maxValue) * plotHeight}
            className="sale-summary-average-line"
          />
          <path d={areaPath} fill="url(#expense-area-gradient)" />
          <path d={linePath} fill="none" stroke="#f97316" strokeWidth="2.8" strokeLinecap="round" />
          {peak.amount > 0 && <line x1={peak.x} x2={peak.x} y1={peak.y} y2={top + plotHeight} className="sale-summary-peak-guide" />}
          {points.map((point) => (
            <g key={point.date}>
              <title>{`${formatDate(point.date)}: ${formatMoney(point.amount)}`}</title>
              <circle cx={point.x} cy={point.y} r={point.date === peak.date && peak.amount > 0 ? 6 : 4.5} fill="#f97316" className="sale-summary-point-dot" />
            </g>
          ))}
          {peak.amount > 0 && (
            <g>
              <rect x={Math.min(Math.max(peak.x - 48, left), width - right - 96)} y={Math.max(peak.y - 34, 2)} width="96" height="26" rx="8" className="sale-summary-peak-box" />
              <text x={Math.min(Math.max(peak.x, left + 48), width - right - 48)} y={Math.max(peak.y - 17, 19)} textAnchor="middle" className="sale-summary-peak-label">{formatMoney(peak.amount)}</text>
            </g>
          )}
          {points.map((point, index) => labelIndexes.has(index) && (
            <text key={`label-${point.date}`} x={point.x} y={height - 7} textAnchor="middle" className="sale-summary-axis-label">
              {formatDate(point.date, { month: "2-digit", day: "2-digit" })}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}

function ReportExpenseSummaryPage() {
  const initialRange = useMemo(() => getRange("7days"), []);
  const [expenses, setExpenses] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [selectedType, setSelectedType] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({ ...initialRange, type: null });
  const [activePreset, setActivePreset] = useState("7days");
  const [loading, setLoading] = useState(true);
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const typePickerRef = useRef(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!typePickerOpen && !exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (typePickerRef.current && !typePickerRef.current.contains(event.target)) {
        setTypePickerOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setTypePickerOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [typePickerOpen, exportMenuOpen]);

  useEffect(() => {
    let active = true;
    Promise.all([loadList("expanse"), loadList("expanse_type")])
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

  const typeNameById = useMemo(() => new Map(
    expenseTypes.map((type) => [Number(type.id), type.name])
  ), [expenseTypes]);
  const normalizedExpenses = useMemo(() => expenses.map((expense) => ({
    ...expense,
    expense_type_name: expense.expense_type_name
      || typeNameById.get(Number(expense.expense_type_id ?? expense.expanse_type_id))
      || "",
  })), [expenses, typeNameById]);

  const typeOptions = useMemo(() => {
    const names = new Map();
    [...expenseTypes.map((type) => type.name), ...normalizedExpenses.map((expense) => expense.expense_type_name)]
      .forEach((name) => {
        const label = String(name ?? "").trim();
        if (label && !names.has(label.toLowerCase())) names.set(label.toLowerCase(), label);
      });
    return [...names.values()].sort((first, second) => first.localeCompare(second))
      .map((name) => ({ label: name, value: name }));
  }, [expenseTypes, normalizedExpenses]);

  const typeCounts = useMemo(() => {
    const counts = new Map();
    normalizedExpenses.forEach((expense) => {
      const date = getDateKey(expense.expense_date || expense.date || expense.create_at);
      if (!date || date < startDate || date > endDate) return;
      const key = String(expense.expense_type_name ?? "").trim().toLowerCase();
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [normalizedExpenses, startDate, endDate]);

  const currentRows = useMemo(
    () => summarizeByDay(normalizedExpenses, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.type),
    [normalizedExpenses, appliedFilters]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedFilters.startDate, appliedFilters.endDate),
    [appliedFilters.startDate, appliedFilters.endDate]
  );
  const previousRows = useMemo(
    () => summarizeByDay(normalizedExpenses, previousRange.startDate, previousRange.endDate, appliedFilters.type),
    [normalizedExpenses, previousRange, appliedFilters.type]
  );
  const chartRows = currentRows;
  const metrics = useMemo(() => {
    const summarize = (rows) => rows.reduce((result, row) => ({
      amount: result.amount + row.amount,
      count: result.count + row.count,
    }), { amount: 0, count: 0 });
    const current = summarize(currentRows);
    const previous = summarize(previousRows);
    const currentDailyAverage = currentRows.length ? current.amount / currentRows.length : 0;
    const previousDailyAverage = previousRows.length ? previous.amount / previousRows.length : 0;
    return {
      ...current,
      average: current.count ? current.amount / current.count : 0,
      dailyAverage: currentDailyAverage,
      amountChange: getChange(current.amount, previous.amount),
      countChange: getChange(current.count, previous.count),
      averageChange: getChange(
        current.count ? current.amount / current.count : 0,
        previous.count ? previous.amount / previous.count : 0
      ),
      dailyAverageChange: getChange(currentDailyAverage, previousDailyAverage),
    };
  }, [currentRows, previousRows]);
  const averagePerDay = metrics.dailyAverage;
  const tableData = useMemo(() => currentRows.map((row, index) => {
    const previous = index > 0 ? currentRows[index - 1].amount : null;
    return {
      ...row,
      categoryCount: row.categories.size,
      growth: previous > 0 ? ((row.amount - previous) / previous) * 100 : null,
    };
  }).reverse(), [currentRows]);
  const rangeLabel = `${chartRows.length} Days (${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})`;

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

  const exportToExcel = () => {
    if (!tableData.length) {
      message.warning("No expense records to export.");
      return;
    }

    const data = tableData.map((row) => ({
      Date: formatDate(row.date),
      "Expense Count": Number(row.count) || 0,
      "Expense Amount ($)": Number(row.amount || 0),
      Categories: Number(row.categoryCount) || 0,
      "Change (%)": row.growth === null ? "—" : `${row.growth >= 0 ? "+" : ""}${row.growth.toFixed(1)}%`,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 16 },
      { wch: 15 },
      { wch: 18 },
      { wch: 13 },
      { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "ExpenseSummary");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `expense-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.xlsx`
    );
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
    doc.text(`${formatDate(appliedFilters.startDate)} - ${formatDate(appliedFilters.endDate)}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Date", "Expense Count", "Expense Amount ($)", "Categories", "Change (%)"]],
      body: tableData.map((row) => [
        formatDate(row.date),
        row.count,
        formatMoney(row.amount),
        row.categoryCount,
        row.growth === null ? "-" : `${row.growth.toFixed(1)}%`,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [234, 88, 12] },
    });
    doc.save(`expense-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.pdf`);
  };

  const columns = [
    { title: "Date", dataIndex: "date", key: "date", render: (value) => formatDate(value) },
    { title: "Expense Count", dataIndex: "count", key: "count", align: "right" },
    { title: "Expense Amount ($)", dataIndex: "amount", key: "amount", align: "right", render: formatMoney },
    { title: "Categories", dataIndex: "categoryCount", key: "categoryCount", align: "right" },
    {
      title: "Change %",
      dataIndex: "growth",
      key: "growth",
      align: "right",
      render: (value) => value === null
        ? "—"
        : <span className={value <= 0 ? "sale-summary-growth-up" : "sale-summary-growth-down"}>{value >= 0 ? "+" : ""}{value.toFixed(1)}%</span>,
    },
  ];

  return (
    <MainPage>
      <div className="sale-summary-page expense-report-page">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Expense Summary</div>
          <div className="sale-summary-title-row">
            <h1>Expense Summary</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Expense overview">
          <MetricCard title="Total Expenses" value={formatMoney(metrics.amount)} change={metrics.amountChange} tone="orange" icon={MdAttachMoney} sparkValues={chartRows.map((row) => row.amount)} sparkId="expenseSumSpark1" />
          <MetricCard title="Expense Records" value={`${metrics.count.toLocaleString("en-US")} records`} change={metrics.countChange} tone="rose" icon={MdReceiptLong} sparkValues={chartRows.map((row) => row.count)} sparkId="expenseSumSpark2" />
          <MetricCard title="Average per Expense" value={formatMoney(metrics.average)} change={metrics.averageChange} tone="amber" icon={MdAccountBalanceWallet} sparkValues={chartRows.map((row) => row.count ? row.amount / row.count : 0)} sparkId="expenseSumSpark3" />
          <MetricCard title="Average per Day" value={formatMoney(averagePerDay)} change={metrics.dailyAverageChange} tone="slate" icon={MdTrendingUp} sparkValues={chartRows.map((row) => row.amount)} sparkId="expenseSumSpark4" />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Expense report filters">
          <div className="sale-summary-filter-inputs">
            <div className="sale-summary-date-range">
              <MdCalendarToday className="sale-summary-date-ico" aria-hidden="true" />
              <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
              <span className="sale-summary-date-separator">→</span>
              <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            </div>

            <div className="sale-summary-rich-wrap" ref={typePickerRef}>
              <button
                type="button"
                className={`sale-summary-rich-trigger is-expense-type ${typePickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={typePickerOpen}
                aria-label="Expense type"
                onClick={() => setTypePickerOpen((open) => !open)}
              >
                <span className="sale-summary-trigger-ico is-expense-type" aria-hidden="true">
                  <MdLocalOffer />
                </span>
                <span className="sale-summary-trigger-label">
                  {selectedType ? `Type: ${selectedType}` : "Type: All Types"}
                </span>
                <DownOutlined
                  className={`sale-summary-trigger-arrow ${typePickerOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {typePickerOpen && (
                <div className="sale-summary-rich-dropdown" role="dialog" aria-label="Filter by expense type">
                  <div className="sale-summary-rich-kicker">FILTER BY EXPENSE TYPE</div>
                  <div className="sale-summary-rich-list" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedType === null}
                      className={`sale-summary-rich-option ${selectedType === null ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedType(null);
                        setTypePickerOpen(false);
                      }}
                    >
                      <span className="sale-summary-opt-ico is-all" aria-hidden="true">
                        <MdApps />
                      </span>
                      <span className="sale-summary-opt-name">All Types</span>
                      <span className="sale-summary-opt-pill is-all">
                        {typeOptions.length}
                      </span>
                      {selectedType === null && (
                        <CheckOutlined className="sale-summary-opt-check" />
                      )}
                    </button>
                    {typeOptions.map((option) => {
                      const active =
                        selectedType &&
                        selectedType.toLowerCase() === option.value.toLowerCase();
                      const count = typeCounts.get(option.value.toLowerCase()) || 0;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="option"
                          aria-selected={Boolean(active)}
                          className={`sale-summary-rich-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            const next = active ? null : option.value;
                            setSelectedType(next);
                            setTypePickerOpen(false);
                          }}
                        >
                          <span className="sale-summary-opt-ico is-expense-type" aria-hidden="true">
                            <MdLocalOffer />
                          </span>
                          <span className="sale-summary-opt-name" title={option.label}>
                            {option.label}
                          </span>
                          <span className="sale-summary-opt-pill is-expense-type">
                            {count} {count === 1 ? "item" : "items"}
                          </span>
                          {active && <CheckOutlined className="sale-summary-opt-check" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <Button
              className="sale-summary-reset-btn"
              icon={<ReloadOutlined />}
              onClick={() => {
                setTypePickerOpen(false);
                applyPreset("7days");
              }}
              loading={loading}
            >
              Reset
            </Button>
            <Button type="primary" icon={<FilterOutlined />} className="sale-summary-filter-button" onClick={applyFilter} loading={loading}>Filter</Button>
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
              <h2>Expense Trend ({formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – {formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily expense totals and transaction activity</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> Expense Amount ($)</span>
              <span className="sale-summary-average-label">Average: <strong>{formatMoney(averagePerDay)}</strong></span>
              <div className="sale-summary-export-wrap" ref={exportMenuRef}>
                <button
                  type="button"
                  className={`sale-summary-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                  onClick={() => setExportMenuOpen((open) => !open)}
                >
                  <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                  <span>Export Data</span>
                  <DownOutlined
                    style={{ fontSize: 11 }}
                    className={`sale-summary-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {exportMenuOpen && (
                  <div
                    className="sale-summary-export-menu"
                    role="menu"
                    aria-label="Export expense summary"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="sale-summary-export-option"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportToExcel();
                      }}
                    >
                      <span className="sale-summary-export-ico is-excel" aria-hidden="true">
                        <MdTableView />
                      </span>
                      <span className="sale-summary-export-option-text">
                        <strong>Export as Excel</strong>
                        <small>Spreadsheet format (.xlsx)</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="sale-summary-export-option"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportPdf();
                      }}
                    >
                      <span className="sale-summary-export-ico is-pdf" aria-hidden="true">
                        <MdPictureAsPdf />
                      </span>
                      <span className="sale-summary-export-option-text">
                        <strong>Export as PDF</strong>
                        <small>Printable document (.pdf)</small>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {loading
            ? <div className="sale-summary-chart-placeholder">Loading expense summary...</div>
            : <ExpenseTrendChart rows={chartRows} average={averagePerDay} />}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Expense Breakdown</h2>
            <span>{tableData.length.toLocaleString("en-US")} days</span>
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