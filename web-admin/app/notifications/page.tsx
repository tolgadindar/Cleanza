'use client';

import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import {
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
  Typography,
} from 'antd';
import {
  fetchNotificationTemplates,
  upsertNotificationTemplate,
  deleteNotificationTemplate,
  sendSegmentNotification,
} from '../../lib/firestore';
import type { NotificationTemplateDto } from '../../lib/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { SendOutlined } from '@ant-design/icons';

const channelColors: Record<string, string> = {
  push: 'geekblue',
  'in-app': 'purple',
  both: 'green',
};

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ['notification-templates'],
    queryFn: fetchNotificationTemplates,
  });

  const [form] = Form.useForm<NotificationTemplateDto>();
  const [editing, setEditing] = useState<NotificationTemplateDto | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: (payload: Partial<NotificationTemplateDto>) => upsertNotificationTemplate(payload),
    onSuccess: () => {
      message.success('Şablon kaydedildi');
      queryClient.invalidateQueries({ queryKey: ['notification-templates'] });
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
    },
    onError: () => message.error('Şablon kaydedilemedi'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteNotificationTemplate(id),
    onSuccess: () => {
      message.success('Şablon silindi');
      queryClient.invalidateQueries({ queryKey: ['notification-templates'] });
    },
    onError: () => message.error('Şablon silinemedi'),
  });

  const sendMutation = useMutation({
    mutationFn: (template: NotificationTemplateDto) => sendSegmentNotification({
      title: template.title,
      body: template.body,
      segment: template.segment,
      deeplink: template.deeplink,
    }),
    onSuccess: (data) => {
      if (data.count === 0) {
        message.warning('Bu segmente uygun kullanıcı bulunamadı.');
      } else {
        message.success(`${data.count} kişiye bildirim gönderildi!`);
      }
    },
    onError: (err: any) => {
      console.error(err);
      message.error('Bildirim gönderilemedi: ' + err.message);
    }
  });

  const handleSendClick = (record: NotificationTemplateDto) => {
    Modal.confirm({
      title: 'Bildirimi Gönder',
      content: `"${record.title}" başlıklı bildirimi seçili segmente (${record.segment?.role || 'Herkes'}) göndermek istediğinize emin misiniz?`,
      okText: 'Evet, Gönder',
      cancelText: 'İptal',
      onOk: () => sendMutation.mutate(record),
    });
  };

  const openModal = (record?: NotificationTemplateDto) => {
    setEditing(record || null);
    setModalOpen(true);
    if (record) {
      form.setFieldsValue({
        ...record,
        segment: {
          role: record.segment?.role ?? 'all',
          city: record.segment?.city,
        },
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        channel: 'push',
        active: true,
        segment: { role: 'all' },
      });
    }
  };

  const handleSubmit = (values: any) => {
    mutation.mutate({ ...editing, ...values, id: editing?.id });
  };

  const columns = useMemo(
    () => [
      { title: 'Başlık', dataIndex: 'title', ellipsis: true },
      { title: 'Mesaj', dataIndex: 'body', ellipsis: true },
      {
        title: 'Kanal',
        dataIndex: 'channel',
        render: (c: string) => <Tag color={channelColors[c] || 'blue'}>{c}</Tag>,
      },
      {
        title: 'Segment',
        dataIndex: 'segment',
        render: (s: NotificationTemplateDto['segment']) => {
          const role = s?.role || 'all';
          const city = s?.city;
          if (role === 'all' && !city) return 'Tümü';
          return (
            <Space size={4} wrap>
              <Tag>{role}</Tag>
              {city ? <Tag color="geekblue">{city}</Tag> : null}
            </Space>
          );
        },
      },
      {
        title: 'Durum',
        dataIndex: 'active',
        render: (v: boolean) => <Tag color={v ? 'green' : 'red'}>{v ? 'Aktif' : 'Pasif'}</Tag>,
      },
      { title: 'Deeplink', dataIndex: 'deeplink', ellipsis: true, render: (v: string) => v || '—' },
      {
        title: 'Aksiyon',
        render: (_: any, record: NotificationTemplateDto) => (
          <Space>
            <Button size="small" icon={<SendOutlined />} onClick={() => handleSendClick(record)}>
              Gönder
            </Button>
            <Button size="small" onClick={() => openModal(record)}>
              Düzenle
            </Button>
            <Button
              size="small"
              danger
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(record.id)}
            >
              Sil
            </Button>
          </Space>
        ),
      },
    ],
    [deleteMutation],
  );

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Space style={{ justifyContent: 'space-between', width: '100%' }}>
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                Bildirim Şablonları
              </Typography.Title>
              <Typography.Text type="secondary">
                Push + in-app bildirim içeriklerini ve segmentlerini yönetin.
              </Typography.Text>
            </div>
            <Button type="primary" onClick={() => openModal()} disabled={mutation.isPending}>
              Yeni Şablon
            </Button>
          </Space>

          <Table<NotificationTemplateDto>
            loading={isLoading}
            rowKey="id"
            dataSource={data}
            columns={columns}
          />
        </div>

        <Modal
          title={editing ? 'Şablonu Düzenle' : 'Yeni Şablon'}
          open={modalOpen}
          onCancel={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          onOk={() => form.submit()}
          confirmLoading={mutation.isPending}
          okText="Kaydet"
        >
          <Form layout="vertical" form={form} onFinish={handleSubmit}>
            <Form.Item
              label="Başlık"
              name="title"
              rules={[{ required: true, message: 'Başlık gerekli' }]}
            >
              <Input placeholder="Örn: Yeni teklifin var" />
            </Form.Item>
            <Form.Item
              label="Mesaj"
              name="body"
              rules={[{ required: true, message: 'Mesaj gerekli' }]}
            >
              <Input.TextArea rows={3} placeholder="Örn: Teklif detaylarını inceleyin." />
            </Form.Item>
            <Form.Item label="Deeplink" name="deeplink">
              <Input placeholder="Örn: cleanza://job/123" />
            </Form.Item>
            <Form.Item label="Kanal" name="channel" initialValue="push">
              <Select
                options={[
                  { value: 'push', label: 'Push' },
                  { value: 'in-app', label: 'In-app' },
                  { value: 'both', label: 'Push + In-app' },
                ]}
              />
            </Form.Item>
            <Form.Item label="Segment">
              <Input.Group compact>
                <Form.Item name={['segment', 'role']} initialValue="all" noStyle>
                  <Select
                    style={{ width: '40%' }}
                    options={[
                      { value: 'all', label: 'Herkes' },
                      { value: 'customer', label: 'Müşteri' },
                      { value: 'provider', label: 'Usta' },
                    ]}
                  />
                </Form.Item>
                <Form.Item name={['segment', 'city']} noStyle>
                  <Input style={{ width: '60%' }} placeholder="Şehir (opsiyonel)" />
                </Form.Item>
              </Input.Group>
            </Form.Item>
            <Form.Item label="Aktif" name="active" valuePropName="checked" initialValue>
              <Switch />
            </Form.Item>
          </Form>
        </Modal>
      </LayoutShell>
    </AuthGuard>
  );
}


