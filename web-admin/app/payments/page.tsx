'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Table, Tag, Select, DatePicker, Space, Button } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchPayments } from '../../lib/firestore';
import type { PaymentDto } from '../../lib/types';
import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween';
dayjs.extend(isBetween);

import { downloadCsv } from '../../lib/exportCsv';

export default function PaymentsPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['payments'], queryFn: fetchPayments });
  const [status, setStatus] = useState<string | undefined>();
  const [range, setRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);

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
    downloadCsv<PaymentDto>('payments.csv', filtered, [
      { label: 'ID', value: (r) => r.id },
      { label: 'Iyzico ID', value: (r) => r.iyzicoPaymentId || '' },
      { label: 'İş', value: (r) => r.jobId || '' },
      { label: 'Müşteri', value: (r) => r.customerId || '' },
      { label: 'Usta', value: (r) => r.providerId || '' },
      { label: 'Tutar', value: (r) => r.amount ?? '' },
      { label: 'Komisyon', value: (r) => r.fee ?? '' },
      { label: 'Net', value: (r) => r.netAmount ?? '' },
      { label: 'Para Birimi', value: (r) => r.currency || '' },
      { label: 'Durum', value: (r) => r.status || '' },
      {
        label: 'Tarih',
        value: (r) => (r.createdAt ? dayjs(r.createdAt).format('YYYY-MM-DD HH:mm') : ''),
      },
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
                { value: 'success', label: 'success' },
                { value: 'pending', label: 'pending' },
                { value: 'failed', label: 'failed' },
                { value: 'refunded', label: 'refunded' },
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
        <Table<PaymentDto>
          rowKey="id"
          loading={isLoading}
          dataSource={filtered}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: 'İş', dataIndex: 'jobId' },
            { title: 'Müşteri', dataIndex: 'customerId' },
            { title: 'Usta', dataIndex: 'providerId' },
            {
              title: 'Tutar',
              dataIndex: 'amount',
              render: (v, r) => `${v ?? '—'} ${r.currency || ''}`,
            },
            { title: 'Komisyon', dataIndex: 'fee' },
            { title: 'Net', dataIndex: 'netAmount' },
            {
              title: 'Durum',
              dataIndex: 'status',
              render: (t) => (t ? <Tag color={t === 'success' ? 'green' : 'red'}>{t}</Tag> : '—'),
            },
            {
              title: 'Tarih',
              dataIndex: 'createdAt',
              render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
            },
            {
              title: 'Iyzico ID',
              dataIndex: 'iyzicoPaymentId',
            },
          ]}
        />
      </LayoutShell>
    </AuthGuard>
  );
}

