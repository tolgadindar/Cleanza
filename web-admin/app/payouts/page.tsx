'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Table, Tag, Button, Space, DatePicker, Select, message, Popconfirm } from 'antd';
import dayjs from 'dayjs';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import {
  fetchPayoutRequests,
  updatePayoutStatus,
} from '../../lib/firestore';
import type { PayoutRequestDto } from '../../lib/types';
import { downloadCsv } from '../../lib/exportCsv';

const statusColors: Record<string, string> = {
  pending: 'gold',
  approved: 'blue',
  rejected: 'red',
  paid: 'green',
};

export default function PayoutsPage() {
  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ['payouts'],
    queryFn: fetchPayoutRequests,
  });
  const [status, setStatus] = useState<string | undefined>();
  const [range, setRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);

  const mutation = useMutation({
    mutationFn: async ({ id, next, note }: { id: string; next: PayoutRequestDto['status']; note?: string }) =>
      updatePayoutStatus(id, next, note),
    onSuccess: () => {
      message.success('Güncellendi');
      refetch();
    },
    onError: () => message.error('Güncelleme başarısız'),
  });

  const filtered = useMemo(() => {
    return data.filter((p) => {
      const statusOk = status ? p.status === status : true;
      const dateOk =
        range && range[0] && range[1] && p.createdAt
          ? dayjs(p.createdAt).isBetween(range[0], range[1], 'day', '[]')
          : true;
      return statusOk && dateOk;
    });
  }, [data, range, status]);

  const exportCsv = () => {
    if (!filtered.length) return;
    downloadCsv<PayoutRequestDto>('payouts.csv', filtered, [
      { label: 'ID', value: (r) => r.id },
      { label: 'Usta', value: (r) => r.providerId },
      { label: 'IBAN', value: (r) => r.iban || '' },
      { label: 'Tutar', value: (r) => r.amount },
      { label: 'Durum', value: (r) => r.status },
      { label: 'Talep', value: (r) => (r.createdAt ? dayjs(r.createdAt).format('YYYY-MM-DD HH:mm') : '') },
      { label: 'Onay', value: (r) => (r.approvedAt ? dayjs(r.approvedAt).format('YYYY-MM-DD HH:mm') : '') },
      { label: 'Ödendi', value: (r) => (r.paidAt ? dayjs(r.paidAt).format('YYYY-MM-DD HH:mm') : '') },
      { label: 'Not', value: (r) => r.adminNote || '' },
    ]);
  };

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <Space wrap>
            <Select
              allowClear
              placeholder="Durum"
              style={{ minWidth: 160 }}
              value={status}
              onChange={(v) => setStatus(v || undefined)}
              options={[
                { value: 'pending', label: 'pending' },
                { value: 'approved', label: 'approved' },
                { value: 'rejected', label: 'rejected' },
                { value: 'paid', label: 'paid' },
              ]}
            />
            <DatePicker.RangePicker value={range as any} onChange={(v) => setRange(v as any)} />
          </Space>
          <Space>
            <Button onClick={exportCsv} disabled={!filtered.length}>
              CSV indir
            </Button>
          </Space>
        </div>

        <Table<PayoutRequestDto>
          rowKey="id"
          loading={isLoading}
          dataSource={filtered}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: 'Usta', dataIndex: 'providerId' },
            { title: 'IBAN', dataIndex: 'iban' },
            { title: 'Tutar', dataIndex: 'amount' },
            {
              title: 'Durum',
              dataIndex: 'status',
              render: (t) => <Tag color={statusColors[t] || 'default'}>{t}</Tag>,
            },
            {
              title: 'Talep',
              dataIndex: 'createdAt',
              render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
            },
            {
              title: 'Onay',
              dataIndex: 'approvedAt',
              render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
            },
            {
              title: 'Ödendi',
              dataIndex: 'paidAt',
              render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
            },
            { title: 'Not', dataIndex: 'adminNote', render: (t) => t || '—' },
            {
              title: 'Aksiyon',
              render: (_, r) => (
                <Space>
                  <Popconfirm
                    title="Onayla"
                    onConfirm={() => mutation.mutate({ id: r.id, next: 'approved' })}
                    okText="Evet"
                    cancelText="Vazgeç"
                  >
                    <Button size="small" disabled={r.status !== 'pending'} loading={mutation.isPending}>
                      Onayla
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="Reddet"
                    onConfirm={() => mutation.mutate({ id: r.id, next: 'rejected' })}
                    okText="Evet"
                    cancelText="Vazgeç"
                  >
                    <Button size="small" danger disabled={r.status !== 'pending'} loading={mutation.isPending}>
                      Reddet
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="Ödendi olarak işaretle"
                    onConfirm={() => mutation.mutate({ id: r.id, next: 'paid' })}
                    okText="Evet"
                    cancelText="Vazgeç"
                  >
                    <Button size="small" type="primary" disabled={r.status !== 'approved'} loading={mutation.isPending}>
                      Ödendi
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </LayoutShell>
    </AuthGuard>
  );
}
