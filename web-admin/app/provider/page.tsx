'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, Tag, List, Typography, Spin, Space } from 'antd';
import { fetchJobs } from '../../lib/firestore';
import type { JobDto } from '../../lib/types';
import Link from 'next/link';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

export default function ProviderJobsPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['jobs'], queryFn: fetchJobs });

  const jobs = useMemo<JobDto[]>(() => data.filter((j) => !j.providerId), [data]);

  return (
    <div>
      <Title level={3}>Usta Portalı - İlanlar</Title>
      <Text type="secondary">Mobildeki ilan akışının web karşılığı.</Text>

      <Card style={{ marginTop: 16 }}>
        {isLoading ? (
          <Spin />
        ) : (
          <List
            dataSource={jobs}
            renderItem={(job) => (
              <List.Item
                actions={[
                  <Link key="detay" href={`/provider/jobs/${job.id}`}>
                    Detay
                  </Link>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <Link href={`/provider/jobs/${job.id}`}>{job.title || 'Başlık yok'}</Link>
                      {job.isProject && (
                        <Tag color="purple">
                          Proje{job.requiredCrew ? ` / ${job.requiredCrew}+` : ''}
                        </Tag>
                      )}
                    </Space>
                  }
                  description={
                    <Space size="small">
                      <Tag color="geekblue">{job.category || 'Kategori yok'}</Tag>
                      {job.city && <Tag>{job.city}</Tag>}
                      {job.paymentStatus && <Tag color="green">{job.paymentStatus}</Tag>}
                      {job.createdAt && <Text type="secondary">{dayjs(job.createdAt).format('DD.MM.YYYY HH:mm')}</Text>}
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
}
