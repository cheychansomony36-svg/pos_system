import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-google-charts";
import { Button, Input, message, Select, Space, Table } from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./ReportExpenseSummaryPage.css";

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
    showTextEvery: 1,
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

const loadExpenses = async () => {
  const response = await request("expanse", "GET");
  if (response === false || response?.error) {
    message.error(response?.error || "Could not load expenses.");
    return null;
  }
  if (!Array.isArray(response?.list)) {
    message.error("The expense list response is invalid.");
    return null;
  }
  return response.list;
};

const loadExpenseTypes = async () => {
  const response = await request("expanse_type", "GET");
  if (response === false || response?.error) {
    message.error(response?.error || "Could not load expense types.");
    return null;
  }
  if (!Array.isArray(response?.list)) {
    message.error("The expense type response is invalid.");
    return null;
  }
  return response.list;
};

const initialStartDate = getMonthStart();
const initialEndDate = getToday();

function ReportExpenseSummaryPage() {
  const [expenses, setExpenses] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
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
    Promise.all([loadExpenses(), loadExpenseTypes()]).then(
      ([expenseList, typeList]) => {
        if (!active) return;
        if (expenseList) setExpenses(expenseList);
        if (typeList) setExpenseTypes(typeList);
        setLoading(false);
      }
    );

    return () => {
      active = false;
    };
  }, []);

  const typeOptions = useMemo(() => {
    const optionsByName = new Map();
    [
      ...expenseTypes.map((type) => type.name),
      ...expenses.map((expense) => expense.expense_type_name),
    ].forEach((value) => {
      const label = String(value ?? "").trim();
      const key = label.toLowerCase();
      if (label && !optionsByName.has(key)) {
        optionsByName.set(key, { label, value: label });
      }
    });
    return [...optionsByName.values()];
  }, [expenseTypes, expenses]);

  const dailySummary = useMemo(() => {
    const byDate = new Map();
    const appliedType = String(appliedFilters.type ?? "").trim().toLowerCase();

    expenses.forEach((expense) => {
      const date = getDateKey(expense.expense_date || expense.date);
      if (
        !date ||
        (appliedFilters.startDate && date < appliedFilters.startDate) ||
        (appliedFilters.endDate && date > appliedFilters.endDate) ||
        (appliedType &&
          String(expense.expense_type_name ?? "").trim().toLowerCase() !==
            appliedType)
      ) {
        return;
      }

      const summary = byDate.get(date) || {
        date,
        expenseCount: 0,
        amount: 0,
      };
      summary.expenseCount += 1;
      summary.amount += Number(expense.amount) || 0;
      byDate.set(date, summary);
    });

    return Array.from(byDate.values()).sort((first, second) =>
      second.date.localeCompare(first.date)
    );
  }, [expenses, appliedFilters]);

  const chartData = useMemo(
    () => {
      const days = dailySummary.slice().reverse();
      if (days.length === 0) return [["Date", "Expense"]];

      const amountsByDate = new Map(
        days.map((day) => [day.date, day.amount])
      );
      const chartDays = [];
      const date = new Date(`${days[0].date}T00:00:00Z`);
      const lastDate = new Date(`${days[days.length - 1].date}T00:00:00Z`);

      while (date <= lastDate) {
        const dateKey = date.toISOString().slice(0, 10);
        chartDays.push([
          formatDate(dateKey),
          amountsByDate.get(dateKey) ?? 0,
        ]);
        date.setUTCDate(date.getUTCDate() + 1);
      }

      return [["Date", "Expense"], ...chartDays];
    },
    [dailySummary]
  );

  const tableColumns = [
    {
      title: "Group By Day",
      dataIndex: "date",
      key: "date",
      render: formatDate,
    },
    {
      title: "Expense Count",
      dataIndex: "expenseCount",
      key: "expenseCount",
      align: "center",
    },
    {
      title: "Expense Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: (value) =>
        `$${Number(value).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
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
      <div className="page-sticky-toolbar page-list-toolbar expense-summary-toolbar">
        <PageListHeading
          title="Expense Summary"
          count={dailySummary.length}
          singular="Day"
          plural="Days"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap className="expense-summary-filters">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <span className="expense-summary-date-separator">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Select
              allowClear
              aria-label="Expense type"
              placeholder="Expense Type"
              value={selectedType ?? undefined}
              onChange={(value) => setSelectedType(value ?? null)}
              options={typeOptions}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              type="primary"
              className="expense-summary-filter-button"
              onClick={applyFilter}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>
      <div className="expense-summary-content">
        {loading ? (
          <div className="expense-summary-chart-placeholder">
            Loading expense summary...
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
          <div className="expense-summary-chart-placeholder">
            No expenses found for this period
          </div>
        )}
        <div className="expense-summary-table">
          <Table
            columns={tableColumns}
            dataSource={dailySummary.slice().reverse()}
            rowKey="date"
            pagination={false}
            scroll={{ x: 480 }}
            loading={loading}
            locale={{ emptyText: "No expenses found for this period" }}
          />
        </div>
      </div>
    </MainPage>
  );
}

export default ReportExpenseSummaryPage;