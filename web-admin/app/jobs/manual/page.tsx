'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Form, Input, InputNumber, Select, Space, message } from 'antd';
import AuthGuard from '../../../components/AuthGuard';
import LayoutShell from '../../../components/LayoutShell';
import { createJobAsAdmin } from '../../../lib/firestore';
import { useState } from 'react';

export default function ManualJobPage() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const [isProject, setIsProject] = useState(false);

  const mutation = useMutation({
    mutationFn: createJobAsAdmin,
    onSuccess: () => {
      message.success('İş oluşturuldu');
      form.resetFields();
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (e: any) => message.error(e?.message || 'İş oluşturulamadı'),
  });

  return (
    <AuthGuard>
      <LayoutShell>
        <Card title="Call-Center Manuel İş Oluştur" style={{ maxWidth: 720 }}>
          <Form
            layout="vertical"
            form={form}
            onFinish={(vals) =>
              mutation.mutate({
                title: vals.title,
                description: vals.description,
                customerId: vals.customerId,
                providerId: vals.providerId || undefined,
                category: vals.category,
                subCategory: vals.subCategory,
                address: vals.address,
                city: vals.city,
                district: vals.district,
                price: vals.price || undefined,
                isProject: isProject,
                requiredCrew: isProject ? vals.requiredCrew || 0 : undefined,
                createdByAdminId: vals.adminId,
                impersonatedProviderId: vals.impersonatedProviderId || undefined,
                status: 'pending',
                paymentStatus: 'odemeAlinmadi',
              })
            }
          >
            <Form.Item name="adminId" label="Admin/Call-Center ID" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Space size="small" style={{ width: '100%' }}>
              <Form.Item name="customerId" label="Müşteri ID" rules={[{ required: true }]} style={{ flex: 1 }}>
                <Input />
              </Form.Item>
              <Form.Item name="providerId" label="Usta ID (opsiyonel)" style={{ flex: 1 }}>
                <Input />
              </Form.Item>
            </Space>
            <Form.Item name="title" label="Başlık" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="description" label="Açıklama" rules={[{ required: true }]}>
              <Input.TextArea rows={3} />
            </Form.Item>
            <Space size="small" style={{ width: '100%' }}>
              <Form.Item name="category" label="Kategori" rules={[{ required: true }]} style={{ flex: 1 }}>
                <Input />
              </Form.Item>
              <Form.Item name="subCategory" label="İş Türü/Detay" style={{ flex: 1 }}>
                <Input />
              </Form.Item>
            </Space>
            <Space size="small" style={{ width: '100%' }}>
              <Form.Item name="city" label="İl" style={{ flex: 1 }}>
                <Input />
              </Form.Item>
              <Form.Item name="district" label="İlçe" style={{ flex: 1 }}>
                <Input />
              </Form.Item>
            </Space>
            <Form.Item name="address" label="Adres" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Space size="small" style={{ width: '100%' }}>
              <Form.Item name="price" label="Tahmini Fiyat (opsiyonel)" style={{ flex: 1 }}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="impersonatedProviderId" label="Usta adına (impersonation)" style={{ flex: 1 }}>
                <Input />
              </Form.Item>
            </Space>
            <Form.Item name="isProject" label="Proje / ekip işi" valuePropName="checked" initialValue={false}>
              <Select
                options={[
                  { value: false, label: 'Hayır' },
                  { value: true, label: 'Evet' },
                ]}
                onChange={(v) => setIsProject(!!v)}
              />
            </Form.Item>
            {isProject && (
              <Form.Item name="requiredCrew" label="Ekip sayısı" rules={[{ required: true }]}>
                <InputNumber min={2} style={{ width: '100%' }} />
              </Form.Item>
            )}

            <Button type="primary" htmlType="submit" loading={mutation.isPending} block>
              İş Oluştur
            </Button>
          </Form>
        </Card>
      </LayoutShell>
    </AuthGuard>
  );
}
