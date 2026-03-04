'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getProviderJobs, updateJob } from '@/lib/firestore';
import { JobModel } from '@/lib/types';

export default function ProviderJobsPage() {
    const { userModel } = useAuth();
    const [jobs, setJobs] = useState<JobModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');

    useEffect(() => {
        const fetchJobs = async () => {
            if (!userModel?.uid) return;
            try {
                const data = await getProviderJobs(userModel.uid);
                setJobs(data);
            } catch (error) {
                console.error('Error fetching jobs:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchJobs();
    }, [userModel?.uid]);

    const handleCompleteJob = async (jobId: string) => {
        try {
            await updateJob(jobId, { status: 'completed' });
            setJobs(jobs.map(j => j.id === jobId ? { ...j, status: 'completed' } : j));
        } catch (error) {
            console.error('Error completing job:', error);
        }
    };

    const filteredJobs = jobs.filter(job => {
        if (activeTab === 'active') return ['active', 'in_progress'].includes(job.status);
        return job.status === 'completed';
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
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">İşlerim</h1>

            {/* Tabs */}
            <div className="flex gap-2 mb-6">
                <button
                    onClick={() => setActiveTab('active')}
                    className={`chip ${activeTab === 'active' ? 'chip-selected' : ''}`}
                >
                    Aktif İşler
                </button>
                <button
                    onClick={() => setActiveTab('completed')}
                    className={`chip ${activeTab === 'completed' ? 'chip-selected' : ''}`}
                >
                    Tamamlanan
                </button>
            </div>

            {filteredJobs.length === 0 ? (
                <div className="text-center py-12">
                    <span className="text-4xl mb-4 block">📋</span>
                    <p className="text-[var(--text-cream)]/70">
                        {activeTab === 'active' ? 'Aktif işiniz bulunmuyor' : 'Tamamlanan iş yok'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredJobs.map((job) => (
                        <div key={job.id} className="card p-4">
                            <div className="flex items-start justify-between mb-3">
                                <div>
                                    <h3 className="text-[var(--text-cream)] font-semibold">{job.categoryName}</h3>
                                    <p className="text-sm text-[var(--text-cream)]/60">{job.customerName}</p>
                                </div>
                                <span className={`badge ${job.status === 'completed' ? 'badge-grey' : 'badge-success'}`}>
                                    {job.status === 'completed' ? 'Tamamlandı' : 'Aktif'}
                                </span>
                            </div>

                            <p className="text-sm text-[var(--text-cream)]/80 mb-3">{job.description}</p>

                            <div className="flex items-center justify-between text-sm mb-3">
                                <span className="text-[var(--text-cream)]/50">
                                    📍 {job.address?.district}, {job.address?.city}
                                </span>
                                <span className="text-[var(--accent-mustard)] font-semibold">₺{job.price}</span>
                            </div>

                            {job.status !== 'completed' && (
                                <button
                                    onClick={() => handleCompleteJob(job.id)}
                                    className="btn-primary w-full text-sm"
                                >
                                    İşi Tamamla
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
