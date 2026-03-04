'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchPricingStats } from '../../lib/firestore';
import type { PricingStatDto } from '../../lib/types';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { Alert, Card, Col, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';

const windowOptions = [
  { value: 30, label: 'Son 30 gün' },
  { value: 90, label: 'Son 90 gün' },
  { value: 180, label: 'Son 180 gün' },
  { value: 365, label: 'Son 365 gün' },
];

export default function PricingPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['pricing-stats'],
    queryFn: fetchPricingStats,
  });

  const [category, setCategory] = useState<string | undefined>();
  const [city, setCity] = useState<string | undefined>();
  const [windowDays, setWindowDays] = useState<number | undefined>(90);

  const categories = useMemo(
    () => Array.from(new Set(data.map((d) => d.category))).map((c) => ({ value: c, label: c })),
    [data],
  );
  const cities = useMemo(
    () => Array.from(new Set(data.map((d) => d.city).filter(Boolean))).map((c) => ({ value: c!, label: c! })),
    [data],
  );

  const filtered = useMemo(() => {
    return data.filter((d) => {
      const matchCategory = category ? d.category === category : true;
      const matchCity = city ? d.city === city : true;
      const matchWindow = windowDays ? d.windowDays === windowDays : true;
      return matchCategory && matchCity && matchWindow;
    });
  }, [data, category, city, windowDays]);

  const latest = filtered[0];

  const columns = [
    { title: 'Kategori', dataIndex: 'category' },
    { title: 'Şehir', dataIndex: 'city', render: (v: string) => v || '—' },
    { title: 'Pencere (gün)', dataIndex: 'windowDays' },
    { title: 'Örnek', dataIndex: 'sampleSize' },
    {
      title: 'Medyan',
      dataIndex: 'median',
      render: (v: number) => (v != null ? `${v.toFixed(0)} ₺` : '—'),
    },
    {
      title: 'IQR (p25 - p75)',
      render: (_: any, r: PricingStatDto) => {
        if (r.p25 == null || r.p75 == null) return '—';
        return `${r.p25.toFixed(0)} ₺ - ${r.p75.toFixed(0)} ₺`;
      },
    },
    {
      title: 'Ortalama',
      dataIndex: 'avg',
      render: (v: number) => (v != null ? `${v.toFixed(0)} ₺` : '—'),
    },
    {
      title: 'Güncellendi',
      dataIndex: 'updatedAt',
      render: (d: Date) => (d ? d.toLocaleString('tr-TR') : '—'),
    },
  ];

  return (
    <AuthGuard>
      <LayoutShell>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                Fiyatlama / Ortalama Piyasa
              </Typography.Title>
              <Typography.Text type="secondary">
                Precompute edilen fiyat istatistikleri (pricing_stats). Yetersiz veri varsa fiyat gösterilmez.
              </Typography.Text>
            </div>
            <Space>
              <Select
                allowClear
                placeholder="Kategori"
                options={categories}
                value={category}
                style={{ width: 180 }}
                onChange={(v) => setCategory(v || undefined)}
              />
              <Select
                allowClear
                placeholder="Şehir"
                options={cities}
                value={city}
                style={{ width: 160 }}
                onChange={(v) => setCity(v || undefined)}
              />
              <Select
                allowClear
                placeholder="Pencere"
                options={windowOptions}
                value={windowDays}
                style={{ width: 160 }}
                onChange={(v) => setWindowDays(v || undefined)}
              />
            </Space>
          </div>

          <Alert
            type="info"
            showIcon
            message="Veri kaynağı"
            description="pricing_stats koleksiyonu Cloud Function ile doldurulmalıdır. En az örnek sayısı ve aykırı filtreleri Function'da uygulanır."
          />

          <Row gutter={16}>
            <Col span={6}>
              <Card>
                <Statistic
                  title="Medyan"
                  value={latest?.median ?? 0}
                  suffix="₺"
                  valueStyle={{ color: '#0f172a' }}
                />
                <div style={{ marginTop: 6, color: '#94a3b8' }}>
                  {latest?.p25 != null && latest?.p75 != null
                    ? `IQR: ${latest.p25.toFixed(0)} - ${latest.p75.toFixed(0)} ₺`
                    : 'IQR yok'}
                </div>
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic title="Ortalama" value={latest?.avg ?? 0} suffix="₺" valueStyle={{ color: '#0f172a' }} />
                <div style={{ marginTop: 6, color: '#94a3b8' }}>
                  {latest?.sampleSize ? `${latest.sampleSize} örnek` : 'Örnek yok'}
                </div>
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic
                  title="Örnek Sayısı"
                  value={latest?.sampleSize ?? 0}
                  valueStyle={{ color: (latest?.sampleSize ?? 0) >= 10 ? '#4ea17f' : '#f97316' }}
                />
                <Tag color={(latest?.sampleSize ?? 0) >= 10 ? 'green' : 'orange'} style={{ marginTop: 6 }}>
                  {(latest?.sampleSize ?? 0) >= 10 ? 'Yeterli' : 'Yetersiz'}
                </Tag>
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic
                  title="Zaman Penceresi"
                  value={latest?.windowDays ?? windowDays ?? 0}
                  suffix="gün"
                  valueStyle={{ color: '#0f172a' }}
                />
                <div style={{ marginTop: 6, color: '#94a3b8' }}>{latest?.city || 'Şehir tümü'}</div>
              </Card>
            </Col>
          </Row>

          <Table<PricingStatDto>
            loading={isLoading}
            rowKey="id"
            dataSource={filtered}
            columns={columns}
          />
        </Space>
      </LayoutShell>
    </AuthGuard>
  );
}
