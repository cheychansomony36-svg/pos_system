import { Col, Row } from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  RiseOutlined,
  TeamOutlined,
  UsergroupAddOutlined,
  WalletOutlined,
} from "@ant-design/icons";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const statAccents = {
  Customer: "customer",
  Employee: "employee",
  Sale: "sale",
  Expense: "expense",
};

const statIcons = {
  Customer: <TeamOutlined />,
  Employee: <UsergroupAddOutlined />,
  Sale: <RiseOutlined />,
  Expense: <WalletOutlined />,
};

function HomeGrid({ data = [], monthlyData = [] }) {
  return (
    <Row gutter={[16, 16]} align="stretch" className="home-stats">
      {data?.map((item) => {
        const accent = statAccents[item.title] || "default";
        const summary = Object.entries(item.summary || {});
        const total = summary.find(([key]) => key === "Total")?.[1] ?? 0;
        const details = summary.filter(([key]) => key !== "Total");
        const isCurrency = ["Sale", "Expense"].includes(item.title);
        const metricKey = item.title === "Sale" ? "sales" : "expenses";
        const values = monthlyData.map((month) => Number(month[metricKey]) || 0);
        const currentValue = values[values.length - 1] || 0;
        const previousValue = values[values.length - 2] || 0;
        const peakValue = Math.max(0, ...values);
        const progressValue = peakValue ? (currentValue / peakValue) * 100 : 0;
        const change = previousValue
          ? ((currentValue - previousValue) / Math.abs(previousValue)) * 100
          : null;
        const countLabel = item.title === "Sale" ? "Total Orders" : "Total Expenses";
        const count = details.find(([key]) => key === countLabel)?.[1];
        const demographicLabel = details
          .filter(([key]) => ["Male", "Female"].includes(key))
          .map(([key, value]) => `${key}: ${Number(value).toLocaleString()}`)
          .join("  •  ");

        return (
          <Col xs={24} sm={12} xl={6} key={item.title}>
            <div className={`home-stat-card home-stat-card--${accent || "default"}`}>
              <div className="home-stat-heading">
                <h2 className="home-stat-title">
                  {item.title === "Sale" ? "Sales" : item.title}
                </h2>
                <span className={`home-stat-icon home-stat-icon--${accent}`}>
                  {statIcons[item.title]}
                </span>
              </div>
              <div className={`home-stat-primary${isCurrency ? " home-stat-primary--currency" : ""}`}>
                {isCurrency
                  ? currencyFormatter.format(Number(total))
                  : Number(total).toLocaleString()}
              </div>
              {isCurrency ? (
                <>
                  <div className="home-stat-currency-meta">
                    <span>{summary.find(([key]) => key === item.title)?.[1] || "This Month"}</span>
                    <Sparkline
                      values={values}
                      color={item.title === "Sale" ? "#319874" : "#c75d62"}
                      label={`${item.title} trend`}
                    />
                  </div>
                  <div
                    className={`home-stat-progress home-stat-progress--${accent}`}
                    role="progressbar"
                    aria-label={`${item.title} compared with this year's highest month`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progressValue)}
                  >
                    <span style={{ width: `${progressValue}%` }} />
                  </div>
                  <div className="home-stat-foot">
                    <span><strong>{Number(count || 0).toLocaleString()}</strong> {countLabel}</span>
                    {change !== null && (
                      <span className={`home-stat-change home-stat-change--${accent}`}>
                        {change >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                        {Math.abs(change).toFixed(1)}%
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="home-stat-demographics">
                    {demographicLabel}
                  </div>
                  <div className="home-stat-foot home-stat-foot--plain">
                    <span>{item.title === "Employee" ? "Active roster" : "Current records"}</span>
                  </div>
                </>
              )}
            </div>
          </Col>
        );
      })}
    </Row>
  );
}

function Sparkline({ values, color, label }) {
  const recentValues = values.slice(-8);
  if (recentValues.length < 2) return null;
  const max = Math.max(...recentValues);
  const min = Math.min(...recentValues);
  const range = max - min || 1;
  const points = recentValues.map((value, index) => {
    const x = (index / (recentValues.length - 1)) * 64;
    const y = 22 - ((value - min) / range) * 18;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg
      className="home-stat-sparkline"
      viewBox="0 0 64 26"
      role="img"
      aria-label={label}
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default HomeGrid