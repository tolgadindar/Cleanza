'use client';

import { useQuery } from '@tanstack/react-query';
import { Table, Tag, Button, Space } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchOffersByJob, fetchJobs } from '../../lib/firestore';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { downloadCsv } from '../../lib/exportCsv';

export default function OffersPage() {
  const { data: jobs = [] } = useQuery({ queryKey: ['jobs'], queryFn: fetchJobs });
  const [selectedJob, setSelectedJob] = useState<string | null>(null);

  const offersQuery = useQuery({
    queryKey: ['offers', selectedJob],
    queryFn: () => fetchOffersByJob(selectedJob || ''),
    enabled: !!selectedJob,
  });

  const options = useMemo(
    () => jobs.map((j) => ({ value: j.id, label: j.title || j.id })),
    [jobs],
  );

  const exportCsv = () => {
    if (!offersQuery.data || !offersQuery.data.length) return;
    downloadCsv('offers.csv', offersQuery.data, [
      { label: 'ID', value: (r) => r.id },
      { label: 'İş', value: (r) => r.jobId },
      { label: 'Usta', value: (r) => r.providerId },
      { label: 'Fiyat', value: (r) => r.price },
      { label: 'Durum', value: (r) => r.status },
      { label: 'Not', value: (r) => r.note || '' },
      {
        label: 'Tarih',
        value: (r) => (r.createdAt ? dayjs(r.createdAt).format('YYYY-MM-DD HH:mm') : ''),
      },
    ]);
  };

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 12 }}>
          <label style={{ marginRight: 8 }}>İş seç:</label>
          <select
            value={selectedJob || ''}
            onChange={(e) => setSelectedJob(e.target.value || null)}
            style={{ padding: 8, minWidth: 240 }}
          >
            <option value="">Seçiniz</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <span style={{ marginLeft: 12 }}>
            <Space>
              <Button onClick={exportCsv} disabled={!offersQuery.data?.length}>
                CSV indir
              </Button>
            </Space>
          </span>
        </div>

        <Table
          rowKey="id"
          loading={offersQuery.isFetching}
          dataSource={offersQuery.data || []}
          pagination={false}
          columns={[
            { title: 'İş', dataIndex: 'jobId' },
            { title: 'Usta', dataIndex: 'providerId' },
            { title: 'Fiyat', dataIndex: 'price' },
            {
              title: 'Durum',
              dataIndex: 'status',
              render: (t) => (t ? <Tag>{t}</Tag> : '—'),
            },
            { title: 'Not', dataIndex: 'note', render: (t) => t || '—' },
            {
              title: 'Tarih',
              dataIndex: 'createdAt',
              render: (v: Date | undefined) =>
                v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—',
            },
          ]}
        />
      </LayoutShell>
    </AuthGuard>
  );
}

