'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useMemo, useEffect } from 'react';
import { Layout, Menu, Button, Input, Badge, Avatar, Space } from 'antd';
import { adminSignOut } from '../lib/auth';
import clsx from 'clsx';
import {
  DashboardOutlined,
  TeamOutlined,
  ShoppingOutlined,
  NotificationOutlined,
  DollarOutlined,
  BankOutlined,
  BellOutlined,
  PieChartOutlined,
  SettingOutlined,
  FileTextOutlined,
  SearchOutlined,
  ExperimentOutlined,
} from '@ant-design/icons';
import { useAdminAccess } from './AdminAccessProvider';
import { canShowTestToolsNav, type AdminAccessState } from '../lib/adminAccess';

const { Header, Sider, Content } = Layout;

const baseNavItems = [
  { key: '/dashboard', label: 'Dashboard', icon: <DashboardOutlined /> },
  { key: '/users', label: 'Kullanıcılar', icon: <TeamOutlined /> },
  { key: '/jobs', label: 'İşler', icon: <ShoppingOutlined /> },
  { key: '/offers', label: 'Teklifler', icon: <FileTextOutlined /> },
  { key: '/accounting', label: 'Muhasebe', icon: <PieChartOutlined /> },
  { key: '/payments', label: 'Ödemeler', icon: <DollarOutlined /> },
  { key: '/withdrawals', label: 'Çekim Talepleri', icon: <BankOutlined /> },
  { key: '/earnings', label: 'Gelirler', icon: <PieChartOutlined /> },
  { key: '/pricing', label: 'Fiyatlama', icon: <PieChartOutlined /> },
  { key: '/support', label: 'Destek', icon: <BellOutlined /> },
  { key: '/quality', label: 'Kalite', icon: <PieChartOutlined /> },
  { key: '/pipeline', label: 'Funnel', icon: <PieChartOutlined /> },
  { key: '/roles', label: 'Roller', icon: <SettingOutlined /> },
  { key: '/notifications', label: 'Bildirimler', icon: <NotificationOutlined /> },
  { key: '/cms', label: 'İçerik', icon: <SettingOutlined /> },
  { key: '/provider-questions', label: 'Usta Soruları', icon: <FileTextOutlined /> },
  { key: '/settings', label: 'Sistem Ayarları', icon: <SettingOutlined /> },
];

const testToolsNavItem = {
  key: '/admin/test-tools',
  label: 'Test Araçları',
  icon: <ExperimentOutlined />,
};

function buildNavItems(access: AdminAccessState) {
  const items = [...baseNavItems];
  const showTestTools = canShowTestToolsNav(access);
  if (!showTestTools) return items;

  const accountingIndex = items.findIndex((item) => item.key === '/accounting');
  if (accountingIndex >= 0) {
    items.splice(accountingIndex + 1, 0, testToolsNavItem);
    return items;
  }

  const settingsIndex = items.findIndex((item) => item.key === '/settings');
  if (settingsIndex >= 0) {
    items.splice(settingsIndex, 0, testToolsNavItem);
  }
  return items;
}

export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const access = useAdminAccess();

  const navItems = useMemo(() => buildNavItems(access), [access]);

  useEffect(() => {
    if (access.status === 'loading') return;
    if (canShowTestToolsNav(access)) {
      console.log('ADMIN_TEST_TOOLS_NAV_VISIBLE', {
        uid: access.uid,
        authSource: access.authSource ?? null,
      });
      return;
    }
    console.log('ADMIN_TEST_TOOLS_NAV_HIDDEN_REASON', {
      uid: access.uid,
      status: access.status,
      canUseTestTools: access.canUseTestTools,
      authSource: access.authSource ?? null,
    });
  }, [access]);

  const selectedMenuKey = useMemo(() => {
    if (pathname === '/test-tools' || pathname.startsWith('/admin/test-tools')) {
      return '/admin/test-tools';
    }
    return pathname;
  }, [pathname]);

  const onLogout = async () => {
    await adminSignOut();
    router.replace('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh', alignItems: 'stretch' }}>
      <Sider
        breakpoint="lg"
        collapsedWidth="0"
        width={250}
        style={{
          background: '#0b1b3a',
          minHeight: '100vh',
          height: '100vh',
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          overflowY: 'auto', // Scroll if menu is long
        }}
      >
        <div
          className="logo"
          style={{
            padding: 16,
            color: '#ffffff',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <img src="/cleanza-logo.png" alt="Cleanza" width={44} height={44} style={{ borderRadius: 10 }} />
          Cleanza Admin
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedMenuKey]}
          items={navItems.map((item) => ({
            key: item.key,
            icon: item.icon,
            label: <Link href={item.key as any}>{item.label}</Link>,
          }))}
        />
      </Sider>
      <Layout style={{ marginLeft: 250, minHeight: '100vh' }}>
        <Header
          style={{
            background: '#ffffff',
            color: '#0f172a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 16px',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          <div className={clsx('text-lg', 'font-semibold')}>Kontrol Paneli</div>
          <Space size={12}>
            <Input
              prefix={<SearchOutlined style={{ color: '#9ca3af' }} />}
              placeholder="Ara..."
              style={{
                background: '#f8fafc',
                borderColor: '#e5e7eb',
                color: '#0f172a',
                width: 220,
              }}
            />
            <Badge dot>
              <Button shape="circle" icon={<BellOutlined />} onClick={() => router.push('/notifications')} />
            </Badge>
            <Avatar size="large" style={{ background: '#f3a93b', color: '#ffffff' }}>
              A
            </Avatar>
            <Button onClick={onLogout} type="primary" style={{ background: '#4ea17f', borderColor: '#4ea17f' }}>
              Çıkış
            </Button>
          </Space>
        </Header>
        <Content style={{ margin: '16px' }}>
          <div
            style={{
              padding: 16,
              minHeight: 'calc(100vh - 160px)',
              background: '#f5f7fb',
              color: '#0f172a',
            }}
          >
            {children}
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

