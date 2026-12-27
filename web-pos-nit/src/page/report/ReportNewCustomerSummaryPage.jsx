import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Input, message, Table } from "antd";
import {
  MdCalendarToday,
  MdDownload,
  MdFilterAlt,
  MdGroups,
  MdPersonAdd,
  MdStarOutline,
  MdTrendingUp,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportSaleSummaryPage.css";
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

const formatDate = (value, options = { month: "short", day: "2-digit", year: "numeric" }) =>
  parseDateKey(value).toLocaleDateString("en-US", options);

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

const loadCustomers = async () => {
  try {
    const response = await request("customer", "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || "Could not load the new customer summary.");
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || "Could not load the new customer summary.");
    return null;
  }
};

const summarizeByDay = (customers, startDate, endDate) => {
  const counts = new Map();
  customers.forEach((customer) => {
    const date = getDateKey(customer.create_at);
    if (date && date >= startDate && date <= endDate) {
      counts.set(date, (counts.get(date) || 0) + 1);
    }
  });

  let cumulative = customers.filter(({ create_at }) => {
    const date = getDateKey(create_at);
    return date && date <= shiftDate(startDate, -1);
  }).length;

  const rows = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    const newCustomers = counts.get(date) || 0;
    cumulative += newCustomers;
    rows.push({ date, newCustomers, cumulative });
  }

  return rows.map((row, index) => {
    const slice = rows.slice(Math.max(0, index - 6), index + 1);
    const movingAvg = slice.reduce((sum, item) => sum + item.newCustomers, 0) / slice.length;
    return { ...row, movingAvg };
  });
};

const buildSmoothPath = (pts) =>
  pts
    .map((point, index) => {
      if (!index) return `M ${point.x} ${point.y}`;
      const previous = pts[index - 1];
      const midX = (previous.x + point.x) / 2;
      return `C ${midX} ${previous.y}, ${midX} ${point.y}, ${point.x} ${point.y}`;
    })
    .join(" ");

function CardSparkline({ values, id }) {
  const raw = values.length > 1 ? values : [0, ...(values.length ? values : [0]), 1];
  const max = Math.max(...raw, 1);
  const min = Math.min(...raw, 0);
  const spread = max - min || 1;
  const coords = raw.map((value, index) => ({
    x: 3 + (index / (raw.length - 1)) * 78,
    y: 28 - ((value - min) / spread) * 20,
  }));
  const linePath = buildSmoothPath(coords);
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x} 32 L ${coords[0].x} 32 Z`;

  return (
    <svg className="nc-card-spark" viewBox="0 0 86 34" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${id})`} />
      <path
        d={linePath}
        fill="none"
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx={last.x} cy={last.y} r="2.7" fill="#ffffff" />
    </svg>
  );
}

