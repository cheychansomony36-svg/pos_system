import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, message, Table } from "antd";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  MdApps,
  MdCalendarToday,
  MdCheckCircle,
  MdCreditCard,
  MdHandshake,
  MdInventory2,
  MdLocalOffer,
  MdPictureAsPdf,
  MdReceiptLong,
  MdShoppingBag,
  MdShoppingCart,
  MdTableView,
  MdWhatshot,
} from "react-icons/md";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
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

const formatDate = (
  value,
  options = { month: "short", day: "2-digit", year: "numeric" }
) => parseDateKey(value).toLocaleDateString("en-US", options);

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

const loadPurchases = async () => {
  try {
    const response = await request("purchase", "GET");
    if (!response || response.error || !Array.isArray(response.list)) {
      message.error(response?.error || "Could not load the purchase summary.");
      return null;
    }
    return response.list;
  } catch (error) {
    message.error(error?.message || "Could not load the purchase summary.");
    return null;
  }
};

const summarizeByDay = (purchases, startDate, endDate, supplier, status) => {
  const byDate = new Map();
  purchases.forEach((purchase) => {
    const date = getDateKey(purchase.create_at);
    if (!date || date < startDate || date > endDate) return;
    if (supplier && String(purchase.supplier_id) !== String(supplier)) return;
    if (status && purchase.status !== status) return;

    const row = byDate.get(date) || {
      date,
      count: 0,
      quantity: 0,
      amount: 0,
      paid: 0,
      due: 0,
      savings: 0,
      suppliers: new Set(),
    };
    const total = Number(purchase.total_amount) || 0;
    const paid = Number(purchase.paid_amount) || 0;
    const itemSavings = Array.isArray(purchase.items)
      ? purchase.items.reduce(
          (sum, it) =>
            sum +
            (Number(it.qty ?? it.quantity) || 0) *
              (Number(it.cost ?? it.price) || 0) *
              ((Number(it.discount) || 0) / 100),
          0
        )
      : 0;
    row.count += 1;
    row.quantity += Number(purchase.product_qty) || 0;
    row.amount += total;
    row.paid += paid;
    row.due += Math.max(0, total - paid);
    row.savings += itemSavings + (Number(purchase.discount_amount) || 0);
    if (purchase.supplier_name) row.suppliers.add(purchase.supplier_name);
    byDate.set(date, row);
  });

  const rows = [];
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    rows.push(byDate.get(date) || {
      date,
      count: 0,
      quantity: 0,
      amount: 0,
      paid: 0,
      due: 0,
      savings: 0,
      suppliers: new Set(),
    });
  }
  return rows;
};

const buildSmoothPath = (points) => {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
};

