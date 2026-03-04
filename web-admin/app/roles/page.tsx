'use client';


import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchAdminWhitelist, upsertAdminWhitelist, deleteAdminWhitelist } from '../../lib/firestore';
import type { AdminWhitelistEntry } from '../../lib/types';
import { Card, Space, Typography, Form, Input, Select, Button, Table, Tag, Popconfirm, message } from 'antd';

const roleOptions = [
  { value: 'admin', label: 'Admin' },
  { value: 'moderator', label: 'Moderator' },
  { value: 'support', label: 'Destek' },
];

export default function RolesPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-whitelist'],
    queryFn: fetchAdminWhitelist,
  });
  const [form] = Form.useForm<AdminWhitelistEntry>();

  const saveMutation = useMutation({
    mutationFn: (payload: AdminWhitelistEntry) => upsertAdminWhitelist(payload),
    onSuccess: () => {
      message.success('Kayıt güncellendi');
      queryClient.invalidateQueries({ queryKey: ['admin-whitelist'] });
      form.resetFields();
    },
    onError: () => message.error('Kaydedilemedi'),
  });

  const deleteMutation = useMutation({
    mutationFn: (email: string) => deleteAdminWhitelist(email),
    onSuccess: () => {
      message.success('Silindi');
      queryClient.invalidateQueries({ queryKey: ['admin-whitelist'] });
    },
    onError: () => message.error('Silinemedi'),
  });

  const onFinish = (values: any) => {
    saveMutation.mutate({
      email: values.email.trim().toLowerCase(),
      roles: values.roles,
    });
  };

  const columns = [
    { title: 'E-posta', dataIndex: 'email' },
    {
      title: 'Roller',
      dataIndex: 'roles',
      render: (roles: string[]) => (
        <Space size={4} wrap>
          {roles?.map((r) => (
            <Tag key={r} color={r === 'admin' ? 'green' : r === 'moderator' ? 'blue' : 'purple'}>
              {r}
            </Tag>
          )) || '—'}
        </Space>
      ),
    },
    {
      title: 'Son güncelleme',
      dataIndex: 'updatedAt',
      render: (d: Date) => (d ? d.toLocaleString('tr-TR') : '—'),
    },
    {
      title: 'İşlem',
      render: (_: any, record: AdminWhitelistEntry) => (
        <Space>
          <Button
            size="small"
            onClick={() => form.setFieldsValue({ email: record.email, roles: record.roles })}
            disabled={saveMutation.isPending}
          >
            Düzenle
          </Button>
          <Popconfirm
            title="Silinsin mi?"
            onConfirm={() => deleteMutation.mutate(record.email)}
            okButtonProps={{ loading: deleteMutation.isPending }}
          >
            <Button size="small" danger>
              Sil
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <AuthGuard>
      <LayoutShell>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>
              Roller & Yetki
            </Typography.Title>
            <Typography.Text type="secondary">
              Admin/moderator/destek rolleri için e-posta whitelist. Not: Auth custom claim ataması backend ile
              yapılmalıdır.
            </Typography.Text>
          </div>

          <Card title="E-posta ekle/güncelle">
            <Form layout="inline" form={form} onFinish={onFinish}>
              <Form.Item
                name="email"
                rules={[
                  { required: true, message: 'E-posta girin' },
                  { type: 'email', message: 'Geçerli e-posta girin' },
                ]}
              >
                <Input placeholder="ornek@domain.com" style={{ width: 240 }} />
              </Form.Item>
              <Form.Item
                name="roles"
                rules={[{ required: true, message: 'En az bir rol seçin' }]}
                style={{ minWidth: 220 }}
              >
                <Select
                  mode="multiple"
                  placeholder="Roller"
                  options={roleOptions}
                  style={{ minWidth: 240 }}
                  maxTagCount="responsive"
                />
              </Form.Item>
              <Form.Item>
                <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
                  Kaydet
                </Button>
              </Form.Item>
            </Form>
          </Card>

          <Card title="Whitelist">
            <Table<AdminWhitelistEntry>
              loading={isLoading}
              rowKey="email"
              dataSource={data}
              columns={columns}
              pagination={{ pageSize: 10 }}
            />
          </Card>
        </Space>
      </LayoutShell>
    </AuthGuard>
  );
}
