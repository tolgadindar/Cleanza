'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchJobs, fetchOffers } from '../../lib/firestore';
import type { JobDto, OfferDto, CancelReasonStat } from '../../lib/types';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { Card, Col, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';

const statusCompleted = ['completed', 'isTamamlandi'];
const statusAccepted = ['accepted', 'assigned', 'inProgress'];
const statusCancelled = ['cancelled', 'iptal'];

const windowOptions = [
  { value: 30, label: 'Son 30 gün' },
  { value: 90, label: 'Son 90 gün' },
  { value: 180, label: 'Son 180 gün' },
  { value: 365, label: 'Son 365 gün' },
];

export default function PipelinePage() {
  const { data: jobs = [], isLoading } = useQuery({ queryKey: ['jobs'], queryFn: fetchJobs });
  const { data: offers = [] } = useQuery({ queryKey: ['offers'], queryFn: fetchOffers });

  const [category, setCategory] = useState<string | undefined>();
  const [windowDays, setWindowDays] = useState<number>(90);

  const offersByJob = useMemo(() => {
    const m = new Map<string, OfferDto[]>();
    offers.forEach((o) => {
      const arr = m.get(o.jobId) || [];
      arr.push(o);
      m.set(o.jobId, arr);
    });
    return m;
  }, [offers]);

  const categories = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.category).filter(Boolean))).map((c) => ({ value: c!, label: c! })),
    [jobs],
  );

  const filtered = useMemo(() => {
    const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    return jobs.filter((j) => {
      const passCat = category ? j.category === category : true;
      const passDate = j.createdAt ? j.createdAt >= cutoff : true;
      return passCat && passDate;
    });
  }, [jobs, category, windowDays]);

  const hasOffer = (jobId: string) => (offersByJob.get(jobId)?.length || 0) > 0;
  const hasAcceptedOffer = (jobId: string) => offersByJob.get(jobId)?.some((o) => o.status === 'accepted');

  const funnel = useMemo(() => {
    const total = filtered.length;
    const withOffer = filtered.filter((j) => hasOffer(j.id)).length;
    const accepted =
      filtered.filter((j) => hasAcceptedOffer(j.id) || statusAccepted.includes(j.status || '')).length;
    const completed = filtered.filter((j) => statusCompleted.includes(j.status || '')).length;
    const cancelled = filtered.filter((j) => statusCancelled.includes(j.status || '')).length;
    const discovery = filtered.filter((j) => j.physicalDiscoveryRequested).length;
    const cancelReasons = new Map<string, number>();
    filtered.forEach((j) => {
      if (statusCancelled.includes(j.status || '') && (j as any).cancelReason) {
        const key = String((j as any).cancelReason);
        cancelReasons.set(key, (cancelReasons.get(key) || 0) + 1);
      }
    });
    const topCancel: CancelReasonStat[] = Array.from(cancelReasons.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    return { total, withOffer, accepted, completed, cancelled, discovery, topCancel };
  }, [filtered, offersByJob]);

  const columns = [
    { title: 'Başlık', dataIndex: 'title', ellipsis: true },
    { title: 'Kategori', dataIndex: 'category' },
    {
      title: 'Durum',
      dataIndex: 'status',
      render: (s: string) => <Tag color={statusCompleted.includes(s) ? 'green' : statusCancelled.includes(s) ? 'red' : 'blue'}>{s || '—'}</Tag>,
    },
    {
      title: 'Teklif',
      render: (_: any, r: JobDto) => {
        const count = offersByJob.get(r.id)?.length || 0;
        return count ? <Tag color="geekblue">{count} teklif</Tag> : '—';
      },
    },
    {
      title: 'Kabul',
      render: (_: any, r: JobDto) => {
        const accepted = hasAcceptedOffer(r.id) || statusAccepted.includes(r.status || '');
        return <Tag color={accepted ? 'green' : 'default'}>{accepted ? 'Evet' : '—'}</Tag>;
      },
    },
    {
      title: 'Keşif',
      dataIndex: 'physicalDiscoveryRequested',
      render: (v: boolean) => (v ? <Tag color="orange">Fiziksel keşif</Tag> : '—'),
    },
    {
      title: 'Tarih',
      dataIndex: 'createdAt',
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
                İş / Teklif Hunisi
              </Typography.Title>
              <Typography.Text type="secondary">
                Oluştu → Teklif aldı → Kabul → Tamamlandı. Fiziksel keşif ve iptal takibi.
              </Typography.Text>
            </div>
            <Space>
              <Select
                allowClear
                placeholder="Kategori"
                value={category}
                onChange={(v) => setCategory(v || undefined)}
                options={categories}
                style={{ width: 180 }}
              />
              <Select
                value={windowDays}
                onChange={(v) => setWindowDays(v)}
                options={windowOptions}
                style={{ width: 160 }}
              />
            </Space>
          </div>

          <Row gutter={12}>
            <Col span={4}>
              <Card>
                <Statistic title="Toplam (pencere)" value={funnel.total} />
              </Card>
            </Col>
            <Col span={4}>
              <Card>
                <Statistic title="Teklif aldı" value={funnel.withOffer} />
              </Card>
            </Col>
            <Col span={4}>
              <Card>
                <Statistic title="Kabul" value={funnel.accepted} />
              </Card>
            </Col>
            <Col span={4}>
              <Card>
                <Statistic title="Tamamlandı" value={funnel.completed} />
              </Card>
            </Col>
            <Col span={4}>
              <Card>
                <Statistic title="İptal" value={funnel.cancelled} />
              </Card>
            </Col>
            <Col span={4}>
              <Card>
                <Statistic title="Fiziksel keşif" value={funnel.discovery} />
              </Card>
            </Col>
          </Row>

          <Card title="İptal / Ret nedenleri (ilk 5)">
            <Space size={[8, 8]} wrap>
              {funnel.topCancel?.length
                ? funnel.topCancel.map((c) => (
                  <Tag key={c.reason} color="volcano">
                    {c.reason} ({c.count})
                  </Tag>
                ))
                : <Typography.Text type="secondary">Kayıt yok</Typography.Text>}
            </Space>
          </Card>

          <Card>
            <Table<JobDto>
              loading={isLoading}
              rowKey="id"
              dataSource={filtered}
              columns={columns}
              pagination={{ pageSize: 15 }}
            />
          </Card>
        </Space>
      </LayoutShell>
    </AuthGuard>
  );
}