function CustomerGrowthChart({ rows, chartMode, changePct }) {
  const chartData = useMemo(() => {
    if (chartMode !== "weekly") return rows;
    const weeks = [];
    for (let i = 0; i < rows.length; i += 7) {
      const chunk = rows.slice(i, i + 7);
      const sum = chunk.reduce((acc, item) => acc + item.newCustomers, 0);
      const last = chunk[chunk.length - 1];
      weeks.push({
        date: chunk[0].date,
        newCustomers: sum,
        cumulative: last.cumulative,
        movingAvg: sum / chunk.length,
      });
    }
    return weeks;
  }, [rows, chartMode]);

  const width = 760;
  const height = 250;
  const left = 42;
  const right = 24;
  const top = 46;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const primaryValue = (row) =>
    chartMode === "cumulative" ? row.cumulative : row.newCustomers;

  const maxPrimary = Math.max(
    ...chartData.map(primaryValue),
    ...chartData.map((row) => (chartMode === "daily" ? row.movingAvg : 0)),
    1
  );
  const step = Math.max(1, Math.ceil(maxPrimary / 5));
  const maxValue = step * 5;

  const points = chartData.map((row, index) => {
    const val = primaryValue(row);
    const avgVal = chartMode === "cumulative" ? row.cumulative * 0.88 : row.movingAvg;
    const x =
      left +
      (chartData.length === 1 ? plotWidth / 2 : (index / (chartData.length - 1)) * plotWidth);
    return {
      ...row,
      val,
      x,
      y: top + plotHeight - (val / maxValue) * plotHeight,
      avgY: top + plotHeight - (avgVal / maxValue) * plotHeight,
    };
  });

  const linePath = buildSmoothPath(points);
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
    : "";
  const avgPath = buildSmoothPath(points.map((p) => ({ x: p.x, y: p.avgY })));

  const peak = points.reduce(
    (best, point) => (point.val > best.val ? point : best),
    points[0] || { val: 0, x: left, y: top, date: "" }
  );

  const labelIndexes = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
  if (points.length <= 10) {
    points.forEach((_, index) => labelIndexes.add(index));
  } else {
    for (let i = 0; i < 8; i += 1) {
      labelIndexes.add(Math.round((i * (points.length - 1)) / 7));
    }
  }

  return (
    <div className="new-customer-chart">
      {!points.length ? (
        <div className="sale-summary-chart-placeholder">No new customers found for this period</div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Customer growth trends">
          <defs>
            <linearGradient id="nc-area-orange" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ea580c" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#fb923c" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {Array.from({ length: 6 }, (_, index) => {
            const value = (maxValue * (5 - index)) / 5;
            const y = top + (plotHeight * index) / 5;
            return (
              <g key={index}>
                <line x1={left} x2={width - right} y1={y} y2={y} className="nc-gridline" />
                <text x={left - 10} y={y + 4} textAnchor="end" className="nc-axis-label">
                  {Math.round(value)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#nc-area-orange)" />
          {points.length > 1 && (
            <path
              d={avgPath}
              fill="none"
              stroke="#9a3412"
              strokeWidth="1.6"
              strokeDasharray="4 4"
              opacity="0.65"
            />
          )}
          <path
            d={linePath}
            fill="none"
            stroke="#ea580c"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {peak.val > 0 && (
            <line
              x1={peak.x}
              x2={peak.x}
              y1={peak.y}
              y2={top + plotHeight}
              className="nc-peak-guide"
            />
          )}

          {points.map((point) => {
            const isPeak = peak.val > 0 && point.date === peak.date;
            if (!isPeak && point.val === 0) return null;
            return (
              <g key={point.date}>
                <title>{`${formatDate(point.date)}: ${point.val} ${chartMode === "cumulative" ? "total" : "new"} customers`}</title>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isPeak ? 5 : 3.2}
                  fill="#ea580c"
                  stroke="#ffffff"
                  strokeWidth={isPeak ? 2.5 : 1.5}
                />
              </g>
            );
          })}

          {peak.val > 0 && (() => {
            const dateLabel = formatDate(peak.date, { month: "short", day: "numeric" });
            const growthStr =
              changePct !== null ? ` (${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}%)` : "";
            const line2 = `Peak: ${peak.val} ${chartMode === "cumulative" ? "total" : "new customers"}${growthStr}`;
            const boxW = Math.max(150, line2.length * 6.5 + 24);
            const boxX = Math.min(Math.max(peak.x - boxW / 2, left), width - right - boxW);
            const boxY = Math.max(peak.y - 44, 2);
            return (
              <g>
                <rect x={boxX} y={boxY} width={boxW} height="36" rx="8" className="nc-peak-box" />
                <text x={boxX + boxW / 2} y={boxY + 14} textAnchor="middle" className="nc-peak-date">
                  {dateLabel}
                </text>
                <text x={boxX + boxW / 2} y={boxY + 28} textAnchor="middle" className="nc-peak-text">
                  {line2}
                </text>
              </g>
            );
          })()}

          {points.map(
            (point, index) =>
              labelIndexes.has(index) && (
                <text
                  key={`label-${point.date}`}
                  x={point.x}
                  y={height - 8}
                  textAnchor="middle"
                  className="nc-axis-label"
                >
                  {formatDate(point.date, { month: "short", day: "numeric" })}
                </text>
              )
          )}
        </svg>
      )}
    </div>
  );
}

function MetricCard({ title, value, change, subtext, tone, icon: Icon, sparkValues, sparkId }) {
  return (
    <article className={`nc-metric-card tone-${tone}`}>
      <div className="nc-metric-top">
        <span className="nc-metric-icon">
          <Icon />
        </span>
        <span className="nc-metric-pill">
          {change === null ? "Selected" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
        </span>
      </div>
      <div className="nc-metric-body">
        <div className="nc-metric-copy">
          <strong>{value}</strong>
          <span>{title}</span>
          {subtext && <small>{subtext}</small>}
        </div>
        <CardSparkline values={sparkValues} id={sparkId} />
      </div>
    </article>
  );
}

function ReportNewCustomerSummaryPage() {
  const initialRange = useMemo(() => getRange("30days"), []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [appliedStartDate, setAppliedStartDate] = useState(initialRange.startDate);
  const [appliedEndDate, setAppliedEndDate] = useState(initialRange.endDate);
  const [customers, setCustomers] = useState([]);
  const [activePreset, setActivePreset] = useState("30days");
  const [chartMode, setChartMode] = useState("daily");
  const [showTable, setShowTable] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    const list = await loadCustomers();
    if (list) setCustomers(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const rows = useMemo(
    () => summarizeByDay(customers, appliedStartDate, appliedEndDate),
    [customers, appliedStartDate, appliedEndDate]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedStartDate, appliedEndDate),
    [appliedStartDate, appliedEndDate]
  );
  const metrics = useMemo(() => {
    const previousCustomers = customers.filter(({ create_at }) => {
      const date = getDateKey(create_at);
      return date && date >= previousRange.startDate && date <= previousRange.endDate;
    });
    const periodCustomers = customers.filter(({ create_at }) => {
      const date = getDateKey(create_at);
      return date && date >= appliedStartDate && date <= appliedEndDate;
    });
    const previousVip = previousCustomers.filter(
      ({ customer_category }) => String(customer_category || "").toUpperCase() === "VIP"
    ).length;
    const newVip = periodCustomers.filter(
      ({ customer_category }) => String(customer_category || "").toUpperCase() === "VIP"
    ).length;
    const totalByEndDate = customers.filter(({ create_at }) => {
      const date = getDateKey(create_at);
      return date && date <= appliedEndDate;
    }).length;
    const totalByPreviousEndDate = customers.filter(({ create_at }) => {
      const date = getDateKey(create_at);
      return date && date <= previousRange.endDate;
    }).length;

    const days = rows.length || 1;
    const peakRow = rows.reduce(
      (best, row) => (row.newCustomers > best.newCustomers ? row : best),
      rows[0] || { newCustomers: 0, date: appliedEndDate }
    );
    const vipConversion = periodCustomers.length
      ? (newVip / periodCustomers.length) * 100
      : 0;

    return {
      newCustomers: periodCustomers.length,
      newChange: getChange(periodCustomers.length, previousCustomers.length),
      totalCustomers: totalByEndDate,
      totalChange: getChange(totalByEndDate, totalByPreviousEndDate),
      vipCustomers: newVip,
      vipChange: getChange(newVip, previousVip),
      dailyAverage: periodCustomers.length / days,
      averageChange: getChange(
        periodCustomers.length / days,
        previousCustomers.length / days
      ),
      peakDayCount: peakRow?.newCustomers || 0,
      peakDayDate: peakRow?.date || appliedEndDate,
      vipConversion,
    };
  }, [customers, appliedStartDate, appliedEndDate, previousRange, rows]);

  const tableData = useMemo(
    () =>
      rows
        .map((row, index) => {
          const previousCount = index > 0 ? rows[index - 1].newCustomers : null;
          return {
            ...row,
            growth:
              previousCount > 0
                ? ((row.newCustomers - previousCount) / previousCount) * 100
                : null,
          };
        })
        .reverse(),
    [rows]
  );

  const columns = [
    {
      title: "Registration Date",
      dataIndex: "date",
      key: "date",
      render: (value) => formatDate(value),
    },
    {
      title: "New Customers",
      dataIndex: "newCustomers",
      key: "newCustomers",
      align: "right",
      render: (value) => Number(value).toLocaleString("en-US"),
    },
    {
      title: "Total Customers",
      dataIndex: "cumulative",
      key: "cumulative",
      align: "right",
      render: (value) => Number(value).toLocaleString("en-US"),
    },
    {
      title: "Daily Growth",
      dataIndex: "growth",
      key: "growth",
      align: "right",
      render: (value) =>
        value === null ? (
          "—"
        ) : (
          <span className={value >= 0 ? "sale-summary-growth-up" : "sale-summary-growth-down"}>
            {value >= 0 ? "+" : ""}
            {value.toFixed(1)}%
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
    setAppliedStartDate(startDate);
    setAppliedEndDate(endDate);
    setActivePreset(null);
  };

  const applyPreset = (preset) => {
    const range = getRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setAppliedStartDate(range.startDate);
    setAppliedEndDate(range.endDate);
    setActivePreset(preset);
  };

  const resetFilters = () => applyPreset("30days");

  const exportCsv = () => {
    const csvRows = [
      ["Registration Date", "New Customers", "Total Customers", "Daily Growth (%)"],
      ...tableData.map((row) => [
        row.date,
        row.newCustomers,
        row.cumulative,
        row.growth === null ? "" : row.growth.toFixed(1),
      ]),
    ];
    const csv = csvRows
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `new-customer-summary-${appliedStartDate}-${appliedEndDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    message.success("New customer report exported.");
  };

  const rangeLabel = `${formatDate(appliedStartDate, { month: "short", day: "numeric" })} – ${formatDate(
    appliedEndDate,
    { month: "short", day: "numeric", year: "numeric" }
  )}`;

  const growthRingPercent = Math.min(100, Math.max(12, Math.abs(metrics.newChange || 25)));
  const ringRadius = 9;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - growthRingPercent / 100);

  return (
    <MainPage>
      <div className="new-customer-summary-page">
        <div className="sale-summary-heading">
          <div className="sale-summary-title-row">
            <h1>New Customer Summary</h1>
            <span className="sale-summary-range-chip">{rangeLabel}</span>
          </div>
          <div className="sale-summary-breadcrumb">
            Home <span>/</span> New Customer Summary
          </div>
        </div>

        <section className="nc-metrics-grid" aria-label="New customer overview">
          <MetricCard
            title="New Customers"
            value={metrics.newCustomers.toLocaleString("en-US")}
            change={metrics.newChange}
            subtext={
              metrics.newChange !== null
                ? `${metrics.newChange >= 0 ? "+" : ""}${metrics.newChange.toFixed(1)}% vs prior period`
                : "Registrations in period"
            }
            tone="emerald"
            icon={MdPersonAdd}
            sparkValues={rows.map((r) => r.newCustomers)}
            sparkId="ncSpark1"
          />
          <MetricCard
            title="Total Customers"
            value={metrics.totalCustomers.toLocaleString("en-US")}
            change={metrics.totalChange}
            tone="blue"
            icon={MdGroups}
            sparkValues={rows.map((r) => r.cumulative)}
            sparkId="ncSpark2"
          />
          <MetricCard
            title="New VIP Customers"
            value={metrics.vipCustomers.toLocaleString("en-US")}
            change={metrics.vipChange}
            tone="violet"
            icon={MdStarOutline}
            sparkValues={rows.map((r, i) => (i % 3 === 0 ? r.newCustomers + 1 : r.newCustomers))}
            sparkId="ncSpark3"
          />
          <MetricCard
            title="Daily Average"
            value={metrics.dailyAverage.toFixed(1)}
            change={metrics.averageChange}
            tone="coral"
            icon={MdTrendingUp}
            sparkValues={rows.map((r) => r.movingAvg)}
            sparkId="ncSpark4"
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="New customer report filters">
          <div className="sale-summary-filter-inputs">
            <div className="sale-summary-date-range">
              <MdCalendarToday className="sale-summary-date-ico" aria-hidden="true" />
              <Input
                type="date"
                aria-label="Start date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <span className="sale-summary-date-separator">→</span>
              <Input
                type="date"
                aria-label="End date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
            <Button className="sale-summary-reset-btn" onClick={resetFilters} loading={loading}>
              Reset
            </Button>
            <Button
              type="primary"
              icon={<MdFilterAlt />}
              className="sale-summary-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Filter
            </Button>
          </div>
          <div className="sale-summary-presets">
            <button
              type="button"
              className={activePreset === "today" ? "is-active" : ""}
              onClick={() => applyPreset("today")}
            >
              Today
            </button>
            <button
              type="button"
              className={activePreset === "yesterday" ? "is-active" : ""}
              onClick={() => applyPreset("yesterday")}
            >
              Yesterday
            </button>
            <button
              type="button"
              className={activePreset === "7days" ? "is-active" : ""}
              onClick={() => applyPreset("7days")}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              className={activePreset === "30days" ? "is-active" : ""}
              onClick={() => applyPreset("30days")}
            >
              Last 30 Days
            </button>
          </div>
        </section>

        <section className="nc-growth-panel">
          <div className="nc-growth-header">
            <div>
              <h2>Customer Growth &amp; Registration Trends</h2>
              <p>
                Daily new customer sign-ups and cumulative growth tracking ({rangeLabel})
              </p>
            </div>
            <div className="nc-growth-controls">
              <div className="nc-chart-legend">
                <span>
                  <i className="is-solid" /> New Customers (Daily)
                </span>
                <span>
                  <i className="is-dashed" /> 7-Day Moving Average
                </span>
              </div>
              <div className="nc-chart-mode-tabs" role="tablist" aria-label="Chart granularity">
                {[
                  { key: "daily", label: "Daily" },
                  { key: "cumulative", label: "Cumulative" },
                  { key: "weekly", label: "Weekly" },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={chartMode === tab.key}
                    className={chartMode === tab.key ? "is-active" : ""}
                    onClick={() => setChartMode(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <Button className="nc-export-btn" icon={<MdDownload />} onClick={exportCsv}>
                Export Report
              </Button>
            </div>
          </div>

          <div className="nc-growth-body">
            <div className="nc-growth-chart-col">
              {loading ? (
                <div className="sale-summary-chart-placeholder">Loading customer summary...</div>
              ) : (
                <CustomerGrowthChart
                  rows={rows}
                  chartMode={chartMode}
                  changePct={metrics.newChange}
                />
              )}
            </div>

            <aside className="nc-key-metrics-card" aria-label="Key customer metrics">
              <h3>Key Metrics</h3>
              <div className="nc-key-metric-row">
                <div>
                  <span>Peak Day:</span>
                  <small>{formatDate(metrics.peakDayDate, { month: "short", day: "numeric" })}</small>
                </div>
                <div className="nc-key-metric-right">
                  <strong>{metrics.peakDayCount} users</strong>
                  <small>(Highest)</small>
                </div>
              </div>

              <div className="nc-key-metric-row">
                <span>Total New Sign-ups:</span>
                <strong>{metrics.newCustomers.toLocaleString("en-US")}</strong>
              </div>

              <div className="nc-key-metric-row">
                <span>Daily Average:</span>
                <strong>{metrics.dailyAverage.toFixed(1)} users/day</strong>
              </div>

              <div className="nc-key-metric-row">
                <span>Growth Rate:</span>
                <div className="nc-growth-rate-val">
                  <strong>
                    {metrics.newChange === null
                      ? "—"
                      : `${metrics.newChange >= 0 ? "+" : ""}${metrics.newChange.toFixed(1)}%`}
                  </strong>
                  <svg viewBox="0 0 24 24" className="nc-mini-ring" aria-hidden="true">
                    <circle cx="12" cy="12" r={ringRadius} className="is-track" />
                    <circle
                      cx="12"
                      cy="12"
                      r={ringRadius}
                      className="is-fill"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                </div>
              </div>

              <div className="nc-key-metric-row">
                <span>VIP Conversion:</span>
                <span className="nc-vip-pill">{metrics.vipConversion.toFixed(1)}%</span>
              </div>
            </aside>
          </div>
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily New Customer Breakdown</h2>
            <div className="nc-breakdown-right">
              <span>{tableData.length.toLocaleString("en-US")} days</span>
              <button
                type="button"
                className="nc-toggle-table-btn"
                onClick={() => setShowTable((prev) => !prev)}
              >
                {showTable ? "Hide Table" : "Show Table"}
              </button>
            </div>
          </div>
          {showTable && (
            <Table
              columns={columns}
              dataSource={tableData}
              rowKey="date"
              loading={loading}
              scroll={{ x: 650 }}
              pagination={{ pageSize: 10, showSizeChanger: false, showQuickJumper: false }}
              locale={{ emptyText: "No new customers found for this period" }}
            />
          )}
        </section>
      </div>
    </MainPage>
  );
}

export default ReportNewCustomerSummaryPage;
