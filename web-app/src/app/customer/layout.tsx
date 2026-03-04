'use client';

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect, ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface CustomerLayoutProps {
    children: ReactNode;
}

export default function CustomerLayout({ children }: CustomerLayoutProps) {
    const { user, userModel, loading, signOut } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && (!user || !userModel || userModel.userType !== 'customer')) {
            router.replace('/login?type=customer');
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
                        <Link href="/customer" className="flex items-center gap-4">
                            <Image src="/logo.png" alt="Cleanza" width={48} height={48} className="rounded-xl" />
                            <span className="text-lg font-bold text-[var(--text-cream)] hidden sm:block">Cleanza</span>
                        </Link>

                        {/* Desktop Nav */}
                        <nav className="hidden md:flex items-center gap-6">
                            <Link href="/customer" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Ana Sayfa
                            </Link>
                            <Link href="/customer/jobs" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                İşlerim
                            </Link>
                            <Link href="/customer/favorites" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Favoriler
                            </Link>
                            <Link href="/customer/chat" className="text-[var(--text-cream)]/80 hover:text-[var(--accent-mustard)] transition">
                                Mesajlar
                            </Link>
                        </nav>

                        {/* User menu */}
                        <div className="flex items-center gap-4">
                            <Link href="/customer/profile" className="flex items-center gap-2">
                                <div className="w-9 h-9 rounded-full bg-[var(--primary-olive)] flex items-center justify-center overflow-hidden">
                                    {userModel.photoUrl ? (
                                        <img src={userModel.photoUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-[var(--text-cream)] text-sm font-semibold">
                                            {userModel.displayName?.[0]?.toUpperCase() || 'U'}
                                        </span>
                                    )}
                                </div>
                                <span className="text-[var(--text-cream)] font-medium hidden sm:block">
                                    {userModel.displayName?.split(' ')[0] || 'Kullanıcı'}
                                </span>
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
                    <Link href="/customer" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                        </svg>
                        <span>Ana Sayfa</span>
                    </Link>
                    <Link href="/customer/jobs" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                        </svg>
                        <span>İşlerim</span>
                    </Link>
                    <Link href="/customer/favorites" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                        </svg>
                        <span>Favoriler</span>
                    </Link>
                    <Link href="/customer/chat" className="nav-item">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                        </svg>
                        <span>Mesajlar</span>
                    </Link>
                    <Link href="/customer/profile" className="nav-item">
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
