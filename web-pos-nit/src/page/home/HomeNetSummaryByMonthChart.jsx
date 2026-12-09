import HomeMonthlyChart from './HomeMonthlyChart';

function HomeNetSummaryByMonthChart({data=[]}) {
  return (
    <HomeMonthlyChart
      data={data}
      title="Net Summary by Month"
      color="#315B9A"
      allowNegative
    />
  );
}

export default HomeNetSummaryByMonthChart;
