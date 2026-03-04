'use client';

import { Card, Progress } from 'antd';
import { ReactNode } from 'react';

type Props = {
  title: string;
  value: string | number;
  subtitle?: string;
  percent?: number; // 0-100
  icon?: ReactNode;
};

export default function StatCard({ title, value, subtitle, percent, icon }: Props) {
  return (
    <Card
      style={{
        background: '#ffffff',
        border: '1px solid #e5e7eb',
        boxShadow: '0 6px 20px rgba(0,0,0,0.08)',
      }}
      bodyStyle={{ padding: 16 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {percent !== undefined ? (
          <Progress
            type="circle"
            percent={Math.min(Math.max(percent, 0), 100)}
            size={54}
            strokeColor={{ '0%': '#4ea17f', '100%': '#f3a93b' }}
            trailColor="#edf5f1"
            format={() => `${Math.round(Math.min(Math.max(percent, 0), 100))}%`}
          />
        ) : (
          icon || null
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ fontSize: 12, color: '#6b7280', letterSpacing: 0.2 }}>{title}</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#0f172a' }}>{value}</div>
          {subtitle && <div style={{ fontSize: 12, color: '#4b5563' }}>{subtitle}</div>}
        </div>
      </div>
    </Card>
  );
}

