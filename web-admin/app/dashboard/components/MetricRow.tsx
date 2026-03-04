'use client';

import { Card } from 'antd';
import { ReactNode } from 'react';

type Props = {
  items: { label: string; value: string | number; extra?: ReactNode }[];
  title: string;
};

export default function MetricRow({ items, title }: Props) {
  return (
    <Card
      style={{ background: '#ffffff', border: '1px solid #e5e7eb', boxShadow: '0 6px 20px rgba(0,0,0,0.06)' }}
      bodyStyle={{ padding: 14 }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
        {items.map((it) => (
          <div key={it.label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ color: '#6b7280', fontSize: 12 }}>{it.label}</div>
            <div style={{ color: '#0f172a', fontWeight: 700 }}>{it.value}</div>
            {it.extra}
          </div>
        ))}
      </div>
    </Card>
  );
}
