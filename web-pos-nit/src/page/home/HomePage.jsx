import { useEffect, useState } from 'react';
import { Input } from 'antd';
import { request } from '../../util/helper';
import HomeGrid from '../../component/home/HomeGrid';
import HomeSaleChart from './HomeSaleChart';
import HomeExpenseByMonthChart from './HomeExpenseByMonthChart';
import HomeNetSummaryByMonthChart from './HomeNetSummaryByMonthChart';
import './HomePage.css';

const MONTHS = [
  { key: 'january', label: 'Jan' },
  { key: 'february', label: 'Feb' },
  { key: 'march', label: 'Mar' },
  { key: 'april', label: 'Apr' },
  { key: 'may', label: 'May' },
  { key: 'june', label: 'Jun' },
  { key: 'july', label: 'Jul' },
  { key: 'august', label: 'Aug' },
  { key: 'september', label: 'Sep' },
  { key: 'october', label: 'Oct' },
  { key: 'november', label: 'Nov' },
  { key: 'december', label: 'Dec' },
];

const toMonthlyChartData = (summary, seriesName) => {
  const totalsByMonth = new Map(
    summary.map((item) => [String(item.month).toLowerCase(), Number(item.total)])
  );
  const monthsToShow = MONTHS.slice(0, new Date().getMonth() + 1);

  return [
    ['Month', seriesName],
    ...monthsToShow.map(({ key, label }) => [
      label,
      totalsByMonth.get(key) ?? 0,
    ]),
  ];
};

function HomePage() {
  const [home, setHome] = useState([]);
  const [saleByMonth, setSaleByMonth] = useState([]);
  const [expenseByMonth, setExpenseByMonth] = useState([]);

  useEffect(() => {
    const getList = async () => {
      const res = await request("dashboard", "GET");
      setHome(Array.isArray(res?.dashboard) ? res.dashboard : []);
      if (Array.isArray(res?.sale_summary_by_month)) {
        setSaleByMonth(toMonthlyChartData(res.sale_summary_by_month, 'Sales'));
      }
      if (Array.isArray(res?.expense_summary_by_month)) {
        setExpenseByMonth(toMonthlyChartData(res.expense_summary_by_month, 'Expenses'));
      }
    };

    getList();
  }, []);

  const netByMonth = saleByMonth.length > 1 && expenseByMonth.length > 1
    ? [
      ['Month', 'Net'],
      ...saleByMonth.slice(1).map(([month, sales], index) => [
        month,
        Number(sales) - Number(expenseByMonth[index + 1]?.[1] ?? 0),
      ]),
    ]
    : [];

  return (
    <main className="home-page">
      <section className="home-dashboard-hero">
        <div className="home-dashboard-hero-content">
          <div className="home-dashboard-copy">
            {/* <p className="home-dashboard-eyebrow">OVERVIEW</p> */}
            <br></br>
            <h1 className="home-dashboard-title">Dashboard</h1>
            {/* <p className="home-dashboard-subtitle">
              A quick look at your store&apos;s performance.
            </p> */}
          </div>
          <Input.Search
            className="home-dashboard-search"
            placeholder="Search"
            aria-label="Search dashboard"
          />
        </div>
      </section>
      <HomeGrid data={home} />
      <section className="home-chart-section">
        <h2 className="home-chart-title">Company Performance</h2>
        <div className="home-chart-grid">
          <HomeSaleChart data={saleByMonth} />
          <HomeExpenseByMonthChart data={expenseByMonth} />
        </div>
        <div className="home-chart-full-width">
          <HomeNetSummaryByMonthChart data={netByMonth} />
        </div>
      </section>
    </main>
  )
}

export default HomePage

