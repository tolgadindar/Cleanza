'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Card, Col, Descriptions, Row, Tag, Typography } from 'antd';
import AuthGuard from '../../../components/AuthGuard';
import LayoutShell from '../../../components/LayoutShell';
import AdminOfferFinancialCard from '../../../components/AdminOfferFinancialCard';
import {
  fetchJob,
  fetchOfferAdminFinancials,
  fetchOffersByJob,
  fetchUser,
} from '../../../lib/firestore';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();

  const jobQuery = useQuery({
    queryKey: ['jobs', params.id],
    queryFn: () => fetchJob(params.id),
  });

  const offersQuery = useQuery({
    queryKey: ['offers', params.id],
    queryFn: () => fetchOffersByJob(params.id),
  });

  const job = jobQuery.data;
  const offers = offersQuery.data || [];

  const fmtTs = (value: any): string => {
    if (!value) return '—';
    try {
      if (value.toDate) return dayjs(value.toDate()).format('DD.MM.YYYY HH:mm');
      if (value instanceof Date) return dayjs(value).format('DD.MM.YYYY HH:mm');
      if (value.seconds) return dayjs(value.seconds * 1000).format('DD.MM.YYYY HH:mm');
    } catch {
      return '—';
    }
    return '—';
  };
  const yesNo = (value?: boolean) =>
    value === true ? <Tag color="green">Evet</Tag> : <Tag>Hayır</Tag>;

  const customerQuery = useQuery({
    queryKey: ['users', job?.customerId],
    queryFn: () => fetchUser(job!.customerId!),
    enabled: Boolean(job?.customerId),
  });

  const providerQuery = useQuery({
    queryKey: ['users', job?.providerId],
    queryFn: () => fetchUser(job!.providerId!),
    enabled: Boolean(job?.providerId),
  });

  const providerQueries = useQueries({
    queries: offers.map((offer) => ({
      queryKey: ['users', offer.providerId],
      queryFn: () => fetchUser(offer.providerId),
      enabled: Boolean(offer.providerId),
    })),
  });

  const adminFinancialQueries = useQueries({
    queries: offers.map((offer) => ({
      queryKey: ['offer-admin-financials', offer.id],
      queryFn: () => fetchOfferAdminFinancials(offer.id),
      enabled: Boolean(offer.id),
    })),
  });

  useEffect(() => {
    if (job?.id) {
      console.log('ADMIN_JOB_DETAIL_OPENED', { jobId: job.id });
    }
  }, [job?.id]);

  return (
    <AuthGuard>
      <LayoutShell>
        <Title level={3}>{job?.title || 'İş Detayı'}</Title>

        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card loading={jobQuery.isLoading} title="İş bilgileri">
              <Descriptions bordered column={1} size="small">
                <Descriptions.Item label="İş ID">{job?.id || '—'}</Descriptions.Item>
                <Descriptions.Item label="Başlık">{job?.title || '—'}</Descriptions.Item>
                <Descriptions.Item label="Kategori">{job?.category || '—'}</Descriptions.Item>
                <Descriptions.Item label="İş durumu">
                  {job?.status ? <Tag color="blue">{job.status}</Tag> : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Ödeme durumu">
                  {job?.paymentStatus ? <Tag color="green">{job.paymentStatus}</Tag> : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Oluşturulma">
                  {job?.createdAt ? dayjs(job.createdAt).format('DD.MM.YYYY HH:mm') : '—'}
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card loading={jobQuery.isLoading} title="Müşteri bilgileri">
              <Descriptions bordered column={1} size="small">
                <Descriptions.Item label="Müşteri UID">{job?.customerId || '—'}</Descriptions.Item>
                <Descriptions.Item label="Ad">
                  {customerQuery.data?.displayName || customerQuery.data?.email || '—'}
                </Descriptions.Item>
                <Descriptions.Item label="E-posta">{customerQuery.data?.email || '—'}</Descriptions.Item>
                <Descriptions.Item label="Telefon">{customerQuery.data?.phoneNumber || '—'}</Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>

          <Col xs={24}>
            <Card loading={jobQuery.isLoading} title="OTP / Tamamlanma durumu">
              <Descriptions bordered column={2} size="small">
                <Descriptions.Item label="OTP gerekli">
                  {yesNo(job?.workflow?.otpRequired)}
                </Descriptions.Item>
                <Descriptions.Item label="OTP onaylandı">
                  {yesNo(job?.workflow?.otpConfirmed)}
                </Descriptions.Item>
                <Descriptions.Item label="OTP beklemeye alındı">
                  {fmtTs(job?.workflow?.otpPendingAt)}
                </Descriptions.Item>
                <Descriptions.Item label="Müşteri OTP onay zamanı">
                  {fmtTs(job?.workflow?.customerOtpConfirmedAt)}
                </Descriptions.Item>
                <Descriptions.Item label="Usta tamamladı">
                  {fmtTs(job?.workflow?.providerCompletedAt)}
                </Descriptions.Item>
                <Descriptions.Item label="Tamamlanma zamanı">
                  {fmtTs(job?.workflow?.completedAt ?? (job as any)?.completedAt)}
                </Descriptions.Item>
                <Descriptions.Item label="Atanan usta UID">
                  {job?.acceptedProviderId || job?.providerId || '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Usta kilidi">
                  {(providerQuery.data as any)?.isLockedByActiveJob === true ? (
                    <Tag color="orange">
                      Kilitli
                      {(providerQuery.data as any)?.activeJobId
                        ? ` (${(providerQuery.data as any).activeJobId})`
                        : ''}
                    </Tag>
                  ) : (
                    <Tag color="green">Serbest</Tag>
                  )}
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>

          <Col xs={24}>
            <Card loading={jobQuery.isLoading} title="Adres / lokasyon bilgisi">
              <Descriptions bordered column={2} size="small">
                <Descriptions.Item label="Şehir">{job?.city || '—'}</Descriptions.Item>
                <Descriptions.Item label="İlçe">{job?.district || '—'}</Descriptions.Item>
                <Descriptions.Item label="Adres" span={2}>
                  {job?.address || '—'}
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>

          <Col xs={24}>
            <Card loading={jobQuery.isLoading} title="Talep açıklaması">
              <Text>{job?.description || '—'}</Text>
            </Card>
          </Col>

          <Col xs={24}>
            <Card title="Teklif veren ustalar" loading={offersQuery.isLoading}>
              {offers.length === 0 ? (
                <Text type="secondary">Bu iş için teklif bulunmuyor.</Text>
              ) : (
                offers.map((offer, index) => {
                  const provider = providerQueries[index]?.data;
                  return (
                    <AdminOfferFinancialCard
                      key={offer.id}
                      offer={offer as any}
                      providerName={provider?.displayName || provider?.email || offer.providerId}
                      providerCategory={
                        provider?.serviceCategories?.[0] || provider?.userType || '—'
                      }
                      adminFinancials={adminFinancialQueries[index]?.data}
                    />
                  );
                })
              )}
            </Card>
          </Col>
        </Row>
      </LayoutShell>
    </AuthGuard>
  );
}
