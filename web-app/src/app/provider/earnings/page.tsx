'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getProviderJobs } from '@/lib/firestore';
import { JobModel } from '@/lib/types';

export default function ProviderEarningsPage() {
    const { userModel } = useAuth();
    const [jobs, setJobs] = useState<JobModel[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchJobs = async () => {
            if (!userModel?.uid) return;
            try {
                const data = await getProviderJobs(userModel.uid);
                setJobs(data.filter(j => j.status === 'completed'));
            } catch (error) {
                console.error('Error fetching jobs:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchJobs();
    }, [userModel?.uid]);

    const totalEarnings = jobs.reduce((sum, j) => sum + (j.price || 0), 0);
    const commission = totalEarnings * 0.1; // 10% commission
    const netEarnings = totalEarnings - commission;

    // Group by month
    const monthlyData: Record<string, number> = {};
    jobs.forEach(job => {
        const month = new Date(job.createdAt).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
        monthlyData[month] = (monthlyData[month] || 0) + (job.price || 0);
    });

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="container py-6">
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">Kazançlarım</h1>

            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-4 mb-8">
                <div className="card p-4 text-center">
                    <p className="text-sm text-[var(--text-cream)]/60 mb-1">Toplam Kazanç</p>
                    <p className="text-2xl font-bold text-[var(--accent-mustard)]">₺{totalEarnings}</p>
                </div>
                <div className="card p-4 text-center">
                    <p className="text-sm text-[var(--text-cream)]/60 mb-1">Komisyon (%10)</p>
                    <p className="text-2xl font-bold text-red-400">-₺{commission.toFixed(0)}</p>
                </div>
                <div className="card p-4 text-center">
                    <p className="text-sm text-[var(--text-cream)]/60 mb-1">Net Kazanç</p>
                    <p className="text-2xl font-bold text-green-400">₺{netEarnings.toFixed(0)}</p>
                </div>
            </div>

            {/* IBAN info */}
            <div className="card p-4 mb-8">
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-sm text-[var(--text-cream)]/60">Çekim Hesabı</p>
                        <p className="text-[var(--text-cream)] font-mono">
                            {userModel?.iban || 'IBAN eklenmedi'}
                        </p>
                    </div>
                    <a href="/provider/profile" className="text-[var(--accent-mustard)] text-sm hover:underline">
                        Düzenle
                    </a>
                </div>
            </div>

            {/* Monthly breakdown */}
            <h2 className="text-lg font-bold text-[var(--text-cream)] mb-4">Aylık Dağılım</h2>

            {Object.keys(monthlyData).length === 0 ? (
                <div className="text-center py-8">
                    <p className="text-[var(--text-cream)]/60">Henüz kazanç bulunmuyor</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {Object.entries(monthlyData).map(([month, amount]) => (
                        <div key={month} className="card p-4 flex items-center justify-between">
                            <span className="text-[var(--text-cream)]">{month}</span>
                            <span className="text-[var(--accent-mustard)] font-semibold">₺{amount}</span>
                        </div>
                    ))}
                </div>
            )}

            {/* Recent transactions */}
            <h2 className="text-lg font-bold text-[var(--text-cream)] mt-8 mb-4">Son İşlemler</h2>

            {jobs.length === 0 ? (
                <div className="text-center py-8">
                    <p className="text-[var(--text-cream)]/60">Henüz işlem yok</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {jobs.slice(0, 10).map((job) => (
                        <div key={job.id} className="card p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-[var(--text-cream)] font-medium">{job.categoryName}</p>
                                    <p className="text-sm text-[var(--text-cream)]/50">
                                        {new Date(job.createdAt).toLocaleDateString('tr-TR')}
                                    </p>
                                </div>
                                <span className="text-green-400 font-semibold">+₺{job.price}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
