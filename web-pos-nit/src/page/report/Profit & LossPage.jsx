import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Card, Input, message, Row, Col, Statistic, Table } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./Profit & LossPage.css";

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
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const chartOptions = {
  colors: ["#198754", "#dc3545", "#2563eb"],
  curveType: "function",
  lineWidth: 3,
  pointSize: 4,
  legend: { position: "bottom" },
  backgroundColor: "transparent",
  hAxis: {
    textStyle: { color: "#475467", fontSize: 12 },
    baselineColor: "#D0D5DD",
  },
  vAxis: {
    gridlines: { count: 6, color: "#E5E7EB" },
    minorGridlines: { count: 0 },
    textStyle: { color: "#475467" },
    baselineColor: "#D0D5DD",
  },
  chartArea: { left: 64, top: 24, right: 40, bottom: 56, height: "78%" },
};

const loadList = async (resource, data = {}) => {
  const response = await request(resource, "GET", data);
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

const initialStartDate = getMonthStart();
const initialEndDate = getToday();

function ProfitLossPage() {
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: initialStartDate,
    endDate: initialEndDate,
  });
  const [orders, setOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    Promise.all([
      loadList("order", {
        start_date: initialStartDate,
        end_date: initialEndDate,
      }),
      loadList("expanse"),
      loadList("product"),
    ]).then(([orderList, expenseList, productList]) => {
      if (!active) return;
      if (orderList) setOrders(orderList);
      if (expenseList) setExpenses(expenseList);
      if (productList) setProducts(productList);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const productCostMap = useMemo(
    () =>
      new Map(
        products.map((product) => [
          String(product.id),
          Number(product.cost ?? product.purchase_price ?? product.buy_price) || 0,
        ])
      ),
    [products]
  );

  const dailySummary = useMemo(() => {
    const byDate = new Map();

    const add = (date, field, amount) => {
      if (!date) return;
      const summary = byDate.get(date) || {
        date,
        sales: 0,
        costOfGoodsSold: 0,
        expenses: 0,
      };
      summary[field] += Number(amount) || 0;
      byDate.set(date, summary);
    };

    orders.forEach((order) => {
      const date = getDateKey(order.create_at);
      if (
        !date ||
        (appliedFilters.startDate && date < appliedFilters.startDate) ||
        (appliedFilters.endDate && date > appliedFilters.endDate)
      ) {
        return;
      }

      add(date, "sales", order.total_amount);

      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item) => {
        const quantity = Number(item.quantity ?? item.qty) || 0;
        const itemCost = Number(item.cost);
        const productCost = productCostMap.get(String(item.product_id));
        const unitCost =
          Number.isFinite(itemCost) && itemCost > 0
            ? itemCost
            : Number(productCost) || 0;
        add(date, "costOfGoodsSold", quantity * unitCost);
      });
    });

    expenses.forEach((expense) => {
      const date = getDateKey(expense.expense_date || expense.date);
      if (
        !date ||
        (appliedFilters.startDate && date < appliedFilters.startDate) ||
        (appliedFilters.endDate && date > appliedFilters.endDate)
      ) {
        return;
      }
      add(date, "expenses", expense.amount);
    });

    return Array.from(byDate.values())
      .map((summary) => {
        const grossProfit = summary.sales - summary.costOfGoodsSold;
        return {
          ...summary,
          grossProfit,
          netProfit: grossProfit - summary.expenses,
        };
      })
      .sort((first, second) => second.date.localeCompare(first.date));
  }, [orders, expenses, productCostMap, appliedFilters]);

  const totals = useMemo(
    () =>
      dailySummary.reduce(
        (result, day) => ({
          sales: result.sales + day.sales,
          costOfGoodsSold: result.costOfGoodsSold + day.costOfGoodsSold,
          expenses: result.expenses + day.expenses,
        }),
        { sales: 0, costOfGoodsSold: 0, expenses: 0 }
      ),
    [dailySummary]
  );

  const grossProfit = totals.sales - totals.costOfGoodsSold;
  const netProfit = grossProfit - totals.expenses;

  const chartData = useMemo(() => {
    const days = dailySummary.slice().reverse();
    if (days.length === 0) return [["Date", "Sales", "Expenses", "Net Profit"]];

    const firstDate = appliedFilters.startDate || days[0].date;
    const lastDate = appliedFilters.endDate || days[days.length - 1].date;
    const summaryMap = new Map(days.map((day) => [day.date, day]));
    const chartRows = [];
    const date = new Date(`${firstDate}T00:00:00Z`);
    const finalDate = new Date(`${lastDate}T00:00:00Z`);

    while (date <= finalDate) {
      const dateKey = date.toISOString().slice(0, 10);
      const day = summaryMap.get(dateKey);
      chartRows.push([
        formatDate(dateKey),
        day?.sales || 0,
        day?.expenses || 0,
        day?.netProfit || 0,
      ]);
      date.setUTCDate(date.getUTCDate() + 1);
    }

    return [["Date", "Sales", "Expenses", "Net Profit"], ...chartRows];
  }, [dailySummary, appliedFilters]);

  const columns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      render: formatDate,
      width: 120,
    },
    {
      title: "Sales",
      dataIndex: "sales",
      key: "sales",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Cost of Goods Sold",
      dataIndex: "costOfGoodsSold",
      key: "costOfGoodsSold",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Gross Profit",
      dataIndex: "grossProfit",
      key: "grossProfit",
      align: "right",
      render: (value) => (
        <span className={value >= 0 ? "profit-positive" : "profit-negative"}>
          {formatAmount(value)}
        </span>
      ),
    },
    {
      title: "Expenses",
      dataIndex: "expenses",
      key: "expenses",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Net Profit",
      dataIndex: "netProfit",
      key: "netProfit",
      align: "right",
      render: (value) => (
        <span className={value >= 0 ? "profit-positive" : "profit-negative"}>
          {formatAmount(value)}
        </span>
      ),
    },
  ];

  const applyFilter = async () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before or equal to end date.");
      return;
    }
    setLoading(true);
    try {
      const list = await loadList("order", {
        start_date: startDate,
        end_date: endDate,
      });
      if (list) {
        setOrders(list);
        setAppliedFilters({ startDate, endDate });
      }
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    setStartDate("");
    setEndDate("");
    setLoading(true);
    try {
      const list = await loadList("order", {
        start_date: "",
        end_date: "",
      });
      if (list) {
        setOrders(list);
        setAppliedFilters({ startDate: "", endDate: "" });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar profit-loss-toolbar">
        <PageListHeading
          title="Profit & Loss"
          count={dailySummary.length}
          singular="Day"
          plural="Days"
        />
        <div className="page-list-toolbar-controls">
          <div className="profit-loss-filters">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <span className="profit-loss-date-separator">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Button onClick={resetFilters} loading={loading}>Reset</Button>
            <Button
              type="primary"
              className="profit-loss-filter-button"
              onClick={applyFilter}
              loading={loading}
            >
              Filter
            </Button>
          </div>
        </div>
      </div>

      <div className="profit-loss-content">
        <Row gutter={[16, 16]} className="profit-loss-statistics">
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card><Statistic title="Sales" value={totals.sales} precision={2} prefix="$" /></Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={5}>
            <Card><Statistic title="Cost of Goods Sold" value={totals.costOfGoodsSold} precision={2} prefix="$" /></Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={5}>
            <Card><Statistic title="Gross Profit" value={grossProfit} precision={2} prefix="$" /></Card>
          </Col>
          <Col xs={24} sm={12} lg={12} xl={5}>
            <Card><Statistic title="Expenses" value={totals.expenses} precision={2} prefix="$" /></Card>
          </Col>
          <Col xs={24} sm={12} lg={12} xl={5}>
            <Card><Statistic title="Net Profit" value={netProfit} precision={2} prefix="$" /></Card>
          </Col>
        </Row>

        {loading ? (
          <div className="profit-loss-chart-placeholder">Loading profit and loss...</div>
        ) : chartData.length > 1 ? (
          <Chart
            chartType="LineChart"
            width="100%"
            height="420px"
            data={chartData}
            options={chartOptions}
          />
        ) : (
          <div className="profit-loss-chart-placeholder">
            No profit and loss data found for this period
          </div>
        )}

        <div className="profit-loss-table">
          <Table
            columns={columns}
            dataSource={dailySummary.slice().reverse()}
            rowKey="date"
            pagination={false}
            loading={loading}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No profit and loss data found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ProfitLossPage;
