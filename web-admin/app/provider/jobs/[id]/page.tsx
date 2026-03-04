'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { Card, Descriptions, Tag, Button, Typography, Spin, message, InputNumber, Form, Input, List, Space } from 'antd';
import AuthGuard from '../../../../components/AuthGuard';
import LayoutShell from '../../../../components/LayoutShell';
import { fetchJob, acceptJobAsProvider, markJobFinished } from '../../../../lib/providerJobs';
import { fetchOffersByJob } from '../../../../lib/firestore';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

export default function ProviderJobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = params.id;
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => fetchJob(jobId),
    enabled: !!jobId,
  });
  const { data: offers = [] } = useQuery({
    queryKey: ['offers', jobId],
    queryFn: () => fetchOffersByJob(jobId || ''),
    enabled: !!jobId,
  });

  const [form] = Form.useForm();

  const handleAccept = async () => {
    try {
      if (!jobId) return;
      const vals = form.getFieldsValue();
      await acceptJobAsProvider(jobId, vals.price, vals.note);
      message.success('Teklif verildi / iş kabul edildi.');
      refetch();
    } catch (e: any) {
      message.error(e?.message || 'İşlem başarısız');
    }
  };

  const handleFinish = async () => {
    try {
      if (!jobId) return;
      await markJobFinished(jobId);
      message.success('İş tamamlandı, müşteri onayına açıldı.');
      refetch();
    } catch (e: any) {
      message.error(e?.message || 'İşlem başarısız');
    }
  };

  return (
    <AuthGuard>
      <LayoutShell>
        {isLoading ? (
          <Spin />
        ) : !data ? (
          <Card>İş bulunamadı</Card>
        ) : (
          <Card>
            <Title level={4}>{data.title || 'Başlık yok'}</Title>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Kategori">
                <Tag color="geekblue">{data.category || '—'}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Konum">
                {data.city} {data.district ? `- ${data.district}` : ''}
              </Descriptions.Item>
              <Descriptions.Item label="Durum">
                <Tag color="blue">{data.status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Ödeme">
                <Tag color="green">{data.paymentStatus || '—'}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Proje">
                {data.isProject ? (
                  <Tag color="purple">{data.requiredCrew ? `Proje / ${data.requiredCrew}+` : 'Proje'}</Tag>
                ) : (
                  <Tag>Normal</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Oluşturma">
                {data.createdAt ? dayjs(data.createdAt).format('DD.MM.YYYY HH:mm') : '—'}
              </Descriptions.Item>
            </Descriptions>

            <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
              <Form layout="inline" form={form} onFinish={handleAccept}>
                <Form.Item name="price" label="Fiyat (₺)" rules={[{ required: true, message: 'Fiyat girin' }]}>
                  <InputNumber min={0} />
                </Form.Item>
                <Form.Item name="note" label="Not">
                  <Input placeholder="Opsiyonel not" />
                </Form.Item>
                <Form.Item>
                  <Button type="primary" htmlType="submit">
                    Teklif / Kabul Et
                  </Button>
                </Form.Item>
              </Form>
              <Button onClick={handleFinish}>İşi Tamamladım</Button>
            </div>

            <Title level={5} style={{ marginTop: 20 }}>
              Mevcut Teklifler
            </Title>
            <List
              dataSource={offers}
              locale={{ emptyText: 'Teklif bulunmuyor' }}
              renderItem={(offer) => (
                <List.Item>
                  <Space direction="vertical" size={2}>
                    <Space>
                      <Tag color={offer.status === 'accepted' ? 'green' : offer.status === 'rejected' ? 'red' : 'blue'}>
                        {offer.status}
                      </Tag>
                      {offer.price != null && <Text strong>₺{offer.price}</Text>}
                    </Space>
                    {offer.note && <Text type="secondary">{offer.note}</Text>}
                    {offer.createdAt && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {dayjs(offer.createdAt).format('DD.MM.YYYY HH:mm')}
                      </Text>
                    )}
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        )}
      </LayoutShell>
    </AuthGuard>
  );
}
