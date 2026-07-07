'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAccess } from './AdminAccessProvider';

/** Same authorization gate as AuthGuard / dashboard pages. */
export default function StrictAdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const access = useAdminAccess();

  useEffect(() => {
    if (access.status === 'unauthorized') {
      router.replace('/login');
    }
  }, [access.status, router]);

  if (access.status === 'loading') {
    return <div style={{ padding: 24 }}>Yetkiler kontrol ediliyor...</div>;
  }

  if (access.status !== 'authorized') {
    return <div style={{ padding: 24 }}>Bu alanı görüntüleme yetkiniz yok.</div>;
  }

  return <>{children}</>;
}
