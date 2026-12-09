import HomeMonthlyChart from './HomeMonthlyChart';

function HomeExpenseByMonthChart({data=[]}) {
  return (
    <HomeMonthlyChart
      data={data}
      title="Expense Summary by Month"
      color="#DC3545"
    />
  );
}

export default HomeExpenseByMonthChart;