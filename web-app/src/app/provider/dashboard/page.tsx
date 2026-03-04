'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { getProviderJobs, getAvailableJobs } from '@/lib/firestore';
import { JobModel } from '@/lib/types';

export default function ProviderDashboard() {
    const { userModel } = useAuth();
    const [myJobs, setMyJobs] = useState<JobModel[]>([]);
    const [availableJobs, setAvailableJobs] = useState<JobModel[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            if (!userModel?.uid) return;
            try {
                const [my, available] = await Promise.all([
                    getProviderJobs(userModel.uid),
                    getAvailableJobs(userModel.city),
                ]);
                setMyJobs(my);
                setAvailableJobs(available);
            } catch (error) {
                console.error('Error fetching data:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [userModel?.uid, userModel?.city]);

    const activeJobs = myJobs.filter(j => ['active', 'in_progress'].includes(j.status));
    const completedJobs = myJobs.filter(j => j.status === 'completed');
    const totalEarnings = completedJobs.reduce((sum, j) => sum + (j.price || 0), 0);

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="container py-6">
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-[var(--text-cream)]">
                    Merhaba, {userModel?.displayName?.split(' ')[0] || 'Usta'} 👋
                </h1>
                <p className="text-[var(--text-cream)]/60">
                    {userModel?.profession || 'Hizmet sağlayıcı'}
                </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <div className="card p-4">
                    <p className="text-sm text-[var(--text-cream)]/60">Aktif İşler</p>
                    <p className="text-2xl font-bold text-[var(--text-cream)]">{activeJobs.length}</p>
                </div>
                <div className="card p-4">
                    <p className="text-sm text-[var(--text-cream)]/60">Tamamlanan</p>
                    <p className="text-2xl font-bold text-[var(--text-cream)]">{completedJobs.length}</p>
                </div>
                <div className="card p-4">
                    <p className="text-sm text-[var(--text-cream)]/60">Kazanç</p>
                    <p className="text-2xl font-bold text-[var(--accent-mustard)]">₺{totalEarnings}</p>
                </div>
                <div className="card p-4">
                    <p className="text-sm text-[var(--text-cream)]/60">Puan</p>
                    <p className="text-2xl font-bold text-[var(--text-cream)]">
                        ⭐ {userModel?.rating?.toFixed(1) || '0.0'}
                    </p>
                </div>
            </div>

            {/* Available jobs */}
            <div className="mb-8">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-[var(--text-cream)]">Yeni İş Talepleri</h2>
                    <Link href="/provider/offers" className="text-[var(--accent-mustard)] text-sm hover:underline">
                        Tümünü Gör
                    </Link>
                </div>

                {availableJobs.length === 0 ? (
                    <div className="card p-6 text-center">
                        <span className="text-3xl mb-2 block">📋</span>
                        <p className="text-[var(--text-cream)]/60">Şu an bölgenizde yeni iş talebi yok</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {availableJobs.slice(0, 3).map((job) => (
                            <Link
                                key={job.id}
                                href={`/provider/offers/${job.id}`}
                                className="card p-4 block card-hover"
                            >
                                <div className="flex items-start justify-between mb-2">
                                    <div>
                                        <h3 className="text-[var(--text-cream)] font-semibold">{job.categoryName}</h3>
                                        <p className="text-sm text-[var(--text-cream)]/60">{job.subService}</p>
                                    </div>
                                    <span className="badge badge-warning">Yeni</span>
                                </div>
                                <p className="text-sm text-[var(--text-cream)]/80 line-clamp-2 mb-2">
                                    {job.description}
                                </p>
                                <div className="flex items-center gap-4 text-sm text-[var(--text-cream)]/50">
                                    <span>📍 {job.address?.district}, {job.address?.city}</span>
                                    <span>📅 {job.scheduledDate ? new Date(job.scheduledDate).toLocaleDateString('tr-TR') : 'Belirtilmedi'}</span>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>

            {/* Active jobs */}
            {activeJobs.length > 0 && (
                <div>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-bold text-[var(--text-cream)]">Aktif İşlerim</h2>
                        <Link href="/provider/jobs" className="text-[var(--accent-mustard)] text-sm hover:underline">
                            Tümünü Gör
                        </Link>
                    </div>

                    <div className="space-y-4">
                        {activeJobs.slice(0, 2).map((job) => (
                            <div key={job.id} className="card p-4">
                                <div className="flex items-start justify-between mb-2">
                                    <div>
                                        <h3 className="text-[var(--text-cream)] font-semibold">{job.categoryName}</h3>
                                        <p className="text-sm text-[var(--text-cream)]/60">{job.customerName}</p>
                                    </div>
                                    <span className="badge badge-success">Aktif</span>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-[var(--text-cream)]/50">
                                        📍 {job.address?.district}
                                    </span>
                                    <span className="text-[var(--accent-mustard)] font-semibold">
                                        ₺{job.price}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
