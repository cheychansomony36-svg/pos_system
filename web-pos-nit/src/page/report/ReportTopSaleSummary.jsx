import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Dropdown, Image, Input, message, Select, Table } from "antd";
import {
  MdAttachMoney,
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

const formatMoney = (value) => `$${Number(value || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = configStore.getState().baseUrl;
  return `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`;
};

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
  const days = Math.round(
    (parseDateKey(endDate) - parseDateKey(startDate)) / DAY_MS
  ) + 1;
  return {
    startDate: shiftDate(startDate, -days),
    endDate: shiftDate(endDate, -days),
  };
};

const getChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const loadOrders = async (range, notify = true) => {
  const response = await request("order", "GET", {
    start_date: range.startDate,
    end_date: range.endDate,
  });
  if (!response || response.error || !Array.isArray(response.list)) {
    if (notify) message.error(response?.error || "Could not load top sales.");
    return null;
  }
  return response.list;
};

const loadProducts = async () => {
  const response = await request("product", "GET");
  if (!response || response.error || !Array.isArray(response.list)) {
    message.error(response?.error || "Could not load products.");
    return null;
  }
  return response.list;
};

const getProductKey = (item, product) =>
  item.product_id !== undefined && item.product_id !== null
    ? `id:${item.product_id}`
    : `name:${String(item.name || product?.name || "Unnamed Product").trim().toLowerCase()}`;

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
  return item.total !== null && item.total !== undefined && Number.isFinite(total)
    ? total
    : quantity * (Number(item.price) || 0);
};

const summarizeProducts = (orders, productMap, categoryId, brand) => {
  const grouped = new Map();
  const matchingOrderIds = new Set();

  orders.forEach((order) => {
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
      matchingOrderIds.add(String(order.id ?? order.order_no ?? order.create_at));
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

const summarizeDaily = (orders, productMap, range, categoryId, brand, productKey = null) => {
  const daily = new Map();
  for (
    let date = range.startDate;
    date <= range.endDate;
    date = shiftDate(date, 1)
  ) {
    daily.set(date, { sales: 0, quantity: 0 });
  }

  orders.forEach((order) => {
    const date = getDateKey(order.create_at);
    const row = daily.get(date);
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

  return [...daily.values()];
};

function Sparkline({ values, color }) {
  const points = values.length ? values : [0, 0];
  const min = Math.min(...points, 0);
  const max = Math.max(...points, 0);
  const spread = max - min || 1;
  const path = points.map((value, index) => {
    const x = points.length === 1 ? 2 : 2 + (index / (points.length - 1)) * 54;
    const y = 24 - ((value - min) / spread) * 20;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");
  return (
    <svg className="sale-summary-sparkline" viewBox="0 0 58 28" aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MetricCard({ title, value, detail, change, color, tint, icon: Icon, sparkValues }) {
  return (
    <article className="sale-summary-metric" style={{ "--metric-color": color, "--metric-tint": tint }}>
      <div className="sale-summary-metric-top">
        <span>{title}</span>
        <span className="sale-summary-metric-icon"><Icon /></span>
      </div>
      <div className="sale-summary-metric-bottom">
        <div className="top-sale-card-value">
          <strong>{value}</strong>
          {detail && <span>{detail}</span>}
        </div>
        <div className="sale-summary-metric-trend">
          {change === null ? (
            <span className="sale-summary-change-neutral">Selected period</span>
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

  useEffect(() => {
    let active = true;
    const previousRange = getPreviousRange(initialRange.startDate, initialRange.endDate);

    Promise.all([
      loadOrders(initialRange),
      loadProducts(),
      request("config", "GET"),
    ]).then(async ([current, productList, config]) => {
      if (!active) return;
      const previous = current
        ? await loadOrders(previousRange, false)
        : null;
      if (!active) return;
      if (!current || !previous || !productList) {
        if (current && !previous) message.error("Could not load the comparison period.");
        setLoading(false);
        return;
      }

      setOrders(current);
      setPreviousOrders(previous);
      setProducts(productList);
      if (config && !config.error) {
        setCategories(Array.isArray(config.category) ? config.category : []);
        setBrands(Array.isArray(config.brand) ? config.brand : []);
      } else {
        message.error(config?.error || "Could not load filter options.");
      }
      setLoading(false);
    });

    return () => { active = false; };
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
    () => summarizeProducts(previousOrders, productMap, appliedCategoryId, appliedBrand),
    [previousOrders, productMap, appliedCategoryId, appliedBrand]
  );
  const currentRows = currentSummary.products.map((item) => ({
    ...item,
    revenueShare: currentSummary.sales ? (item.sales / currentSummary.sales) * 100 : 0,
  }));
  const topSeven = currentRows.slice(0, 7);
  const topProduct = currentRows[0];
  const currentDaily = useMemo(
    () => summarizeDaily(orders, productMap, appliedRange, appliedCategoryId, appliedBrand),
    [orders, productMap, appliedRange, appliedCategoryId, appliedBrand]
  );
  const topProductDaily = useMemo(
    () => topProduct
      ? summarizeDaily(orders, productMap, appliedRange, appliedCategoryId, appliedBrand, topProduct.key)
      : currentDaily,
    [orders, productMap, appliedRange, appliedCategoryId, appliedBrand, topProduct, currentDaily]
  );
  const rangeLabel = `${currentRows.length} Products (${formatDate(appliedRange.startDate, { month: "short", day: "2-digit" })} – ${formatDate(appliedRange.endDate, { month: "short", day: "2-digit", year: "numeric" })})`;
  const averageOrderValue = currentSummary.orderCount
    ? currentSummary.sales / currentSummary.orderCount
    : 0;
  const previousAverageOrderValue = previousSummary.orderCount
    ? previousSummary.sales / previousSummary.orderCount
    : 0;

  const chartData = useMemo(() => [
    ["Product", "Sale Amount ($)", { role: "annotation" }],
    ...topSeven.slice().reverse().map((item) => [
      item.name,
      item.sales,
      `${formatMoney(item.sales)} (${item.quantity.toLocaleString("en-US")} units)`,
    ]),
  ], [topSeven]);

  const chartOptions = {
    bars: "horizontal",
    colors: ["#2ca780"],
    legend: { position: "none" },
    backgroundColor: "transparent",
    chartArea: { left: 140, top: 8, right: 112, bottom: 30, width: "90%", height: "84%" },
    hAxis: {
      minValue: 0,
      format: "$#,##0",
      textStyle: { color: "#667085", fontSize: 10 },
      baselineColor: "#e1e5eb",
      gridlines: { color: "#e7eaf0" },
    },
    vAxis: { textStyle: { color: "#596372", fontSize: 10 } },
    bar: { groupWidth: "62%" },
    annotations: {
      alwaysOutside: true,
      textStyle: { color: "#245f4c", fontSize: 10, bold: true },
    },
    tooltip: { textStyle: { fontSize: 11 } },
  };

  const loadRange = async (range, categoryId, brand) => {
    const previousRange = getPreviousRange(range.startDate, range.endDate);
    setLoading(true);
    const current = await loadOrders(range);
    const previous = current ? await loadOrders(previousRange, false) : null;
    if (!current || !previous) {
      if (current && !previous) message.error("Could not load the comparison period.");
    } else {
      setOrders(current);
      setPreviousOrders(previous);
      setAppliedRange(range);
      setAppliedCategoryId(categoryId);
      setAppliedBrand(brand);
    }
    setLoading(false);
  };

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

  const tableData = currentRows.map((item) => ({
    ...item,
    category: categories.find((category) => Number(category.id) === Number(item.categoryId))?.name || "—",
  }));
  const columns = [
    {
      title: "Rank",
      dataIndex: "rank",
      key: "rank",
      render: (rank) => <span className="top-sale-rank">#{rank}</span>,
      width: 70,
    },
    {
      title: "Product",
      dataIndex: "name",
      key: "name",
      render: (name, item) => (
        <div className="top-sale-product">
          {item.image ? (
            <Image src={getImageUrl(item.image)} alt={name} width={34} height={34} className="top-sale-product-image" preview />
          ) : (
            <span className="top-sale-product-placeholder"><PictureOutlined /></span>
          )}
          <span>{name}</span>
        </div>
      ),
    },
    { title: "Category", dataIndex: "category", key: "category" },
    { title: "Brand", dataIndex: "brand", key: "brand", render: (value) => value || "—" },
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
      render: (value) => <span className="top-sale-share">{value.toFixed(1)}%</span>,
    },
  ];

  const exportCsv = () => {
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
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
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
      headStyles: { fillColor: [39, 157, 119] },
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
    { label: "Category: All Categories", value: "" },
    ...categories.map((category) => ({ label: category.name, value: Number(category.id) })),
  ];
  const brandOptions = [
    { label: "Brand: All Brands", value: "" },
    ...brands.map((brand) => ({ label: brand.name, value: brand.name })),
  ];

  return (
    <MainPage>
      <div className="sale-summary-page top-sale-page">
        <div className="sale-summary-heading">
          <div className="sale-summary-breadcrumb">Home <span>/</span> Top Sale</div>
          <div className="sale-summary-title-row">
            <h1>Top Sales</h1>
            <span className="sale-summary-range-chip">Total: {rangeLabel}</span>
          </div>
        </div>

        <section className="sale-summary-metrics top-sale-metrics" aria-label="Top sales overview">
          <MetricCard
            title="Top Product"
            value={topProduct?.name || "No sales yet"}
            detail={topProduct ? `${formatMoney(topProduct.sales)} • ${topProduct.quantity.toLocaleString("en-US")} units` : ""}
            change={null}
            color="#2b9b79"
            tint="#e8f7f1"
            icon={MdInventory2}
            sparkValues={topProductDaily.map((day) => day.sales)}
          />
          <MetricCard
            title="Total Top Sales"
            value={formatMoney(currentSummary.sales)}
            change={getChange(currentSummary.sales, previousSummary.sales)}
            color="#339eaa"
            tint="#e8f8f8"
            icon={MdAttachMoney}
            sparkValues={currentDaily.map((day) => day.sales)}
          />
          <MetricCard
            title="Total Units Sold"
            value={`${currentSummary.quantity.toLocaleString("en-US")} units`}
            change={getChange(currentSummary.quantity, previousSummary.quantity)}
            color="#2b9b79"
            tint="#e8f7f1"
            icon={MdReceiptLong}
            sparkValues={currentDaily.map((day) => day.quantity)}
          />
          <MetricCard
            title="Average Order Value"
            value={formatMoney(averageOrderValue)}
            change={getChange(averageOrderValue, previousAverageOrderValue)}
            color="#8252bb"
            tint="#f5edff"
            icon={MdTrendingUp}
            sparkValues={currentDaily.map((day) => day.sales)}
          />
        </section>

        <section className="sale-summary-filter-bar" aria-label="Top sales filters">
          <div className="sale-summary-filter-inputs">
            <Input type="date" aria-label="Start date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
            <span className="sale-summary-date-separator">to</span>
            <Input type="date" aria-label="End date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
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
            <Button onClick={() => applyPreset("14days")} loading={loading}>Reset</Button>
            <Button type="primary" className="sale-summary-filter-button" onClick={applyFilter} loading={loading}>Filter</Button>
          </div>
          <div className="sale-summary-presets">
            <button type="button" className={activePreset === "today" ? "is-active" : ""} onClick={() => applyPreset("today")}>Today</button>
            <button type="button" className={activePreset === "yesterday" ? "is-active" : ""} onClick={() => applyPreset("yesterday")}>Yesterday</button>
            <button type="button" className={activePreset === "7days" ? "is-active" : ""} onClick={() => applyPreset("7days")}>Last 7 Days</button>
            <button type="button" className={activePreset === "14days" ? "is-active" : ""} onClick={() => applyPreset("14days")}>Last 14 Days</button>
          </div>
        </section>

        <section className="sale-summary-trend-panel">
          <div className="sale-summary-panel-heading">
            <div>
              <h2>Top Products by Sales Amount</h2>
              <p>Top 7 selling items ranked by total revenue ({formatDate(appliedRange.startDate, { month: "short", day: "2-digit" })} – {formatDate(appliedRange.endDate, { month: "short", day: "2-digit", year: "numeric" })})</p>
            </div>
            <div className="sale-summary-chart-actions top-sale-chart-actions">
              <span><i className="is-sales" /> Sale Amount ($)</span>
              <span><i className="is-quantity" /> Sale Quantity</span>
              <Dropdown menu={exportMenu} trigger={["click"]}>
                <Button icon={<MdDownload />}>Export CSV/PDF</Button>
              </Dropdown>
            </div>
          </div>
          {loading ? (
            <div className="sale-summary-chart-placeholder">Loading top sales...</div>
          ) : topSeven.length ? (
            <div className="top-sale-chart">
              <Chart chartType="BarChart" width="100%" height="100%" data={chartData} options={chartOptions} />
            </div>
          ) : (
            <div className="sale-summary-chart-placeholder">No sales found for this period</div>
          )}
        </section>

        <section className="sale-summary-breakdown-panel">
          <div className="sale-summary-breakdown-heading">
            <h2>Top Products Breakdown Table</h2>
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
