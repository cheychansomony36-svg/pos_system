import { useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Input, message, Select, Table } from "antd";
import {
  MdDownload,
  MdGroups,
  MdPersonAdd,
  MdPercent,
  MdStar,
  MdTrendingUp,
} from "react-icons/md";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportNewCustomerSummaryPage.css";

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

const getRange = (preset) => {
  const today = toDateKey(new Date());
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "yesterday") {
    const yesterday = shiftDate(today, -1);
    return { startDate: yesterday, endDate: yesterday };
  }
  const days = preset === "30days" ? 30 : 13;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days =
    Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

const getCustomerType = (customer) =>
  String(customer.customer_category ?? customer.type ?? "").trim();

const loadCustomers = async () => {
  try {
    const response = await request("customer", "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || "Could not load customer summary.");
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || "Could not load customer summary.");
    return null;
  }
};

const summarizeByDay = (customers, startDate, endDate, type) => {
  const byDate = new Map();
  const selectedType = String(type ?? "").trim().toLowerCase();

  customers.forEach((customer) => {
    const date = getDateKey(customer.create_at);
    const customerType = getCustomerType(customer);
    if (!date || date < startDate || date > endDate) return;
    if (selectedType && customerType.toLowerCase() !== selectedType) return;

    const row = byDate.get(date) || { date, count: 0 };
    row.count += 1;
    byDate.set(date, row);
  });

  return [...byDate.values()].sort((first, second) =>
    first.date.localeCompare(second.date)
  );
};

const fillChartDays = (rows, startDate, endDate) => {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const days = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    days.push(byDate.get(date) || { date, count: 0 });
  }
  return days;
};

const getPercentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

