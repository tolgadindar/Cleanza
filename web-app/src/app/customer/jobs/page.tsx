'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { getCustomerJobs, getJobOffers, updateJob, updateOffer } from '@/lib/firestore';
import { JobModel, OfferModel } from '@/lib/types';

type TabType = 'active' | 'completed' | 'pending_payment';

function JobsContent() {
    const { userModel } = useAuth();
    const searchParams = useSearchParams();
    const showSuccess = searchParams.get('success') === 'true';

    const [jobs, setJobs] = useState<JobModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<TabType>('active');
    const [selectedJob, setSelectedJob] = useState<JobModel | null>(null);
    const [offers, setOffers] = useState<OfferModel[]>([]);
    const [loadingOffers, setLoadingOffers] = useState(false);

    useEffect(() => {
        const fetchJobs = async () => {
            if (!userModel?.uid) return;
            try {
                const data = await getCustomerJobs(userModel.uid);
                setJobs(data);
            } catch (error) {
                console.error('Error fetching jobs:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchJobs();
    }, [userModel?.uid]);

    const fetchOffers = async (jobId: string) => {
        setLoadingOffers(true);
        try {
            const data = await getJobOffers(jobId);
            setOffers(data);
        } catch (error) {
            console.error('Error fetching offers:', error);
        } finally {
            setLoadingOffers(false);
        }
    };

    const handleViewJob = async (job: JobModel) => {
        setSelectedJob(job);
        await fetchOffers(job.id);
    };

    const handleAcceptOffer = async (offer: OfferModel) => {
        if (!selectedJob) return;
        try {
            await updateOffer(offer.id, { status: 'accepted' });
            await updateJob(selectedJob.id, {
                status: 'active',
                assignedProviderId: offer.providerId,
                assignedProviderName: offer.providerName,
                price: offer.price,
            });
            if (userModel?.uid) {
                const data = await getCustomerJobs(userModel.uid);
                setJobs(data);
            }
            setSelectedJob(null);
            setOffers([]);
        } catch (error) {
            console.error('Error accepting offer:', error);
        }
    };

    const filteredJobs = jobs.filter(job => {
        if (activeTab === 'active') return ['pending', 'active', 'in_progress'].includes(job.status);
        if (activeTab === 'completed') return job.status === 'completed';
        if (activeTab === 'pending_payment') return job.status === 'active' && job.paymentStatus === 'odeme_alinmadi';
        return true;
    });

    const getStatusBadge = (job: JobModel) => {
        const statusMap: Record<string, { label: string; class: string }> = {
            'pending': { label: 'Teklif Bekleniyor', class: 'badge-warning' },
            'active': { label: 'Aktif', class: 'badge-success' },
            'in_progress': { label: 'Devam Ediyor', class: 'badge-mustard' },
            'completed': { label: 'Tamamlandı', class: 'badge-grey' },
            'cancelled': { label: 'İptal', class: 'badge-error' },
        };
        return statusMap[job.status] || { label: job.status, class: 'badge-grey' };
    };

    if (loading) {
        return <div className="container py-8 flex justify-center"><div className="spinner"></div></div>;
    }

    return (
        <div className="container py-6">
            {showSuccess && (
                <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4 mb-6">
                    <p className="text-green-400">✅ İş talebiniz başarıyla oluşturuldu!</p>
                </div>
            )}

            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">İşlerim</h1>

            <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
                {[
                    { key: 'active', label: 'Aktif İşler' },
                    { key: 'completed', label: 'Tamamlanan' },
                    { key: 'pending_payment', label: 'Ödeme Bekleyen' },
                ].map((tab) => (
                    <button key={tab.key} onClick={() => setActiveTab(tab.key as TabType)} className={`chip whitespace-nowrap ${activeTab === tab.key ? 'chip-selected' : ''}`}>
                        {tab.label}
                    </button>
                ))}
            </div>

            {filteredJobs.length === 0 ? (
                <div className="text-center py-12">
                    <span className="text-4xl mb-4 block">📋</span>
                    <p className="text-[var(--text-cream)]/70 mb-4">Bu kategoride iş bulunmuyor</p>
                    <Link href="/customer" className="text-[var(--accent-mustard)] hover:underline">Yeni iş talebi oluştur</Link>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredJobs.map((job) => {
                        const status = getStatusBadge(job);
                        return (
                            <div key={job.id} className="card p-4">
                                <div className="flex items-start justify-between mb-3">
                                    <div>
                                        <h3 className="text-[var(--text-cream)] font-semibold">{job.categoryName}</h3>
                                        <p className="text-sm text-[var(--text-cream)]/60">{job.subService}</p>
                                    </div>
                                    <span className={`badge ${status.class}`}>{status.label}</span>
                                </div>
                                <p className="text-sm text-[var(--text-cream)]/80 mb-3 line-clamp-2">{job.description}</p>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-[var(--text-cream)]/50">📍 {job.address?.district}, {job.address?.city}</span>
                                    {job.price && <span className="text-[var(--accent-mustard)] font-semibold">₺{job.price}</span>}
                                </div>
                                {job.status === 'pending' && (
                                    <button onClick={() => handleViewJob(job)} className="btn-secondary w-full mt-4 text-sm">Teklifleri Gör</button>
                                )}
                                {job.assignedProviderName && (
                                    <div className="mt-3 pt-3 border-t border-[var(--secondary-grey)]/20">
                                        <p className="text-sm text-[var(--text-cream)]/60">Usta: <span className="text-[var(--text-cream)]">{job.assignedProviderName}</span></p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {selectedJob && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                    <div className="card p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-[var(--text-cream)]">Gelen Teklifler</h2>
                            <button onClick={() => { setSelectedJob(null); setOffers([]); }} className="text-[var(--text-cream)]/60 hover:text-[var(--text-cream)]">✕</button>
                        </div>
                        <p className="text-[var(--text-cream)]/70 mb-4">{selectedJob.categoryName}</p>
                        {loadingOffers ? (
                            <div className="flex justify-center py-8"><div className="spinner"></div></div>
                        ) : offers.length === 0 ? (
                            <p className="text-center text-[var(--text-cream)]/60 py-8">Henüz teklif gelmedi</p>
                        ) : (
                            <div className="space-y-4">
                                {offers.map((offer) => (
                                    <div key={offer.id} className="bg-[var(--surface-olive)] rounded-xl p-4">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="w-10 h-10 rounded-full bg-[var(--primary-olive)] flex items-center justify-center">
                                                <span className="text-[var(--text-cream)]">{offer.providerName?.[0]?.toUpperCase() || 'U'}</span>
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-[var(--text-cream)] font-medium">{offer.providerName}</p>
                                                <p className="text-xs text-[var(--text-cream)]/50">{new Date(offer.createdAt).toLocaleDateString('tr-TR')}</p>
                                            </div>
                                            <p className="text-xl font-bold text-[var(--accent-mustard)]">₺{offer.price}</p>
                                        </div>
                                        {offer.description && <p className="text-sm text-[var(--text-cream)]/80 mb-3">{offer.description}</p>}
                                        <button onClick={() => handleAcceptOffer(offer)} className="btn-primary w-full text-sm">Teklifi Kabul Et</button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function CustomerJobsPage() {
    return (
        <Suspense fallback={<div className="container py-8 flex justify-center"><div className="spinner"></div></div>}>
            <JobsContent />
        </Suspense>
    );
}
