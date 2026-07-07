'use client';

import { useMemo, useState } from 'react';
import { Table, Tag, Button, Space, Input, Select } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { useAdminQuery } from '../../hooks/useAdminQuery';
import { fetchJobs } from '../../lib/firestore';
import type { JobDto } from '../../lib/types';
import Link from 'next/link';
import dayjs from 'dayjs';
import { downloadCsv } from '../../lib/exportCsv';

export default function JobsPage() {
  const { data = [], isLoading } = useAdminQuery({ queryKey: ['jobs'], queryFn: fetchJobs });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>();

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const city = cityFilter.trim().toLowerCase();
    return data.filter((j) => {
      const matchesSearch = term ? (j.title || '').toLowerCase().includes(term) : true;
      const matchesStatus = statusFilter ? j.status === statusFilter : true;
      const matchesCity = city ? (j.city || '').toLowerCase().includes(city) : true;
      const matchesCategory = categoryFilter ? j.category === categoryFilter : true;
      return matchesSearch && matchesStatus && matchesCity && matchesCategory;
    });
  }, [data, search, statusFilter, cityFilter, categoryFilter]);

  const statusOptions = [
    { value: 'pending', label: 'Pending' },
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'dispute', label: 'Dispute' },
  ];

  const categoryOptions = Array.from(new Set(data.map((j) => j.category).filter(Boolean))).map((c) => ({
    value: c!,
    label: c!,
  }));

  const exportCsv = () => {
    downloadCsv<JobDto>('jobs.csv', filtered, [
      { label: 'ID', value: (r) => r.id },
      { label: 'Başlık', value: (r) => r.title },
      { label: 'Kategori', value: (r) => r.category },
      { label: 'Şehir', value: (r) => r.city },
      { label: 'İlçe', value: (r) => r.district },
      { label: 'Proje', value: (r) => (r.isProject ? 'Evet' : 'Hayır') },
      { label: 'Gerekli Ekip', value: (r) => (r.requiredCrew ? `${r.requiredCrew}+` : '') },
      { label: 'Durum', value: (r) => r.status },
      { label: 'Ödeme', value: (r) => r.paymentStatus },
      {
        label: 'Tarih',
        value: (r) => (r.createdAt ? dayjs(r.createdAt).format('YYYY-MM-DD HH:mm') : ''),
      },
    ]);
  };

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Space wrap>
            <Input
              placeholder="Başlık ara"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 200 }}
            />
            <Input
              placeholder="Şehir"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              style={{ width: 160 }}
            />
            <Select
              allowClear
              placeholder="Durum"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v || undefined)}
              options={statusOptions}
              style={{ width: 160 }}
            />
            <Select
              allowClear
              placeholder="Kategori"
              value={categoryFilter}
              onChange={(v) => setCategoryFilter(v || undefined)}
              options={categoryOptions}
              style={{ width: 200 }}
            />
          </Space>
          <Space>
            <Button onClick={exportCsv} disabled={!filtered.length}>
              CSV indir
            </Button>
          </Space>
        </div>
        <Table<JobDto>
          loading={isLoading}
          rowKey="id"
          dataSource={filtered}
          columns={[
            {
              title: 'Başlık',
              dataIndex: 'title',
              render: (text, record) => <Link href={`/jobs/${record.id}`}>{text || '—'}</Link>,
            },
            { title: 'Kategori', dataIndex: 'category' },
            { title: 'Şehir', dataIndex: 'city' },
            { title: 'İlçe', dataIndex: 'district' },
            {
              title: 'Proje',
              dataIndex: 'isProject',
              render: (v, record) =>
                v ? (
                  <Tag color="purple">{record.requiredCrew ? `Proje / ${record.requiredCrew}+` : 'Proje'}</Tag>
                ) : (
                  <Tag>Normal</Tag>
                ),
            },
            {
              title: 'Durum',
              dataIndex: 'status',
              render: (t) => (t ? <Tag color="blue">{t}</Tag> : '—'),
            },
            {
              title: 'Ödeme',
              dataIndex: 'paymentStatus',
              render: (t) => (t ? <Tag color="green">{t}</Tag> : '—'),
            },
            {
              title: 'Tarih',
              dataIndex: 'createdAt',
              render: (v) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
            },
          ]}
        />
      </LayoutShell>
    </AuthGuard>
  );
}

