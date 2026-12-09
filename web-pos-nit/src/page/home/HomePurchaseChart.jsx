import { Chart } from 'react-google-charts';

const data = [
  ['Year', 'Purchase', 'Sale'],
  ['2004', 1000, 400],
  ['2005', 1170, 450],
  ['2006', 660, 1100],
  ['2007', 1000, 520],
];

const options = {
  title: 'Performance',
  colors: ['#3a6ea5', '#198754'],
  legend: {
    position: 'bottom',
    textStyle: { color: '#4a5563', fontSize: 14 },
  },
  curveType: 'function',
  lineWidth: 3,
  pointSize: 4,
  hAxis: { textStyle: { color: '#4a5563' } },
  vAxis: { minValue: 0, maxValue: 1500, gridlines: { count: 6 } },
  chartArea: { left: 48, top: 42, right: 18, bottom: 48, width: '85%', height: '68%' },
};

const HomePurchaseChart = () => {
  return (
    <div style={{ width: '100%', minHeight: 360 }}>
      <Chart
        chartType="LineChart"
        width="100%"
        height="360px"
        data={data}
        options={options}
      />
    </div>
  );
}

export default HomePurchaseChart;