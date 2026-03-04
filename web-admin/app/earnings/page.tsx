'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Table, Button, Space, Drawer, Tag } from 'antd';
import dayjs from 'dayjs';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchLedgerByProvider, fetchProviderBalances } from '../../lib/firestore';
import type { BalanceLedgerDto, ProviderBalanceDto } from '../../lib/types';
import { downloadCsv } from '../../lib/exportCsv';

export default function EarningsPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['provider-balances'],
    queryFn: fetchProviderBalances,
  });

  const [selectedProvider, setSelectedProvider] = useState<string | null>(null);
  const ledgerQuery = useQuery({
    queryKey: ['ledger', selectedProvider],
    queryFn: () => fetchLedgerByProvider(selectedProvider || ''),
    enabled: !!selectedProvider,
  });

  const exportCsv = () => {
    if (!data.length) return;
    downloadCsv<ProviderBalanceDto>('provider-balances.csv', data, [
      { label: 'Provider', value: (r) => r.providerId },
      { label: 'Kullanılabilir', value: (r) => r.available ?? '' },
      { label: 'Bekleyen Çekim', value: (r) => r.pendingPayout ?? '' },
      { label: 'Toplam Kazanç', value: (r) => r.totalEarned ?? '' },
      { label: 'Güncellendi', value: (r) => (r.updatedAt ? dayjs(r.updatedAt).format('YYYY-MM-DD HH:mm') : '') },
    ]);
  };

  const columns = useMemo(
    () => [
      { title: 'Usta', dataIndex: 'providerId' },
      { title: 'Kullanılabilir', dataIndex: 'available' },
      { title: 'Bekleyen Çekim', dataIndex: 'pendingPayout' },
      { title: 'Toplam Kazanç', dataIndex: 'totalEarned' },
      {
        title: 'Güncellendi',
        dataIndex: 'updatedAt',
        render: (v: Date | undefined) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
      },
      {
        title: 'Hareketler',
        render: (_: any, r: ProviderBalanceDto) => (
          <Button size="small" onClick={() => setSelectedProvider(r.providerId)}>
            Görüntüle
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
          <Space>
            <Button onClick={exportCsv} disabled={!data.length}>
              CSV indir
            </Button>
          </Space>
        </div>
        <Table<ProviderBalanceDto>
          rowKey="providerId"
          loading={isLoading}
          dataSource={data}
          columns={columns}
          pagination={{ pageSize: 20 }}
        />

        <Drawer
          title={`Hareketler • ${selectedProvider || ''}`}
          width={520}
          open={!!selectedProvider}
          onClose={() => setSelectedProvider(null)}
        >
          <Table<BalanceLedgerDto>
            rowKey="id"
            loading={ledgerQuery.isFetching}
            dataSource={ledgerQuery.data || []}
            pagination={{ pageSize: 15 }}
            columns={[
              {
                title: 'Tip',
                dataIndex: 'type',
                render: (t) => <Tag>{t}</Tag>,
              },
              { title: 'Tutar', dataIndex: 'amount' },
              { title: 'İş', dataIndex: 'jobId' },
              { title: 'Ödeme', dataIndex: 'paymentId' },
              { title: 'Çekim', dataIndex: 'payoutRequestId' },
              {
                title: 'Tarih',
                dataIndex: 'createdAt',
                render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
              },
              { title: 'Not', dataIndex: 'note', render: (t) => t || '—' },
            ]}
          />
        </Drawer>
      </LayoutShell>
    </AuthGuard>
  );
}
