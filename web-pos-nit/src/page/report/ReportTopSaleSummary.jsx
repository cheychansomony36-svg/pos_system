import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Image, Input, message, Select, Table } from "antd";
import {
  MdAttachMoney,
  MdCalendarToday,
  MdDownload,
  MdInventory2,
  MdReceiptLong,
  MdTrendingUp,
} from "react-icons/md";
import { PictureOutlined } from "@ant-design/icons";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./ReportTopSaleSummary.css";

const DAY_MS = 24 * 60 * 60 * 1000;

const toDateKey = (date) =>
  [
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

const formatMoney = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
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
  const days = preset === "7days" ? 7 : 14;
  return { startDate: shiftDate(today, -(days - 1)), endDate: today };
};

const getPreviousRange = (startDate, endDate) => {
  const days =
    Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS) + 1;
  return {
    startDate: shiftDate(startDate, -days),
    endDate: shiftDate(endDate, -days),
  };
};

const getChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = configStore.getState().baseUrl;
  return `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`;
};

const loadOrders = async (range, notify = true) => {
  try {
    const response = await request("order", "GET", {
      start_date: range.startDate,
      end_date: range.endDate,
    });
    if (!response || response.error || !Array.isArray(response.list)) {
      if (notify) message.error(response?.error || "Could not load top sales.");
      return null;
    }
    return response.list;
  } catch (error) {
    if (notify) message.error(error?.message || "Could not load top sales.");
    return null;
  }
};

const getProductKey = (item, product) =>
  item.product_id !== undefined && item.product_id !== null
    ? `id:${item.product_id}`
    : `name:${String(item.name || product?.name || "Unnamed Product")
        .trim()
        .toLowerCase()}`;

const matchesFilters = (item, product, categoryId, brand) => {
  const itemCategoryId = item.category_id ?? product?.category_id ?? null;
  const itemBrand = item.brand ?? product?.brand ?? "";
  return (
    (categoryId === null || Number(itemCategoryId) === categoryId) &&
    (!brand || String(itemBrand).trim().toLowerCase() === brand.toLowerCase())
  );
};

const getItemSales = (item, quantity) => {
  const total = Number(item.total);
  return item.total !== null &&
    item.total !== undefined &&
    Number.isFinite(total)
    ? total
    : quantity * (Number(item.price) || 0);
};

const summarizeProducts = (orders, productMap, categoryId, brand) => {
  const grouped = new Map();
  const matchingOrderIds = new Set();

  orders.forEach((order, index) => {
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const product = productMap.get(String(item.product_id));
      if (!matchesFilters(item, product, categoryId, brand)) return;
      const quantity = Number(item.quantity ?? item.qty) || 0;
      if (quantity <= 0) return;

      const key = getProductKey(item, product);
      const current = grouped.get(key) || {
        key,
        productId: item.product_id ?? product?.id ?? null,
        name: item.name || product?.name || "Unnamed Product",
        image: item.image || product?.image || "",
        categoryId: item.category_id ?? product?.category_id ?? null,
        brand: item.brand ?? product?.brand ?? "",
        quantity: 0,
        sales: 0,
      };
      current.quantity += quantity;
      current.sales += getItemSales(item, quantity);
      grouped.set(key, current);
      matchingOrderIds.add(
        String(order.id ?? order.order_no ?? `${getDateKey(order.create_at)}:${index}`)
      );
    });
  });

  const products = [...grouped.values()].sort(
    (first, second) =>
      second.sales - first.sales ||
      second.quantity - first.quantity ||
      first.name.localeCompare(second.name)
  );
  const sales = products.reduce((sum, item) => sum + item.sales, 0);
  const quantity = products.reduce((sum, item) => sum + item.quantity, 0);
  return {
    products: products.map((item, index) => ({
      ...item,
      rank: index + 1,
      revenueShare: sales ? (item.sales / sales) * 100 : 0,
    })),
    sales,
    quantity,
    orderCount: matchingOrderIds.size,
  };
};

