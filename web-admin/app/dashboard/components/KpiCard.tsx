'use client';

import { Card } from 'antd';
import { Line } from '@ant-design/plots';

type SparkPoint = { x: string | number; y: number };

type Props = {
  title: string;
  value: string | number;
  change?: string;
  color?: string;
  data?: SparkPoint[];
};

export default function KpiCard({ title, value, change, color = '#4ea17f', data = [] }: Props) {
  return (
    <Card
      style={{
        background: '#ffffff',
        border: '1px solid #e5e7eb',
        boxShadow: '0 6px 20px rgba(0,0,0,0.06)',
      }}
      bodyStyle={{ padding: 14 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ fontSize: 13, color: '#6b7280' }}>{title}</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>{value}</div>
          {change && (
            <div style={{ fontSize: 12, color: change.startsWith('-') ? '#dc2626' : '#16a34a', marginTop: 2 }}>
              {change}
            </div>
          )}
        </div>
        {data.length > 0 && (
          <div style={{ width: 120, height: 60 }}>
            <Line
              data={data}
              xField="x"
              yField="y"
              smooth
              height={60}
              autoFit
              color={color}
              xAxis={false}
              yAxis={false}
              animation={false}
              tooltip={false}
              lineStyle={{ strokeWidth: 2 }}
              point={false}
              area={{ style: { fill: color, fillOpacity: 0.15 } }}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
