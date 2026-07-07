'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { useAdminQuery } from '../../hooks/useAdminQuery';

import { fetchJobs, fetchPayments, fetchPayoutRequests, fetchUsers } from '../../lib/firestore';
import { Area, Column, Pie, Scatter } from '@ant-design/plots';
import dayjs from 'dayjs';
import KpiCard from './components/KpiCard';
import MetricRow from './components/MetricRow';
import TrafficList from './components/TrafficList';

export default function DashboardPage() {
  const usersQuery = useAdminQuery({ queryKey: ['users'], queryFn: fetchUsers });
  const jobsQuery = useAdminQuery({ queryKey: ['jobs'], queryFn: fetchJobs });
  const paymentsQuery = useAdminQuery({ queryKey: ['payments'], queryFn: fetchPayments });
  const payoutsQuery = useAdminQuery({ queryKey: ['payouts'], queryFn: fetchPayoutRequests });

  const users = usersQuery.data || [];
  const jobs = jobsQuery.data || [];
  const payments = paymentsQuery.data || [];
  const payouts = payoutsQuery.data || [];

  const stats = useMemo(() => {
    const providers = users.filter((u) => u.userType === 'provider').length;
    const customers = users.filter((u) => u.userType === 'customer').length;
    const totalJobs = jobs.length;
    const activeJobs = jobs.filter((j) => j.status === 'active').length;
    const pendingJobs = jobs.filter((j) => j.status === 'pending').length;
    const completedJobs = jobs.filter((j) => j.status === 'completed').length;
    const projectJobs = jobs.filter((j) => j.isProject).length;
    const avgCrew =
      jobs.filter((j) => j.isProject && j.requiredCrew).reduce((sum, j) => sum + (j.requiredCrew || 0), 0) /
      Math.max(1, projectJobs || 1);

    const successPayments = payments.filter((p) => p.status === 'success');
    const gross = successPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const fee = successPayments.reduce((sum, p) => sum + (p.fee || 0), 0);
    const net = successPayments.reduce((sum, p) => sum + (p.netAmount || 0), 0);

    const pendingPayouts = payouts.filter((p) => p.status === 'pending').length;
    const approvedPayouts = payouts.filter((p) => p.status === 'approved').length;

    const jobRate = (count: number) => (totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0);
    const complaints = jobs.filter((j) => j.status === 'dispute').length;
    const supportRequests = jobs.filter((j) => (j as any).physicalDiscoveryRequested).length;
    const satisfaction = Math.max(70, Math.min(98, 100 - complaints * 3));

    return {
      providers,
      customers,
      totalJobs,
      activeJobs,
      pendingJobs,
      completedJobs,
      projectJobs,
      avgCrew: Number.isFinite(avgCrew) ? avgCrew.toFixed(1) : '—',
      gross,
      fee,
      net,
      successPayments: successPayments.length,
      pendingPayouts,
      approvedPayouts,
      complaints,
      supportRequests,
      satisfaction,
      rates: {
        active: jobRate(activeJobs),
        pending: jobRate(pendingJobs),
        completed: jobRate(completedJobs),
        project: jobRate(projectJobs),
      },
    };
  }, [jobs, payments, payouts, users]);

  const charts = useMemo(() => {
    // Günlük iş trendi (son 30 gün)
    const jobTrendMap = new Map<string, { date: string; value: number }>();
    const cutoff = dayjs().subtract(30, 'day').startOf('day');
    jobs.forEach((j) => {
      const d = j.createdAt ? dayjs(j.createdAt) : null;
      if (!d || d.isBefore(cutoff)) return;
      const key = d.format('YYYY-MM-DD');
      jobTrendMap.set(key, { date: key, value: (jobTrendMap.get(key)?.value || 0) + 1 });
    });
    const jobTrend = Array.from(jobTrendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // İş durum dağılımı
    const statusMap = new Map<string, number>();
    jobs.forEach((j) => {
      const key = j.status || 'other';
      statusMap.set(key, (statusMap.get(key) || 0) + 1);
    });
    const statusPie = Array.from(statusMap.entries()).map(([type, value]) => ({ type, value }));

    // Kategori bazlı iş sayısı (ilk 8 kategori)
    const catMap = new Map<string, number>();
    jobs.forEach((j) => {
      const key = (j as any).category || 'Diğer';
      catMap.set(key, (catMap.get(key) || 0) + 1);
    });
    const categoryData = Array.from(catMap.entries())
      .map(([category, value]) => ({ category, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    // Ödeme trendi (brüt) son 30 gün
    const payTrendMap = new Map<string, { date: string; value: number }>();
    payments
      .filter((p) => (p as any).status === 'success')
      .forEach((p) => {
        const d = p.createdAt ? dayjs(p.createdAt) : null;
        if (!d || d.isBefore(cutoff)) return;
        const key = d.format('YYYY-MM-DD');
        payTrendMap.set(key, { date: key, value: (payTrendMap.get(key)?.value || 0) + (p.amount || 0) });
      });
    const paymentTrend = Array.from(payTrendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Gerçek veri yoksa boş diziler göster, placeholder render edilecek
    const visitByDevice: { type: string; value: number }[] = [];
    const sessionData: { x: string; y: number; size: number; color: string }[] = [];

    return { jobTrend, statusPie, categoryData, paymentTrend, visitByDevice, sessionData };
  }, [jobs, payments]);

  // Fallback: Eğer ödeme verisi yoksa trendi işler üzerinden üret
  const paymentTrendData = charts.paymentTrend && charts.paymentTrend.length > 0 ? charts.paymentTrend : [];

  return (
    <AuthGuard>
      <LayoutShell>
        <div style={{ marginBottom: 16 }}>
          <Link
            href="/admin/test-tools"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px 20px',
              borderRadius: 12,
              background: '#fff7ed',
              border: '1px solid #fdba74',
              textDecoration: 'none',
              color: '#9a3412',
              fontWeight: 600,
            }}
          >
            <span>Test Araçları — test hesaplarını oluştur / güncelle</span>
            <span>→</span>
          </Link>
        </div>
        {/* KPI Row 1 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <KpiCard
            title="Toplam İş"
            value={stats.totalJobs}
            change={stats.rates.active ? `+${stats.rates.active}%` : undefined}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value }))}
            color="#0ea5e9"
          />
          <KpiCard
            title="Aktif İş"
            value={stats.activeJobs}
            change={stats.rates.active ? `+${stats.rates.active}%` : undefined}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value * 0.6 }))}
            color="#22c55e"
          />
          <KpiCard
            title="Bekleyen İş"
            value={stats.pendingJobs}
            change={stats.rates.pending ? `+${stats.rates.pending}%` : undefined}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value * 0.3 }))}
            color="#f59e0b"
          />
          <KpiCard
            title="Tamamlanan İş"
            value={stats.completedJobs}
            change={stats.rates.completed ? `+${stats.rates.completed}%` : undefined}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value * 0.5 }))}
            color="#10b981"
          />
        </div>

        {/* KPI Row 2 */}
        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <KpiCard
            title="Destek Talepleri"
            value={stats.supportRequests}
            change={stats.supportRequests ? `+${stats.supportRequests}` : '0'}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value * 0.15 }))}
            color="#6366f1"
          />
          <KpiCard
            title="Şikayet / İtiraz"
            value={stats.complaints}
            change={stats.complaints ? `+${stats.complaints}` : '0'}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: d.value * 0.1 }))}
            color="#ef4444"
          />
          <KpiCard
            title="Memnuniyet"
            value={`${stats.satisfaction}%`}
            change={stats.satisfaction ? `${stats.satisfaction}%` : '—'}
            data={charts.jobTrend.map((d) => ({ x: d.date, y: stats.satisfaction }))}
            color="#4ea17f"
          />
          <KpiCard
            title="Net Gelir"
            value={`₺${stats.net.toLocaleString('tr-TR')}`}
            change={stats.net ? `+${Math.round(stats.net / 1000)}k` : undefined}
            data={charts.paymentTrend.map((d) => ({ x: d.date, y: d.value }))}
            color="#f3a93b"
          />
        </div>

        <div style={{ marginTop: 24, display: 'grid', gap: 16, gridTemplateColumns: '2fr 1fr' }}>
          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              minHeight: 'auto',
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>Kazanç Raporu (Son 30 Gün)</h3>
            {paymentTrendData.length ? (
              <Area
                data={paymentTrendData}
                xField="date"
                yField="value"
                autoFit
                height={280}




                tooltip={{
                  showCrosshairs: true,
                  shared: true,
                  formatter: (v: any) => ({ name: 'Brüt Hacim', value: `₺${Math.round(v.value).toLocaleString('tr-TR')}` }),
                }}
              />
            ) : (
              <div style={{ padding: 16, color: '#94a3b8' }}>Veri yok</div>
            )}
            <div style={{ marginTop: 12 }}>
              <MetricRow
                title="Özet"
                items={[
                  { label: 'Brüt Hacim', value: stats.gross ? `₺${stats.gross.toLocaleString('tr-TR')}` : 'Veri yok' },
                  { label: 'Net Gelir', value: stats.net ? `₺${stats.net.toLocaleString('tr-TR')}` : 'Veri yok' },
                  { label: 'Başarılı İşlem', value: stats.successPayments || '—' },
                ]}
              />
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              minHeight: 360,
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>Ziyaret / Cihaz</h3>
            {charts.visitByDevice.length ? (
              <>
                <Pie
                  data={charts.visitByDevice}
                  angleField="value"
                  colorField="type"
                  radius={1}
                  innerRadius={0.5}
                  legend={{ position: 'bottom' }}
                  label={false}
                  color={['#4ea17f', '#f3a93b', '#0f172a']}
                />
                <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
                  {charts.visitByDevice.map((d) => (
                    <div key={d.type} style={{ display: 'flex', justifyContent: 'space-between', color: '#0f172a' }}>
                      <span>{d.type}</span>
                      <span>{d.value}%</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ padding: 16, color: '#94a3b8' }}>Veri yok</div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 16, display: 'grid', gap: 16, gridTemplateColumns: '1.2fr 1fr 1fr' }}>
          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>İş Durum Dağılımı</h3>
            <Pie
              data={charts.statusPie}
              angleField="value"
              colorField="type"
              radius={0.9}
              innerRadius={0.4}
              legend={{ position: 'right' }}
              label={false}
              color={['#4ea17f', '#f3a93b', '#0f172a', '#ef4444', '#8f9aa3']}
              tooltip={{
                formatter: (datum: any) => ({ name: datum.type, value: datum.value }),
              }}
            />
          </div>

          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>Kategori Bazlı İş (Top 8)</h3>
            <Column
              data={charts.categoryData}
              xField="category"
              yField="value"
              columnWidthRatio={0.6}
              color={({ category }: { category: any }) => {
                const palette = ['#4ea17f', '#f3a93b', '#0f172a', '#8f9aa3', '#2f3520', '#7abf9b', '#f6be5f', '#3d5d4c'];
                return palette[category.charCodeAt(0) % palette.length];
              }}
              label={{ position: 'top', style: { fill: '#0f172a', fontWeight: 600 } }}
              columnStyle={{ radius: [4, 4, 0, 0] }}

            />
          </div>

          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>Top Session</h3>
            {charts.sessionData.length ? (
              <Scatter
                data={charts.sessionData}
                xField="x"
                yField="y"
                sizeField="size"
                colorField="color"
                legend={false}
                shape="circle"
                pointStyle={{ fillOpacity: 0.6, stroke: '#ffffff', lineWidth: 1 }}

              />
            ) : (
              <div style={{ padding: 16, color: '#94a3b8' }}>Veri yok</div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 16, display: 'grid', gap: 16, gridTemplateColumns: '1fr 1fr' }}>
          <TrafficList title="Traffic Source" items={[]} />

          <div
            style={{
              background: '#ffffff',
              padding: 16,
              borderRadius: 16,
              border: '1px solid #e5e7eb',
              boxShadow: '0 12px 28px rgba(15,23,42,0.08)',
            }}
          >
            <h3 style={{ margin: 0, marginBottom: 12 }}>Son İşlemler (6)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {jobs
                .filter((j) => j.createdAt)
                .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0))
                .slice(0, 6)
                .map((j) => (
                  <div
                    key={j.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#f8fafc',
                      border: '1px solid #e5e7eb',
                    }}
                  >
                    <div style={{ color: '#0f172a' }}>
                      {j.title || 'İş'} <span style={{ color: '#6b7280' }}>({j.status})</span>
                    </div>
                    <div style={{ color: '#0ea5e9' }}>
                      {j.createdAt ? dayjs(j.createdAt).format('DD MMM') : ''}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </LayoutShell>
    </AuthGuard>
  );
}

