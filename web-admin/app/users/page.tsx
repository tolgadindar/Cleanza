'use client';

import { useQuery } from '@tanstack/react-query';
import { Table, Tag, Input, Button, Space, Select, Popconfirm, message, Modal, List } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchUsers, updateUserStatus, fetchProviderQuestions } from '../../lib/firestore';
import type { UserDto } from '../../lib/types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { downloadCsv } from '../../lib/exportCsv';
import { useMutation, useQueryClient } from '@tanstack/react-query';

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['users'], queryFn: fetchUsers });
  const { data: providerQuestions = [], isLoading: isLoadingQuestions } = useQuery({
    queryKey: ['provider-questions'],
    queryFn: fetchProviderQuestions,
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [roleFilter, setRoleFilter] = useState<string | undefined>();
  const [cityFilter, setCityFilter] = useState('');
  const [answersModal, setAnswersModal] = useState<{
    open: boolean;
    userName?: string;
    answers?: string[];
  }>({ open: false });

  const statusColors: Record<string, string> = {
    active: 'green',
    suspended: 'orange',
    banned: 'red',
  };

  const mutateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'banned' | 'suspended' }) =>
      updateUserStatus(id, status),
    onSuccess: () => {
      message.success('Durum güncellendi');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: () => message.error('Durum güncellenemedi'),
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const city = cityFilter.trim().toLowerCase();
    return data.filter((u) => {
      const matchesSearch = term ? (u.displayName || '').toLowerCase().includes(term) : true;
      const matchesStatus = statusFilter ? u.status === statusFilter : true;
      const matchesRole = roleFilter ? u.userType === roleFilter : true;
      const matchesCity = city ? (u.city || '').toLowerCase().includes(city) : true;
      return matchesSearch && matchesStatus && matchesRole && matchesCity;
    });
  }, [data, search, statusFilter, roleFilter, cityFilter]);

  const questionMap = useMemo(() => {
    const map = new Map<string, string>();
    providerQuestions.forEach((q) => map.set(q.id, q.question));
    return map;
  }, [providerQuestions]);

  const exportCsv = () => {
    downloadCsv<UserDto>('users.csv', filtered, [
      { label: 'ID', value: (r) => r.id },
      { label: 'Ad Soyad', value: (r) => r.displayName },
      { label: 'Email', value: (r) => r.email },
      { label: 'Rol', value: (r) => r.userType },
      { label: 'Şehir', value: (r) => r.city },
      { label: 'İlçe', value: (r) => r.district },
      { label: 'Rating', value: (r) => r.rating },
      { label: 'Toplam İş', value: (r) => r.totalJobs },
    ]);
  };

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 12, display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Input
            placeholder="İsim ara"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 260 }}
          />
          <Input
            placeholder="Şehir"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            style={{ maxWidth: 180 }}
          />
          <Select
            allowClear
            placeholder="Durum"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v || undefined)}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'banned', label: 'Banned' },
            ]}
            style={{ minWidth: 160 }}
          />
          <Select
            allowClear
            placeholder="Rol"
            value={roleFilter}
            onChange={(v) => setRoleFilter(v || undefined)}
            options={[
              { value: 'customer', label: 'Customer' },
              { value: 'provider', label: 'Provider' },
            ]}
            style={{ minWidth: 160 }}
          />
          <Space>
            <Button onClick={exportCsv} disabled={!filtered.length}>
              CSV indir
            </Button>
          </Space>
        </div>
        <Table<UserDto>
          loading={isLoading}
          rowKey="id"
          dataSource={filtered}
          columns={[
            {
              title: 'Ad Soyad',
              dataIndex: 'displayName',
              render: (text, record) => (
                <Space size={4}>
                  <Link href={`/users/${record.id}`}>{text || '—'}</Link>
                  {record.isTestAccount ? <Tag color="purple">Test</Tag> : null}
                </Space>
              ),
            },
            { title: 'Email', dataIndex: 'email' },
            {
              title: 'Rol',
              dataIndex: 'userType',
              render: (t) =>
                t ? <Tag color={t === 'provider' ? 'geekblue' : 'green'}>{t}</Tag> : '—',
            },
            { title: 'Şehir', dataIndex: 'city' },
            { title: 'İlçe', dataIndex: 'district' },
            { title: 'Rating', dataIndex: 'rating' },
            { title: 'Toplam İş', dataIndex: 'totalJobs' },
            { title: 'Rapor', dataIndex: 'reportsCount', render: (v) => v ?? '—' },
            {
              title: 'Usta Soruları',
              dataIndex: 'providerQuestionAnswers',
              render: (answers, record) => {
                const count = answers?.length || 0;
                if (!count) return '—';
                return (
                  <Button
                    type="link"
                    size="small"
                    onClick={() =>
                      setAnswersModal({
                        open: true,
                        userName: record.displayName || record.email || record.id,
                        answers,
                      })
                    }
                  >
                    {count} yanıt
                  </Button>
                );
              },
            },
            {
              title: 'Durum',
              dataIndex: 'status',
              render: (t) => (t ? <Tag color={statusColors[t] || 'default'}>{t}</Tag> : '—'),
            },
            {
              title: 'Aksiyon',
              render: (_, r) => (
                <Space>
                  <Popconfirm
                    title="Hesabı askıya al"
                    onConfirm={() => mutateStatus.mutate({ id: r.id, status: 'suspended' })}
                  >
                    <Button size="small" disabled={mutateStatus.isPending || r.status === 'suspended'}>
                      Askıya al
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="Hesabı banla"
                    onConfirm={() => mutateStatus.mutate({ id: r.id, status: 'banned' })}
                  >
                    <Button size="small" danger disabled={mutateStatus.isPending || r.status === 'banned'}>
                      Banla
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="Aktif et"
                    onConfirm={() => mutateStatus.mutate({ id: r.id, status: 'active' })}
                  >
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      disabled={mutateStatus.isPending || r.status === 'active'}
                    >
                      Aktif et
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
        <Modal
          open={answersModal.open}
          title={`${answersModal.userName || 'Kullanıcı'} - Usta Soruları`}
          onCancel={() => setAnswersModal({ open: false })}
          footer={null}
          width={520}
        >
          {isLoadingQuestions ? (
            <div style={{ padding: 12 }}>Sorular yükleniyor...</div>
          ) : (answersModal.answers?.length || 0) === 0 ? (
            <div style={{ padding: 12 }}>Yanıt bulunamadı.</div>
          ) : (
            <List
              dataSource={answersModal.answers}
              renderItem={(id) => (
                <List.Item>
                  <List.Item.Meta
                    title={questionMap.get(id) || 'Silinmiş/aktif olmayan soru'}
                    description={<span style={{ color: '#94a3b8' }}>{id}</span>}
                  />
                </List.Item>
              )}
            />
          )}
        </Modal>
      </LayoutShell>
    </AuthGuard>
  );
}

