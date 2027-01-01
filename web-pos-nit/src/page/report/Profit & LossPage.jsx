import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Input, Modal, Pagination, Table, message } from "antd";
import { DownloadOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  MdAccountBalanceWallet,
  MdAttachMoney,
  MdCalendarToday,
  MdClose,
  MdInventory2,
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
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./Profit & LossPage.css";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 10;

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

const resolveProductImage = (image, baseUrl) => {
  if (!image) return "";
  if (/^(https?:|data:|blob:)/i.test(image)) return image;
  const origin = String(baseUrl || "").replace(/\/api\/?$/, "");
  return `${origin}${image.startsWith("/") ? "" : "/"}${image}`;
};

const getMonthRange = () => {
  const endDate = toDateKey(new Date());
  return { startDate: `${endDate.slice(0, 7)}-01`, endDate };
};

const getRange = (preset) => {
  const today = toDateKey(new Date());
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "7days") return { startDate: shiftDate(today, -6), endDate: today };
  if (preset === "30days") return { startDate: shiftDate(today, -29), endDate: today };
  return getMonthRange();
};

const getPreviousRange = (startDate, endDate) => {
  const days = Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return { startDate: shiftDate(startDate, -days), endDate: shiftDate(endDate, -days) };
};

const getChange = (current, previous) =>
  previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100;

const loadList = async (resource, params = {}) => {
  try {
    const response = await request(resource, "GET", params);
    if (!response || response.error || !Array.isArray(response.list)) {
      return { list: null, error: response?.error || `Could not load ${resource} data.` };
    }
    return { list: response.list, error: "" };
  } catch (error) {
    return { list: null, error: error?.message || `Could not load ${resource} data.` };
  }
};

const summarizeRange = (orders, expenses, startDate, endDate) => {
  const byDate = new Map();
  for (let date = startDate; date <= endDate; date = shiftDate(date, 1)) {
    byDate.set(date, {
      date,
      sales: 0,
      costOfGoodsSold: 0,
      expenses: 0,
      missingCostItems: 0,
    });
  }

  orders.forEach((order) => {
    const row = byDate.get(getDateKey(order.create_at));
    if (!row) return;

    row.sales += Number(order.total_amount) || 0;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const quantity = Number(item.quantity ?? item.qty) || 0;
      const hasCost = item.cost !== null && item.cost !== undefined && item.cost !== "";
      const unitCost = Number(item.cost);
      if (!hasCost || !Number.isFinite(unitCost)) {
        if (quantity > 0) {
          row.missingCostItems += 1;
          row.missingCostDetails = row.missingCostDetails || [];
          row.missingCostDetails.push({
            key: `${order.id ?? order.order_no ?? row.date}-${item.product_id ?? item.name}-${row.missingCostDetails.length}`,
            date: row.date,
            orderNo: order.order_no || `#${order.id || "—"}`,
            productId: item.product_id ?? null,
            productName: item.name || item.product_name || `Product #${item.product_id || "—"}`,
            image: item.image || item.product_image || "",
            quantity,
            revenue: Number(item.total) || quantity * (Number(item.price) || 0),
          });
        }
        return;
      }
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
    return { ...row, grossProfit, netProfit: grossProfit - row.expenses };
  });
};

const sumRows = (rows) => rows.reduce((totals, row) => ({
  sales: totals.sales + row.sales,
  costOfGoodsSold: totals.costOfGoodsSold + row.costOfGoodsSold,
  grossProfit: totals.grossProfit + row.grossProfit,
  expenses: totals.expenses + row.expenses,
  netProfit: totals.netProfit + row.netProfit,
  missingCostItems: totals.missingCostItems + row.missingCostItems,
}), {
  sales: 0,
  costOfGoodsSold: 0,
  grossProfit: 0,
  expenses: 0,
  netProfit: 0,
  missingCostItems: 0,
});

