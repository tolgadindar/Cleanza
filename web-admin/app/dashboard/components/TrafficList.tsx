'use client';

import { Card, Progress } from 'antd';

type Item = { name: string; value: number; color?: string };

export default function TrafficList({ title, items }: { title: string; items: Item[] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <Card
      style={{ background: '#ffffff', border: '1px solid #e5e7eb', boxShadow: '0 6px 20px rgba(0,0,0,0.06)' }}
      bodyStyle={{ padding: 14 }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map((it) => (
          <div key={it.name} style={{ display: 'grid', gridTemplateColumns: '1fr 80px', alignItems: 'center', gap: 12 }}>
            <div style={{ color: '#0f172a', fontWeight: 600 }}>{it.name}</div>
            <Progress
              percent={Math.round((it.value / max) * 100)}
              showInfo={false}
              strokeColor={it.color || '#0ea5e9'}
              trailColor="#f1f5f9"
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
