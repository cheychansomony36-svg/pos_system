import { useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Input, message, Select, Table } from "antd";
import {
  MdAttachMoney,
  MdDownload,
  MdInventory2,
  MdLocalShipping,
  MdReceiptLong,
  MdTrendingUp,
} from "react-icons/md";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportPurchaseSummaryPage.css";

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
  const days = preset === "13days" ? 13 : 30;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

const percentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const loadPurchases = async () => {
  try {
    const response = await request("purchase", "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || "Could not load purchase summary.");
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || "Could not load purchase summary.");
    return null;
  }
};

const summarizeByDay = (purchases, startDate, endDate, supplierId, status) => {
  const byDate = new Map();
  purchases.forEach((purchase) => {
    const date = getDateKey(purchase.create_at || purchase.purchase_date || purchase.date);
    if (!date || date < startDate || date > endDate) return;
    if (supplierId !== null && Number(purchase.supplier_id) !== supplierId) return;
    if (status && purchase.status !== status) return;

    const row = byDate.get(date) || {
      date,
      count: 0,
      quantity: 0,
      amount: 0,
      receivedQuantity: 0,
      pendingCount: 0,
      pendingAmount: 0,
      statuses: new Set(),
    };
    const total = Number(purchase.total_amount) || 0;
    const quantity = Number(purchase.product_qty) || 0;
    row.count += 1;
    row.quantity += quantity;
    row.amount += total;
    row.statuses.add(purchase.status || "Unknown");
    if (purchase.status === "Received") {
      row.receivedQuantity += quantity;
    } else {
      row.pendingCount += 1;
      row.pendingAmount += total;
    }
    byDate.set(date, row);
  });
  return [...byDate.values()]
    .sort((first, second) => first.date.localeCompare(second.date))
    .map((row) => ({
      ...row,
      status: row.statuses.size === 1 ? [...row.statuses][0] : "Mixed",
    }));
};

const fillChartDays = (rows, startDate, endDate) => {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const result = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    result.push(byDate.get(date) || { date, amount: 0, count: 0 });
  }
  return result;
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

