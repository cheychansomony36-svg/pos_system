import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Input, message, Select, Space, Table } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./ReportPurchaseSummaryPage.css";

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

const formatDate = (value) => {
  const [year, month, day] = value.split("-");
  return `${month}/${day}/${year}`;
};

const formatAmount = (value) =>
  `$${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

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
  chartArea: { left: 64, top: 24, right: 100, bottom: 56, height: "78%" },
};

const loadPurchases = async () => {
  const response = await request("purchase", "GET");
  if (!response || response.error) {
    message.error(response?.error || "Could not load purchase summary.");
    return null;
  }
  if (!Array.isArray(response.list)) {
    message.error("The purchase list response is invalid.");
    return null;
  }
  return response.list;
};

const initialStartDate = getMonthStart();
const initialEndDate = getToday();

function ReportPurchaseSummaryPage() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: initialStartDate,
    endDate: initialEndDate,
    supplier: null,
    status: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([loadPurchases(), request("config", "GET")]).then(
      ([purchaseList, config]) => {
        if (!active) return;
        if (purchaseList) setPurchases(purchaseList);
        if (config && !config.error) {
          setSuppliers(Array.isArray(config.supplier) ? config.supplier : []);
          setStatuses(
            Array.isArray(config.purchase_status) ? config.purchase_status : []
          );
        } else {
          message.error(config?.error || "Could not load purchase filters.");
        }
        setLoading(false);
      }
    );

    return () => {
      active = false;
    };
  }, []);

  const dailySummary = useMemo(() => {
    const byDate = new Map();

    purchases.forEach((purchase) => {
      const date = getDateKey(purchase.create_at);
      if (
        !date ||
        (appliedFilters.startDate && date < appliedFilters.startDate) ||
        (appliedFilters.endDate && date > appliedFilters.endDate) ||
        (appliedFilters.supplier !== null &&
          Number(purchase.supplier_id) !== appliedFilters.supplier) ||
        (appliedFilters.status &&
          purchase.status !== appliedFilters.status)
      ) {
        return;
      }

      const summary = byDate.get(date) || {
        date,
        purchaseCount: 0,
        quantity: 0,
        amount: 0,
      };
      summary.purchaseCount += 1;
      summary.quantity += Number(purchase.product_qty) || 0;
      summary.amount += Number(purchase.total_amount) || 0;
      byDate.set(date, summary);
    });

    return Array.from(byDate.values()).sort((first, second) =>
      second.date.localeCompare(first.date)
    );
  }, [purchases, appliedFilters]);

  const chartData = useMemo(() => {
    const days = dailySummary.slice().reverse();
    if (days.length === 0) return [["Date", "Purchase"]];
    const amountByDate = new Map(days.map((day) => [day.date, day.amount]));
    const chartDays = [];
    const firstDate = appliedFilters.startDate || days[0].date;
    const lastDate =
      appliedFilters.endDate || days[days.length - 1].date;
    const date = new Date(`${firstDate}T00:00:00Z`);
    const finalDate = new Date(`${lastDate}T00:00:00Z`);

    while (date <= finalDate) {
      const dateKey = date.toISOString().slice(0, 10);
      chartDays.push([formatDate(dateKey), amountByDate.get(dateKey) ?? 0]);
      date.setUTCDate(date.getUTCDate() + 1);
    }

    return [["Date", "Purchase"], ...chartDays];
  }, [dailySummary, appliedFilters.startDate, appliedFilters.endDate]);

  const tableColumns = [
    {
      title: "Group By Day",
      dataIndex: "date",
      key: "date",
      render: formatDate,
    },
    {
      title: "Purchase Count",
      dataIndex: "purchaseCount",
      key: "purchaseCount",
      align: "center",
    },
    {
      title: "Purchase Quantity",
      dataIndex: "quantity",
      key: "quantity",
      align: "center",
    },
    {
      title: "Purchase Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: formatAmount,
    },
  ];

  const applyFilter = () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }

    setAppliedFilters({
      startDate,
      endDate,
      supplier: selectedSupplier,
      status: selectedStatus,
    });
  };

  const resetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSelectedSupplier(null);
    setSelectedStatus(null);
    setAppliedFilters({
      startDate: "",
      endDate: "",
      supplier: null,
      status: null,
    });
  };

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar purchase-summary-toolbar">
        <PageListHeading
          title="Purchase Summary"
          count={dailySummary.length}
          singular="Day"
          plural="Days"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="purchase-summary-filters">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <span className="purchase-summary-date-separator">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Select
              allowClear
              aria-label="Supplier"
              placeholder="Supplier"
              value={selectedSupplier ?? undefined}
              onChange={(value) => setSelectedSupplier(value ?? null)}
              options={suppliers.map((supplier) => ({
                label: supplier.name,
                value: Number(supplier.id),
              }))}
            />
            <Select
              allowClear
              aria-label="Purchase status"
              placeholder="Status"
              value={selectedStatus ?? undefined}
              onChange={(value) => setSelectedStatus(value ?? null)}
              options={statuses.map((status) => ({
                label: status.label,
                value: status.value,
              }))}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              type="primary"
              className="purchase-summary-filter-button"
              onClick={applyFilter}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>
      <div className="purchase-summary-content">
        {loading ? (
          <div className="purchase-summary-chart-placeholder">
            Loading purchase summary...
          </div>
        ) : chartData.length > 1 ? (
          <Chart
            chartType="AreaChart"
            width="100%"
            height="440px"
            data={chartData}
            options={chartOptions}
          />
        ) : (
          <div className="purchase-summary-chart-placeholder">
            No purchases found for this period
          </div>
        )}
        <div className="purchase-summary-table">
          <Table
            columns={tableColumns}
            dataSource={dailySummary.slice().reverse()}
            rowKey="date"
            pagination={false}
            scroll={{ x: 600 }}
            loading={loading}
            locale={{ emptyText: "No purchases found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ReportPurchaseSummaryPage;