function Sparkline({ values, color }) {
  const points = values.length ? values : [0, 0];
  const max = Math.max(...points, 1);
  const path = points.map((value, index) => {
    const x = points.length === 1 ? 2 : 2 + (index / (points.length - 1)) * 54;
    const y = 24 - (value / max) * 20;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");
  return (
    <svg className="sale-summary-sparkline" viewBox="0 0 58 28" aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CustomerTrendChart({ rows, average }) {
  const width = 1000;
  const height = 220;
  const left = 60;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxCount = Math.max(...rows.map((row) => row.count), average, 1);
  const maxValue = Math.ceil(maxCount);
  const points = rows.map((row, index) => ({
    ...row,
    x: left + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth),
    y: top + plotHeight - (row.count / maxValue) * plotHeight,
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
  const peak = points.reduce(
    (best, point) => point.count > best.count ? point : best,
    points[0] || { count: 0, x: left, y: top }
  );
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length > 4) {
    for (let index = 0; index < 6; index += 1) {
      labelIndexes.add(Math.round(index * (rows.length - 1) / 5));
    }
  }

  if (!rows.length) {
    return <div className="sale-summary-chart-placeholder">No new customers found for this period</div>;
  }

  return (
    <div className="sale-summary-chart new-customer-summary-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily new customer signups">
        <defs>
          <linearGradient id="customer-line-gradient" x1="0" x2="1">
            <stop offset="0%" stopColor="#39a77c" />
            <stop offset="100%" stopColor="#28a77e" />
          </linearGradient>
          <linearGradient id="customer-area-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#39b98d" stopOpacity=".23" />
            <stop offset="100%" stopColor="#39b98d" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {Array.from({ length: 6 }, (_, index) => {
          const value = maxValue * (5 - index) / 5;
          const y = top + (plotHeight * index) / 5;
          return (
            <g key={index}>
              <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
              <text x={left - 8} y={y + 4} textAnchor="end" className="sale-summary-axis-label">{value.toFixed(1)}</text>
            </g>
          );
        })}
        <line x1={left} x2={width - right} y1={top + plotHeight - (average / maxValue) * plotHeight} y2={top + plotHeight - (average / maxValue) * plotHeight} className="sale-summary-average-line" />
        <path d={areaPath} fill="url(#customer-area-gradient)" />
        <path d={linePath} fill="none" stroke="url(#customer-line-gradient)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        {points.map((point) => (
          <g key={point.date}>
            <title>{`${formatDate(point.date, { month: "short", day: "2-digit", year: "numeric" })}: ${point.count} new customer${point.count === 1 ? "" : "s"}`}</title>
            <line x1={point.x} x2={point.x} y1={point.y} y2={top + plotHeight} className="sale-summary-point-guide" />
            <circle cx={point.x} cy={point.y} r="5" className="sale-summary-point" />
          </g>
        ))}
        {peak.count > 0 && (
          <g>
            <rect x={Math.min(Math.max(peak.x - 60, left), width - right - 120)} y={Math.max(peak.y - 36, 2)} width="120" height="27" rx="6" className="sale-summary-peak-box" />
            <text x={Math.min(Math.max(peak.x, left + 60), width - right - 60)} y={Math.max(peak.y - 18, 20)} textAnchor="middle" className="sale-summary-peak-label">{peak.count} New Customer{peak.count === 1 ? "" : "s"}</text>
          </g>
        )}
        {points.map((point, index) => labelIndexes.has(index) && (
          <text key={`date-${point.date}`} x={point.x} y={height - 10} textAnchor="middle" className="sale-summary-axis-label">
            {formatDate(point.date, { month: "2-digit", day: "2-digit", year: "numeric" })}
          </text>
        ))}
      </svg>
    </div>
  );
}

function MetricCard({ title, value, note, change, color, tint, icon: Icon, sparkValues }) {
  return (
    <article className="sale-summary-metric" style={{ "--metric-color": color, "--metric-tint": tint }}>
      <div className="sale-summary-metric-top">
        <span>{title}</span>
        <span className="sale-summary-metric-icon"><Icon /></span>
      </div>
      <div className="sale-summary-metric-bottom">
        <strong>{value}</strong>
        <div className="sale-summary-metric-trend">
          {note ? <span className="new-customer-summary-note">{note}</span> : change === null ? (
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

function ReportNewCustomerSummaryPage() {
  const initialRange = useMemo(() => getRange("13days"), []);
  const [customers, setCustomers] = useState([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [selectedType, setSelectedType] = useState(null);
  const [activePreset, setActivePreset] = useState("13days");
  const [appliedFilters, setAppliedFilters] = useState({
    ...initialRange,
    type: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadCustomers().then((list) => {
      if (!active) return;
      if (list) setCustomers(list);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const typeOptions = useMemo(() => [...new Set(
    customers.map(getCustomerType).filter(Boolean)
  )].sort((first, second) => first.localeCompare(second)).map((type) => ({
    label: type,
    value: type,
  })), [customers]);

  const currentRows = useMemo(
    () => summarizeByDay(customers, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.type),
    [customers, appliedFilters]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedFilters.startDate, appliedFilters.endDate),
    [appliedFilters.startDate, appliedFilters.endDate]
  );
  const previousRows = useMemo(
    () => summarizeByDay(customers, previousRange.startDate, previousRange.endDate, appliedFilters.type),
    [customers, previousRange, appliedFilters.type]
  );
  const chartRows = useMemo(
    () => fillChartDays(currentRows, appliedFilters.startDate, appliedFilters.endDate),
    [currentRows, appliedFilters.startDate, appliedFilters.endDate]
  );
  const metrics = useMemo(() => {
    const selectedType = String(appliedFilters.type ?? "").trim().toLowerCase();
    const totalRegistered = customers.filter((customer) =>
      !selectedType || getCustomerType(customer).toLowerCase() === selectedType
    ).length;
    const vipCustomers = customers.filter((customer) =>
      getCustomerType(customer).toLowerCase() === "vip"
    ).length;
    const newCustomers = currentRows.reduce((total, row) => total + row.count, 0);
    const previousNewCustomers = previousRows.reduce((total, row) => total + row.count, 0);
    return {
      totalRegistered,
      vipCustomers,
      newCustomers,
      previousNewCustomers,
      signupShare: totalRegistered ? (newCustomers / totalRegistered) * 100 : 0,
      change: getPercentChange(newCustomers, previousNewCustomers),
    };
  }, [customers, currentRows, previousRows, appliedFilters.type]);

  const averagePerDay = chartRows.length
    ? chartRows.reduce((total, row) => total + row.count, 0) / chartRows.length
    : 0;
  const tableData = useMemo(() => chartRows.map((row) => ({
    ...row,
    status: row.count ? "Registered" : "—",
    channel: row.count ? "Not tracked" : "—",
  })).reverse(), [chartRows]);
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

  const resetFilters = () => applyPreset("13days");

  const exportCsv = () => {
    const data = [
      ["Group By Day", "New Customers", "Status", "Acquisition Channel"],
      ...tableData.map((row) => [row.date, row.count, row.status, row.channel]),
    ];
    const csv = data.map((row) =>
      row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
    ).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `new-customer-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!tableData.length) {
      message.info("There are no customer signups to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("New Customer Summary", 40, 40);
    doc.setFontSize(9);
    doc.text(`${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit", year: "numeric" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Group By Day", "New Customers", "Status", "Acquisition Channel"]],
      body: tableData.map((row) => [formatDate(row.date), row.count, row.status, row.channel]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [48, 157, 119] },
    });
    doc.save(`new-customer-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.pdf`);
  };

  const columns = [
    { title: "Group By Day", dataIndex: "date", key: "date", render: (value) => formatDate(value) },
    { title: "New Customers", dataIndex: "count", key: "count", align: "right" },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) => status === "Registered"
        ? <span className="new-customer-summary-status">{status}</span>
        : status,
    },
    { title: "Acquisition Channel", dataIndex: "channel", key: "channel" },
  ];

  const exportMenu = {
    items: [
      { key: "csv", label: "Export CSV", icon: <MdDownload /> },
      { key: "pdf", label: "Export PDF", icon: <MdDownload /> },
    ],
    onClick: ({ key }) => (key === "csv" ? exportCsv() : exportPdf()),
  };

  return (
    <MainPage>
      <div className="sale-summary-page new-customer-summary-theme">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> New Customer Summary</div>
          <div className="sale-summary-title-row">
            <h1>New Customer Summary</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="New customer overview">
          <MetricCard title="Total New Customers" value={`${metrics.newCustomers.toLocaleString("en-US")} signups`} change={metrics.change} color="#2b9b79" tint="#e8f7f1" icon={MdPersonAdd} sparkValues={chartRows.map((row) => row.count)} />
          <MetricCard title="Total Customers" value={`${metrics.totalRegistered.toLocaleString("en-US")} registered`} note={appliedFilters.type || "All types"} color="#4268b2" tint="#edf2ff" icon={MdGroups} sparkValues={chartRows.map((row) => row.count)} />
          <MetricCard title="VIP Customers" value={`${metrics.vipCustomers.toLocaleString("en-US")} registered`} note="All-time total" color="#339eaa" tint="#e8f8f8" icon={MdStar} sparkValues={chartRows.map((row) => row.count)} />
          <MetricCard title="New Customer Share" value={`${metrics.signupShare.toFixed(1)}%`} note="of registered customers" color="#8252bb" tint="#f5edff" icon={MdPercent} sparkValues={chartRows.map((row) => row.count)} />
        </section>

        <section className="sale-summary-filter-bar" aria-label="New customer report filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => { setActivePreset(null); setStartDate(event.target.value); }} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => { setActivePreset(null); setEndDate(event.target.value); }} />
            <Select
              allowClear
              aria-label="Customer type"
              placeholder="Customer Type: All Customers"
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
            <button type="button" className={activePreset === "13days" ? "is-active" : ""} onClick={() => applyPreset("13days")}>Last 13 Days</button>
            <button type="button" className={activePreset === "30days" ? "is-active" : ""} onClick={() => applyPreset("30days")}>Last 30 Days</button>
          </div>
        </section>

        <section className="sale-summary-trend-panel">
          <div className="sale-summary-panel-heading">
            <div>
              <h2>New Customer Acquisition Trend ({formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – {formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily new customer registrations and trajectory across {chartRows.length} days</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> New Customers</span>
              <span className="sale-summary-average-label">Average: {averagePerDay.toFixed(1)} / day</span>
              <Dropdown menu={exportMenu} trigger={["click"]}>
                <Button icon={<MdDownload />}>Export CSV/PDF</Button>
              </Dropdown>
            </div>
          </div>
          {loading ? <div className="sale-summary-chart-placeholder">Loading customer summary...</div> : <CustomerTrendChart rows={chartRows} average={averagePerDay} />}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Customer Signups Breakdown</h2>
            <span>{metrics.newCustomers.toLocaleString("en-US")} new customers</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="date"
            loading={loading}
            scroll={{ x: 620 }}
            pagination={{ pageSize: 7, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No new customers found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ReportNewCustomerSummaryPage;
