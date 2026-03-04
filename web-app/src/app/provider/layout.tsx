'use client';

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect, ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface ProviderLayoutProps {
    children: ReactNode;
}

export default function ProviderLayout({ children }: ProviderLayoutProps) {
    const { user, userModel, loading, signOut } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && (!user || !userModel || userModel.userType !== 'provider')) {
            router.replace('/login?type=provider');
        }
    }, [user, userModel, loading, router]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    if (!user || !userModel) {
        return null;
    }

    const handleLogout = async () => {
        await signOut();
        router.replace('/welcome');
    };

    return (
        <div className="min-h-screen flex flex-col">
            {/* Header */}
            <header className="sticky top-0 z-50 bg-[var(--surface-olive)] border-b border-[var(--secondary-grey)]/30">
                <div className="container py-5">
                    <div className="flex items-center justify-between">
                        {/* Logo */}
                        <Link href="/provider/dashboard" className="flex items-center gap-4">
                            <Image src="/logo.png" alt="Cleanza" width={48} height={48} className="rounded-xl" />
                            <div className="hidden sm:block">
                                <span className="text-lg font-bold text-[var(--text-cream)]">Cleanza</span>
                                <span className="badge badge-mustard ml-2 text-xs">Usta</span>
                            </div>
                        </Link>

                        {/* Desktop Nav */}
                        <nav className="hidden md:flex items-center gap-6">
                            <Link href="/provider/dashboard" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Dashboard
                            </Link>
                            <Link href="/provider/offers" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Teklifler
                            </Link>
                            <Link href="/provider/jobs" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                İşlerim
                            </Link>
                            <Link href="/provider/earnings" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Kazançlar
                            </Link>
                        </nav>

                        {/* User menu */}
                        <div className="flex items-center gap-4">
                            <Link href="/provider/profile" className="flex items-center gap-2">
                                <div className="w-9 h-9 rounded-full bg-[var(--primary-olive)] flex items-center justify-center overflow-hidden">
                                    {userModel.photoUrl ? (
                                        <img src={userModel.photoUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-[var(--text-cream)] text-sm font-semibold">
                                            {userModel.displayName?.[0]?.toUpperCase() || 'U'}
                                        </span>
                                    )}
                                </div>
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="text-[var(--text-cream)]/60 hover:text-red-400 transition"
                                title="Çıkış Yap"
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main content */}
            <main className="flex-1">
                {children}
            </main>

            {/* Mobile bottom nav */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--surface-olive)] border-t border-[var(--secondary-grey)]/30 py-2 px-4 z-50">
                <div className="flex items-center justify-around">
                    <Link href="/provider/dashboard" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                        </svg>
                        <span>Dashboard</span>
                    </Link>
                    <Link href="/provider/offers" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                        </svg>
                        <span>Teklifler</span>
                    </Link>
                    <Link href="/provider/jobs" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        <span>İşlerim</span>
                    </Link>
                    <Link href="/provider/earnings" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>Kazançlar</span>
                    </Link>
                    <Link href="/provider/profile" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                        <span>Profil</span>
                    </Link>
                </div>
            </nav>

            {/* Spacer for mobile nav */}
            <div className="h-20 md:hidden"></div>
        </div>
    );
}
