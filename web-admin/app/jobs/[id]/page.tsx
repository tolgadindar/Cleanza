'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Card, Descriptions, Table, Tag } from 'antd';
import AuthGuard from '../../../components/AuthGuard';
import LayoutShell from '../../../components/LayoutShell';
import { fetchJob, fetchOffersByJob } from '../../../lib/firestore';
import dayjs from 'dayjs';

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();

  const jobQuery = useQuery({
    queryKey: ['jobs', params.id],
    queryFn: () => fetchJob(params.id),
  });

  const offersQuery = useQuery({
    queryKey: ['offers', params.id],
    queryFn: () => fetchOffersByJob(params.id),
  });

  const job = jobQuery.data;
  const offers = offersQuery.data || [];

  return (
    <AuthGuard>
      <LayoutShell>
        <Card loading={jobQuery.isLoading} title={job?.title || 'İş Detayı'}>
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label="Durum">
              {job?.status ? <Tag color="blue">{job.status}</Tag> : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Ödeme">
              {job?.paymentStatus ? <Tag color="green">{job.paymentStatus}</Tag> : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Kategori">{job?.category || '—'}</Descriptions.Item>
            <Descriptions.Item label="Müşteri">{job?.customerId || '—'}</Descriptions.Item>
            <Descriptions.Item label="Usta">{job?.providerId || '—'}</Descriptions.Item>
            <Descriptions.Item label="Şehir/İlçe">
              {job?.city || '—'} / {job?.district || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Tarih">
              {job?.createdAt ? dayjs(job.createdAt).format('DD.MM.YYYY HH:mm') : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Fiyat">{job?.price ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Açıklama" span={2}>
              {job?.description || '—'}
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <Card title="Teklifler" style={{ marginTop: 16 }} loading={offersQuery.isLoading}>
          <Table
            rowKey="id"
            dataSource={offers}
            pagination={false}
            columns={[
              { title: 'Usta', dataIndex: 'providerId' },
              { title: 'Fiyat', dataIndex: 'price' },
              {
                title: 'Durum',
                dataIndex: 'status',
                render: (t) => (t ? <Tag>{t}</Tag> : '—'),
              },
              {
                title: 'Not',
                dataIndex: 'note',
                render: (t) => t || '—',
              },
              {
                title: 'Tarih',
                dataIndex: 'createdAt',
                render: (v: Date | undefined) =>
                  v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—',
              },
            ]}
          />
        </Card>
      </LayoutShell>
    </AuthGuard>
  );
}

