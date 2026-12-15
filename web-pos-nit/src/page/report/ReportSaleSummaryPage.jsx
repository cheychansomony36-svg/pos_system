import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Input, message, Select, Table } from "antd";
import {
  MdAttachMoney,
  MdDownload,
  MdInventory2,
  MdReceiptLong,
  MdTrendingUp,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportSaleSummaryPage.css";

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
  const datePart = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
  if (datePart) return datePart[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toDateKey(date);
};

const formatDate = (value, options = { month: "2-digit", day: "2-digit", year: "numeric" }) =>
  parseDateKey(value).toLocaleDateString("en-US", options);

const formatMoney = (value) => `$${Number(value || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const loadOrders = async (startDate, endDate, notify = true) => {
  try {
    const response = await request("order", "GET", {
      start_date: startDate,
      end_date: endDate,
    });
    if (!response || !Array.isArray(response.list)) {
      if (notify) message.error(response?.error || "Could not load the sales summary.");
      return null;
    }
    return response.list;
  } catch (error) {
    if (notify) message.error(error?.message || "Could not load the sales summary.");
    return null;
  }
};

const summarizeByDay = (orders, startDate, endDate, categoryId, brand) => {
  const daily = new Map();
  const hasProductFilter = categoryId !== null || Boolean(brand);

  orders.forEach((order) => {
    const date = getDateKey(order.create_at);
    if (!date || date < startDate || date > endDate) return;
    const items = Array.isArray(order.items) ? order.items : [];
    const matchingItems = items.filter((item) => {
      const matchesCategory = categoryId === null || Number(item.category_id) === categoryId;
      const matchesBrand = !brand || String(item.brand ?? "").toLowerCase() === brand.toLowerCase();
      return matchesCategory && matchesBrand;
    });
    if (hasProductFilter && !matchingItems.length) return;

    const row = daily.get(date) || { date, quantity: 0, orders: 0, sales: 0 };
    const relevantItems = hasProductFilter ? matchingItems : items;
    row.quantity += relevantItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    row.sales += hasProductFilter
      ? matchingItems.reduce((sum, item) => sum + (Number(item.total) || 0), 0)
      : Number(order.total_amount) || 0;
    row.orders += 1;
    daily.set(date, row);
  });

  const rows = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    rows.push(daily.get(date) || { date, quantity: 0, orders: 0, sales: 0 });
  }
  return rows;
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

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

const getChange = (current, previous) => {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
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

function SalesTrendChart({ rows, average }) {
  const width = 1000;
  const height = 270;
  const left = 60;
  const right = 18;
  const top = 18;
  const bottom = 40;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxSales = Math.max(...rows.map((row) => row.sales), average, 1);
  const maxValue = Math.ceil(maxSales / 1000) * 1000 || 1000;
  const points = rows.map((row, index) => ({
    ...row,
    x: left + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth),
    y: top + plotHeight - (row.sales / maxValue) * plotHeight,
  }));
  const linePath = points.map((point, index) => {
    if (!index) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const midX = (previous.x + point.x) / 2;
    return `C ${midX} ${previous.y}, ${midX} ${point.y}, ${point.x} ${point.y}`;
  }).join(" ");
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
    : "";
  const peak = points.reduce((best, point) => point.sales > best.sales ? point : best, points[0] || { sales: 0, x: left, y: top });
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length > 4) {
    for (let index = 0; index < 5; index += 1) {
      labelIndexes.add(Math.round(index * (rows.length - 1) / 5));
    }
  }

  return (
    <div className="sale-summary-chart">
      {!rows.length ? (
        <div className="sale-summary-chart-placeholder">No sales found for this period</div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily sales trend">
          <defs>
            <linearGradient id="sales-line-gradient" x1="0" x2="1">
              <stop offset="0%" stopColor="#5b4bd8" />
              <stop offset="100%" stopColor="#28a6a0" />
            </linearGradient>
            <linearGradient id="sales-area-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6958e8" stopOpacity=".24" />
              <stop offset="100%" stopColor="#6958e8" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {Array.from({ length: 6 }, (_, index) => {
            const value = maxValue * (5 - index) / 5;
            const y = top + (plotHeight * index) / 5;
            return (
              <g key={index}>
                <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
                <text x={left - 8} y={y + 4} textAnchor="end" className="sale-summary-axis-label">{formatMoney(value).replace(".00", "")}</text>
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
          <path d={areaPath} fill="url(#sales-area-gradient)" />
          <path d={linePath} fill="none" stroke="url(#sales-line-gradient)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {points.map((point) => (
            <g key={point.date}>
              <title>{`${formatDate(point.date, { month: "short", day: "2-digit", year: "numeric" })}: ${formatMoney(point.sales)}`}</title>
              <line x1={point.x} x2={point.x} y1={point.y} y2={top + plotHeight} className="sale-summary-point-guide" />
              <circle cx={point.x} cy={point.y} r="5" className="sale-summary-point" />
            </g>
          ))}
          {peak.sales > 0 && (
            <g>
              <rect x={Math.min(Math.max(peak.x - 56, left), width - right - 112)} y={Math.max(peak.y - 38, 2)} width="112" height="27" rx="6" className="sale-summary-peak-box" />
              <text x={Math.min(Math.max(peak.x, left + 56), width - right - 56)} y={Math.max(peak.y - 20, 20)} textAnchor="middle" className="sale-summary-peak-label">{formatMoney(peak.sales)}</text>
            </g>
          )}
          {points.map((point, index) => labelIndexes.has(index) && (
            <text key={`label-${point.date}`} x={point.x} y={height - 10} textAnchor="middle" className="sale-summary-axis-label">
              {formatDate(point.date, { month: "2-digit", day: "2-digit" })}
            </text>
          ))}
        </svg>
      )}
    </div>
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
        <strong>{value}</strong>
        <div className="sale-summary-metric-trend">
          {change === null ? <span className="sale-summary-change-neutral">Selected period</span> : (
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

function ReportSaleSummaryPage() {
  const initialRange = useMemo(() => getRange("7days"), []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [orders, setOrders] = useState([]);
  const [previousOrders, setPreviousOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [appliedCategoryId, setAppliedCategoryId] = useState(null);
  const [appliedBrand, setAppliedBrand] = useState(null);
  const [activePreset, setActivePreset] = useState("7days");
  const [loading, setLoading] = useState(true);

  const fetchRange = useCallback(async (range, categoryId = selectedCategoryId, brand = selectedBrand) => {
    const previousRange = getPreviousRange(range.startDate, range.endDate);
    setLoading(true);
    const [current, previous] = await Promise.all([
      loadOrders(range.startDate, range.endDate),
      loadOrders(previousRange.startDate, previousRange.endDate, false),
    ]);
    if (current) {
      setStartDate(range.startDate);
      setEndDate(range.endDate);
      setOrders(current);
      setPreviousOrders(previous || []);
      setAppliedCategoryId(categoryId);
      setAppliedBrand(brand);
    }
    setLoading(false);
  }, [selectedCategoryId, selectedBrand]);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrders(initialRange.startDate, initialRange.endDate),
      loadOrders(shiftDate(initialRange.startDate, -7), shiftDate(initialRange.endDate, -7), false),
      request("config", "get"),
    ]).then(([current, previous, config]) => {
      if (!active) return;
      if (current) setOrders(current);
      setPreviousOrders(previous || []);
      if (config && !config.error) {
        setCategories(Array.isArray(config.category) ? config.category : []);
        setBrands(Array.isArray(config.brand) ? config.brand : []);
      } else {
        message.error(config?.error || "Could not load report filter options.");
      }
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      message.error(error?.message || "Could not load the sales summary.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [initialRange]);

  const currentRows = useMemo(
    () => summarizeByDay(orders, startDate, endDate, appliedCategoryId, appliedBrand),
    [orders, startDate, endDate, appliedCategoryId, appliedBrand]
  );
  const previousRange = useMemo(
    () => getPreviousRange(startDate, endDate),
    [startDate, endDate]
  );
  const previousRows = useMemo(
    () => summarizeByDay(previousOrders, previousRange.startDate, previousRange.endDate, appliedCategoryId, appliedBrand),
    [previousOrders, previousRange, appliedCategoryId, appliedBrand]
  );
  const metrics = useMemo(() => {
    const total = currentRows.reduce((summary, row) => ({
      revenue: summary.revenue + row.sales,
      items: summary.items + row.quantity,
      orders: summary.orders + row.orders,
    }), { revenue: 0, items: 0, orders: 0 });
    const previous = previousRows.reduce((summary, row) => ({
      revenue: summary.revenue + row.sales,
      items: summary.items + row.quantity,
      orders: summary.orders + row.orders,
    }), { revenue: 0, items: 0, orders: 0 });
    return {
      ...total,
      average: total.orders ? total.revenue / total.orders : 0,
      revenueChange: getChange(total.revenue, previous.revenue),
      itemChange: getChange(total.items, previous.items),
      orderChange: getChange(total.orders, previous.orders),
      averageChange: getChange(
        total.orders ? total.revenue / total.orders : 0,
        previous.orders ? previous.revenue / previous.orders : 0
      ),
    };
  }, [currentRows, previousRows]);

  const averageSales = currentRows.length
    ? currentRows.reduce((sum, row) => sum + row.sales, 0) / currentRows.length
    : 0;
  const tableData = useMemo(() => currentRows.map((row, index) => {
    const prior = index > 0 ? currentRows[index - 1].sales : null;
    return { ...row, growth: prior > 0 ? ((row.sales - prior) / prior) * 100 : null };
  }).reverse(), [currentRows]);
  const rangeLabel = `${currentRows.length} Days (${formatDate(startDate, { month: "short", day: "2-digit" })} – ${formatDate(endDate, { month: "short", day: "2-digit" })}, ${endDate.slice(0, 4)})`;

  const columns = [
    { title: "Group By Day", dataIndex: "date", key: "date", render: (value) => formatDate(value, { month: "short", day: "2-digit", year: "numeric" }) },
    { title: "Sale Quantity", dataIndex: "quantity", key: "quantity", align: "right", render: (value) => Number(value).toLocaleString("en-US") },
    { title: "Order Count", dataIndex: "orders", key: "orders", align: "right", render: (value) => Number(value).toLocaleString("en-US") },
    { title: "Sale Amount ($)", dataIndex: "sales", key: "sales", align: "right", render: formatMoney },
    {
      title: "Growth %",
      dataIndex: "growth",
      key: "growth",
      align: "right",
      render: (value) => value === null ? "—" : <span className={value >= 0 ? "sale-summary-growth-up" : "sale-summary-growth-down"}>{value >= 0 ? "+" : ""}{value.toFixed(1)}%</span>,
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
    fetchRange({ startDate, endDate }, selectedCategoryId, selectedBrand);
  };

  const applyPreset = (preset) => {
    const range = getRange(preset);
    setActivePreset(preset);
    setSelectedCategoryId(null);
    setSelectedBrand(null);
    fetchRange(range, null, null);
  };

  const resetFilters = () => {
    setActivePreset("7days");
    setSelectedCategoryId(null);
    setSelectedBrand(null);
    fetchRange(getRange("7days"), null, null);
  };

  const exportCsv = () => {
    const csvRows = [
      ["Group By Day", "Sale Quantity", "Order Count", "Sale Amount ($)", "Growth %"],
      ...tableData.map((row) => [
        row.date,
        row.quantity,
        row.orders,
        row.sales.toFixed(2),
        row.growth === null ? "" : row.growth.toFixed(1),
      ]),
    ];
    const csv = csvRows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sale-summary-${startDate}-${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <MainPage>
      <div className="sale-summary-page">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Sale Summary</div>
          <div className="sale-summary-title-row">
            <h1>Sale Summary</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Sales overview">
          <MetricCard title="Total Revenue" value={formatMoney(metrics.revenue)} change={metrics.revenueChange} color="#2b9b79" tint="#e8f7f1" icon={MdAttachMoney} sparkValues={currentRows.map((row) => row.sales)} />
          <MetricCard title="Items Sold" value={`${metrics.items.toLocaleString("en-US")} units`} change={metrics.itemChange} color="#339eaa" tint="#e8f8f8" icon={MdInventory2} sparkValues={currentRows.map((row) => row.quantity)} />
          <MetricCard title="Total Orders" value={`${metrics.orders.toLocaleString("en-US")} orders`} change={metrics.orderChange} color="#4d62b8" tint="#eef0ff" icon={MdReceiptLong} sparkValues={currentRows.map((row) => row.orders)} />
          <MetricCard title="Average Order Value" value={formatMoney(metrics.average)} change={metrics.averageChange} color="#8252bb" tint="#f5edff" icon={MdTrendingUp} sparkValues={currentRows.map((row) => row.orders ? row.sales / row.orders : 0)} />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Sales report filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            <Select
              allowClear
              aria-label="Category"
              placeholder="Category: All Categories"
              value={selectedCategoryId ?? undefined}
              onChange={(value) => setSelectedCategoryId(value ?? null)}
              options={categories.map((category) => ({ label: category.name, value: Number(category.id) }))}
            />
            <Select
              allowClear
              aria-label="Brand"
              placeholder="Brand: All Brands"
              value={selectedBrand ?? undefined}
              onChange={(value) => setSelectedBrand(value ?? null)}
              options={brands.map((brand) => ({ label: brand.name, value: brand.name }))}
            />
            <Button onClick={resetFilters} loading={loading}>Reset</Button>
            <Button type="primary" className="sale-summary-filter-button" onClick={applyFilter} loading={loading}>Filter</Button>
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
              <h2>Sales Trend ({formatDate(startDate, { month: "short", day: "2-digit" })} – {formatDate(endDate, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily revenue and transaction trajectory</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> Sale Amount ($)</span>
              <span className="sale-summary-average-label">Average: {formatMoney(averageSales)}</span>
              <Button icon={<MdDownload />} onClick={exportCsv}>Export</Button>
            </div>
          </div>
          {loading ? <div className="sale-summary-chart-placeholder">Loading sales summary...</div> : <SalesTrendChart rows={currentRows} average={averageSales} />}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Sales Breakdown</h2>
            <span>{tableData.length.toLocaleString("en-US")} days</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="date"
            loading={loading}
            scroll={{ x: 760 }}
            pagination={{ pageSize: 10, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No sales found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ReportSaleSummaryPage;
