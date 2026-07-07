'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, theme } from 'antd';
import { useState } from 'react';
import { AdminAccessProvider } from '../components/AdminAccessProvider';

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          colorPrimary: '#2f3520',
          colorInfo: '#a17a2f',
          borderRadius: 8,
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <AdminAccessProvider>{children}</AdminAccessProvider>
      </QueryClientProvider>
    </ConfigProvider>
  );
}

