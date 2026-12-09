import { Chart } from 'react-google-charts';

function HomeMonthlyChart({
  data = [],
  title,
  color,
  allowNegative = false,
}) {
  if (!Array.isArray(data) || data.length < 2) return null;

  const options = {
    colors: [color],
    areaOpacity: 0.12,
    lineWidth: 3,
    pointSize: 4,
    backgroundColor: 'transparent',
    curveType: 'none',
    legend: { position: 'bottom' },
    hAxis: {
      title: 'Month',
      textStyle: { color: '#6B7280', fontSize: 11 },
      showTextEvery: 1,
      slantedText: false,
      baselineColor: '#D1D5DB',
    },
    vAxis: {
      ...(allowNegative ? {} : { minValue: 0, viewWindow: { min: 0 } }),
      gridlines: { count: 6, color: '#E5E7EB' },
      minorGridlines: { count: 0 },
      textStyle: { color: '#6B7280' },
      baselineColor: '#D1D5DB',
    },
    chartArea: { left: 56, top: 16, right: 18, bottom: 56, width: '90%', height: '78%' },
  };

  return (
    <div className="home-monthly-chart">
      <h3 className="home-monthly-chart-title">{title}</h3>
      <Chart
        chartType="AreaChart"
        width="100%"
        height="350px"
        data={data}
        options={options}
      />
    </div>
  );
}

export default HomeMonthlyChart;