const bucketPurchaseRows = (rows, maxGroups = 10) => {
  if (rows.length <= maxGroups) return rows;
  const bucketSize = Math.ceil(rows.length / maxGroups);
  const buckets = [];
  for (let i = 0; i < rows.length; i += bucketSize) {
    const slice = rows.slice(i, i + bucketSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const summed = slice.reduce(
      (acc, r) => ({
        count: acc.count + r.count,
        quantity: acc.quantity + r.quantity,
        amount: acc.amount + r.amount,
        paid: acc.paid + r.paid,
        due: acc.due + r.due,
      }),
      { count: 0, quantity: 0, amount: 0, paid: 0, due: 0 }
    );
    buckets.push({ date: first.date, endDate: last.date, ...summed });
  }
  return buckets;
};

function TopPurchaseKpiCard({ title, note, value, change, tone, icon: Icon }) {
  return (
    <article className={`purchase-top-card tone-${tone}`}>
      <div className="purchase-top-card-head">
        <span className="purchase-top-card-icon"><Icon aria-hidden="true" /></span>
        <span className="purchase-top-card-badge">
          {change === null ? "This period" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
        </span>
      </div>
      <div className="purchase-top-card-mid">
        <strong>{value}</strong>
      </div>
      <div className="purchase-top-card-foot">
        <span>{title}</span>
        <small>{note}</small>
      </div>
    </article>
  );
}

function PurchaseSidebar({ metrics, averagePerDay, peakDay, orderSeries, statusShares }) {
  const miniPts = (orderSeries.length > 1 ? orderSeries : [0.2, 0.45, 0.35, 0.8]).slice(-10);
  const miniMax = Math.max(...miniPts, 1);
  const miniMin = Math.min(...miniPts, 0);
  const miniSpan = miniMax - miniMin || 1;
  const sparkCoords = miniPts.map((v, i) => ({
    x: 4 + (i / Math.max(miniPts.length - 1, 1)) * 188,
    y: 44 - ((v - miniMin) / miniSpan) * 34,
  }));
  const sparkLine = buildSmoothPath(sparkCoords);
  const sparkLast = sparkCoords[sparkCoords.length - 1];

  const avgRatio = peakDay.amount > 0 ? Math.min(Math.max(averagePerDay / peakDay.amount, 0.08), 1) : 0.25;
  const semiArcLen = Math.PI * 18;
  const needleAngle = -180 + avgRatio * 180;
  const needleRad = (needleAngle * Math.PI) / 180;
  const nx = 26 + Math.cos(needleRad) * 14;
  const ny = 28 + Math.sin(needleRad) * 14;

  const donutRadius = 23;
  const circumference = 2 * Math.PI * donutRadius;
  let acc = 0;
  const arcs = statusShares.map((s) => {
    const len = (s.percent / 100) * circumference;
    const arc = { ...s, len, offset: -acc };
    acc += len;
    return arc;
  });

  return (
    <aside className="purchase-kpi-sidebar">
      <h2>KPI Performance Summary Cards</h2>

      <div className="purchase-sidebar-hero">
        <div className="purchase-sidebar-hero-top">
          <div>
            <span>Total Purchase Amount</span>
            <strong>{formatMoney(metrics.amount)}</strong>
          </div>
          <span className="purchase-sidebar-hero-icon"><MdShoppingCart /></span>
        </div>
        <svg viewBox="0 0 196 52" className="purchase-sidebar-hero-spark" aria-hidden="true">
          <defs>
            <linearGradient id="purchaseHeroSparkFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
            </linearGradient>
          </defs>
          <path d={`${sparkLine} L ${sparkLast.x.toFixed(1)} 50 L ${sparkCoords[0].x.toFixed(1)} 50 Z`} fill="url(#purchaseHeroSparkFill)" />
          <path d={sparkLine} fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx={sparkLast.x} cy={sparkLast.y} r="3" fill="#ffffff" />
        </svg>
      </div>

      <div className="purchase-sidebar-card">
        <div>
          <span className="purchase-sidebar-label">Daily Average</span>
          <strong className="purchase-sidebar-val is-purple">{formatMoney(averagePerDay)}</strong>
        </div>
        <svg width="50" height="30" viewBox="0 0 52 32" aria-hidden="true">
          <path d="M 8 28 A 18 18 0 0 1 44 28" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
          <path
            d="M 8 28 A 18 18 0 0 1 44 28"
            fill="none"
            stroke="#3b82f6"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${(avgRatio * semiArcLen).toFixed(1)} ${semiArcLen.toFixed(1)}`}
          />
          <line x1="26" y1="28" x2={nx.toFixed(1)} y2={ny.toFixed(1)} stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
          <circle cx="26" cy="28" r="2.5" fill="#1e293b" />
        </svg>
      </div>

      <div className="purchase-sidebar-card">
        <div>
          <span className="purchase-sidebar-label">High / Peak Day</span>
          <strong className="purchase-sidebar-val is-purple">{formatMoney(peakDay.amount)}</strong>
        </div>
        <div className="purchase-sidebar-peak-right">
          <span className="purchase-sidebar-flame"><MdWhatshot /></span>
          <span className="purchase-sidebar-date-pill">
            {peakDay.amount > 0 && peakDay.date ? formatDate(peakDay.date, { month: "short", day: "numeric" }) : "—"}
          </span>
        </div>
      </div>

      <div className="purchase-sidebar-card">
        <div>
          <span className="purchase-sidebar-label">Orders Placed</span>
          <strong className="purchase-sidebar-val is-green">{metrics.count.toLocaleString("en-US")} Orders</strong>
        </div>
        <div className="purchase-sidebar-order-right">
          {metrics.countChange !== null ? (
            <>
              <span className={`purchase-sidebar-change ${metrics.countChange >= 0 ? "is-pos" : "is-neg"}`}>
                {metrics.countChange >= 0 ? "+" : ""}{metrics.countChange.toFixed(1)}%
              </span>
              <small>vs previous period</small>
            </>
          ) : (
            <span className="purchase-sidebar-change">Current period</span>
          )}
        </div>
      </div>

      <div className="purchase-sidebar-share">
        <h3>Margin &amp; Order Share</h3>
        <div className="purchase-sidebar-share-body">
          <svg width="68" height="68" viewBox="0 0 64 64" className="purchase-sidebar-donut">
            <g transform="rotate(-90 32 32)">
              <circle cx="32" cy="32" r={donutRadius} fill="none" stroke="#f1f5f9" strokeWidth="10" />
              {arcs.map((arc) => (
                <circle
                  key={arc.label}
                  cx="32"
                  cy="32"
                  r={donutRadius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="10"
                  strokeDasharray={`${Math.max(arc.len - 1.5, 0.5)} ${circumference}`}
                  strokeDashoffset={arc.offset}
                />
              ))}
            </g>
          </svg>
          <ul className="purchase-sidebar-share-list">
            {statusShares.map((s) => (
              <li key={s.label}>
                <span><i style={{ backgroundColor: s.color }} />{s.label}</span>
                <strong>{s.percent.toFixed(1)}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function PurchaseTrendChart({ rows }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const chartRows = useMemo(() => bucketPurchaseRows(rows, 10), [rows]);

  const width = 820;
  const height = 278;
  const left = 52;
  const right = 20;
  const top = 46;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const maxAmount = Math.max(...chartRows.map((row) => row.amount), 100);
  const maxValue = maxAmount * 1.1;
  const maxCount = Math.max(...chartRows.map((row) => row.count), 1);

  const yForAmount = (val) => top + plotHeight - (val / maxValue) * plotHeight;
  const zeroY = top + plotHeight;

  const groupWidth = chartRows.length ? plotWidth / chartRows.length : plotWidth;
  const barWidth = Math.max(8, Math.min(20, (groupWidth * 0.6) / 3));
  const barGap = Math.max(2, Math.min(4, barWidth * 0.22));
  const totalBarsW = barWidth * 3 + barGap * 2;

  let peakIndex = -1;
  let peakVal = -1;
  chartRows.forEach((r, idx) => {
    if (r.amount > peakVal) {
      peakVal = r.amount;
      peakIndex = idx;
    }
  });

  const groups = chartRows.map((row, idx) => {
    const cx = left + groupWidth * (idx + 0.5);
    const startX = cx - totalBarsW / 2;
    const isPeak = idx === peakIndex && row.amount > 0;
    const ordersHeightVal = row.count > 0 ? Math.max((row.count / maxCount) * maxValue * 0.18, maxValue * 0.04) : 0;
    return {
      ...row,
      cx,
      isPeak,
      amountY: yForAmount(row.amount),
      bars: [
        { key: "amount", x: startX, val: row.amount, color: "url(#purBarBlue)" },
        { key: "peak", x: startX + barWidth + barGap, val: isPeak ? row.amount : row.paid, color: "url(#purBarAmber)" },
        { key: "orders", x: startX + (barWidth + barGap) * 2, val: ordersHeightVal, color: "url(#purBarPurple)" },
      ],
    };
  });

  const curvePts = groups.map((g) => ({ x: g.cx, y: g.amountY }));
  const linePath = buildSmoothPath(curvePts);
  const areaPath = curvePts.length
    ? `${linePath} L ${curvePts[curvePts.length - 1].x.toFixed(1)} ${zeroY} L ${curvePts[0].x.toFixed(1)} ${zeroY} Z`
    : "";

  const formatTick = (v) => {
    if (v <= 0) return "$0";
    if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`;
    return `$${Math.round(v)}`;
  };

  const targetGroup = hoveredIdx !== null ? groups[hoveredIdx] : (peakIndex >= 0 && peakVal > 0 ? groups[peakIndex] : null);

  return (
    <div className="sale-summary-chart purchase-chart">
      {!chartRows.length ? (
        <div className="sale-summary-chart-placeholder">No purchases found for this period</div>
      ) : (
        <div className="purchase-chart-wrap">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily purchase amount trend">
            <defs>
              <linearGradient id="purBarBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#60a5fa" />
              </linearGradient>
              <linearGradient id="purBarAmber" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#fbbf24" />
              </linearGradient>
              <linearGradient id="purBarPurple" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
              <linearGradient id="purGreenArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(16, 185, 129, 0.25)" />
                <stop offset="100%" stopColor="rgba(16, 185, 129, 0.02)" />
              </linearGradient>
            </defs>

            {Array.from({ length: 6 }, (_, index) => {
              const value = (maxValue * (5 - index)) / 5;
              const y = top + (plotHeight * index) / 5;
              return (
                <g key={index}>
                  <line x1={left} x2={width - right} y1={y} y2={y} className="sale-summary-gridline" />
                  <text x={left - 10} y={y + 4} textAnchor="end" className="sale-summary-axis-label">
                    {formatTick(value)}
                  </text>
                </g>
              );
            })}

            {groups.map((g, idx) => (
              <g
                key={g.date}
                className="purchase-bar-group"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect x={g.cx - groupWidth / 2} y={top} width={groupWidth} height={plotHeight} fill="transparent" />
                {g.bars.map((bar) => {
                  const barH = Math.max(zeroY - yForAmount(bar.val), 4);
                  return (
                    <rect
                      key={bar.key}
                      x={bar.x}
                      y={zeroY - barH}
                      width={barWidth}
                      height={barH}
                      rx={Math.min(4, barWidth / 2)}
                      fill={bar.color}
                      opacity={bar.val > 0 ? (hoveredIdx === null || hoveredIdx === idx ? 0.94 : 0.65) : 0.45}
                    />
                  );
                })}
              </g>
            ))}

            {areaPath && <path d={areaPath} fill="url(#purGreenArea)" pointerEvents="none" />}
            {linePath && <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" pointerEvents="none" />}
            {groups.map((g, idx) => (
              <circle
                key={`dot-${g.date}`}
                cx={g.cx}
                cy={g.amountY}
                r={hoveredIdx === idx ? 5 : 3.8}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.8"
                pointerEvents="none"
              />
            ))}

            {groups.map((g) => (
              <g key={`lbl-${g.date}`}>
                <text x={g.cx} y={height - 17} textAnchor="middle" className="sale-summary-axis-label">
                  {formatDate(g.date, { month: "short", day: "numeric" })}
                </text>
                {chartRows.length <= 10 && (
                  <text x={g.cx} y={height - 5} textAnchor="middle" className="purchase-axis-weekday">
                    ({formatDate(g.date, { weekday: "short" })})
                  </text>
                )}
              </g>
            ))}
          </svg>

          {targetGroup && (
            <div
              className="purchase-peak-callout"
              style={{ left: `${Math.min(Math.max((targetGroup.cx / width) * 100, 14), 84)}%` }}
            >
              <span className="purchase-peak-kicker">
                {targetGroup.isPeak ? "★ Peak Purchase" : "Purchase Summary"}
              </span>
              <strong>
                {formatDate(targetGroup.date, { month: "short", day: "numeric" })}: {formatMoney(targetGroup.amount)}
              </strong>
              <small>
                Orders: {targetGroup.count}{targetGroup.isPeak ? " · Peak Day" : ""}
              </small>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ReportPurchaseSummaryPage() {
  const initialRange = useMemo(() => getRange("7days"), []);
  const [purchases, setPurchases] = useState([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({ ...initialRange, supplier: null, status: null });
  const [activePreset, setActivePreset] = useState("7days");
  const [loading, setLoading] = useState(true);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const supplierPickerRef = useRef(null);
  const statusPickerRef = useRef(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!supplierPickerOpen && !statusPickerOpen && !exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (supplierPickerRef.current && !supplierPickerRef.current.contains(event.target)) {
        setSupplierPickerOpen(false);
      }
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setSupplierPickerOpen(false);
        setStatusPickerOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [supplierPickerOpen, statusPickerOpen, exportMenuOpen]);

  useEffect(() => {
    let active = true;
    loadPurchases().then((list) => {
      if (!active) return;
      if (list) setPurchases(list);
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      message.error(error?.message || "Could not load the purchase summary.");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const supplierOptions = useMemo(() => {
    const suppliers = new Map();
    purchases.forEach((purchase) => {
      if (purchase.supplier_id == null) return;
      suppliers.set(String(purchase.supplier_id), purchase.supplier_name || `Supplier ${purchase.supplier_id}`);
    });
    return [...suppliers.entries()]
      .sort((first, second) => first[1].localeCompare(second[1]))
      .map(([value, label]) => ({ value, label }));
  }, [purchases]);

  const statusOptions = useMemo(() => [...new Set(
    purchases.map((purchase) => purchase.status).filter(Boolean)
  )].sort().map((status) => ({ value: status, label: status })), [purchases]);

  const supplierOrderCounts = useMemo(() => {
    const counts = new Map();
    purchases.forEach((purchase) => {
      const date = getDateKey(purchase.create_at);
      if (!date || date < startDate || date > endDate) return;
      if (purchase.supplier_id == null) return;
      const key = String(purchase.supplier_id);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [purchases, startDate, endDate]);

  const statusOrderCounts = useMemo(() => {
    const counts = new Map();
    purchases.forEach((purchase) => {
      const date = getDateKey(purchase.create_at);
      if (!date || date < startDate || date > endDate) return;
      if (!purchase.status) return;
      counts.set(purchase.status, (counts.get(purchase.status) || 0) + 1);
    });
    return counts;
  }, [purchases, startDate, endDate]);

  const selectedSupplierLabel = useMemo(
    () =>
      supplierOptions.find((opt) => String(opt.value) === String(selectedSupplier))
        ?.label || null,
    [supplierOptions, selectedSupplier]
  );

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
  const metrics = useMemo(() => {
    const sum = (rows) => rows.reduce((total, row) => ({
      amount: total.amount + row.amount,
      count: total.count + row.count,
      quantity: total.quantity + row.quantity,
      paid: total.paid + row.paid,
      due: total.due + row.due,
      savings: total.savings + row.savings,
    }), { amount: 0, count: 0, quantity: 0, paid: 0, due: 0, savings: 0 });
    const current = sum(currentRows);
    const previous = sum(previousRows);
    const avgPurchase = current.count ? current.amount / current.count : 0;
    const prevAvgPurchase = previous.count ? previous.amount / previous.count : 0;
    return {
      ...current,
      avgPurchase,
      amountChange: getChange(current.amount, previous.amount),
      avgPurchaseChange: getChange(avgPurchase, prevAvgPurchase),
      quantityChange: getChange(current.quantity, previous.quantity),
      countChange: getChange(current.count, previous.count),
      paidChange: getChange(current.paid, previous.paid),
      dueChange: getChange(current.due, previous.due),
      savingsChange: getChange(current.savings, previous.savings),
    };
  }, [currentRows, previousRows]);

  const averagePerDay = currentRows.length
    ? metrics.amount / currentRows.length
    : 0;
  const peakDay = useMemo(
    () =>
      currentRows.reduce(
        (best, row) => (row.amount > best.amount ? row : best),
        currentRows[0] || { date: "", amount: 0, count: 0 }
      ),
    [currentRows]
  );
  const statusShares = useMemo(() => {
    const filtered = purchases.filter((p) => {
      const date = getDateKey(p.create_at);
      if (!date || date < appliedFilters.startDate || date > appliedFilters.endDate) return false;
      if (appliedFilters.supplier && String(p.supplier_id) !== String(appliedFilters.supplier)) return false;
      if (appliedFilters.status && p.status !== appliedFilters.status) return false;
      return true;
    });
    const total = filtered.length || 1;
    let received = 0;
    let pending = 0;
    let cancelled = 0;
    filtered.forEach((p) => {
      const st = String(p.status || "").toLowerCase();
      if (st.includes("cancel") || st.includes("reject") || st.includes("return")) cancelled += 1;
      else if (st.includes("pend") || st.includes("order") || st.includes("draft")) pending += 1;
      else received += 1;
    });
    return [
      { label: "Completed", color: "#3b82f6", percent: filtered.length ? (received / total) * 100 : 100 },
      { label: "Pending", color: "#f59e0b", percent: filtered.length ? (pending / total) * 100 : 0 },
      { label: "Cancelled", color: "#ef4444", percent: filtered.length ? (cancelled / total) * 100 : 0 },
    ];
  }, [purchases, appliedFilters]);
  const tableData = useMemo(() => currentRows.map((row, index) => {
    const previous = index > 0 ? currentRows[index - 1].amount : null;
    return {
      ...row,
      supplierCount: row.suppliers.size,
      growth: previous > 0 ? ((row.amount - previous) / previous) * 100 : null,
    };
  }).reverse(), [currentRows]);
  const rangeLabel = `${currentRows.length} Days (${formatDate(appliedFilters.startDate, { month: "short", day: "2-digit" })} – ${formatDate(appliedFilters.endDate, { month: "short", day: "2-digit", year: "numeric" })})`;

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

  const exportToExcel = () => {
    if (!tableData.length) {
      message.warning("No purchase records to export.");
      return;
    }

    const data = tableData.map((row) => ({
      Date: formatDate(row.date),
      "Purchase Orders": Number(row.count) || 0,
      Quantity: Number(row.quantity) || 0,
      "Purchase Amount ($)": Number(row.amount || 0),
      "Paid ($)": Number(row.paid || 0),
      "Due ($)": Number(row.due || 0),
      Suppliers: Number(row.supplierCount) || 0,
      "Change (%)": row.growth === null ? "—" : `${row.growth >= 0 ? "+" : ""}${row.growth.toFixed(1)}%`,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 16 },
      { wch: 16 },
      { wch: 12 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "PurchaseSummary");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `purchase-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.xlsx`
    );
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
    doc.text(`${formatDate(appliedFilters.startDate)} - ${formatDate(appliedFilters.endDate)}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Date", "Orders", "Quantity", "Purchase Amount", "Paid", "Due", "Suppliers", "Change"]],
      body: tableData.map((row) => [
        formatDate(row.date),
        row.count,
        row.quantity,
        formatMoney(row.amount),
        formatMoney(row.paid),
        formatMoney(row.due),
        row.supplierCount,
        row.growth === null ? "-" : `${row.growth.toFixed(1)}%`,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [37, 99, 235] },
    });
    doc.save(`purchase-summary-${appliedFilters.startDate}-${appliedFilters.endDate}.pdf`);
  };

  const columns = [
    { title: "Date", dataIndex: "date", key: "date", render: (value) => formatDate(value) },
    { title: "Purchase Orders", dataIndex: "count", key: "count", align: "right" },
    { title: "Quantity", dataIndex: "quantity", key: "quantity", align: "right", render: (value) => Number(value).toLocaleString("en-US") },
    { title: "Purchase Amount ($)", dataIndex: "amount", key: "amount", align: "right", render: formatMoney },
    { title: "Paid ($)", dataIndex: "paid", key: "paid", align: "right", render: formatMoney },
    { title: "Due ($)", dataIndex: "due", key: "due", align: "right", render: formatMoney },
    { title: "Suppliers", dataIndex: "supplierCount", key: "supplierCount", align: "right" },
    {
      title: "Change %",
      dataIndex: "growth",
      key: "growth",
      align: "right",
      render: (value) => value === null
        ? "—"
        : <span className={value >= 0 ? "sale-summary-growth-up" : "sale-summary-growth-down"}>{value >= 0 ? "+" : ""}{value.toFixed(1)}%</span>,
    },
  ];

  return (
    <MainPage>
      <div className="sale-summary-page purchase-summary-page">
        <div className="sale-summary-heading purchase-heading-row">
          <div>
            <div className="sale-summary-breadcrumb">Home <span>/</span> Purchase Summary</div>
            <div className="sale-summary-title-row">
              <h1>Purchase Summary</h1>
              <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
            </div>
          </div>
          <div className="purchase-period-badge">
            <MdCalendarToday aria-hidden="true" />
            <span>
              {formatDate(appliedFilters.startDate, { month: "short", day: "numeric" })} –{" "}
              {formatDate(appliedFilters.endDate, { month: "short", day: "numeric", year: "numeric" })}
            </span>
          </div>
        </div>

        <section className="purchase-top-cards" aria-label="Purchase summary overview">
          <TopPurchaseKpiCard
            title="Total Purchase Amount"
            note="Total spent"
            value={formatMoney(metrics.amount)}
            change={metrics.amountChange}
            tone="blue"
            icon={MdCreditCard}
            values={currentRows.map((row) => row.amount)}
            id="pur-top-amount"
          />
          <TopPurchaseKpiCard
            title="Average Purchase Value"
            note="Per order average"
            value={formatMoney(metrics.avgPurchase)}
            change={metrics.avgPurchaseChange}
            tone="orange"
            icon={MdShoppingBag}
            values={currentRows.map((row) => (row.count ? row.amount / row.count : 0))}
            id="pur-top-avg"
          />
          <TopPurchaseKpiCard
            title="Items Purchased"
            note="Total items count"
            value={`${metrics.quantity.toLocaleString("en-US")} units`}
            change={metrics.quantityChange}
            tone="green"
            icon={MdInventory2}
            values={currentRows.map((row) => row.quantity)}
            id="pur-top-qty"
          />
          <TopPurchaseKpiCard
            title="Total Orders"
            note="Completed orders"
            value={`${metrics.count.toLocaleString("en-US")} orders`}
            change={metrics.countChange}
            tone="red"
            icon={MdReceiptLong}
            values={currentRows.map((row) => row.count)}
            id="pur-top-orders"
          />
          <TopPurchaseKpiCard
            title="Purchase Savings"
            note="Discounts & benefits"
            value={formatMoney(metrics.savings)}
            change={metrics.savingsChange}
            tone="purple"
            icon={MdLocalOffer}
            values={currentRows.map((row) => row.savings)}
            id="pur-top-savings"
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Purchase report filters">
          <div className="sale-summary-filter-inputs">
            <div className="sale-summary-date-range">
              <MdCalendarToday className="sale-summary-date-ico" aria-hidden="true" />
              <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
              <span className="sale-summary-date-separator">→</span>
              <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            </div>

            <div className="sale-summary-rich-wrap" ref={supplierPickerRef}>
              <button
                type="button"
                className={`sale-summary-rich-trigger is-supplier ${supplierPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={supplierPickerOpen}
                aria-label="Supplier"
                onClick={() => {
                  setStatusPickerOpen(false);
                  setSupplierPickerOpen((open) => !open);
                }}
              >
                <span className="sale-summary-trigger-ico is-supplier" aria-hidden="true">
                  <MdHandshake />
                </span>
                <span className="sale-summary-trigger-label">
                  {selectedSupplierLabel ? `Supplier: ${selectedSupplierLabel}` : "Supplier: All Suppliers"}
                </span>
                <DownOutlined
                  className={`sale-summary-trigger-arrow ${supplierPickerOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {supplierPickerOpen && (
                <div className="sale-summary-rich-dropdown" role="dialog" aria-label="Filter by supplier">
                  <div className="sale-summary-rich-kicker">FILTER BY SUPPLIER</div>
                  <div className="sale-summary-rich-list" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedSupplier === null}
                      className={`sale-summary-rich-option ${selectedSupplier === null ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedSupplier(null);
                        setSupplierPickerOpen(false);
                      }}
                    >
                      <span className="sale-summary-opt-ico is-all" aria-hidden="true">
                        <MdApps />
                      </span>
                      <span className="sale-summary-opt-name">All Suppliers</span>
                      <span className="sale-summary-opt-pill is-all">
                        {supplierOptions.length}
                      </span>
                      {selectedSupplier === null && (
                        <CheckOutlined className="sale-summary-opt-check" />
                      )}
                    </button>
                    {supplierOptions.map((opt) => {
                      const active = String(selectedSupplier) === String(opt.value);
                      const count = supplierOrderCounts.get(String(opt.value)) || 0;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`sale-summary-rich-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            const next = active ? null : opt.value;
                            setSelectedSupplier(next);
                            setSupplierPickerOpen(false);
                          }}
                        >
                          <span className="sale-summary-opt-ico is-supplier" aria-hidden="true">
                            <MdHandshake />
                          </span>
                          <span className="sale-summary-opt-name" title={opt.label}>
                            {opt.label}
                          </span>
                          <span className="sale-summary-opt-pill is-supplier">
                            {count} {count === 1 ? "order" : "orders"}
                          </span>
                          {active && <CheckOutlined className="sale-summary-opt-check" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="sale-summary-rich-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`sale-summary-rich-trigger is-purchase-status ${statusPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
                aria-label="Purchase status"
                onClick={() => {
                  setSupplierPickerOpen(false);
                  setStatusPickerOpen((open) => !open);
                }}
              >
                <span className="sale-summary-trigger-ico is-purchase-status" aria-hidden="true">
                  <MdLocalOffer />
                </span>
                <span className="sale-summary-trigger-label">
                  {selectedStatus ? `Status: ${selectedStatus}` : "Status: All Statuses"}
                </span>
                <DownOutlined
                  className={`sale-summary-trigger-arrow ${statusPickerOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {statusPickerOpen && (
                <div className="sale-summary-rich-dropdown" role="dialog" aria-label="Filter by status">
                  <div className="sale-summary-rich-kicker">FILTER BY STATUS</div>
                  <div className="sale-summary-rich-list" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedStatus === null}
                      className={`sale-summary-rich-option ${selectedStatus === null ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedStatus(null);
                        setStatusPickerOpen(false);
                      }}
                    >
                      <span className="sale-summary-opt-ico is-all" aria-hidden="true">
                        <MdApps />
                      </span>
                      <span className="sale-summary-opt-name">All Statuses</span>
                      <span className="sale-summary-opt-pill is-all">
                        {statusOptions.length}
                      </span>
                      {selectedStatus === null && (
                        <CheckOutlined className="sale-summary-opt-check" />
                      )}
                    </button>
                    {statusOptions.map((opt) => {
                      const active = selectedStatus === opt.value;
                      const count = statusOrderCounts.get(opt.value) || 0;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`sale-summary-rich-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            const next = active ? null : opt.value;
                            setSelectedStatus(next);
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className="sale-summary-opt-ico is-purchase-status" aria-hidden="true">
                            <MdLocalOffer />
                          </span>
                          <span className="sale-summary-opt-name" title={opt.label}>
                            {opt.label}
                          </span>
                          <span className="sale-summary-opt-pill is-purchase-status">
                            {count} {count === 1 ? "order" : "orders"}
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
                setSupplierPickerOpen(false);
                setStatusPickerOpen(false);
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

        <section className="purchase-summary-analytics-grid">
          <PurchaseSidebar
            metrics={metrics}
            averagePerDay={averagePerDay}
            peakDay={peakDay}
            orderSeries={currentRows.map((row) => row.amount)}
            statusShares={statusShares}
          />

          <section className="sale-summary-trend-panel purchase-trend-panel">
            <div className="sale-summary-panel-heading">
              <div>
                <span className="purchase-kicker">PURCHASE PERFORMANCE</span>
                <h2>Purchase Trend</h2>
                <p>
                  Daily purchase amounts and order activity for{" "}
                  {formatDate(appliedFilters.startDate, { month: "short", day: "numeric" })} -{" "}
                  {formatDate(appliedFilters.endDate, { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="sale-summary-chart-actions">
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
                      aria-label="Export purchase summary"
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
            <div className="purchase-chart-subbar">
              <span>Chart Format</span>
              <div className="purchase-chart-legend">
                <span><i className="is-blue" /> Purchase Amount ($)</span>
                <span><i className="is-amber" /> Peak Day</span>
                <span><i className="is-purple" /> Orders</span>
                <span><i className="is-green" /> Total Purchase ({formatMoney(metrics.amount)})</span>
              </div>
            </div>
            {loading
              ? <div className="sale-summary-chart-placeholder">Loading purchase summary...</div>
              : <PurchaseTrendChart rows={currentRows} />}
            <div className="purchase-chart-footnote">
              <span>Daily financial activity compared with the previous {currentRows.length}-day period</span>
              <strong className="purchase-footnote-total">
                <MdCheckCircle aria-hidden="true" /> Total Purchase: {formatMoney(metrics.amount)}
              </strong>
            </div>
          </section>
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Daily Purchase Breakdown</h2>
            <span>{tableData.length.toLocaleString("en-US")} days</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="date"
            loading={loading}
            scroll={{ x: 980 }}
            pagination={{ pageSize: 10, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No purchases found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ReportPurchaseSummaryPage;