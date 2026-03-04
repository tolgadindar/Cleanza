'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { getAvailableJobs, createOffer } from '@/lib/firestore';
import { JobModel } from '@/lib/types';

export default function ProviderOffersPage() {
    const { userModel } = useAuth();
    const [jobs, setJobs] = useState<JobModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedJob, setSelectedJob] = useState<JobModel | null>(null);
    const [offerPrice, setOfferPrice] = useState('');
    const [offerDescription, setOfferDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        const fetchJobs = async () => {
            try {
                const data = await getAvailableJobs(userModel?.city);
                setJobs(data);
            } catch (error) {
                console.error('Error fetching jobs:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchJobs();
    }, [userModel?.city]);

    const handleSubmitOffer = async () => {
        if (!selectedJob || !userModel) return;

        if (!offerPrice || isNaN(Number(offerPrice))) {
            setMessage('Geçerli bir fiyat girin');
            return;
        }

        setSubmitting(true);
        setMessage('');

        try {
            await createOffer({
                jobId: selectedJob.id,
                providerId: userModel.uid,
                providerName: userModel.displayName || 'Usta',
                providerPhoto: userModel.photoUrl,
                price: Number(offerPrice),
                description: offerDescription,
                status: 'pending',
            });

            setJobs(jobs.filter(j => j.id !== selectedJob.id));
            setSelectedJob(null);
            setOfferPrice('');
            setOfferDescription('');
            setMessage('Teklif gönderildi!');
        } catch (error) {
            console.error('Error submitting offer:', error);
            setMessage('Hata oluştu');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="container py-6">
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">İş Talepleri</h1>

            {/* Success message */}
            {message && !selectedJob && (
                <div className={`rounded-lg p-3 mb-4 ${message.includes('Hata') ? 'bg-red-500/20' : 'bg-green-500/20'
                    }`}>
                    <p className={message.includes('Hata') ? 'text-red-400' : 'text-green-400'}>
                        {message}
                    </p>
                </div>
            )}

            {jobs.length === 0 ? (
                <div className="text-center py-12">
                    <span className="text-4xl mb-4 block">📋</span>
                    <p className="text-[var(--text-cream)]/70 mb-4">
                        Şu an bölgenizde iş talebi bulunmuyor
                    </p>
                    <p className="text-sm text-[var(--text-cream)]/50">
                        Yeni talepler geldiğinde bildirim alacaksınız
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {jobs.map((job) => (
                        <div key={job.id} className="card p-4">
                            <div className="flex items-start justify-between mb-3">
                                <div>
                                    <h3 className="text-[var(--text-cream)] font-semibold">{job.categoryName}</h3>
                                    <p className="text-sm text-[var(--text-cream)]/60">{job.subService}</p>
                                </div>
                                <span className="badge badge-warning">Teklif Bekliyor</span>
                            </div>

                            <p className="text-sm text-[var(--text-cream)]/80 mb-3">
                                {job.description}
                            </p>

                            <div className="flex flex-wrap gap-4 text-sm text-[var(--text-cream)]/50 mb-4">
                                <span>📍 {job.address?.district}, {job.address?.city}</span>
                                <span>📅 {job.scheduledDate ? new Date(job.scheduledDate).toLocaleDateString('tr-TR') : 'Belirtilmedi'}</span>
                                {job.materialIncluded && <span className="badge badge-grey text-xs">Malzeme Dahil</span>}
                            </div>

                            <button
                                onClick={() => setSelectedJob(job)}
                                className="btn-primary w-full text-sm"
                            >
                                Teklif Ver
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Offer modal */}
            {selectedJob && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                    <div className="card p-6 w-full max-w-md">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-[var(--text-cream)]">Teklif Ver</h2>
                            <button
                                onClick={() => { setSelectedJob(null); setMessage(''); }}
                                className="text-[var(--text-cream)]/60 hover:text-[var(--text-cream)]"
                            >
                                ✕
                            </button>
                        </div>

                        <p className="text-[var(--text-cream)]/70 mb-4">{selectedJob.categoryName} - {selectedJob.subService}</p>

                        {/* Error */}
                        {message && (
                            <div className="bg-red-500/20 rounded-lg p-3 mb-4">
                                <p className="text-red-400 text-sm">{message}</p>
                            </div>
                        )}

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Teklif Fiyatı (₺)</label>
                                <input
                                    type="number"
                                    value={offerPrice}
                                    onChange={(e) => setOfferPrice(e.target.value)}
                                    className="input"
                                    placeholder="Örn: 500"
                                />
                            </div>

                            <div>
                                <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Açıklama (Opsiyonel)</label>
                                <textarea
                                    value={offerDescription}
                                    onChange={(e) => setOfferDescription(e.target.value)}
                                    rows={3}
                                    className="input resize-none"
                                    placeholder="İş hakkında notlarınız..."
                                />
                            </div>

                            <button
                                onClick={handleSubmitOffer}
                                disabled={submitting}
                                className="btn-primary w-full flex items-center justify-center gap-2"
                            >
                                {submitting ? <span className="spinner !w-5 !h-5"></span> : 'Teklifi Gönder'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
