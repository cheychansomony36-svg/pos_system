import { useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Input, Select, Table, Tag, message } from "antd";
import {
  MdDownload,
  MdErrorOutline,
  MdInventory2,
  MdSearch,
  MdTrendingUp,
  MdWarningAmber,
} from "react-icons/md";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./StockReportPage.css";

const LOW_STOCK_THRESHOLD = 5;
const PAGE_SIZE = 8;

const formatAmount = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getStockStatus = (quantity) => {
  if (quantity <= 0) return "out";
  if (quantity <= LOW_STOCK_THRESHOLD) return "low";
  return "available";
};

const getStatusLabel = (product) => {
  const quantity = Number(product.qty) || 0;
  const status = getStockStatus(quantity);
  if (status === "out") return "Out of Stock";
  if (status === "low") return `Low: ${quantity}`;
  return "In Stock";
};

const getStockValue = (product) =>
  (Number(product.qty) || 0) * (Number(product.price) || 0);

const csvValue = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

function Sparkline({ values, id }) {
  const raw = values.length > 1 ? values : [0, ...(values.length ? values : [0]), 0];
  const series = raw.slice(-14);
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 0);
  const span = max - min;
  const coords = series.map((value, index) => {
    const x = series.length === 1 ? 2 : 2 + (index / (series.length - 1)) * 84;
    const y = span === 0 ? 28 : 30 - ((value - min) / span) * 23;
    return { x, y };
  });
  const path = coords
    .map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const last = coords[coords.length - 1];

  return (
    <svg className="stock-report-sparkline" viewBox="0 0 90 36" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <path d={`${path} L ${last.x.toFixed(1)} 34 L ${coords[0].x.toFixed(1)} 34 Z`} fill={`url(#${id})`} />
      <path
        d={path}
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StockMetricCard({ title, value, note, icon: Icon, tone, values, currency = false }) {
  return (
    <article className={`stock-report-metric stock-report-metric-${tone}`}>
      <div className="stock-report-metric-heading">
        <span>{title}</span>
        <span className="stock-report-metric-icon"><Icon /></span>
      </div>
      <div className="stock-report-metric-main">
        <strong>{currency ? formatAmount(value) : Number(value || 0).toLocaleString("en-US")}</strong>
        <Sparkline values={values} id={`stock-spark-${tone}`} />
      </div>
      <p>{note}</p>
    </article>
  );
}

function StockReportPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [brand, setBrand] = useState(null);
  const [stockStatus, setStockStatus] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    categoryId: null,
    brand: null,
    stockStatus: null,
  });

  useEffect(() => {
    let active = true;

    Promise.all([request("product", "get"), request("config", "get")])
      .then(([productResponse, config]) => {
        if (!active) return;
        if (productResponse?.error || !Array.isArray(productResponse?.list)) {
          message.error(productResponse?.error || "Could not load stock data.");
        } else {
          setProducts(productResponse.list);
        }

        if (config && !config.error) {
          setCategories(Array.isArray(config.category) ? config.category : []);
          setBrands(Array.isArray(config.brand) ? config.brand : []);
        } else {
          message.error(config?.error || "Could not load stock filter options.");
        }
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        message.error(error?.message || "Could not load stock report.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const keyword = appliedFilters.searchText.trim().toLowerCase();

    return products.filter((product) => {
      const quantity = Number(product.qty) || 0;
      const matchesSearch =
        !keyword ||
        [product.name, product.barcode, product.brand, product.category_name].some((value) =>
          String(value || "").toLowerCase().includes(keyword)
        );
      const matchesCategory =
        appliedFilters.categoryId === null ||
        Number(product.category_id) === appliedFilters.categoryId;
      const matchesBrand =
        !appliedFilters.brand ||
        String(product.brand || "").toLowerCase() === appliedFilters.brand.toLowerCase();
      const matchesStatus =
        !appliedFilters.stockStatus || getStockStatus(quantity) === appliedFilters.stockStatus;

      return matchesSearch && matchesCategory && matchesBrand && matchesStatus;
    });
  }, [products, appliedFilters]);

  const summary = useMemo(
    () =>
      filteredProducts.reduce(
        (totals, product) => {
          const quantity = Number(product.qty) || 0;
          totals.stockValue += getStockValue(product);
          if (quantity <= 0) totals.outOfStock += 1;
          else if (quantity <= LOW_STOCK_THRESHOLD) totals.lowStock += 1;
          return totals;
        },
        { totalProducts: filteredProducts.length, lowStock: 0, outOfStock: 0, stockValue: 0 }
      ),
    [filteredProducts]
  );

  const applyFilters = () => {
    setCurrentPage(1);
    setAppliedFilters({ searchText, categoryId, brand, stockStatus });
  };

  const resetFilters = () => {
    setSearchText("");
    setCategoryId(null);
    setBrand(null);
    setStockStatus(null);
    setCurrentPage(1);
    setAppliedFilters({
      searchText: "",
      categoryId: null,
      brand: null,
      stockStatus: null,
    });
  };

  const chooseStatus = (status) => {
    setStockStatus(status);
    setCurrentPage(1);
    setAppliedFilters({ ...appliedFilters, stockStatus: status });
  };

  const columns = [
    {
      title: "Barcode",
      dataIndex: "barcode",
      key: "barcode",
      width: 130,
      render: (value) => value || "—",
    },
    {
      title: "Product",
      dataIndex: "name",
      key: "name",
      render: (value) => <span className="stock-report-product-name">{value || "—"}</span>,
    },
    {
      title: "Category",
      dataIndex: "category_name",
      key: "category_name",
      render: (value) => value || "—",
    },
    { title: "Brand", dataIndex: "brand", key: "brand", render: (value) => value || "—" },
    {
      title: "Quantity",
      dataIndex: "qty",
      key: "qty",
      align: "right",
      width: 110,
      render: (value) => (Number(value) || 0).toLocaleString("en-US"),
      sorter: (first, second) => (Number(first.qty) || 0) - (Number(second.qty) || 0),
    },
    {
      title: "Unit Price",
      dataIndex: "price",
      key: "price",
      align: "right",
      width: 130,
      render: formatAmount,
    },
    {
      title: "Stock Value",
      key: "stock_value",
      align: "right",
      width: 140,
      render: (_, product) => formatAmount(getStockValue(product)),
    },
    {
      title: "Status",
      key: "status",
      width: 140,
      render: (_, product) => (
        <Tag className={`stock-status-tag stock-status-${getStockStatus(Number(product.qty) || 0)}`}>
          {getStatusLabel(product)}
        </Tag>
      ),
    },
  ];

  const exportCsv = () => {
    const rows = [
      ["Barcode", "Product Name", "Category", "Brand", "Quantity", "Price", "Stock Value", "Status"],
      ...filteredProducts.map((product) => [
        product.barcode || "",
        product.name || "",
        product.category_name || "",
        product.brand || "",
        Number(product.qty) || 0,
        (Number(product.price) || 0).toFixed(2),
        getStockValue(product).toFixed(2),
        getStatusLabel(product),
      ]),
    ];
    const blob = new Blob(
      [rows.map((row) => row.map(csvValue).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8;" }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stock-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!filteredProducts.length) {
      message.info("There are no stock items to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Stock Report", 40, 40);
    doc.setFontSize(9);
    doc.text(`${filteredProducts.length} products · Stock value ${formatAmount(summary.stockValue)}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Barcode", "Product Name", "Category", "Brand", "Quantity", "Price", "Stock Value", "Status"]],
      body: filteredProducts.map((product) => [
        product.barcode || "—",
        product.name || "—",
        product.category_name || "—",
        product.brand || "—",
        (Number(product.qty) || 0).toLocaleString("en-US"),
        formatAmount(product.price),
        formatAmount(getStockValue(product)),
        getStatusLabel(product),
      ]),
      styles: { fontSize: 8, cellPadding: 6 },
      headStyles: { fillColor: [13, 148, 136] },
    });
    doc.save("stock-report.pdf");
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
    ...categories.map((category) => ({ label: category.name, value: Number(category.id) })),
  ];
  const brandOptions = [
    { label: "All Brands", value: "" },
    ...brands.map((item) => ({ label: item.name, value: item.name })),
  ];
  const statusOptions = [
    { label: "All Statuses", value: "" },
    { label: "Low Stock", value: "low" },
    { label: "Out of Stock", value: "out" },
    { label: "In Stock", value: "available" },
  ];
  const visibleStart = filteredProducts.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const visibleEnd = Math.min(currentPage * PAGE_SIZE, filteredProducts.length);

  return (
    <MainPage>
      <div className="stock-report-page">
        <header className="stock-report-heading">
          <div>
            <span className="stock-report-eyebrow">INVENTORY OVERVIEW</span>
            <h1>Stock Report</h1>
            <p>Monitor product availability and inventory value at a glance.</p>
          </div>
          <Dropdown menu={exportMenu} trigger={["click"]}>
            <Button className="stock-report-export-button" icon={<MdDownload />}>Export Report</Button>
          </Dropdown>
        </header>

        <section className="stock-report-summary" aria-label="Stock overview">
          <StockMetricCard
            title="Total Products"
            value={summary.totalProducts}
            note="Products in current view"
            icon={MdTrendingUp}
            tone="green"
            values={filteredProducts.map((product) => Number(product.qty) || 0)}
          />
          <StockMetricCard
            title="Low Stock"
            value={summary.lowStock}
            note={`At or below ${LOW_STOCK_THRESHOLD} units`}
            icon={MdWarningAmber}
            tone="amber"
            values={filteredProducts.filter((product) => getStockStatus(Number(product.qty) || 0) === "low").map((product) => Number(product.qty) || 0)}
          />
          <StockMetricCard
            title="Out of Stock"
            value={summary.outOfStock}
            note="Items that need restocking"
            icon={MdErrorOutline}
            tone="red"
            values={filteredProducts.filter((product) => getStockStatus(Number(product.qty) || 0) === "out").map((product) => Number(product.qty) || 0)}
          />
          <StockMetricCard
            title="Inventory Value"
            value={summary.stockValue}
            note="Quantity × unit price"
            icon={MdInventory2}
            tone="purple"
            currency
            values={filteredProducts.map(getStockValue).sort((a, b) => a - b)}
          />
        </section>

        <section className="stock-report-filter-panel" aria-label="Stock report filters">
          <div className="stock-report-filter-title">
            <div>
              <h2>Find products</h2>
              <p>Refine this report by name, category, brand, or stock level.</p>
            </div>
            <div className="stock-report-quick-filters" aria-label="Filter by stock status">
              {[
                { label: "All", value: null },
                { label: "Low stock", value: "low" },
                { label: "Out of stock", value: "out" },
                { label: "In stock", value: "available" },
              ].map((item) => (
                <button
                  type="button"
                  key={item.label}
                  className={appliedFilters.stockStatus === item.value ? "is-active" : ""}
                  onClick={() => chooseStatus(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="stock-report-filter-fields">
            <label>
              <span>Search</span>
              <Input
                allowClear
                aria-label="Search stock"
                placeholder="Product name or barcode"
                prefix={<MdSearch />}
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onPressEnter={applyFilters}
              />
            </label>
            <label>
              <span>Category</span>
              <Select
                aria-label="Category"
                value={categoryId ?? ""}
                onChange={(value) => setCategoryId(value === "" ? null : value)}
                options={categoryOptions}
              />
            </label>
            <label>
              <span>Brand</span>
              <Select
                aria-label="Brand"
                value={brand ?? ""}
                onChange={(value) => setBrand(value === "" ? null : value)}
                options={brandOptions}
              />
            </label>
            <label>
              <span>Stock Status</span>
              <Select
                aria-label="Stock status"
                value={stockStatus ?? ""}
                onChange={(value) => setStockStatus(value || null)}
                options={statusOptions}
              />
            </label>
            <div className="stock-report-filter-buttons">
              <Button onClick={resetFilters}>Reset</Button>
              <Button type="primary" onClick={applyFilters} loading={loading}>Apply filters</Button>
            </div>
          </div>
        </section>

        <section className="stock-report-table-panel">
          <div className="stock-report-table-heading">
            <div>
              <h2>Inventory Breakdown</h2>
              <p>Detailed quantities, pricing, and stock status for each product.</p>
            </div>
            <span className="stock-report-result-count">
              {visibleStart}–{visibleEnd} of {filteredProducts.length} products
            </span>
          </div>
          <Table
            columns={columns}
            dataSource={filteredProducts}
            rowKey={(product) => product.id}
            loading={loading}
            pagination={{
              current: currentPage,
              pageSize: PAGE_SIZE,
              total: filteredProducts.length,
              showSizeChanger: false,
              showQuickJumper: false,
              onChange: setCurrentPage,
            }}
            scroll={{ x: 1000 }}
            locale={{ emptyText: "No stock data found" }}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default StockReportPage;