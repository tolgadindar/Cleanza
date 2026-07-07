'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function TestToolsLegacyRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/test-tools');
  }, [router]);

  return <div style={{ padding: 24 }}>Yönlendiriliyor...</div>;
}
