import HomeMonthlyChart from './HomeMonthlyChart';

function HomeSaleChart({data=[]}) {
  return (
    <HomeMonthlyChart
      data={data}
      title="Sale Summary by Month"
      color="#198754"
    />
  );
}

export default HomeSaleChart;