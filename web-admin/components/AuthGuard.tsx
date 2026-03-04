'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { watchAuth } from '../lib/auth';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    const unsub = watchAuth((ok) => {
      if (!ok) {
        router.replace('/login');
      }
      setAllowed(ok);
    });
    return () => unsub();
  }, [router]);

  if (allowed === null) return <div style={{ padding: 24 }}>Yükleniyor...</div>;
  if (!allowed) return null;
  return <>{children}</>;
}

