import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, message, Table } from "antd";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  MdAccountBalanceWallet,
  MdApps,
  MdAttachMoney,
  MdCalendarToday,
  MdLayers,
  MdLocalOffer,
  MdPictureAsPdf,
  MdReceiptLong,
  MdShoppingBag,
  MdShoppingCart,
  MdStorefront,
  MdSwapHoriz,
  MdTableView,
  MdTrendingUp,
  MdWhatshot,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./ReportSaleSummaryPage.css";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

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

function Sparkline({ values, id }) {
  const raw = values.length > 1 ? values : [0, ...(values.length ? values : [0]), 1];
  const max = Math.max(...raw, 1);
  const min = Math.min(...raw, 0);
  const spread = max - min || 1;
  const coords = raw.map((value, index) => {
    const x = 3 + (index / (raw.length - 1)) * 72;
    const y = 26 - ((value - min) / spread) * 20;
    return [x, y];
  });
  const linePath = coords
    .map(([x, y], index) => {
      if (!index) return `M ${x} ${y}`;
      const [px, py] = coords[index - 1];
      const midX = (px + x) / 2;
      return `C ${midX} ${py}, ${midX} ${y}, ${x} ${y}`;
    })
    .join(" ");
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last[0]} 30 L ${coords[0][0]} 30 Z`;

  return (
    <svg className="sale-summary-sparkline" viewBox="0 0 78 32" aria-hidden="true">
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
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2.8" fill="#ffffff" />
    </svg>
  );
}

function SalesTrendChart({ rows, average }) {
  const width = 940;
  const height = 205;
  const left = 52;
  const right = 22;
  const top = 50;
  const bottom = 26;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxSales = Math.max(...rows.map((row) => row.sales), average, 1);
  const maxValue = Math.ceil(maxSales / 1000) * 1000 || 1000;

  const getPointColor = (index, total) => {
    const ratio = total <= 1 ? 0 : index / (total - 1);
    if (ratio < 0.4) return "#7c3aed";
    if (ratio < 0.72) return "#3b82f6";
    return "#14b8a6";
  };

  const points = rows.map((row, index) => ({
    ...row,
    color: getPointColor(index, rows.length),
    x: left + (rows.length === 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth),
    y: top + plotHeight - (row.sales / maxValue) * plotHeight,
  }));

  const linePath = points
    .map((point, index) => {
      if (!index) return `M ${point.x} ${point.y}`;
      const previous = points[index - 1];
      const midX = (previous.x + point.x) / 2;
      return `C ${midX} ${previous.y}, ${midX} ${point.y}, ${point.x} ${point.y}`;
    })
    .join(" ");

  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
    : "";

  const peak = points.reduce(
    (best, point) => (point.sales > best.sales ? point : best),
    points[0] || { sales: 0, x: left, y: top, date: "" }
  );

  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  if (rows.length <= 14) {
    rows.forEach((_, idx) => labelIndexes.add(idx));
  } else {
    for (let index = 0; index < 6; index += 1) {
      labelIndexes.add(Math.round((index * (rows.length - 1)) / 5));
    }
  }

  const formatCompactTick = (val) => {
    if (val === 0) return "$0";
    if (val >= 1000) return `$${Number((val / 1000).toFixed(1))}k`;
    return `$${Math.round(val)}`;
  };

  const colWidth = rows.length
    ? Math.max(16, Math.min(58, (plotWidth / Math.max(rows.length, 1)) * 0.44))
    : 40;

  return (
    <div className="sale-summary-chart">
      {!rows.length ? (
        <div className="sale-summary-chart-placeholder">No sales found for this period</div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily sales trend">
          <defs>
            <linearGradient id="sales-line-gradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="52%" stopColor="#4f46e5" />
              <stop offset="76%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#14b8a6" />
            </linearGradient>
            <linearGradient id="sales-bg-bar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#e0e7ff" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="sales-peak-card-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
            <linearGradient id="sales-area-h" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.24" />
              <stop offset="52%" stopColor="#6366f1" stopOpacity="0.3" />
              <stop offset="80%" stopColor="#38bdf8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="sales-area-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
            </linearGradient>
            <mask id="sales-area-mask">
              <rect x={left} y={top} width={plotWidth} height={plotHeight} fill="url(#sales-area-fade)" />
            </mask>
          </defs>

          {Array.from({ length: 5 }, (_, index) => {
            const value = (maxValue * (4 - index)) / 4;
            const y = top + (plotHeight * index) / 4;
            return (
              <g key={index}>
                <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
                <text x={left - 10} y={y + 4} textAnchor="end" className="sale-summary-axis-label">
                  {formatCompactTick(value)}
                </text>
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

          {rows.length <= 16 &&
            points.map((point) => {
              const barH = Math.max((point.sales / maxValue) * plotHeight * 0.65, 18);
              return (
                <rect
                  key={`bg-${point.date}`}
                  x={point.x - colWidth / 2}
                  y={top + plotHeight - barH}
                  width={colWidth}
                  height={barH}
                  rx="5"
                  fill="url(#sales-bg-bar)"
                />
              );
            })}

          <path d={areaPath} fill="url(#sales-area-h)" mask="url(#sales-area-mask)" />
          <path
            d={linePath}
            fill="none"
            stroke="url(#sales-line-gradient)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {peak.sales > 0 && (
            <line
              x1={peak.x}
              x2={peak.x}
              y1={peak.y}
              y2={top + plotHeight}
              className="sale-summary-peak-guide"
            />
          )}

          {points.map((point) => {
            const isPeak = peak.sales > 0 && point.date === peak.date;
            const dateChip = `${formatDate(point.date, { month: "2-digit", day: "2-digit" })}: ${
              point.sales > 0 ? formatMoney(point.sales) : "$0"
            }`;
            const chipW = Math.max(54, dateChip.length * 5.2 + 12);
            const chipX = Math.min(Math.max(point.x - chipW / 2, left), width - right - chipW);
            const chipY = Math.max(point.y - 24, top - 8);
            return (
              <g key={point.date}>
                <title>{`${formatDate(point.date, { month: "short", day: "2-digit", year: "numeric" })}: ${formatMoney(point.sales)}`}</title>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isPeak ? 5 : 4.2}
                  fill={point.color}
                  className="sale-summary-point-dot"
                />
                {!isPeak && rows.length <= 10 && (
                  <g>
                    <rect
                      x={chipX}
                      y={chipY}
                      width={chipW}
                      height="16"
                      rx="4.5"
                      className="sale-summary-mini-chip"
                    />
                    <text
                      x={chipX + chipW / 2}
                      y={chipY + 11}
                      textAnchor="middle"
                      className="sale-summary-mini-chip-text"
                    >
                      {dateChip}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {peak.sales > 0 && (() => {
            const peakText = formatMoney(peak.sales);
            const mult = average > 0 ? `${(peak.sales / average).toFixed(1)}x average` : "Highest day";
            const subText = `${formatDate(peak.date, { month: "short", day: "numeric" })} · ${mult}`;
            const boxW = Math.max(108, peakText.length * 7.5 + 26, subText.length * 5.5 + 20);
            const boxX = Math.min(Math.max(peak.x - boxW / 2, left), width - right - boxW);
            const boxY = Math.max(peak.y - 49, 2);
            return (
              <g className="sale-summary-peak-callout">
                <rect x={boxX} y={boxY} width={boxW} height="42" rx="8" fill="url(#sales-peak-card-grad)" />
                <text x={boxX + boxW / 2} y={boxY + 12} textAnchor="middle" className="sale-summary-peak-kicker">
                  ★ Peak Sales
                </text>
                <text x={boxX + boxW / 2} y={boxY + 26.5} textAnchor="middle" className="sale-summary-peak-amount">
                  {peakText}
                </text>
                <text x={boxX + boxW / 2} y={boxY + 37.5} textAnchor="middle" className="sale-summary-peak-sub">
                  {subText}
                </text>
              </g>
            );
          })()}

          {points.map((point, index) =>
            labelIndexes.has(index) && (
              <text key={`label-${point.date}`} x={point.x} y={height - 7} textAnchor="middle" className="sale-summary-axis-label">
                {rows.length <= 10
                  ? formatDate(point.date, { weekday: "short", month: "short", day: "numeric" })
                  : formatDate(point.date, { month: "2-digit", day: "2-digit" })}
              </text>
            )
          )}
        </svg>
      )}
    </div>
  );
}

function MetricCard({ title, value, change, tone, icon: Icon, sparkValues, sparkId }) {
  return (
    <article className={`sale-summary-metric tone-${tone}`}>
      <div className="sale-summary-metric-top">
        <div className="sale-summary-metric-title-wrap">
          <span className="sale-summary-metric-icon"><Icon /></span>
          <span>{title}</span>
        </div>
        {change === null ? (
          <span className="sale-summary-change-neutral">Selected</span>
        ) : (
          <span className="sale-summary-change">
            {change >= 0 ? "+" : ""}{change.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="sale-summary-metric-bottom">
        <strong>{value}</strong>
        <Sparkline values={sparkValues} id={sparkId} />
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
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [brandPickerOpen, setBrandPickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const categoryPickerRef = useRef(null);
  const brandPickerRef = useRef(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!categoryPickerOpen && !brandPickerOpen && !exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (categoryPickerRef.current && !categoryPickerRef.current.contains(event.target)) {
        setCategoryPickerOpen(false);
      }
      if (brandPickerRef.current && !brandPickerRef.current.contains(event.target)) {
        setBrandPickerOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setCategoryPickerOpen(false);
        setBrandPickerOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [categoryPickerOpen, brandPickerOpen, exportMenuOpen]);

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
  const peakDay = useMemo(
    () =>
      currentRows.reduce(
        (best, row) => (row.sales > best.sales ? row : best),
        currentRows[0] || { date: "", sales: 0 }
      ),
    [currentRows]
  );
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
    setCategoryPickerOpen(false);
    setBrandPickerOpen(false);
    fetchRange(getRange("7days"), null, null);
  };

  const selectedCategoryName = useMemo(
    () =>
      categories.find((c) => Number(c.id) === selectedCategoryId)?.name || null,
    [categories, selectedCategoryId]
  );

  const categoryItemCounts = useMemo(() => {
    const counts = new Map();
    orders.forEach((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item) => {
        const id = Number(item.category_id);
        if (!Number.isFinite(id)) return;
        counts.set(id, (counts.get(id) || 0) + (Number(item.quantity) || 0));
      });
    });
    return counts;
  }, [orders]);

  const brandItemCounts = useMemo(() => {
    const counts = new Map();
    orders.forEach((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item) => {
        const name = String(item.brand ?? "").trim().toLowerCase();
        if (!name) return;
        counts.set(name, (counts.get(name) || 0) + (Number(item.quantity) || 0));
      });
    });
    return counts;
  }, [orders]);

  const exportToExcel = () => {
    if (!tableData.length) {
      message.warning("No sales records to export.");
      return;
    }

    const data = tableData.map((row) => ({
      "Group By Day": formatDate(row.date, { month: "short", day: "2-digit", year: "numeric" }),
      "Sale Quantity": Number(row.quantity) || 0,
      "Order Count": Number(row.orders) || 0,
      "Sale Amount ($)": Number(row.sales || 0),
      "Growth %": row.growth === null ? "—" : `${row.growth >= 0 ? "+" : ""}${row.growth.toFixed(1)}%`,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 18 },
      { wch: 15 },
      { wch: 14 },
      { wch: 16 },
      { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "SaleSummary");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `sale-summary-${startDate}-${endDate}.xlsx`
    );
  };

  const exportToPdf = () => {
    if (!tableData.length) {
      message.warning("No sales records to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Sale Summary Report", 40, 40);
    doc.setFontSize(9);
    doc.text(`Range: ${startDate} to ${endDate}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Group By Day", "Sale Quantity", "Order Count", "Sale Amount ($)", "Growth %"]],
      body: tableData.map((row) => [
        formatDate(row.date, { month: "short", day: "2-digit", year: "numeric" }),
        Number(row.quantity || 0).toLocaleString("en-US"),
        Number(row.orders || 0).toLocaleString("en-US"),
        formatMoney(row.sales),
        row.growth === null ? "—" : `${row.growth >= 0 ? "+" : ""}${row.growth.toFixed(1)}%`,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [249, 115, 22], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
    });
    doc.save(`sale-summary-${startDate}-${endDate}.pdf`);
    message.success("Sale Summary PDF exported successfully.");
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
          <MetricCard
            title="Total Revenue"
            value={formatMoney(metrics.revenue)}
            change={metrics.revenueChange}
            tone="emerald"
            icon={MdAttachMoney}
            sparkValues={currentRows.map((row) => row.sales)}
            sparkId="saleSumSpark1"
          />
          <MetricCard
            title="Items Sold"
            value={`${metrics.items.toLocaleString("en-US")} units`}
            change={metrics.itemChange}
            tone="cyan"
            icon={MdShoppingCart}
            sparkValues={currentRows.map((row) => row.quantity)}
            sparkId="saleSumSpark2"
          />
          <MetricCard
            title="Total Orders"
            value={`${metrics.orders.toLocaleString("en-US")} orders`}
            change={metrics.orderChange}
            tone="violet"
            icon={MdShoppingBag}
            sparkValues={currentRows.map((row) => row.orders)}
            sparkId="saleSumSpark3"
          />
          <MetricCard
            title="Average Order Value"
            value={formatMoney(metrics.average)}
            change={metrics.averageChange}
            tone="coral"
            icon={MdAccountBalanceWallet}
            sparkValues={currentRows.map((row) => row.orders ? row.sales / row.orders : 0)}
            sparkId="saleSumSpark4"
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Sales report filters">
          <div className="sale-summary-filter-inputs">
            <div className="sale-summary-date-range">
              <MdCalendarToday className="sale-summary-date-ico" aria-hidden="true" />
              <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
              <span className="sale-summary-date-separator">→</span>
              <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            </div>

            <div className="sale-summary-rich-wrap" ref={categoryPickerRef}>
              <button
                type="button"
                className={`sale-summary-rich-trigger is-category ${categoryPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={categoryPickerOpen}
                aria-label="Category"
                onClick={() => {
                  setBrandPickerOpen(false);
                  setCategoryPickerOpen((open) => !open);
                }}
              >
                <span className="sale-summary-trigger-ico is-category" aria-hidden="true">
                  <MdLayers />
                </span>
                <span className="sale-summary-trigger-label">
                  {selectedCategoryName ? `Category: ${selectedCategoryName}` : "Category: All"}
                </span>
                <DownOutlined
                  className={`sale-summary-trigger-arrow ${categoryPickerOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {categoryPickerOpen && (
                <div className="sale-summary-rich-dropdown" role="dialog" aria-label="Filter by category">
                  <div className="sale-summary-rich-kicker">FILTER BY CATEGORY</div>
                  <div className="sale-summary-rich-list" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedCategoryId === null}
                      className={`sale-summary-rich-option ${selectedCategoryId === null ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedCategoryId(null);
                        setCategoryPickerOpen(false);
                      }}
                    >
                      <span className="sale-summary-opt-ico is-all" aria-hidden="true">
                        <MdApps />
                      </span>
                      <span className="sale-summary-opt-name">All Categories</span>
                      <span className="sale-summary-opt-pill is-all">
                        {categories.length}
                      </span>
                      {selectedCategoryId === null && (
                        <CheckOutlined className="sale-summary-opt-check" />
                      )}
                    </button>
                    {categories.map((category) => {
                      const catId = Number(category.id);
                      const active = selectedCategoryId === catId;
                      const qty = categoryItemCounts.get(catId) || 0;
                      return (
                        <button
                          key={catId}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`sale-summary-rich-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            const next = active ? null : catId;
                            setSelectedCategoryId(next);
                            setCategoryPickerOpen(false);
                          }}
                        >
                          <span className="sale-summary-opt-ico is-category" aria-hidden="true">
                            <MdLayers />
                          </span>
                          <span className="sale-summary-opt-name" title={category.name}>
                            {category.name}
                          </span>
                          <span className="sale-summary-opt-pill is-category">
                            {qty} units
                          </span>
                          {active && <CheckOutlined className="sale-summary-opt-check" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="sale-summary-rich-wrap" ref={brandPickerRef}>
              <button
                type="button"
                className={`sale-summary-rich-trigger is-brand ${brandPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={brandPickerOpen}
                aria-label="Brand"
                onClick={() => {
                  setCategoryPickerOpen(false);
                  setBrandPickerOpen((open) => !open);
                }}
              >
                <span className="sale-summary-trigger-ico is-brand" aria-hidden="true">
                  <MdLocalOffer />
                </span>
                <span className="sale-summary-trigger-label">
                  {selectedBrand ? `Brand: ${selectedBrand}` : "Brand: All"}
                </span>
                <DownOutlined
                  className={`sale-summary-trigger-arrow ${brandPickerOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {brandPickerOpen && (
                <div className="sale-summary-rich-dropdown" role="dialog" aria-label="Filter by brand">
                  <div className="sale-summary-rich-kicker">FILTER BY BRAND</div>
                  <div className="sale-summary-rich-list" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedBrand === null}
                      className={`sale-summary-rich-option ${selectedBrand === null ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedBrand(null);
                        setBrandPickerOpen(false);
                      }}
                    >
                      <span className="sale-summary-opt-ico is-all" aria-hidden="true">
                        <MdStorefront />
                      </span>
                      <span className="sale-summary-opt-name">All Brands</span>
                      <span className="sale-summary-opt-pill is-all">
                        {brands.length}
                      </span>
                      {selectedBrand === null && (
                        <CheckOutlined className="sale-summary-opt-check" />
                      )}
                    </button>
                    {brands.map((brand) => {
                      const active =
                        selectedBrand &&
                        selectedBrand.toLowerCase() === String(brand.name || "").toLowerCase();
                      const qty =
                        brandItemCounts.get(String(brand.name || "").trim().toLowerCase()) || 0;
                      return (
                        <button
                          key={brand.name}
                          type="button"
                          role="option"
                          aria-selected={Boolean(active)}
                          className={`sale-summary-rich-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            const next = active ? null : brand.name;
                            setSelectedBrand(next);
                            setBrandPickerOpen(false);
                          }}
                        >
                          <span className="sale-summary-opt-ico is-brand" aria-hidden="true">
                            <MdLocalOffer />
                          </span>
                          <span className="sale-summary-opt-name" title={brand.name}>
                            {brand.name}
                          </span>
                          <span className="sale-summary-opt-pill is-brand">
                            {qty} units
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
              onClick={resetFilters}
              loading={loading}
            >
              Reset
            </Button>
            <Button
              type="primary"
              icon={<FilterOutlined />}
              className="sale-summary-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Filter
            </Button>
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
              <span className="sale-summary-kicker">SALES PERFORMANCE</span>
              <h2>Sales Trend ({formatDate(startDate, { month: "short", day: "2-digit" })} – {formatDate(endDate, { month: "short", day: "2-digit", year: "numeric" })})</h2>
              <p>Daily revenue and transaction trajectory · {currentRows.length}-Day Performance</p>
            </div>
            <div className="sale-summary-chart-actions">
              <span className="sale-summary-legend"><i /> Sale Amount ($)</span>
              <span className="sale-summary-stat-pill is-avg">
                Average: <strong>{formatMoney(averageSales)}</strong>
              </span>
              <span className="sale-summary-stat-pill is-peak">
                <MdWhatshot aria-hidden="true" />
                Peak: <strong>{formatMoney(peakDay.sales)}</strong>
              </span>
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
                    aria-label="Export sales summary"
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
                        exportToPdf();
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
          {loading ? <div className="sale-summary-chart-placeholder">Loading sales summary...</div> : <SalesTrendChart rows={currentRows} average={averageSales} />}
          <div className="sale-summary-trend-summary-strip">
            <div className="sale-summary-strip-item">
              <span className="sale-summary-strip-icon is-purple"><MdReceiptLong /></span>
              <div>
                <small>Total Sales</small>
                <strong>{formatMoney(metrics.revenue)}</strong>
              </div>
            </div>
            <div className="sale-summary-strip-item">
              <span className="sale-summary-strip-icon is-blue"><MdTrendingUp /></span>
              <div>
                <small>Daily Average</small>
                <strong>{formatMoney(averageSales)}</strong>
              </div>
            </div>
            <div className="sale-summary-strip-item">
              <span className="sale-summary-strip-icon is-amber"><MdWhatshot /></span>
              <div>
                <small>High / Peak Day</small>
                <strong>
                  {peakDay.sales > 0 && peakDay.date
                    ? `${formatMoney(peakDay.sales)} (${formatDate(peakDay.date, { month: "short", day: "numeric" })})`
                    : "$0.00"}
                </strong>
              </div>
            </div>
            <div className="sale-summary-strip-item">
              <span className="sale-summary-strip-icon is-green"><MdSwapHoriz /></span>
              <div>
                <small>Transactions</small>
                <strong>{metrics.orders.toLocaleString("en-US")} Sales</strong>
              </div>
            </div>
          </div>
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
