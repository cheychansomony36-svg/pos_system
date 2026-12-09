import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Input, message, Select, Space, Table, Image } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./ReportTopSaleSummary.css";

const getToday = () => {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const getMonthStart = () => `${getToday().slice(0, 7)}-01`;
const formatAmount = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const chartOptions = {
  colors: ["#198754"],
  legend: { position: "none" },
  backgroundColor: "transparent",
  chartArea: { left: 170, top: 20, right: 50, bottom: 30 },
  hAxis: {
    minValue: 0,
    textStyle: { color: "#475467" },
    gridlines: { color: "#E5E7EB" },
  },
  vAxis: {
    textStyle: { color: "#475467" },
  },
  bar: { groupWidth: "55%" },
};

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = configStore.getState().baseUrl;
  return `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`;
};

const loadResponseList = async (resource, data = {}) => {
  const response = await request(resource, "get", data);
  if (!response || response.error) {
    message.error(response?.error || `Could not load ${resource}.`);
    return null;
  }
  if (!Array.isArray(response.list)) {
    message.error(`The ${resource} response is invalid.`);
    return null;
  }
  return response.list;
};

function ReportTopSaleSummary() {
  const [startDate, setStartDate] = useState(getMonthStart());
  const [endDate, setEndDate] = useState(getToday());
  const [orders, setOrders] = useState([]);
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

    Promise.all([
      loadResponseList("order", { start_date: getMonthStart(), end_date: getToday() }),
      loadResponseList("product"),
      request("config", "get"),
    ]).then(([orderList, productList, config]) => {
      if (!active) return;
      if (orderList) setOrders(orderList);
      if (productList) setProducts(productList);
      if (config && !config.error) {
        setCategories(Array.isArray(config.category) ? config.category : []);
        setBrands(Array.isArray(config.brand) ? config.brand : []);
      } else {
        message.error(config?.error || "Could not load filter options.");
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const productMap = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );

  const topProducts = useMemo(() => {
    const grouped = new Map();

    orders.forEach((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item) => {
        const product = productMap.get(String(item.product_id));
        const categoryId =
          item.category_id ?? product?.category_id ?? null;
        const brand = item.brand ?? product?.brand ?? "";

        if (
          appliedCategoryId !== null &&
          Number(categoryId) !== appliedCategoryId
        ) {
          return;
        }
        if (
          appliedBrand &&
          String(brand).trim().toLowerCase() !==
            String(appliedBrand).trim().toLowerCase()
        ) {
          return;
        }

        const quantity = Number(item.quantity ?? item.qty) || 0;
        if (quantity <= 0) return;

        const key =
          item.product_id !== undefined && item.product_id !== null
            ? `id:${item.product_id}`
            : `name:${String(item.name || "Unnamed Product").trim().toLowerCase()}`;
        const current = grouped.get(key) || {
          key,
          productId: item.product_id ?? product?.id ?? null,
          name: item.name || product?.name || "Unnamed Product",
          image: item.image || product?.image || "",
          categoryId,
          brand,
          quantity: 0,
          sales: 0,
        };

        current.quantity += quantity;
        const lineTotal = Number(item.total);
        current.sales += Number.isFinite(lineTotal)
          ? lineTotal
          : quantity * (Number(item.price) || 0);
        grouped.set(key, current);
      });
    });

    return [...grouped.values()]
      .sort((first, second) =>
        second.quantity - first.quantity ||
        second.sales - first.sales ||
        first.name.localeCompare(second.name)
      )
      .map((item, index) => ({ ...item, rank: index + 1 }));
  }, [orders, productMap, appliedCategoryId, appliedBrand]);

  const chartData = useMemo(
    () => [
      ["Product", "Sales"],
      ...topProducts
        .slice(0, 10)
        .reverse()
        .map((item) => [item.name, item.sales]),
    ],
    [topProducts]
  );

  const categoryName = (categoryId) =>
    categories.find((category) => Number(category.id) === Number(categoryId))
      ?.name || "—";

  const applyFilter = async () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }

    setLoading(true);
    try {
      const list = await loadResponseList("order", {
        start_date: startDate,
        end_date: endDate,
      });
      if (list) {
        setOrders(list);
        setAppliedCategoryId(selectedCategoryId);
        setAppliedBrand(selectedBrand);
      }
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    setStartDate("");
    setEndDate("");
    setSelectedCategoryId(null);
    setSelectedBrand(null);
    setAppliedCategoryId(null);
    setAppliedBrand(null);
    setLoading(true);
    try {
      const list = await loadResponseList("order", {
        start_date: "",
        end_date: "",
      });
      if (list) setOrders(list);
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      title: "Rank",
      dataIndex: "rank",
      key: "rank",
      align: "center",
      width: 70,
    },
    {
      title: "Product",
      dataIndex: "name",
      key: "name",
      render: (name, item) =>
        item.image ? (
          <div className="top-sale-product">
            <Image
              src={getImageUrl(item.image)}
              alt={name}
              width={44}
              height={44}
              className="top-sale-product-image"
              preview
            />
            <span>{name}</span>
          </div>
        ) : (
          <div className="top-sale-product">
            <div className="top-sale-product-placeholder">
              <PictureOutlined />
            </div>
            <span>{name}</span>
          </div>
        ),
    },
    {
      title: "Category",
      dataIndex: "categoryId",
      key: "category",
      render: (value) => categoryName(value),
    },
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
      align: "center",
      width: 130,
    },
    {
      title: "Sale Amount",
      dataIndex: "sales",
      key: "sales",
      align: "right",
      width: 150,
      render: formatAmount,
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar top-sale-toolbar">
        <PageListHeading
          title="Top Sales"
          count={topProducts.length}
          singular="Product"
          plural="Products"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="top-sale-filters">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <span className="top-sale-date-separator">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Select
              allowClear
              aria-label="Category"
              placeholder="Category"
              value={selectedCategoryId ?? undefined}
              onChange={(value) => setSelectedCategoryId(value ?? null)}
              options={categories.map((category) => ({
                label: category.name,
                value: Number(category.id),
              }))}
            />
            <Select
              allowClear
              aria-label="Brand"
              placeholder="Brand"
              value={selectedBrand ?? undefined}
              onChange={(value) => setSelectedBrand(value ?? null)}
              options={brands.map((brand) => ({
                label: brand.name,
                value: brand.name,
              }))}
            />
            <Button onClick={resetFilters} loading={loading}>Reset</Button>
            <Button
              type="primary"
              className="top-sale-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>

      <div className="top-sale-content">
        {loading ? (
          <div className="top-sale-chart-placeholder">Loading top sales...</div>
        ) : topProducts.length > 0 ? (
          <Chart
            chartType="BarChart"
            width="100%"
            height="440px"
            data={chartData}
            options={chartOptions}
          />
        ) : (
          <div className="top-sale-chart-placeholder">No sales found for this period</div>
        )}

        <div className="top-sale-table">
          <Table
            columns={columns}
            dataSource={topProducts}
            rowKey="key"
            loading={loading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No sales found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ReportTopSaleSummary;