const summarizeDaily = (
  orders,
  productMap,
  range,
  categoryId,
  brand,
  productKey = null
) => {
  const daily = new Map();
  for (
    let date = range.startDate;
    date <= range.endDate;
    date = shiftDate(date, 1)
  ) {
    daily.set(date, { sales: 0, quantity: 0 });
  }

  orders.forEach((order) => {
    const row = daily.get(getDateKey(order.create_at));
    if (!row) return;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const product = productMap.get(String(item.product_id));
      if (!matchesFilters(item, product, categoryId, brand)) return;
      if (productKey && getProductKey(item, product) !== productKey) return;
      const quantity = Number(item.quantity ?? item.qty) || 0;
      if (quantity <= 0) return;
      row.sales += getItemSales(item, quantity);
      row.quantity += quantity;
    });
  });

  return [...daily.entries()].map(([date, values]) => ({ date, ...values }));
};

const DONUT_COLORS = [
  "#f97316",
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#06b6d4",
  "#f59e0b",
  "#ec4899",
];

const getNiceAxisMax = (maxValue) => {
  if (!maxValue || maxValue <= 0) return { step: 250, maxTick: 1000 };
  const roughStep = maxValue / 7;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const fraction = roughStep / magnitude;
  const niceFraction =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  const step = niceFraction * magnitude;
  const maxTick = Math.ceil(maxValue / step) * step;
  return { step, maxTick: Math.max(maxTick, step * 4) };
};