function PurchaseTrendChart({ rows, average }) {
  const width = 1000;
  const height = 220;
  const left = 60;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxAmount = Math.max(...rows.map((row) => row.amount), average, 1);
  const maxValue = Math.ceil(maxAmount / 5000) * 5000 || 5000;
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
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length > 4) {
    for (let index = 0; index < 6; index += 1) labelIndexes.add(Math.round(index * (rows.length - 1) / 5));
  }

  if (!rows.length) return <div className="sale-summary-chart-placeholder">No purchases found for this period</div>;
  return (
    <div className="sale-summary-chart purchase-summary-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily purchase trend">
        <defs>
          <linearGradient id="purchase-line-gradient" x1="0" x2="1">
            <stop offset="0%" stopColor="#39a77c" />
            <stop offset="100%" stopColor="#28a77e" />
          </linearGradient>
          <linearGradient id="purchase-area-gradient" x1="0" y1="0" x2="0" y2="1">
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
        <path d={areaPath} fill="url(#purchase-area-gradient)" />
        <path d={linePath} fill="none" stroke="url(#purchase-line-gradient)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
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
        {points.map((point, index) => labelIndexes.has(index) && (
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
          {note ? <span className="purchase-summary-note">{note}</span> : change === null ? (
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

function PurchaseSummaryPage() {
  const initialRange = useMemo(() => getRange("13days"), []);
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: initialRange.startDate,
    endDate: initialRange.endDate,
    supplier: null,
    status: null,
  });
  const [activePreset, setActivePreset] = useState("13days");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([loadPurchases(), request("config", "GET")])
      .then(([purchaseList, config]) => {
        if (!active) return;
        if (purchaseList) setPurchases(purchaseList);
        if (config && !config.error) {
          setSuppliers(Array.isArray(config.supplier) ? config.supplier : []);
          setStatuses(Array.isArray(config.purchase_status) ? config.purchase_status : []);
        } else {
          message.error(config?.error || "Could not load purchase filters.");
        }
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        message.error(error?.message || "Could not load purchase summary.");
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const currentRows = useMemo(
    () => summarizeByDay(purchases, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.supplier, appliedFilters.status),
    [purchases, appliedFilters]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedFilters.startDate, appliedFilters.endDate),
    [appliedFilters.startDate, appliedFilters.endDate]
  );
  const previousRows = useMemo(
    () => summarizeByDay(purchases, previousRange.startDate, previousRange.endDate, appliedFilters.supplier, appliedFilters.status),
    [purchases, previousRange, appliedFilters.supplier, appliedFilters.status]
  );
  const chartRows = useMemo(
    () => fillChartDays(currentRows, appliedFilters.startDate, appliedFilters.endDate),
    [currentRows, appliedFilters.startDate, appliedFilters.endDate]
  );
  const metrics = useMemo(() => {
    const sum = (rows) => rows.reduce((result, row) => ({
      amount: result.amount + row.amount,
      count: result.count + row.count,
      quantity: result.quantity + row.receivedQuantity,
      pendingCount: result.pendingCount + row.pendingCount,
      pendingAmount: result.pendingAmount + row.pendingAmount,
    }), { amount: 0, count: 0, quantity: 0, pendingCount: 0, pendingAmount: 0 });
    const current = sum(currentRows);
    const previous = sum(previousRows);
    return {
      ...current,
      amountChange: percentChange(current.amount, previous.amount),
      countChange: percentChange(current.count, previous.count),
      quantityChange: percentChange(current.quantity, previous.quantity),
    };
  }, [currentRows, previousRows]);

  const averagePerDay = chartRows.length
    ? chartRows.reduce((total, row) => total + row.amount, 0) / chartRows.length
    : 0;
  const tableData = useMemo(() => currentRows.map((row) => ({
    ...row,
    statusClass: `purchase-summary-status-${String(row.status).toLowerCase().replace(/[^a-z]+/g, "-")}`,
  })).reverse(), [currentRows]);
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
    setAppliedFilters({
      startDate,
      endDate,
      supplier: selectedSupplier,
      status: selectedStatus,
    });
  };

  const applyPreset = (preset) => {
    const range = getRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setSelectedSupplier(null);
    setSelectedStatus(null);
    setActivePreset(preset);
    setAppliedFilters({ ...range, supplier: null, status: null });
  };

  const resetFilters = () => applyPreset("13days");

  const exportCsv = () => {
    const rows = [
      ["Group By Day", "Purchase Count", "Purchase Quantity", "Purchase Amount ($)", "Status"],
      ...tableData.map((row) => [row.date, row.count, row.quantity, row.amount.toFixed(2), row.status]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `purchase-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!tableData.length) {
      message.info("There are no purchases to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Purchase Summary", 40, 40);
    doc.setFontSize(9);
    doc.text(`${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit", year: "numeric" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Group By Day", "Purchase Count", "Purchase Quantity", "Purchase Amount ($)", "Status"]],
      body: tableData.map((row) => [formatDate(row.date), row.count, row.quantity, formatMoney(row.amount), row.status]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [48, 101, 209] },
    });
    doc.save(`purchase-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.pdf`);
  };

  const columns = [
    { title: "Group By Day", dataIndex: "date", key: "date", render: (value) => formatDate(value) },
    { title: "Purchase Count", dataIndex: "count", key: "count", align: "right" },
    { title: "Purchase Quantity", dataIndex: "quantity", key: "quantity", align: "right" },
    { title: "Purchase Amount ($)", dataIndex: "amount", key: "amount", align: "right", render: formatMoney },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status, row) => <span className={`purchase-summary-status ${row.statusClass}`}>{status}</span>,
    },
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
      <div className="sale-summary-page purchase-summary-theme">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Purchase Summary</div>
          <div className="sale-summary-title-row">
            <h1>Purchase Summary</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Purchase overview">
          <MetricCard title="Total Purchases" value={formatMoney(metrics.amount)} change={metrics.amountChange} color="#2b9b79" tint="#e8f7f1" icon={MdAttachMoney} sparkValues={chartRows.map((row) => row.amount)} />
          <MetricCard title="Purchase Orders" value={`${metrics.count.toLocaleString("en-US")} POs`} change={metrics.countChange} color="#4268b2" tint="#edf2ff" icon={MdReceiptLong} sparkValues={chartRows.map((row) => row.count)} />
          <MetricCard title="Items Received" value={`${metrics.quantity.toLocaleString("en-US")} units`} change={metrics.quantityChange} color="#339eaa" tint="#e8f8f8" icon={MdInventory2} sparkValues={chartRows.map((row) => row.receivedQuantity || 0)} />
          <MetricCard
            title="Pending Purchases"
            value={`${metrics.pendingCount.toLocaleString("en-US")} POs · ${formatMoney(metrics.pendingAmount)}`}
            color="#bd8c29"
            tint="#fff5dc"
            icon={MdLocalShipping}
            sparkValues={currentRows.map((row) => row.pendingAmount)}
            note={metrics.pendingCount ? "Awaiting receipt" : "All received"}
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Purchase report filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => { setActivePreset(null); setStartDate(event.target.value); }} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => { setActivePreset(null); setEndDate(event.target.value); }} />
            <Select
              allowClear
              aria-label="Supplier"
              placeholder="Supplier: All Suppliers"
              value={selectedSupplier ?? undefined}
              onChange={(value) => { setActivePreset(null); setSelectedSupplier(value ?? null); }}
              options={suppliers.map((supplier) => ({ label: supplier.name, value: Number(supplier.id) }))}
            />
            <Select
              allowClear
              aria-label="Purchase status"
              placeholder="Status: All Status"
              value={selectedStatus ?? undefined}
              onChange={(value) => { setActivePreset(null); setSelectedStatus(value ?? null); }}
              options={statuses.map((status) => ({ label: status.label, value: status.value }))}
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
              <h2>Purchase Trend ({formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – {formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily purchasing and procurement trajectory across {chartRows.length} days</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> Purchase Amount ($)</span>
              <span className="sale-summary-average-label">Average: {formatMoney(averagePerDay)}</span>
              <Dropdown menu={exportMenu} trigger={["click"]}>
                <Button icon={<MdDownload />}>Export CSV/PDF</Button>
              </Dropdown>
            </div>
          </div>
          {loading ? <div className="sale-summary-chart-placeholder">Loading purchase summary...</div> : <PurchaseTrendChart rows={chartRows} average={averagePerDay} />}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Purchase Breakdown</h2>
            <span>{tableData.length.toLocaleString("en-US")} days with purchases</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="date"
            loading={loading}
            scroll={{ x: 760 }}
            pagination={{ pageSize: 10, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No purchases found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default PurchaseSummaryPage;
