'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, Col, DatePicker, Row, Select, Space, Statistic, Switch, Table, Typography } from 'antd';
import dayjs from 'dayjs';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { useAdminQuery } from '../../hooks/useAdminQuery';
import {
  buildTestUserIdSet,
  fetchAccountingRows,
  filterAccountingJobs,
  filterAccountingRows,
  formatTry,
  summarizeAccounting,
  type AccountingFilters,
  type AccountingRow,
} from '../../lib/accounting';
import { fetchJobs, fetchUsers } from '../../lib/firestore';

const { Title } = Typography;
const { RangePicker } = DatePicker;

export default function AccountingPage() {
  const [filters, setFilters] = useState<AccountingFilters>({
    range: 'month',
    jobStatus: 'all',
    category: 'all',
    includeTestData: false,
  });

  const rowsQuery = useAdminQuery({
    queryKey: ['accounting-rows'],
    queryFn: fetchAccountingRows,
  });

  const jobsQuery = useAdminQuery({
    queryKey: ['jobs-accounting'],
    queryFn: fetchJobs,
  });

  const usersQuery = useAdminQuery({
    queryKey: ['users-accounting'],
    queryFn: fetchUsers,
  });

  useEffect(() => {
    console.log('ADMIN_ACCOUNTING_DASHBOARD_OPENED');
  }, []);

  const testUserIds = useMemo(
    () => buildTestUserIdSet(usersQuery.data ?? []),
    [usersQuery.data],
  );

  const filteredRows = useMemo(
    () => filterAccountingRows(rowsQuery.data ?? [], filters),
    [rowsQuery.data, filters],
  );

  const accountingJobs = useMemo(
    () => filterAccountingJobs(jobsQuery.data ?? [], testUserIds, filters.includeTestData),
    [jobsQuery.data, testUserIds, filters.includeTestData],
  );

  const totals = useMemo(
    () => summarizeAccounting(filteredRows, accountingJobs),
    [filteredRows, accountingJobs],
  );

  const categories = useMemo(() => {
    const set = new Set((rowsQuery.data ?? []).map((row) => row.service).filter(Boolean));
    return Array.from(set).sort();
  }, [rowsQuery.data]);

  const jobStatuses = useMemo(() => {
    const set = new Set((rowsQuery.data ?? []).map((row) => row.jobStatus).filter(Boolean));
    return Array.from(set).sort();
  }, [rowsQuery.data]);

  const columns = useMemo(
    () => [
      { title: 'İş ID', dataIndex: 'jobId', width: 120 },
      { title: 'Teklif ID', dataIndex: 'offerId', width: 120 },
      { title: 'Müşteri', dataIndex: 'customerId', width: 120 },
      { title: 'Usta', dataIndex: 'providerId', width: 120 },
      { title: 'Hizmet', dataIndex: 'service' },
      { title: 'İş durumu', dataIndex: 'jobStatus' },
      {
        title: 'Müşteri toplamı',
        dataIndex: 'customerTotal',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'Usta hakedişi',
        dataIndex: 'providerPayout',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'Cleanza komisyonu',
        dataIndex: 'platformFeeNet',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'KDV',
        dataIndex: 'platformFeeVat',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'İyzico komisyonu',
        dataIndex: 'iyzicoFeeGross',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'Net kazanç tahmini',
        dataIndex: 'cleanzaNet',
        render: (v: number) => formatTry(v),
      },
      {
        title: 'Tarih',
        dataIndex: 'date',
        render: (v?: Date) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—'),
      },
    ],
    [],
  );

  return (
    <AuthGuard>
      <LayoutShell>
        <Title level={3}>Muhasebe</Title>

        <Space wrap style={{ marginBottom: 16 }}>
          <Select
            value={filters.range}
            style={{ width: 180 }}
            onChange={(range) => setFilters((prev) => ({ ...prev, range }))}
            options={[
              { value: 'today', label: 'Bugün' },
              { value: 'week', label: 'Bu hafta' },
              { value: 'month', label: 'Bu ay' },
              { value: 'custom', label: 'Özel tarih aralığı' },
              { value: 'all', label: 'Tümü' },
            ]}
          />
          {filters.range === 'custom' ? (
            <RangePicker
              onChange={(values) =>
                setFilters((prev) => ({
                  ...prev,
                  customStart: values?.[0]?.toDate(),
                  customEnd: values?.[1]?.toDate(),
                }))
              }
            />
          ) : null}
          <Select
            value={filters.jobStatus}
            style={{ width: 180 }}
            onChange={(jobStatus) => setFilters((prev) => ({ ...prev, jobStatus }))}
            options={[
              { value: 'all', label: 'Tüm iş durumları' },
              ...jobStatuses.map((status) => ({ value: status, label: status })),
            ]}
          />
          <Select
            value={filters.category}
            style={{ width: 180 }}
            onChange={(category) => setFilters((prev) => ({ ...prev, category }))}
            options={[
              { value: 'all', label: 'Tüm kategoriler' },
              ...categories.map((category) => ({ value: category, label: category })),
            ]}
          />
          <Space>
            <Switch
              checked={filters.includeTestData}
              onChange={(includeTestData) => setFilters((prev) => ({ ...prev, includeTestData }))}
            />
            <span>Test verilerini göster</span>
          </Space>
        </Space>

        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Toplam müşteri tahsilatı" value={formatTry(totals.customerTotal)} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Toplam Cleanza komisyonu" value={formatTry(totals.platformFeeNet)} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Toplam KDV" value={formatTry(totals.platformFeeVat)} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic
                title="Toplam İyzico komisyon tahmini"
                value={formatTry(totals.iyzicoFeeGross)}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Toplam usta hakedişi" value={formatTry(totals.providerPayout)} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic
                title="Cleanza tahmini net kazanç"
                value={formatTry(totals.cleanzaNet)}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Bekleyen ödemeler" value={totals.pendingPayments} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="Tamamlanan işler" value={totals.completedJobs} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8}>
            <Card>
              <Statistic title="İptal edilen işler" value={totals.cancelledJobs} />
            </Card>
          </Col>
        </Row>

        <Table<AccountingRow>
          rowKey="offerId"
          loading={rowsQuery.isLoading}
          dataSource={filteredRows}
          columns={columns}
          scroll={{ x: 1400 }}
          pagination={{ pageSize: 20 }}
        />
      </LayoutShell>
    </AuthGuard>
  );
}
