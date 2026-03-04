'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Card, Descriptions, Tag } from 'antd';
import AuthGuard from '../../../components/AuthGuard';
import LayoutShell from '../../../components/LayoutShell';
import { fetchUser } from '../../../lib/firestore';

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ['users', params.id],
    queryFn: () => fetchUser(params.id),
  });

  return (
    <AuthGuard>
      <LayoutShell>
        <Card loading={isLoading} title={data?.displayName || 'Kullanıcı'}>
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label="Email">{data?.email || '—'}</Descriptions.Item>
            <Descriptions.Item label="Rol">
              {data?.userType ? (
                <Tag color={data.userType === 'provider' ? 'geekblue' : 'green'}>
                  {data.userType}
                </Tag>
              ) : (
                '—'
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Şehir">{data?.city || '—'}</Descriptions.Item>
            <Descriptions.Item label="İlçe">{data?.district || '—'}</Descriptions.Item>
            <Descriptions.Item label="IBAN">{data?.iban || '—'}</Descriptions.Item>
            <Descriptions.Item label="Vergi Mükellefi">
              {data?.isTaxPayer ? 'Evet' : 'Hayır'}
            </Descriptions.Item>
            <Descriptions.Item label="Vergi No">{data?.taxNumber || '—'}</Descriptions.Item>
            <Descriptions.Item label="Vergi Dairesi">{data?.taxOffice || '—'}</Descriptions.Item>
            <Descriptions.Item label="TC Kimlik">{data?.identityNumber || '—'}</Descriptions.Item>
            <Descriptions.Item label="Rating">{data?.rating ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Toplam İş">{data?.totalJobs ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Telefon">{data?.phoneNumber ?? '—'}</Descriptions.Item>
          </Descriptions>
        </Card>
      </LayoutShell>
    </AuthGuard>
  );
}

