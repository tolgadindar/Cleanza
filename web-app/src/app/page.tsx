'use client';

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function Home() {
  const { user, userModel, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (user && userModel) {
        // Redirect based on user type
        if (userModel.userType === 'provider') {
          router.replace('/provider/dashboard');
        } else {
          router.replace('/customer');
        }
      } else {
        router.replace('/welcome');
      }
    }
  }, [user, userModel, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="spinner"></div>
    </div>
  );
}
