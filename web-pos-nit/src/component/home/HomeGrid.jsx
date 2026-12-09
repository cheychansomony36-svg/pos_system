import { Col, Row } from "antd";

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

function HomeGrid({ data = [] }) {
  return (
    <Row gutter={[16, 16]} align="stretch" className="home-stats">
      {data?.map((item) => {
        const accent = statAccents[item.title] || "default";
        const summary = Object.entries(item.summary || {});
        const total = summary.find(([key]) => key === "Total")?.[1] ?? 0;
        const details = summary.filter(([key]) => key !== "Total");
        const isCurrency = ["Sale", "Expense"].includes(item.title);

        return (
          <Col xs={24} sm={12} xl={6} key={item.title}>
            <div className={`home-stat-card home-stat-card--${accent || "default"}`}>
              <div className="home-stat-heading">
                <h2 className="home-stat-title">{item.title}</h2>
              </div>
              <div className={`home-stat-primary${isCurrency ? " home-stat-primary--currency" : ""}`}>
                {isCurrency
                  ? currencyFormatter.format(Number(total))
                  : total}
              </div>
              <div className="home-stat-details">
                {details.map(([key, value]) => (
                  <div className="home-stat-detail" key={key}>
                    <span className="home-stat-label">
                      {isCurrency && key === item.title ? "Period" : key}
                    </span>
                    <span className="home-stat-value">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Col>
        );
      })}
    </Row>
  );
}

export default HomeGrid