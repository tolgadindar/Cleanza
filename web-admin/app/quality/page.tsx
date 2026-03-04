'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchReviews, fetchUsers } from '../../lib/firestore';
import type { ReviewDto, UserDto } from '../../lib/types';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { Card, Col, Row, Select, Space, Statistic, Table, Tag, Typography, Button } from 'antd';
import { downloadCsv } from '../../lib/exportCsv';

const stopWords = new Set([
  've',
  'veya',
  'bir',
  'bu',
  'şu',
  'için',
  'çok',
  'çünkü',
  'ama',
  'ile',
  'de',
  'da',
  'mi',
  'mı',
  'mu',
  'mü',
  'gibi',
  'daha',
  'ise',
]);

function normalizeWords(text?: string) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !stopWords.has(w));
}

export default function QualityPage() {
  const { data: reviews = [], isLoading } = useQuery({ queryKey: ['reviews'], queryFn: fetchReviews });
  const { data: users = [], isLoading: isLoadingUsers } = useQuery({ queryKey: ['users'], queryFn: fetchUsers });

  const [threshold, setThreshold] = useState<number>(3);
  const [city, setCity] = useState<string | undefined>();

  const userMap = useMemo(() => {
    const m = new Map<string, UserDto>();
    users.forEach((u) => m.set(u.id, u));
    return m;
  }, [users]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.userType === 'provider' && u.city) set.add(u.city);
    });
    return Array.from(set).map((c) => ({ value: c, label: c }));
  }, [users]);

  const lowReviews = useMemo(
    () =>
      reviews.filter((r) => {
        const passRating = (r.rating ?? 5) <= threshold;
        if (!passRating) return false;
        if (!city) return true;
        const provCity = userMap.get(r.providerId || '')?.city;
        return provCity === city;
      }),
    [reviews, threshold, city, userMap],
  );

  const providerAgg = useMemo(() => {
    const agg = new Map<
      string,
      { providerId: string; total: number; low: number; avg: number; sum: number; name?: string }
    >();
    reviews.forEach((r) => {
      const pid = r.providerId;
      if (!pid || r.rating == null) return;
      const provCity = userMap.get(pid)?.city;
      if (city && provCity !== city) return;
      const entry =
        agg.get(pid) || { providerId: pid, total: 0, low: 0, sum: 0, avg: 0, name: userMap.get(pid)?.displayName };
      entry.total += 1;
      entry.sum += r.rating;
      if (r.rating <= threshold) entry.low += 1;
      entry.avg = entry.sum / entry.total;
      entry.name = entry.name || userMap.get(pid)?.displayName;
      agg.set(pid, entry);
    });
    return Array.from(agg.values()).sort((a, b) => a.avg - b.avg);
  }, [reviews, threshold, userMap]);

  const keywordCounts = useMemo(() => {
    const counts = new Map<string, number>();
    lowReviews.forEach((r) => {
      normalizeWords(r.comment).forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [lowReviews]);

  const columnsReviews = [
    {
      title: 'Puan',
      dataIndex: 'rating',
      render: (v: number) => <Tag color={v <= 2 ? 'red' : 'orange'}>{v?.toFixed(1) ?? '—'}</Tag>,
    },
    {
      title: 'Yorum',
      dataIndex: 'comment',
      ellipsis: true,
      render: (t: string) => t || '—',
    },
    {
      title: 'Usta',
      dataIndex: 'providerId',
      render: (id: string) => userMap.get(id)?.displayName || id || '—',
    },
    {
      title: 'Müşteri',
      dataIndex: 'customerId',
      render: (id: string) => userMap.get(id)?.displayName || id || '—',
    },
    { title: 'İş', dataIndex: 'jobId' },
    {
      title: 'Tarih',
      dataIndex: 'createdAt',
      render: (d: Date) => (d ? d.toLocaleString('tr-TR') : '—'),
    },
  ];

  const columnsProviders = [
    { title: 'Usta', dataIndex: 'name', render: (_: any, r: any) => r.name || r.providerId },
    { title: 'Ortalama', dataIndex: 'avg', render: (v: number) => v?.toFixed(2) ?? '—' },
    { title: 'Toplam Yorum', dataIndex: 'total' },
    { title: 'Düşük Puanlı', dataIndex: 'low' },
  ];

  return (
    <AuthGuard>
      <LayoutShell>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                Kalite & Şikayet
              </Typography.Title>
              <Typography.Text type="secondary">
                Düşük puanlı geri bildirimler, usta bazlı özetler ve tekrar eden sorunlar.
              </Typography.Text>
            </div>
            <Space>
              <Select
                allowClear
                placeholder="Şehir (usta)"
                value={city}
                onChange={(v) => setCity(v || undefined)}
                style={{ width: 180 }}
                options={cityOptions}
              />
              <Select
                value={threshold}
                onChange={(v) => setThreshold(v)}
                style={{ width: 140 }}
                options={[
                  { value: 2, label: '≤ 2.0' },
                  { value: 2.5, label: '≤ 2.5' },
                  { value: 3, label: '≤ 3.0' },
                  { value: 3.5, label: '≤ 3.5' },
                ]}
              />
              <Button
                disabled={!lowReviews.length}
                onClick={() =>
                  downloadCsv<ReviewDto>('low-reviews.csv', lowReviews, [
                    { label: 'rating', value: (r) => r.rating ?? '' },
                    { label: 'comment', value: (r) => r.comment ?? '' },
                    { label: 'providerId', value: (r) => r.providerId ?? '' },
                    { label: 'customerId', value: (r) => r.customerId ?? '' },
                    { label: 'jobId', value: (r) => r.jobId ?? '' },
                    { label: 'createdAt', value: (r) => (r.createdAt ? r.createdAt.toISOString() : '') },
                  ])
                }
              >
                CSV (yorumlar)
              </Button>
            </Space>
          </div>

          <Row gutter={16}>
            <Col span={6}>
              <Card>
                <Statistic title="Düşük puanlı yorum" value={lowReviews.length} />
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic
                  title="Etkilenen usta"
                  value={new Set(lowReviews.map((r) => r.providerId).filter(Boolean)).size}
                />
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic title="Toplam yorum" value={reviews.length} />
              </Card>
            </Col>
            <Col span={6}>
              <Card>
                <Statistic
                  title="Anahtar kelime"
                  value={keywordCounts[0]?.[0] || '—'}
                  suffix={keywordCounts[0] ? `(${keywordCounts[0][1]})` : undefined}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Card title="Düşük puanlı yorumlar">
                <Table<ReviewDto>
                  size="small"
                  loading={isLoading || isLoadingUsers}
                  rowKey="id"
                  dataSource={lowReviews}
                  columns={columnsReviews}
                  pagination={{ pageSize: 8 }}
                />
              </Card>
            </Col>
            <Col span={12}>
              <Card title="Usta özetleri (ortalama puan)">
                <Table
                  size="small"
                  loading={isLoading || isLoadingUsers}
                  rowKey="providerId"
                  dataSource={providerAgg}
                  columns={columnsProviders}
                  pagination={{ pageSize: 8 }}
                />
              </Card>
            </Col>
          </Row>

          <Card title="Tekrar eden sorun başlıkları">
            <Space size={[8, 8]} wrap>
              {keywordCounts.length === 0 && <Typography.Text type="secondary">Veri yok</Typography.Text>}
              {keywordCounts.map(([word, count]) => (
                <Tag key={word} color="volcano">
                  {word} ({count})
                </Tag>
              ))}
            </Space>
          </Card>
        </Space>
      </LayoutShell>
    </AuthGuard>
  );
}
