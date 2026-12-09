import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Input, message, Select, Space, Table } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./ReportSaleSummaryPage.css";

const getToday = () => {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const getMonthStart = () => `${getToday().slice(0, 7)}-01`;

const getDateKey = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatChartDate = (value) => {
  const [year, month, day] = value.split("-");
  return `${month}/${day}/${year}`;
};

const chartOptions = {
  colors: ["#198754"],
  curveType: "function",
  lineWidth: 3,
  pointSize: 5,
  areaOpacity: 0.12,
  legend: { position: "bottom" },
  backgroundColor: "transparent",
  hAxis: {
    textStyle: { color: "#475467", fontSize: 12 },
    baselineColor: "#D0D5DD",
    slantedText: false,
  },
  vAxis: {
    minValue: 0,
    viewWindow: { min: 0 },
    gridlines: { count: 6, color: "#E5E7EB" },
    minorGridlines: { count: 0 },
    textStyle: { color: "#475467" },
    baselineColor: "#D0D5DD",
  },
  chartArea: { left: 64, top: 24, right: 40, bottom: 56, height: "78%" },
};

const loadOrders = async (startDate, endDate) => {
  const response = await request("order", "GET", {
    start_date: startDate,
    end_date: endDate,
  });
  if (!response || !Array.isArray(response.list)) {
    message.error(response?.error || "Could not load the sales summary.");
    return null;
  }
  return response.list;
};

const initialStartDate = getMonthStart();
const initialEndDate = getToday();

function ReportSaleSummaryPage() {
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [appliedCategoryId, setAppliedCategoryId] = useState(null);
  const [appliedBrand, setAppliedBrand] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrders(initialStartDate, initialEndDate),
      request("config", "get"),
    ]).then(([list, config]) => {
      if (!active) return;
      if (list) setOrders(list);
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

  const dailySummary = useMemo(() => {
    const byDate = new Map();
    const hasProductFilter =
      appliedCategoryId !== null || Boolean(appliedBrand);

    orders.forEach((order) => {
      const date = getDateKey(order.create_at);
      if (!date) return;

      const items = Array.isArray(order.items) ? order.items : [];
      const matchingItems = items.filter((item) => {
        const matchesCategory =
          appliedCategoryId === null ||
          Number(item.category_id) === appliedCategoryId;
        const matchesBrand =
          !appliedBrand ||
          String(item.brand ?? "").toLowerCase() === appliedBrand.toLowerCase();
        return matchesCategory && matchesBrand;
      });
      if (hasProductFilter && matchingItems.length === 0) return;

      const summary = byDate.get(date) || {
        date,
        quantity: 0,
        sales: 0,
      };
      summary.quantity += (hasProductFilter ? matchingItems : items).reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0
      );
      summary.sales += hasProductFilter
        ? matchingItems.reduce(
            (total, item) => total + (Number(item.total) || 0),
            0
          )
        : Number(order.total_amount) || 0;
      byDate.set(date, summary);
    });

    return Array.from(byDate.values()).sort((first, second) =>
      second.date.localeCompare(first.date)
    );
  }, [orders, appliedCategoryId, appliedBrand]);

  const chartData = useMemo(
    () => [
      ["Date", "Sale"],
      ...dailySummary
        .slice()
        .reverse()
        .map((day) => [formatChartDate(day.date), day.sales]),
    ],
    [dailySummary]
  );

  const tableColumns = [
    {
      title: "Group By Day",
      dataIndex: "date",
      key: "date",
      render: formatChartDate,
    },
    {
      title: "Sale Quantity",
      dataIndex: "quantity",
      key: "quantity",
      align: "center",
    },
    {
      title: "Sale Amount",
      dataIndex: "sales",
      key: "sales",
      align: "right",
      render: (value) =>
        `$${Number(value).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
    },
  ];

  const applyFilter = async () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }

    setLoading(true);
    try {
      const list = await loadOrders(startDate, endDate);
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
      const list = await loadOrders("", "");
      if (list) setOrders(list);
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar sale-summary-toolbar">
        <PageListHeading
          title="Sale Summary"
          count={dailySummary.length}
          singular="Day"
          plural="Days"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="sale-summary-filters">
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
            <Button onClick={resetFilters} loading={loading}>
              Reset
            </Button>
            <Button
              type="primary"
              className="sale-summary-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>
      <div className="sale-summary-content">
        {loading ? (
          <div className="sale-summary-chart-placeholder">Loading sales summary...</div>
        ) : chartData.length > 1 ? (
          <Chart
            chartType="AreaChart"
            width="100%"
            height="440px"
            data={chartData}
            options={chartOptions}
          />
        ) : (
          <div className="sale-summary-chart-placeholder">
            No sales found for this period
          </div>
        )}
        <div className="sale-summary-table">
          <Table
            columns={tableColumns}
            dataSource={dailySummary.slice().reverse()}
            rowKey="date"
            pagination={false}
            scroll={{ x: 480 }}
            loading={loading}
            locale={{ emptyText: "No sales found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ReportSaleSummaryPage;