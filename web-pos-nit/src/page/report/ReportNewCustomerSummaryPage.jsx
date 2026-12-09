import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Input, message, Select, Space, Table } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./ReportNewCustomerSummaryPage.css";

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

const loadCustomers = async () => {
  const response = await request("customer", "GET");
  if (!response || response.error) {
    message.error(response?.error || "Could not load customer summary.");
    return null;
  }
  if (!Array.isArray(response.list)) {
    message.error("The customer list response is invalid.");
    return null;
  }
  return response.list;
};

const initialStartDate = getMonthStart();
const initialEndDate = getToday();

function ReportNewCustomerSummaryPage() {
  const [customers, setCustomers] = useState([]);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [selectedType, setSelectedType] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: initialStartDate,
    endDate: initialEndDate,
    type: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadCustomers().then((list) => {
      if (!active) return;
      if (list) setCustomers(list);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const typeOptions = useMemo(
    () =>
      [...new Set(customers.map((customer) => customer.type).filter(Boolean))]
        .sort((first, second) => first.localeCompare(second))
        .map((type) => ({ label: type, value: type })),
    [customers]
  );

  const dailySummary = useMemo(() => {
    const byDate = new Map();
    const appliedType = String(appliedFilters.type ?? "").trim().toLowerCase();

    customers.forEach((customer) => {
      const date = getDateKey(customer.create_at);
      if (
        !date ||
        (appliedFilters.startDate && date < appliedFilters.startDate) ||
        (appliedFilters.endDate && date > appliedFilters.endDate) ||
        (appliedType &&
          String(customer.type ?? "").trim().toLowerCase() !== appliedType)
      ) {
        return;
      }

      byDate.set(date, (byDate.get(date) || 0) + 1);
    });

    return Array.from(byDate, ([date, customerCount]) => ({
      date,
      customerCount,
    })).sort((first, second) => second.date.localeCompare(first.date));
  }, [customers, appliedFilters]);

  const chartData = useMemo(() => {
    const days = dailySummary.slice().reverse();
    if (days.length === 0) return [["Date", "New Customers"]];

    const countByDate = new Map(
      days.map((day) => [day.date, day.customerCount])
    );
    const chartDays = [];
    const firstDate = appliedFilters.startDate || days[0].date;
    const finalDate =
      appliedFilters.endDate || days[days.length - 1].date;
    const date = new Date(`${firstDate}T00:00:00Z`);
    const lastDate = new Date(`${finalDate}T00:00:00Z`);

    while (date <= lastDate) {
      const dateKey = date.toISOString().slice(0, 10);
      chartDays.push([formatDate(dateKey), countByDate.get(dateKey) ?? 0]);
      date.setUTCDate(date.getUTCDate() + 1);
    }

    return [["Date", "New Customers"], ...chartDays];
  }, [dailySummary, appliedFilters.startDate, appliedFilters.endDate]);

  const tableColumns = [
    {
      title: "Group By Day",
      dataIndex: "date",
      key: "date",
      render: formatDate,
    },
    {
      title: "New Customers",
      dataIndex: "customerCount",
      key: "customerCount",
      align: "right",
    },
  ];

  const applyFilter = () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }

    setAppliedFilters({ startDate, endDate, type: selectedType });
  };

  const resetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSelectedType(null);
    setAppliedFilters({ startDate: "", endDate: "", type: null });
  };

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar new-customer-summary-toolbar">
        <PageListHeading
          title="New Customer Summary"
          count={dailySummary.length}
          singular="Day"
          plural="Days"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="new-customer-summary-filters">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <span className="new-customer-summary-date-separator">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Select
              allowClear
              aria-label="Customer type"
              placeholder="Type"
              value={selectedType ?? undefined}
              onChange={(value) => setSelectedType(value ?? null)}
              options={typeOptions}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              type="primary"
              className="new-customer-summary-filter-button"
              onClick={applyFilter}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>
      <div className="new-customer-summary-content">
        {loading ? (
          <div className="new-customer-summary-chart-placeholder">
            Loading customer summary...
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
          <div className="new-customer-summary-chart-placeholder">
            No new customers found for this period
          </div>
        )}
        <div className="new-customer-summary-table">
          <Table
            columns={tableColumns}
            dataSource={dailySummary.slice().reverse()}
            rowKey="date"
            pagination={false}
            scroll={{ x: 480 }}
            loading={loading}
            locale={{ emptyText: "No new customers found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ReportNewCustomerSummaryPage;