function Sparkline({ values, id }) {
  const raw =
    values.length > 1
      ? values
      : [0.15, 0.4, 0.2, 0.75, ...(values.length ? values : [0.3]), 0.5];
  const points = raw.slice(-14);
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const spread = max - min || 1;
  const coordinates = points.map((value, index) => ({
    x: 2 + (index / Math.max(points.length - 1, 1)) * 74,
    y: 26 - ((value - min) / spread) * 20,
  }));
  const line = coordinates
    .map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const last = coordinates[coordinates.length - 1];

  return (
    <svg className="sale-summary-sparkline" viewBox="0 0 78 32" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.32)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <path d={`${line} L ${last.x.toFixed(1)} 30 L ${coordinates[0].x.toFixed(1)} 30 Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.3" fill="#ffffff" />
    </svg>
  );
}

function MetricCard({ title, value, detail, change, tone, icon: Icon, values, id }) {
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
        <div className="top-sale-card-value">
          <strong>{value}</strong>
          {detail && <span>{detail}</span>}
        </div>
        <Sparkline values={values} id={id} />
      </div>
    </article>
  );
}

function TopProductsBarChart({ items }) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const maxSales = Math.max(...items.map((item) => item.sales), 0);
  const { step, maxTick } = getNiceAxisMax(maxSales);

  const ticks = [];
  for (let v = 0; v <= maxTick + step * 0.01; v += step) {
    ticks.push(Math.round(v));
  }

  return (
    <div className="top-sale-hbar-chart">
      <div className="top-sale-hbar-plot">
        <div className="top-sale-hbar-grid-wrap">
          <div className="top-sale-hbar-grid" aria-hidden="true">
            {ticks.map((tick) => {
              const left = `${(tick / maxTick) * 100}%`;
              return (
                <span
                  key={tick}
                  className="top-sale-hbar-gridline"
                  style={{ left }}
                />
              );
            })}
          </div>

          <div className="top-sale-hbar-rows">
            {items.map((item) => {
              const widthPct = maxTick > 0 ? Math.max((item.sales / maxTick) * 100, 3) : 0;
              const isHovered = hoveredKey === item.key;
              return (
                <div
                  key={item.key}
                  className={`top-sale-hbar-row${isHovered ? " is-hovered" : ""}`}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <div className="top-sale-hbar-name" title={item.name}>
                    {item.name}
                  </div>
                  <div className="top-sale-hbar-track">
                    <div
                      className="top-sale-hbar-fill"
                      style={{ width: `${Math.min(widthPct, 100)}%` }}
                    />
                    <span className="top-sale-hbar-label">
                      <strong>{formatMoney(item.sales)}</strong>{" "}
                      <span>
                        ({item.quantity.toLocaleString("en-US")}{" "}
                        {item.quantity === 1 ? "unit" : "units"})
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="top-sale-hbar-axis">
            <div className="top-sale-hbar-axis-spacer" />
            <div className="top-sale-hbar-axis-ticks">
              {ticks.map((tick) => {
                const left = `${(tick / maxTick) * 100}%`;
                return (
                  <span key={tick} style={{ left }}>
                    ${tick.toLocaleString("en-US")}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TopProductsDonutCard({ items, totalSales }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const topItems = items.slice(0, 6);
  const total = totalSales > 0 ? totalSales : topItems.reduce((sum, i) => sum + i.sales, 0);

  const slices = useMemo(() => {
    if (!total) return [];
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let accumulated = 0;

    return topItems.map((item, idx) => {
      const ratio = item.sales / total;
      const arcLength = Math.max(ratio * circumference, 2);
      const offset = -accumulated;
      accumulated += ratio * circumference;
      return {
        ...item,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        ratio,
        arcLength,
        circumference,
        offset,
      };
    });
  }, [topItems, total]);

  const activeSlice = hoveredIndex !== null ? slices[hoveredIndex] : null;

  return (
    <section className="top-sale-donut-panel">
      <div className="top-sale-donut-header">
        <h2>Top Products Breakdown</h2>
      </div>

      {slices.length ? (
        <>
          <div className="top-sale-donut-chart-wrap">
            <svg viewBox="0 0 160 160" className="top-sale-donut-svg">
              <g transform="rotate(-90 80 80)">
                <circle
                  cx="80"
                  cy="80"
                  r="58"
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="26"
                />
                {slices.map((slice, idx) => (
                  <circle
                    key={slice.key}
                    cx="80"
                    cy="80"
                    r="58"
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={hoveredIndex === idx ? "29" : "26"}
                    strokeDasharray={`${Math.max(slice.arcLength - 2.2, 1)} ${slice.circumference}`}
                    strokeDashoffset={slice.offset}
                    className="top-sale-donut-segment"
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                ))}
              </g>
            </svg>
            {activeSlice && (
              <div className="top-sale-donut-center">
                <strong>{(activeSlice.ratio * 100).toFixed(0)}%</strong>
                <span>{formatMoney(activeSlice.sales)}</span>
              </div>
            )}
          </div>

          <ul className="top-sale-donut-legend">
            {slices.map((slice, idx) => (
              <li
                key={slice.key}
                className={hoveredIndex === idx ? "is-hovered" : ""}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <span className="top-sale-donut-item-name">
                  <i style={{ backgroundColor: slice.color }} />
                  <span title={slice.name}>{slice.name}</span>
                </span>
                <span className="top-sale-donut-item-meta">
                  <strong>{formatMoney(slice.sales)}</strong>
                  <span>{slice.quantity.toLocaleString("en-US")} units</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="top-sale-donut-empty">No product data</div>
      )}
    </section>
  );
}

function ReportTopSaleSummary() {
  const initialRange = useMemo(() => getRange("14days"), []);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [appliedRange, setAppliedRange] = useState(initialRange);
  const [activePreset, setActivePreset] = useState("14days");
  const [orders, setOrders] = useState([]);
  const [previousOrders, setPreviousOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [appliedCategoryId, setAppliedCategoryId] = useState(null);
  const [appliedBrand, setAppliedBrand] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadRange = useCallback(async (range, categoryId, brand) => {
    setLoading(true);
    const previousRange = getPreviousRange(range.startDate, range.endDate);
    const [current, previous] = await Promise.all([
      loadOrders(range),
      loadOrders(previousRange, false),
    ]);
    if (!current || !previous) {
      if (!previous && current) {
        message.error("Could not load the comparison period.");
      }
      setLoading(false);
      return;
    }
    setOrders(current);
    setPreviousOrders(previous);
    setAppliedRange(range);
    setAppliedCategoryId(categoryId);
    setAppliedBrand(brand);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const previousRange = getPreviousRange(
      initialRange.startDate,
      initialRange.endDate
    );

    Promise.all([
      loadOrders(initialRange),
      loadOrders(previousRange, false),
      request("product", "GET"),
      request("config", "GET"),
    ])
      .then(([current, previous, productResponse, config]) => {
        if (!active) return;
        if (current) setOrders(current);
        if (previous) setPreviousOrders(previous);
        if (current && !previous) {
          message.error("Could not load the comparison period.");
        }
        if (productResponse && !productResponse.error && Array.isArray(productResponse.list)) {
          setProducts(productResponse.list);
        } else {
          message.error(productResponse?.error || "Could not load products.");
        }
        if (config && !config.error) {
          setCategories(Array.isArray(config.category) ? config.category : []);
          setBrands(Array.isArray(config.brand) ? config.brand : []);
        } else {
          message.error(config?.error || "Could not load filter options.");
        }
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        message.error(error?.message || "Could not load top sales.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialRange]);

  const productMap = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );
  const currentSummary = useMemo(
    () => summarizeProducts(orders, productMap, appliedCategoryId, appliedBrand),
    [orders, productMap, appliedCategoryId, appliedBrand]
  );
  const previousSummary = useMemo(
    () =>
      summarizeProducts(
        previousOrders,
        productMap,
        appliedCategoryId,
        appliedBrand
      ),
    [previousOrders, productMap, appliedCategoryId, appliedBrand]
  );
  const currentRows = currentSummary.products;
  const topSeven = currentRows.slice(0, 7);
  const topProduct = currentRows[0];
  const currentDaily = useMemo(
    () =>
      summarizeDaily(
        orders,
        productMap,
        appliedRange,
        appliedCategoryId,
        appliedBrand
      ),
    [orders, productMap, appliedRange, appliedCategoryId, appliedBrand]
  );
  const topProductDaily = useMemo(
    () =>
      topProduct
        ? summarizeDaily(
            orders,
            productMap,
            appliedRange,
            appliedCategoryId,
            appliedBrand,
            topProduct.key
          )
        : currentDaily,
    [
      orders,
      productMap,
      appliedRange,
      appliedCategoryId,
      appliedBrand,
      topProduct,
      currentDaily,
    ]
  );
  const averageOrderValue = currentSummary.orderCount
    ? currentSummary.sales / currentSummary.orderCount
    : 0;
  const previousAverageOrderValue = previousSummary.orderCount
    ? previousSummary.sales / previousSummary.orderCount
    : 0;
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [Number(category.id), category.name])),
    [categories]
  );
  const tableData = currentRows.map((item) => ({
    ...item,
    category: categoryById.get(Number(item.categoryId)) || "—",
  }));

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
    loadRange({ startDate, endDate }, selectedCategoryId, selectedBrand);
  };

  const applyPreset = (preset) => {
    const range = getRange(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setSelectedCategoryId(null);
    setSelectedBrand(null);
    setActivePreset(preset);
    loadRange(range, null, null);
  };

  const columns = [
    {
      title: "Rank",
      dataIndex: "rank",
      key: "rank",
      width: 70,
      render: (rank) => <span className="top-sale-rank">#{rank}</span>,
    },
    {
      title: "Product",
      dataIndex: "name",
      key: "name",
      render: (name, item) => (
        <div className="top-sale-product">
          {item.image ? (
            <Image
              src={getImageUrl(item.image)}
              alt={name}
              width={36}
              height={36}
              className="top-sale-product-image"
              preview
            />
          ) : (
            <span className="top-sale-product-placeholder" aria-hidden="true">
              <PictureOutlined />
            </span>
          )}
          <span>{name}</span>
        </div>
      ),
    },
    { title: "Category", dataIndex: "category", key: "category" },
    {
      title: "Brand",
      dataIndex: "brand",
      key: "brand",
      render: (value) => value || "—",
    },
    {
      title: "Sale Quantity",
      dataIndex: "quantity",
      key: "quantity",
      align: "right",
      render: (value) => Number(value).toLocaleString("en-US"),
    },
    {
      title: "Sale Amount ($)",
      dataIndex: "sales",
      key: "sales",
      align: "right",
      render: formatMoney,
    },
    {
      title: "Revenue Share",
      dataIndex: "revenueShare",
      key: "revenueShare",
      align: "right",
      render: (value) => (
        <span className="top-sale-share">{value.toFixed(1)}%</span>
      ),
    },
  ];

  const exportCsv = () => {
    if (!tableData.length) {
      message.info("There are no top sales to export.");
      return;
    }
    const rows = [
      ["Top Products Breakdown", `${appliedRange.startDate} to ${appliedRange.endDate}`],
      ["Rank", "Product", "Category", "Brand", "Sale Quantity", "Sale Amount ($)", "Revenue Share"],
      ...tableData.map((item) => [
        item.rank,
        item.name,
        item.category,
        item.brand,
        item.quantity,
        item.sales.toFixed(2),
        `${item.revenueShare.toFixed(1)}%`,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `top-sales-${appliedRange.startDate}-${appliedRange.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!tableData.length) {
      message.info("There are no top sales to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Top Sales", 40, 40);
    doc.setFontSize(9);
    doc.text(`${appliedRange.startDate} to ${appliedRange.endDate}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Rank", "Product", "Category", "Brand", "Sale Quantity", "Sale Amount ($)", "Revenue Share"]],
      body: tableData.map((item) => [
        `#${item.rank}`,
        item.name,
        item.category,
        item.brand || "—",
        item.quantity.toLocaleString("en-US"),
        formatMoney(item.sales),
        `${item.revenueShare.toFixed(1)}%`,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [15, 159, 131] },
    });
    doc.save(`top-sales-${appliedRange.startDate}-${appliedRange.endDate}.pdf`);
  };

  const exportMenu = {
    items: [
      { key: "csv", label: "Export CSV", icon: <MdDownload /> },
      { key: "pdf", label: "Export PDF", icon: <MdDownload /> },
    ],
    onClick: ({ key }) => (key === "csv" ? exportCsv() : exportPdf()),
  };
  const categoryOptions = [
    { label: "All Categories", value: "" },
    ...categories.map((category) => ({
      label: category.name,
      value: Number(category.id),
    })),
  ];
  const brandOptions = [
    { label: "All Brands", value: "" },
    ...brands.map((brand) => ({ label: brand.name, value: brand.name })),
  ];

  return (
    <MainPage>
      <div className="sale-summary-page top-sale-page">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">
            Home <span>/</span> Top Sale
          </div>
          <div className="sale-summary-title-row">
            <h1>Top Sales</h1>
            <span className="sale-summary-range-chip">
              {currentRows.length.toLocaleString("en-US")} products ·{" "}
              {formatDate(appliedRange.startDate, { month: "short", day: "2-digit" })} –{" "}
              {formatDate(appliedRange.endDate, { month: "short", day: "2-digit", year: "numeric" })}
            </span>
          </div>
        </div>

        <section className="sale-summary-metrics" aria-label="Top sales overview">
          <MetricCard
            title="Top Product"
            value={topProduct?.name || "No sales yet"}
            detail={
              topProduct
                ? `${formatMoney(topProduct.sales)} · ${topProduct.quantity.toLocaleString("en-US")} units`
                : ""
            }
            change={null}
            tone="emerald"
            icon={MdInventory2}
            values={topProductDaily.map((day) => day.sales)}
            id="top-sale-spark-top-product"
          />
          <MetricCard
            title="Total Sales"
            value={formatMoney(currentSummary.sales)}
            change={getChange(currentSummary.sales, previousSummary.sales)}
            tone="cyan"
            icon={MdAttachMoney}
            values={currentDaily.map((day) => day.sales)}
            id="top-sale-spark-total-sales"
          />
          <MetricCard
            title="Units Sold"
            value={`${currentSummary.quantity.toLocaleString("en-US")} units`}
            change={getChange(currentSummary.quantity, previousSummary.quantity)}
            tone="violet"
            icon={MdReceiptLong}
            values={currentDaily.map((day) => day.quantity)}
            id="top-sale-spark-units"
          />
          <MetricCard
            title="Average Order Value"
            value={formatMoney(averageOrderValue)}
            change={getChange(averageOrderValue, previousAverageOrderValue)}
            tone="coral"
            icon={MdTrendingUp}
            values={currentDaily.map((day) => day.sales)}
            id="top-sale-spark-average"
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Top sales filters">
          <div className="sale-summary-filter-inputs">
            <div className="sale-summary-date-range">
              <MdCalendarToday className="sale-summary-date-ico" />
              <Input
                type="date"
                aria-label="Start date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <span className="sale-summary-date-separator">to</span>
              <Input
                type="date"
                aria-label="End date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
            <Select
              aria-label="Category"
              value={selectedCategoryId ?? ""}
              onChange={(value) => setSelectedCategoryId(value === "" ? null : value)}
              options={categoryOptions}
            />
            <Select
              aria-label="Brand"
              value={selectedBrand ?? ""}
              onChange={(value) => setSelectedBrand(value === "" ? null : value)}
              options={brandOptions}
            />
            <Button
              className="sale-summary-reset-btn"
              onClick={() => applyPreset("14days")}
              loading={loading}
            >
              Reset
            </Button>
            <Button
              type="primary"
              className="sale-summary-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Apply
            </Button>
          </div>
          <div className="sale-summary-presets">
            <button type="button" className={activePreset === "today" ? "is-active" : ""} onClick={() => applyPreset("today")}>Today</button>
            <button type="button" className={activePreset === "yesterday" ? "is-active" : ""} onClick={() => applyPreset("yesterday")}>Yesterday</button>
            <button type="button" className={activePreset === "7days" ? "is-active" : ""} onClick={() => applyPreset("7days")}>Last 7 Days</button>
            <button type="button" className={activePreset === "14days" ? "is-active" : ""} onClick={() => applyPreset("14days")}>Last 14 Days</button>
          </div>
        </section>

        <section className="top-sale-analytics-grid">
          <section className="sale-summary-trend-panel">
            <div className="sale-summary-panel-heading">
              <div>
                <h2>Top Products by Sales Amount</h2>
                <p>Top 7 products ranked by revenue for the selected period</p>
              </div>
              <div className="sale-summary-chart-actions top-sale-chart-actions">
                <span><i className="is-sales" /> Sales amount</span>
                <span><i className="is-quantity" /> Units sold</span>
                <Dropdown menu={exportMenu} trigger={["click"]}>
                  <Button icon={<MdDownload />}>Export</Button>
                </Dropdown>
              </div>
            </div>
            {loading ? (
              <div className="sale-summary-chart-placeholder">Loading top sales...</div>
            ) : topSeven.length ? (
              <TopProductsBarChart items={topSeven} />
            ) : (
              <div className="sale-summary-chart-placeholder">
                No sales found for this period
              </div>
            )}
          </section>

          <TopProductsDonutCard
            items={currentRows}
            totalSales={currentSummary.sales}
          />
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Top Products Breakdown</h2>
            <span>{currentRows.length.toLocaleString("en-US")} products</span>
          </div>
          <Table
            columns={columns}
            dataSource={tableData}
            rowKey="key"
            loading={loading}
            scroll={{ x: 900 }}
            pagination={{ pageSize: 7, showSizeChanger: false, showQuickJumper: false }}
            locale={{ emptyText: "No sales found for this period" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default ReportTopSaleSummary;
