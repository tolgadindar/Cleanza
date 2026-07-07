'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Eski rota — Test Matrisi artık Test Araçları sayfasında. */
export default function TestMatrixRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/test-tools');
  }, [router]);

  return <div style={{ padding: 24 }}>Yönlendiriliyor...</div>;
}
