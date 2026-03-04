'use client';

import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Form, Input, InputNumber, Switch, Table, Tag, Space, Popconfirm, message } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import {
  fetchProviderQuestions,
  upsertProviderQuestion,
  deleteProviderQuestion,
} from '../../lib/firestore';
import type { ProviderQuestionDto } from '../../lib/types';

export default function ProviderQuestionsPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['providerQuestions'], queryFn: fetchProviderQuestions });
  const [form] = Form.useForm<ProviderQuestionDto>();

  const upsert = useMutation({
    mutationFn: (payload: Partial<ProviderQuestionDto>) => upsertProviderQuestion(payload),
    onSuccess: () => {
      message.success('Kaydedildi');
      queryClient.invalidateQueries({ queryKey: ['providerQuestions'] });
      form.resetFields();
    },
    onError: (err: any) => message.error(err?.message || 'Kaydedilemedi'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteProviderQuestion(id),
    onSuccess: () => {
      message.success('Silindi');
      queryClient.invalidateQueries({ queryKey: ['providerQuestions'] });
    },
    onError: () => message.error('Silinemedi'),
  });

  const onSubmit = (values: ProviderQuestionDto) => {
    upsert.mutate(values);
  };

  const onEdit = (record: ProviderQuestionDto) => {
    form.setFieldsValue({
      id: record.id,
      question: record.question,
      order: record.order,
      active: record.active,
    });
  };

  useEffect(() => {
    if (!data.length) return;
    // Prefill highest order +1 for convenience
    const maxOrder = Math.max(...data.map((d) => d.order || 0), 0);
    form.setFieldsValue({ order: maxOrder + 1, active: true });
  }, [data, form]);

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 16 }}>
          <Card title="Yeni / Düzenle" bodyStyle={{ padding: 16 }}>
            <Form layout="vertical" form={form} onFinish={onSubmit}>
              <Form.Item name="id" hidden>
                <Input />
              </Form.Item>
              <Form.Item
                name="question"
                label="Soru"
                rules={[{ required: true, message: 'Soru metni girin' }]}
              >
                <Input.TextArea rows={3} placeholder="Örn: Hangi kategorilerde hizmet veriyorsunuz?" />
              </Form.Item>
              <Form.Item name="order" label="Sıra" rules={[{ required: true, message: 'Sıra değeri girin' }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="active" label="Aktif mi?" valuePropName="checked" initialValue>
                <Switch />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={upsert.isPending}>
                Kaydet
              </Button>
            </Form>
          </Card>

          <Card title="Usta Soru Listesi" bodyStyle={{ padding: 12 }}>
            <Table<ProviderQuestionDto>
              loading={isLoading}
              rowKey="id"
              dataSource={data}
              pagination={false}
              columns={[
                { title: 'Soru', dataIndex: 'question' },
                { title: 'Sıra', dataIndex: 'order', width: 80 },
                {
                  title: 'Durum',
                  dataIndex: 'active',
                  width: 90,
                  render: (v) => <Tag color={v ? 'green' : 'red'}>{v ? 'Aktif' : 'Pasif'}</Tag>,
                },
                {
                  title: 'Aksiyon',
                  width: 180,
                  render: (_, record) => (
                    <Space>
                      <Button size="small" onClick={() => onEdit(record)}>
                        Düzenle
                      </Button>
                      <Popconfirm title="Silinsin mi?" onConfirm={() => remove.mutate(record.id)}>
                        <Button size="small" danger loading={remove.isPending}>
                          Sil
                        </Button>
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      </LayoutShell>
    </AuthGuard>
  );
}
