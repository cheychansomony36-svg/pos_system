import { useEffect, useMemo, useState } from "react";
import { Button, Input, Select, Space, Table, Tag, Card, Statistic, message } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./StockReportPage.css";

const loadProducts = async () => {
  const response = await request("product", "get");
  if (!response || response.error) {
    throw new Error(response?.error || "Could not load stock data.");
  }
  if (!Array.isArray(response.list)) {
    throw new Error("The product response is invalid.");
  }
  return response.list;
};

const formatAmount = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getStockStatus = (quantity) => {
  if (quantity <= 0) return "out";
  if (quantity <= 5) return "low";
  return "available";
};

function StockReportPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [brand, setBrand] = useState(null);
  const [stockStatus, setStockStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    categoryId: null,
    brand: null,
    stockStatus: null,
  });

  useEffect(() => {
    let active = true;

    Promise.all([loadProducts(), request("config", "get")])
      .then(([productList, config]) => {
        if (!active) return;
        setProducts(productList);
        if (config && !config.error) {
          setCategories(Array.isArray(config.category) ? config.category : []);
          setBrands(Array.isArray(config.brand) ? config.brand : []);
        }
      })
      .catch((error) => {
        if (active) {
          setProducts([]);
          message.error(error.message || "Could not load stock data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const keyword = appliedFilters.searchText.trim().toLowerCase();

    return products.filter((product) => {
      const quantity = Number(product.qty) || 0;
      const status = getStockStatus(quantity);
      const matchesSearch =
        !keyword ||
        [product.name, product.barcode, product.brand, product.category_name]
          .some((value) => String(value || "").toLowerCase().includes(keyword));
      const matchesCategory =
        appliedFilters.categoryId === null ||
        Number(product.category_id) === appliedFilters.categoryId;
      const matchesBrand =
        !appliedFilters.brand ||
        String(product.brand || "").toLowerCase() ===
          appliedFilters.brand.toLowerCase();
      const matchesStatus =
        !appliedFilters.stockStatus || status === appliedFilters.stockStatus;

      return matchesSearch && matchesCategory && matchesBrand && matchesStatus;
    });
  }, [products, appliedFilters]);

  const summary = useMemo(() => {
    const totals = products.reduce(
      (acc, product) => {
        const quantity = Number(product.qty) || 0;
        const price = Number(product.price) || 0;
        acc.stockValue += quantity * price;
        if (quantity <= 0) acc.outOfStock += 1;
        else if (quantity <= 5) acc.lowStock += 1;
        return acc;
      },
      { stockValue: 0, lowStock: 0, outOfStock: 0 }
    );

    return { totalProducts: products.length, ...totals };
  }, [products]);

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      categoryId,
      brand,
      stockStatus,
    });
  };

  const resetFilters = () => {
    setSearchText("");
    setCategoryId(null);
    setBrand(null);
    setStockStatus(null);
    setAppliedFilters({
      searchText: "",
      categoryId: null,
      brand: null,
      stockStatus: null,
    });
  };

  const columns = [
    {
      title: "Barcode",
      dataIndex: "barcode",
      key: "barcode",
      width: 130,
      render: (value) => value || "-",
    },
    {
      title: "Product Name",
      dataIndex: "name",
      key: "name",
      render: (value) => value || "-",
    },
    {
      title: "Category",
      dataIndex: "category_name",
      key: "category_name",
      render: (value) => value || "-",
    },
    {
      title: "Brand",
      dataIndex: "brand",
      key: "brand",
      render: (value) => value || "-",
    },
    {
      title: "Quantity",
      dataIndex: "qty",
      key: "qty",
      align: "center",
      width: 110,
      render: (value) => {
        const quantity = Number(value) || 0;
        const status = getStockStatus(quantity);
        return (
          <Tag className={`stock-status-tag stock-status-${status}`}>
            {status === "out" ? "Out" : status === "low" ? `Low: ${quantity}` : quantity}
          </Tag>
        );
      },
      sorter: (a, b) => (Number(a.qty) || 0) - (Number(b.qty) || 0),
    },
    {
      title: "Price",
      dataIndex: "price",
      key: "price",
      align: "right",
      width: 120,
      render: formatAmount,
    },
    {
      title: "Stock Value",
      key: "stock_value",
      align: "right",
      width: 140,
      render: (_, product) =>
        formatAmount((Number(product.qty) || 0) * (Number(product.price) || 0)),
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar stock-report-toolbar">
        <PageListHeading
          title="Stock Report"
          count={filteredProducts.length}
          singular="Product"
          plural="Products"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="stock-report-filters">
            <Input
              allowClear
              aria-label="Search stock"
              placeholder="Search product"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <Select
              allowClear
              aria-label="Category"
              placeholder="Category"
              value={categoryId ?? undefined}
              onChange={(value) => setCategoryId(value ?? null)}
              options={categories.map((category) => ({
                label: category.name,
                value: Number(category.id),
              }))}
            />
            <Select
              allowClear
              aria-label="Brand"
              placeholder="Brand"
              value={brand ?? undefined}
              onChange={(value) => setBrand(value ?? null)}
              options={brands.map((item) => ({
                label: item.name,
                value: item.name,
              }))}
            />
            <Select
              allowClear
              aria-label="Stock status"
              placeholder="Stock Status"
              value={stockStatus ?? undefined}
              onChange={(value) => setStockStatus(value ?? null)}
              options={[
                { label: "Available", value: "available" },
                { label: "Low Stock", value: "low" },
                { label: "Out of Stock", value: "out" },
              ]}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button type="primary" className="stock-report-filter-button" onClick={applyFilters}>
              Filter
            </Button>
          </Space>
        </div>
      </div>

      <div className="stock-report-content">
        <div className="stock-report-summary">
          <Card><Statistic title="Total Products" value={summary.totalProducts} /></Card>
          <Card><Statistic title="Low Stock" value={summary.lowStock} valueStyle={{ color: "#b54708" }} /></Card>
          <Card><Statistic title="Out of Stock" value={summary.outOfStock} valueStyle={{ color: "#d92d20" }} /></Card>
          <Card><Statistic title="Stock Value" value={summary.stockValue} precision={2} prefix="$" /></Card>
        </div>

        <div className="stock-report-table">
          <Table
            columns={columns}
            dataSource={filteredProducts}
            rowKey={(product) => product.id}
            loading={loading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No stock data found" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default StockReportPage;