const formatCompactMoney = (value) => {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(Number(value) || 0);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs)}`;
};

const bucketChartRows = (rows, maxGroups = 10) => {
  if (rows.length <= maxGroups) return rows;
  const bucketSize = Math.ceil(rows.length / maxGroups);
  const buckets = [];
  for (let i = 0; i < rows.length; i += bucketSize) {
    const slice = rows.slice(i, i + bucketSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const summed = slice.reduce(
      (acc, r) => ({
        sales: acc.sales + r.sales,
        costOfGoodsSold: acc.costOfGoodsSold + r.costOfGoodsSold,
        expenses: acc.expenses + r.expenses,
        grossProfit: acc.grossProfit + r.grossProfit,
        netProfit: acc.netProfit + r.netProfit,
      }),
      { sales: 0, costOfGoodsSold: 0, expenses: 0, grossProfit: 0, netProfit: 0 }
    );
    buckets.push({
      date: first.date,
      endDate: last.date,
      ...summed,
    });
  }
  return buckets;
};

const buildSmoothPath = (points) => {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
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

function MetricCard({ title, value, change, tone, icon: Icon, note, invertChange = false }) {
  const isPositive = change !== null && (invertChange ? change <= 0 : change >= 0);
  return (
    <article className={`profit-loss-metric tone-${tone}`}>
      <div className="profit-loss-metric-top">
        <span className="profit-loss-metric-icon"><Icon aria-hidden="true" /></span>
        {change === null ? (
          <span className="profit-loss-change is-neutral">This period</span>
        ) : (
          <span className={`profit-loss-change ${isPositive ? "is-positive" : "is-negative"}`}>
            {change >= 0 ? "+" : ""}{change.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="profit-loss-metric-middle">
        <div className="profit-loss-metric-value">{formatMoney(value)}</div>
      </div>
      <div className="profit-loss-metric-bottom">
        <span>{title}</span>
        <small>{note}</small>
      </div>
    </article>
  );
}

function KpiPerformanceSidebar({ totals, previousTotals, revenueSeries }) {
  const totalRev = totals.sales || 0;
  const revChange = getChange(totals.sales, previousTotals.sales);
  const netChange = getChange(totals.netProfit, previousTotals.netProfit);

  const shareBase = totalRev > 0
    ? totalRev
    : Math.max(totals.costOfGoodsSold + totals.expenses + Math.max(totals.netProfit, 0), 1);

  const netShare = Math.max((totals.netProfit / shareBase) * 100, 0);
  const cogsShare = Math.max((totals.costOfGoodsSold / shareBase) * 100, 0);
  const expShare = Math.max((totals.expenses / shareBase) * 100, 0);

  const donutRadius = 24;
  const circumference = 2 * Math.PI * donutRadius;
  const totalShare = netShare + cogsShare + expShare || 100;
  const segments = [
    { key: "net", label: "Net Profit", value: netShare, color: "#10b981" },
    { key: "cogs", label: "COGS", value: cogsShare, color: "#f59e0b" },
    { key: "exp", label: "Expenses", value: expShare, color: "#ef4444" },
  ];

  let offsetAcc = 0;
  const arcs = segments.map((seg) => {
    const len = (seg.value / totalShare) * circumference;
    const arc = { ...seg, len, offset: -offsetAcc };
    offsetAcc += len;
    return arc;
  });

  const cogsRatio = totalRev > 0 ? Math.min(Math.max(totals.costOfGoodsSold / totalRev, 0), 1) : 0;
  const semiArcLen = Math.PI * 18;
  const cogsArcLen = cogsRatio * semiArcLen;
  const needleAngle = -180 + cogsRatio * 180;
  const needleRad = (needleAngle * Math.PI) / 180;
  const nx = 26 + Math.cos(needleRad) * 14;
  const ny = 28 + Math.sin(needleRad) * 14;

  const miniPoints = (revenueSeries.length > 1 ? revenueSeries : [1, 2, 1.5, 3]).slice(-8);
  const miniMax = Math.max(...miniPoints, 1);
  const miniMin = Math.min(...miniPoints, 0);
  const miniSpan = miniMax - miniMin || 1;
  const miniPath = miniPoints
    .map((v, i) => {
      const x = 2 + (i / Math.max(miniPoints.length - 1, 1)) * 42;
      const y = 20 - ((v - miniMin) / miniSpan) * 16;
      return `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <aside className="profit-loss-kpi-sidebar">
      <h2>KPI Performance Summary Cards</h2>

      <div className="pl-sidebar-card">
        <div>
          <span className="pl-sidebar-label">Total Revenue</span>
          <strong className="pl-sidebar-val is-blue">{formatMoney(totals.sales)}</strong>
        </div>
        <div className="pl-sidebar-right">
          <svg width="46" height="24" viewBox="0 0 46 24" aria-hidden="true">
            <path d={miniPath} fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {revChange !== null && (
            <span className={`pl-sidebar-trend ${revChange >= 0 ? "is-pos" : "is-neg"}`}>
              {revChange >= 0 ? "+" : ""}{revChange.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div className="pl-sidebar-card">
        <div>
          <span className="pl-sidebar-label">Total COGS</span>
          <strong className="pl-sidebar-val is-amber">{formatMoney(totals.costOfGoodsSold)}</strong>
        </div>
        <div className="pl-sidebar-right">
          <svg width="52" height="32" viewBox="0 0 52 32" aria-hidden="true">
            <path d="M 8 28 A 18 18 0 0 1 44 28" fill="none" stroke="#fde68a" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M 8 28 A 18 18 0 0 1 44 28"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${cogsArcLen.toFixed(1)} ${semiArcLen.toFixed(1)}`}
            />
            <line x1="26" y1="28" x2={nx.toFixed(1)} y2={ny.toFixed(1)} stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
            <circle cx="26" cy="28" r="2.5" fill="#b45309" />
          </svg>
        </div>
      </div>

      <div className="pl-sidebar-card">
        <div>
          <span className="pl-sidebar-label">Expenses</span>
          <strong className="pl-sidebar-val is-red">{formatMoney(totals.expenses)}</strong>
        </div>
        <div className="pl-sidebar-right">
          <span className="pl-sidebar-exp-pill">
            ${Math.round(totals.expenses).toLocaleString("en-US")}
          </span>
        </div>
      </div>

      <div className="pl-sidebar-card">
        <div>
          <span className="pl-sidebar-label">Net Profit</span>
          <strong className={`pl-sidebar-val ${totals.netProfit < 0 ? "is-red" : "is-green"}`}>
            {formatMoney(totals.netProfit)}
          </strong>
        </div>
        <div className="pl-sidebar-right">
          {netChange !== null ? (
            <>
              <span className={`pl-sidebar-pill ${netChange >= 0 ? "is-pos" : "is-neg"}`}>
                {netChange >= 0 ? "+" : ""}{netChange.toFixed(1)}%
              </span>
              <small>vs previous period</small>
            </>
          ) : (
            <span className="pl-sidebar-pill">Current period</span>
          )}
        </div>
      </div>

      <div className="pl-sidebar-share-card">
        <h3>Margin &amp; Profit Share</h3>
        <div className="pl-sidebar-share-body">
          <svg width="72" height="72" viewBox="0 0 68 68" className="pl-sidebar-donut">
            <g transform="rotate(-90 34 34)">
              <circle cx="34" cy="34" r={donutRadius} fill="none" stroke="#f1f5f9" strokeWidth="11" />
              {arcs.map((arc) => (
                <circle
                  key={arc.key}
                  cx="34"
                  cy="34"
                  r={donutRadius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="11"
                  strokeDasharray={`${Math.max(arc.len - 1.5, 0.5)} ${circumference}`}
                  strokeDashoffset={arc.offset}
                />
              ))}
            </g>
          </svg>
          <ul className="pl-sidebar-share-list">
            {segments.map((seg) => (
              <li key={seg.key}>
                <span>
                  <i style={{ backgroundColor: seg.color }} />
                  {seg.label}
                </span>
                <strong>{seg.value.toFixed(1)}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function ProfitTrendChart({ rows }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const chartRows = useMemo(() => bucketChartRows(rows, 10), [rows]);

  const width = 820;
  const height = 310;
  const left = 54;
  const right = 20;
  const top = 36;
  const bottom = 36;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const allValues = chartRows.flatMap((row) => [
    row.sales,
    row.costOfGoodsSold,
    row.expenses,
    row.netProfit,
  ]);
  const minValue = Math.min(0, ...allValues);
  const maxValue = Math.max(0, ...allValues, 100);
  const paddedMax = maxValue * 1.12;
  const spread = paddedMax - minValue || 1;
  const yFor = (value) => top + ((paddedMax - value) / spread) * plotHeight;
  const zeroY = yFor(0);

  const groupWidth = chartRows.length ? plotWidth / chartRows.length : plotWidth;
  const barWidth = Math.max(8, Math.min(20, (groupWidth * 0.64) / 3));
  const barGap = Math.max(2, Math.min(4, barWidth * 0.22));
  const totalGroupBarsWidth = barWidth * 3 + barGap * 2;

  const groups = chartRows.map((row, index) => {
    const cx = left + groupWidth * (index + 0.5);
    const startX = cx - totalGroupBarsWidth / 2;
    return {
      ...row,
      cx,
      bars: [
        { key: "sales", x: startX, val: row.sales, color: "url(#plBarBlue)" },
        { key: "cogs", x: startX + barWidth + barGap, val: row.costOfGoodsSold, color: "url(#plBarAmber)" },
        { key: "exp", x: startX + (barWidth + barGap) * 2, val: row.expenses, color: "url(#plBarRed)" },
      ],
      netY: yFor(row.netProfit),
    };
  });

  const netPoints = groups.map((g) => ({ x: g.cx, y: g.netY }));
  const netLinePath = buildSmoothPath(netPoints);
  const netAreaPath = netPoints.length
    ? `${netLinePath} L ${netPoints[netPoints.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${netPoints[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
    : "";

  let peakIndex = -1;
  let peakVal = -Infinity;
  groups.forEach((g, idx) => {
    const topVal = Math.max(g.sales, g.netProfit);
    if (topVal > peakVal) {
      peakVal = topVal;
      peakIndex = idx;
    }
  });
  const peakGroup = peakIndex >= 0 ? groups[peakIndex] : null;
  const activeGroup = hoveredIdx !== null ? groups[hoveredIdx] : null;

  return (
    <div className="profit-loss-chart">
      {!chartRows.length ? (
        <div className="profit-loss-empty">No transactions found for this period.</div>
      ) : (
        <div className="profit-loss-chart-wrap">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily profit and loss trend">
            <defs>
              <linearGradient id="plBarBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#60a5fa" />
              </linearGradient>
              <linearGradient id="plBarAmber" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#fbbf24" />
              </linearGradient>
              <linearGradient id="plBarRed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#f87171" />
              </linearGradient>
              <linearGradient id="plNetArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(16, 185, 129, 0.24)" />
                <stop offset="100%" stopColor="rgba(16, 185, 129, 0.01)" />
              </linearGradient>
            </defs>

            {Array.from({ length: 6 }, (_, index) => {
              const value = paddedMax - (spread * index) / 5;
              const y = top + (plotHeight * index) / 5;
              return (
                <g key={`grid-${index}`}>
                  <line x1={left} x2={width - right} y1={y} y2={y} className="profit-loss-gridline" />
                  <text x={left - 10} y={y + 4} textAnchor="end" className="profit-loss-axis-label">
                    {formatCompactMoney(value)}
                  </text>
                </g>
              );
            })}

            {minValue < 0 && (
              <line x1={left} x2={width - right} y1={zeroY} y2={zeroY} className="profit-loss-zero-line" />
            )}

            {peakGroup && (
              <line
                x1={peakGroup.cx}
                x2={peakGroup.cx}
                y1={top}
                y2={zeroY}
                stroke="#cbd5e1"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
            )}

            {groups.map((g, idx) => (
              <g
                key={g.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="profit-loss-bar-group"
              >
                <rect
                  x={g.cx - groupWidth / 2}
                  y={top}
                  width={groupWidth}
                  height={plotHeight}
                  fill="transparent"
                />
                {g.bars.map((bar) => {
                  const barTop = Math.min(yFor(bar.val), zeroY);
                  const barH = Math.max(Math.abs(zeroY - yFor(bar.val)), bar.val > 0 ? 3 : 0);
                  return (
                    <rect
                      key={bar.key}
                      x={bar.x}
                      y={barTop}
                      width={barWidth}
                      height={barH}
                      rx={Math.min(4, barWidth / 2)}
                      fill={bar.color}
                      opacity={hoveredIdx === null || hoveredIdx === idx ? 0.94 : 0.6}
                    />
                  );
                })}
              </g>
            ))}

            {netAreaPath && <path d={netAreaPath} fill="url(#plNetArea)" pointerEvents="none" />}
            {netLinePath && (
              <path
                d={netLinePath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.4"
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}
            {groups.map((g, idx) => (
              <circle
                key={`dot-${g.date}`}
                cx={g.cx}
                cy={g.netY}
                r={hoveredIdx === idx ? 5 : 3.8}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.8"
                pointerEvents="none"
              />
            ))}

            {groups.map((g) => (
              <text
                key={`date-${g.date}`}
                x={g.cx}
                y={height - 10}
                textAnchor="middle"
                className="profit-loss-axis-label"
              >
                {formatDate(g.date, { month: "short", day: "numeric" })}
              </text>
            ))}
          </svg>

          {(activeGroup || (peakGroup && peakVal > 0)) && (() => {
            const target = activeGroup || peakGroup;
            const leftPct = Math.min(Math.max((target.cx / width) * 100, 14), 84);
            const labelDate = target.endDate && target.endDate !== target.date
              ? `${formatDate(target.date, { month: "short", day: "numeric" })}–${formatDate(target.endDate, { day: "numeric" })}`
              : formatDate(target.date, { month: "short", day: "numeric" });
            return (
              <div className="profit-loss-peak-badge" style={{ left: `${leftPct}%` }}>
                <strong>{labelDate} {activeGroup ? "" : "Peak"}: {formatCompactMoney(Math.max(target.sales, target.netProfit))}</strong>
                <span>Net Profit: {formatMoney(target.netProfit)}</span>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

function ProfitLossPage() {
  const baseUrl = configStore((state) => state.baseUrl);
  const initialRange = useMemo(getMonthRange, []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [appliedRange, setAppliedRange] = useState(initialRange);
  const [activePreset, setActivePreset] = useState("month");
  const [orders, setOrders] = useState([]);
  const [previousOrders, setPreviousOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [products, setProducts] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [expenseLoading, setExpenseLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [expenseError, setExpenseError] = useState("");
  const [missingCostsOpen, setMissingCostsOpen] = useState(false);
  const [missingCostsPage, setMissingCostsPage] = useState(1);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const requestId = useRef(0);
  const expenseRequestId = useRef(0);
  const exportMenuRef = useRef(null);
  const loading = ordersLoading || expenseLoading;

  useEffect(() => {
    if (!exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [exportMenuOpen]);

  const fetchRange = useCallback(async (range) => {
    const currentRequest = ++requestId.current;
    const previousRange = getPreviousRange(range.startDate, range.endDate);
    setOrdersLoading(true);
    setOrdersError("");
    const [currentResult, previousResult] = await Promise.all([
      loadList("order", { start_date: range.startDate, end_date: range.endDate }),
      loadList("order", { start_date: previousRange.startDate, end_date: previousRange.endDate }),
    ]);
    if (currentRequest !== requestId.current) return;
    if (!currentResult.list || !previousResult.list) {
      const error = currentResult.error || previousResult.error;
      setOrdersError(error || "Could not load profit and loss data.");
      message.error(error || "Could not load profit and loss data.");
    } else {
      setOrders(currentResult.list);
      setPreviousOrders(previousResult.list);
      setAppliedRange(range);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
    setOrdersLoading(false);
  }, []);

  const fetchExpenses = useCallback(async () => {
    const currentRequest = ++expenseRequestId.current;
    setExpenseLoading(true);
    setExpenseError("");
    const result = await loadList("expanse");
    if (currentRequest !== expenseRequestId.current) return;
    if (!result.list) {
      setExpenseError(result.error);
      message.error(result.error);
    } else {
      setExpenses(result.list);
    }
    setExpenseLoading(false);
  }, []);

  useEffect(() => {
    fetchRange(initialRange);
    fetchExpenses();
    let active = true;
    loadList("product", { is_list_all: 1 }).then((result) => {
      if (active && Array.isArray(result.list)) setProducts(result.list);
    });
    return () => {
      active = false;
      requestId.current += 1;
      expenseRequestId.current += 1;
    };
  }, [fetchExpenses, fetchRange, initialRange]);

  const currentRows = useMemo(
    () => summarizeRange(orders, expenses, appliedRange.startDate, appliedRange.endDate),
    [orders, expenses, appliedRange]
  );
  const previousRange = useMemo(
    () => getPreviousRange(appliedRange.startDate, appliedRange.endDate),
    [appliedRange]
  );
  const previousRows = useMemo(
    () => summarizeRange(previousOrders, expenses, previousRange.startDate, previousRange.endDate),
    [previousOrders, expenses, previousRange]
  );
  const totals = useMemo(() => sumRows(currentRows), [currentRows]);
  const previousTotals = useMemo(() => sumRows(previousRows), [previousRows]);
  const rangeLabel = `${formatDate(appliedRange.startDate, { month: "short", day: "numeric" })} – ${formatDate(appliedRange.endDate, { month: "short", day: "numeric", year: "numeric" })}`;
  const tableData = useMemo(() => [...currentRows].reverse(), [currentRows]);
  const productImageById = useMemo(
    () => new Map(products.map((product) => [String(product.id), product.image || product.images?.[0] || ""])),
    [products]
  );
  const missingCostRows = useMemo(
    () =>
      currentRows.flatMap((row) =>
        (row.missingCostDetails || []).map((detail) => ({
          ...detail,
          image: detail.image || productImageById.get(String(detail.productId ?? "")) || "",
        }))
      ),
    [currentRows, productImageById]
  );
  const missingCostsPageSize = 6;
  const missingCostsRangeStart = missingCostRows.length
    ? (missingCostsPage - 1) * missingCostsPageSize + 1
    : 0;
  const missingCostsRangeEnd = Math.min(
    missingCostsPage * missingCostsPageSize,
    missingCostRows.length
  );

  const exportMissingCostsCsv = () => {
    if (!missingCostRows.length) {
      message.info("There are no missing cost rows to export.");
      return;
    }
    const rows = [
      ["Date", "Order ID", "Product", "Qty", "Revenue ($)", "Status"],
      ...missingCostRows.map((row) => [
        formatDate(row.date),
        row.orderNo,
        row.productName,
        row.quantity,
        Number(row.revenue || 0).toFixed(2),
        "Missing Cost",
      ]),
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `missing-historical-cost-${appliedRange.startDate}-${appliedRange.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const metrics = [
    { key: "sales", label: "Sales Revenue", icon: MdAttachMoney, tone: "revenue", note: "After discounts" },
    { key: "costOfGoodsSold", label: "Cost of Goods Sold", icon: MdInventory2, tone: "cost", note: "Historical item cost", invertChange: true },
    { key: "grossProfit", label: "Gross Profit", icon: MdTrendingUp, tone: "gross", note: "Revenue less COGS" },
    { key: "expenses", label: "Operating Expenses", icon: MdReceiptLong, tone: "expense", note: "Recorded expenses", invertChange: true },
    { key: "netProfit", label: "Net Profit", icon: MdAccountBalanceWallet, tone: "net", note: "After costs & expenses" },
  ];

  const statementColumns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      render: (value) => formatDate(value),
    },
    { title: "Sales Revenue", dataIndex: "sales", key: "sales", align: "right", render: formatMoney },
    { title: "Cost of Goods Sold", dataIndex: "costOfGoodsSold", key: "costOfGoodsSold", align: "right", render: formatMoney },
    { title: "Gross Profit", dataIndex: "grossProfit", key: "grossProfit", align: "right", render: formatMoney },
    { title: "Operating Expenses", dataIndex: "expenses", key: "expenses", align: "right", render: formatMoney },
    {
      title: "Net Profit",
      dataIndex: "netProfit",
      key: "netProfit",
      align: "right",
      render: (value) => <strong className={value < 0 ? "profit-loss-negative" : "profit-loss-positive"}>{formatMoney(value)}</strong>,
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
    const range = getRange(preset);
    setActivePreset(preset);
    fetchRange(range);
  };

  const exportToExcel = () => {
    if (!currentRows.length) {
      message.info("There is no profit and loss data to export.");
      return;
    }

    const summarySheet = XLSX.utils.json_to_sheet(
      metrics.map((metric) => ({
        Metric: metric.label,
        "Period Total ($)": Number(totals[metric.key] || 0),
        "% of Revenue": `${(totals.sales ? (totals[metric.key] / totals.sales) * 100 : 0).toFixed(1)}%`,
      }))
    );
    summarySheet["!cols"] = [{ wch: 24 }, { wch: 18 }, { wch: 15 }];

    const dailySheet = XLSX.utils.json_to_sheet(
      currentRows.map((row) => ({
        Date: row.date,
        "Sales Revenue ($)": Number(row.sales || 0),
        "Cost of Goods Sold ($)": Number(row.costOfGoodsSold || 0),
        "Gross Profit ($)": Number(row.grossProfit || 0),
        "Operating Expenses ($)": Number(row.expenses || 0),
        "Net Profit ($)": Number(row.netProfit || 0),
      }))
    );
    dailySheet["!cols"] = [
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 18 },
      { wch: 22 },
      { wch: 16 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");
    XLSX.utils.book_append_sheet(workbook, dailySheet, "DailyBreakdown");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `profit-loss-${appliedRange.startDate}-${appliedRange.endDate}.xlsx`
    );
  };

  const exportPdf = () => {
    if (!currentRows.length) {
      message.info("There is no profit and loss data to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(18);
    doc.text("Profit & Loss", 40, 40);
    doc.setFontSize(10);
    doc.text(`${appliedRange.startDate} to ${appliedRange.endDate}`, 40, 58);
    autoTable(doc, {
      startY: 76,
      head: [["Metric", "Period Total", "% of Revenue"]],
      body: metrics.map((metric) => [
        metric.label,
        formatMoney(totals[metric.key]),
        `${(totals.sales ? (totals[metric.key] / totals.sales) * 100 : 0).toFixed(1)}%`,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [82, 91, 218] },
    });
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 16,
      head: [["Date", "Sales Revenue", "Cost of Goods Sold", "Gross Profit", "Operating Expenses", "Net Profit"]],
      body: currentRows.map((row) => [
        row.date,
        formatMoney(row.sales),
        formatMoney(row.costOfGoodsSold),
        formatMoney(row.grossProfit),
        formatMoney(row.expenses),
        formatMoney(row.netProfit),
      ]),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [82, 91, 218] },
    });
    doc.save(`profit-loss-${appliedRange.startDate}-${appliedRange.endDate}.pdf`);
  };

  return (
    <MainPage>
      <main className="profit-loss-page">
        <header className="profit-loss-heading">
          <div className="profit-loss-breadcrumb">Home <span>/</span> Reports <span>/</span> Profit &amp; Loss</div>
          <div className="profit-loss-title-row">
            <div>
              <span className="profit-loss-eyebrow">FINANCIAL REPORT</span>
              <h1>Profit &amp; Loss</h1>
              <p>See how revenue, product costs, and expenses shape your bottom line.</p>
            </div>
            <div className="profit-loss-period">
              <MdCalendarToday aria-hidden="true" />
              <span>{rangeLabel}</span>
            </div>
          </div>
        </header>

        <section className="profit-loss-metrics" aria-label="Profit and loss overview">
          {metrics.map((metric) => (
            <MetricCard
              key={metric.key}
              title={metric.label}
              value={totals[metric.key]}
              change={getChange(totals[metric.key], previousTotals[metric.key])}
              tone={metric.tone}
              icon={metric.icon}
              note={metric.note}
              invertChange={metric.invertChange}
            />
          ))}
        </section>

        <section className="profit-loss-filters" aria-label="Profit and loss report filters">
          <div className="profit-loss-date-inputs">
            <label>
              <span>From</span>
              <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
            </label>
            <label>
              <span>To</span>
              <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
            </label>
            <Button type="primary" icon={<FilterOutlined />} className="profit-loss-filter-button" onClick={applyFilter} loading={loading}>Filter</Button>
          </div>
          <div className="profit-loss-presets" aria-label="Quick date ranges">
            {[
              { label: "Today", value: "today" },
              { label: "Last 7 Days", value: "7days" },
              { label: "Last 30 Days", value: "30days" },
              { label: "This Month", value: "month" },
            ].map((preset) => (
              <button
                key={preset.value}
                type="button"
                className={activePreset === preset.value ? "is-active" : ""}
                onClick={() => applyPreset(preset.value)}
                disabled={loading}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </section>

        {ordersError ? (
          <Alert
            className="profit-loss-alert"
            type="error"
            showIcon
            message="Sales data is unavailable"
            description={ordersError}
            action={<Button size="small" onClick={() => fetchRange({ startDate, endDate })} loading={ordersLoading}>Retry</Button>}
          />
        ) : expenseError ? (
          <Alert
            className="profit-loss-alert"
            type="error"
            showIcon
            message="Expense data is unavailable"
            description={expenseError}
            action={<Button size="small" onClick={fetchExpenses} loading={expenseLoading}>Retry</Button>}
          />
        ) : (
          <>
            {totals.missingCostItems > 0 && !loading && (
              <Alert
                className="profit-loss-alert"
                type="warning"
                showIcon
                message="Some product costs are missing"
                description={`Cost of goods sold excludes ${totals.missingCostItems} sold product line${totals.missingCostItems === 1 ? "" : "s"} without a recorded historical cost. Gross and net profit may be overstated.`}
                action={
                  <Button
                    size="small"
                    className="profit-loss-review-btn"
                    onClick={() => {
                      setMissingCostsPage(1);
                      setMissingCostsOpen(true);
                    }}
                  >
                    Review missing costs →
                  </Button>
                }
              />
            )}

            <section className="profit-loss-analytics-grid">
              <KpiPerformanceSidebar
                totals={totals}
                previousTotals={previousTotals}
                revenueSeries={currentRows.map((row) => row.sales)}
              />

              <section className="profit-loss-panel">
                <div className="profit-loss-panel-heading">
                  <div>
                    <span className="profit-loss-section-kicker">PERFORMANCE</span>
                    <h2>Income &amp; Expense Trend</h2>
                    <p>Daily activity overview for {rangeLabel}</p>
                  </div>
                  <div className="profit-loss-export-actions">
                    <div className="profit-loss-export-wrap" ref={exportMenuRef}>
                      <button
                        type="button"
                        className={`profit-loss-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                        aria-haspopup="menu"
                        aria-expanded={exportMenuOpen}
                        disabled={loading}
                        onClick={() => setExportMenuOpen((open) => !open)}
                      >
                        <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                        <span>Export Data</span>
                        <DownOutlined
                          style={{ fontSize: 11 }}
                          className={`profit-loss-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                          aria-hidden="true"
                        />
                      </button>

                      {exportMenuOpen && (
                        <div
                          className="profit-loss-export-menu"
                          role="menu"
                          aria-label="Export profit and loss"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="profit-loss-export-option"
                            onClick={() => {
                              setExportMenuOpen(false);
                              exportToExcel();
                            }}
                          >
                            <span className="profit-loss-export-ico is-excel" aria-hidden="true">
                              <MdTableView />
                            </span>
                            <span className="profit-loss-export-option-text">
                              <strong>Export as Excel</strong>
                              <small>Spreadsheet format (.xlsx)</small>
                            </span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="profit-loss-export-option"
                            onClick={() => {
                              setExportMenuOpen(false);
                              exportPdf();
                            }}
                          >
                            <span className="profit-loss-export-ico is-pdf" aria-hidden="true">
                              <MdPictureAsPdf />
                            </span>
                            <span className="profit-loss-export-option-text">
                              <strong>Export as PDF</strong>
                              <small>Printable document (.pdf)</small>
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="profit-loss-chart-subbar">
                  <span className="profit-loss-chart-format-label">Chart Format</span>
                  <div className="profit-loss-legend">
                    <span><i className="legend-revenue" /> Revenue</span>
                    <span><i className="legend-cost" /> COGS</span>
                    <span><i className="legend-expense" /> Expenses</span>
                    <span><i className="legend-profit" /> Net Profit ({formatMoney(totals.netProfit)})</span>
                  </div>
                </div>
                {loading
                  ? <div className="profit-loss-empty">Loading financial report…</div>
                  : <ProfitTrendChart rows={currentRows} />}
                <div className="profit-loss-chart-footnote">
                  <span>Daily financial activity compared with the previous {currentRows.length}-day period</span>
                  <strong>Net profit: {formatMoney(totals.netProfit)}</strong>
                </div>
              </section>
            </section>

            <Modal
              className="pl-missing-cost-modal"
              title={null}
              open={missingCostsOpen}
              onCancel={() => setMissingCostsOpen(false)}
              footer={null}
              closeIcon={<MdClose />}
              centered
              width={780}
              destroyOnHidden
            >
              <div className="pl-missing-head">
                <h3>Sold Lines Missing Historical Cost</h3>
                <div className="pl-missing-subrow">
                  <span>
                    {missingCostRows.length}{" "}
                    {missingCostRows.length === 1 ? "Record" : "Records"} Requiring Review
                  </span>
                  <span className="pl-missing-badge">Needs Historical Cost</span>
                </div>
              </div>

              <div className="pl-missing-table-wrap">
                <Table
                  className="pl-missing-table"
                  size="small"
                  rowKey="key"
                  dataSource={missingCostRows}
                  pagination={{
                    current: missingCostsPage,
                    pageSize: missingCostsPageSize,
                    showSizeChanger: false,
                    onChange: setMissingCostsPage,
                  }}
                  columns={[
                    {
                      title: "DATE",
                      dataIndex: "date",
                      key: "date",
                      sorter: (a, b) => String(a.date || "").localeCompare(String(b.date || "")),
                      render: (v) => (
                        <span className="pl-missing-date-cell">
                          <MdCalendarToday aria-hidden="true" />
                          <span>{formatDate(v)}</span>
                        </span>
                      ),
                    },
                    {
                      title: "ORDER ID",
                      dataIndex: "orderNo",
                      key: "orderNo",
                      sorter: (a, b) => String(a.orderNo || "").localeCompare(String(b.orderNo || "")),
                      render: (v) => <span className="pl-missing-order-pill">{v}</span>,
                    },
                    {
                      title: "PRODUCT",
                      dataIndex: "productName",
                      key: "productName",
                      sorter: (a, b) =>
                        String(a.productName || "").localeCompare(String(b.productName || "")),
                      render: (v, record) => {
                        const imgSrc = resolveProductImage(record.image, baseUrl);
                        return (
                          <span className="pl-missing-product-cell">
                            <span className="pl-missing-thumb">
                              {imgSrc ? (
                                <img src={imgSrc} alt={v || ""} loading="lazy" />
                              ) : (
                                <MdInventory2 aria-hidden="true" />
                              )}
                            </span>
                            <strong>{v}</strong>
                          </span>
                        );
                      },
                    },
                    {
                      title: "QTY",
                      dataIndex: "quantity",
                      key: "quantity",
                      align: "right",
                      sorter: (a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0),
                      render: (v) => <span className="pl-missing-qty">{v}</span>,
                    },
                    {
                      title: "REVENUE",
                      dataIndex: "revenue",
                      key: "revenue",
                      align: "right",
                      sorter: (a, b) => (Number(a.revenue) || 0) - (Number(b.revenue) || 0),
                      render: (v) => (
                        <strong className="pl-missing-revenue">{formatMoney(v)}</strong>
                      ),
                    },
                    {
                      title: "STATUS",
                      key: "status",
                      render: () => (
                        <span className="pl-missing-status-pill">
                          <i aria-hidden="true" /> Missing Cost
                        </span>
                      ),
                    },
                  ]}
                />
                {missingCostRows.length > 0 && (
                  <div className="pl-missing-showing">
                    Showing {missingCostsRangeStart}–{missingCostsRangeEnd} of{" "}
                    {missingCostRows.length} entries
                  </div>
                )}
              </div>

              <div className="pl-missing-footer">
                <Button className="pl-missing-btn-cancel" onClick={() => setMissingCostsOpen(false)}>
                  Cancel
                </Button>
                <Button
                  className="pl-missing-btn-export"
                  icon={<DownloadOutlined />}
                  onClick={exportMissingCostsCsv}
                >
                  Export
                </Button>
                <Button
                  className="pl-missing-btn-close"
                  type="primary"
                  onClick={() => setMissingCostsOpen(false)}
                >
                  Close
                </Button>
              </div>
            </Modal>

            <section className="profit-loss-panel profit-loss-table-panel">
              <div className="profit-loss-panel-heading">
                <div>
                  <span className="profit-loss-section-kicker">DETAILS</span>
                  <h2>Daily statement</h2>
                  <p>Revenue less cost of goods sold and recorded operating expenses</p>
                </div>
                <span className="profit-loss-row-count">{currentRows.length} days</span>
              </div>
              <Table
                columns={statementColumns}
                dataSource={tableData}
                rowKey="date"
                loading={loading}
                pagination={{
                  pageSize: PAGE_SIZE,
                  showSizeChanger: false,
                  showQuickJumper: false,
                }}
                scroll={{ x: 900 }}
                locale={{ emptyText: "No transactions found for this period." }}
              />
            </section>
          </>
        )}
      </main>
    </MainPage>
  );
}

export default ProfitLossPage;
