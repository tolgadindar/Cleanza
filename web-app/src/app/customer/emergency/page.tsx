'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { createJob, getCategories } from '@/lib/firestore';
import { Category } from '@/lib/types';

const emergencyServices = [
    { icon: '💧', name: 'Su Tesisatı', desc: 'Su kaçağı, patlak boru', categoryId: 'plumbing' },
    { icon: '⚡', name: 'Elektrik', desc: 'Elektrik arızası, kısa devre', categoryId: 'electrical' },
    { icon: '🔥', name: 'Doğalgaz', desc: 'Gaz kaçağı, kombi arızası', categoryId: 'gas' },
    { icon: '🔒', name: 'Çilingir', desc: 'Kapı açma, kilit değişimi', categoryId: 'locksmith' },
    { icon: '❄️', name: 'Klima/Isıtma', desc: 'Klima, kombi acil müdahale', categoryId: 'hvac' },
];

export default function EmergencyPage() {
    const { userModel } = useAuth();
    const router = useRouter();
    const [selectedService, setSelectedService] = useState('');
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState(1);

    const handleSubmit = async () => {
        if (!userModel || !selectedService) return;

        setLoading(true);
        try {
            const service = emergencyServices.find(s => s.categoryId === selectedService);

            await createJob({
                customerId: userModel.uid,
                customerName: userModel.displayName || 'Müşteri',
                categoryId: selectedService,
                categoryName: service?.name || 'Acil Hizmet',
                subService: 'Acil Müdahale',
                description: description || 'Acil müdahale talebi',
                status: 'pending',
                isEmergency: true,
                materialIncluded: false,
                paymentStatus: 'odeme_alinmadi',
                address: {
                    title: 'Acil Adres',
                    city: userModel.city || '',
                    district: userModel.district || '',
                    fullAddress: userModel.address || '',
                },
            });

            router.push('/customer/jobs?success=true');
        } catch (error) {
            console.error('Error creating emergency job:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container py-6">
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
                <Link href="/customer" className="w-10 h-10 rounded-full bg-[var(--surface-olive)] flex items-center justify-center">
                    <span className="text-xl">←</span>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold text-[var(--text-cream)]">Acil Usta</h1>
                    <p className="text-[var(--text-cream)]/60 text-sm">7/24 acil müdahale hizmeti</p>
                </div>
            </div>

            {/* Warning Banner */}
            <div className="card p-5 mb-8 bg-gradient-to-r from-red-500/30 to-red-600/10 border-red-500/40">
                <div className="flex items-start gap-4">
                    <span className="text-4xl">🚨</span>
                    <div>
                        <h3 className="text-lg font-bold text-[var(--text-cream)] mb-1">
                            Acil Durumlar İçin
                        </h3>
                        <p className="text-[var(--text-cream)]/70 text-sm">
                            Su kaçağı, elektrik arızası, gaz kaçağı gibi acil durumlarda
                            hızlı müdahale için talep oluşturun. Ustalar öncelikli olarak bilgilendirilir.
                        </p>
                    </div>
                </div>
            </div>

            {step === 1 && (
                <>
                    {/* Service Selection */}
                    <h2 className="text-lg font-bold text-[var(--text-cream)] mb-4">
                        Acil durum türünü seçin
                    </h2>

                    <div className="space-y-3 mb-8">
                        {emergencyServices.map((service) => (
                            <button
                                key={service.categoryId}
                                onClick={() => setSelectedService(service.categoryId)}
                                className={`w-full card p-5 flex items-center gap-4 text-left transition-all ${selectedService === service.categoryId
                                    ? 'border-red-500/60 bg-red-500/10'
                                    : 'hover:border-[var(--accent-mustard)]/40'
                                    }`}
                            >
                                <div className="w-14 h-14 rounded-full bg-[var(--surface-olive)] flex items-center justify-center">
                                    <span className="text-3xl">{service.icon}</span>
                                </div>
                                <div className="flex-1">
                                    <h3 className="text-lg font-bold text-[var(--text-cream)]">{service.name}</h3>
                                    <p className="text-sm text-[var(--text-cream)]/60">{service.desc}</p>
                                </div>
                                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${selectedService === service.categoryId
                                    ? 'border-red-500 bg-red-500'
                                    : 'border-[var(--secondary-grey)]/50'
                                    }`}>
                                    {selectedService === service.categoryId && (
                                        <span className="text-white text-sm">✓</span>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => setStep(2)}
                        disabled={!selectedService}
                        className="btn-primary w-full py-4 text-lg disabled:opacity-50"
                    >
                        Devam Et
                    </button>
                </>
            )}

            {step === 2 && (
                <>
                    {/* Description */}
                    <h2 className="text-lg font-bold text-[var(--text-cream)] mb-4">
                        Durumu kısaca açıklayın
                    </h2>

                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={4}
                        className="input mb-6 resize-none"
                        placeholder="Örn: Mutfakta su borusu patladı, su basıyor..."
                    />

                    {/* Location Info */}
                    <div className="card p-4 mb-6">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <span className="text-2xl">📍</span>
                                <div>
                                    <p className="text-[var(--text-cream)] font-medium">Konum</p>
                                    <p className="text-sm text-[var(--text-cream)]/60">
                                        {userModel?.district}, {userModel?.city}
                                    </p>
                                </div>
                            </div>
                            <Link href="/customer/profile" className="text-[var(--accent-mustard)] text-sm">
                                Değiştir
                            </Link>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <button
                            onClick={() => setStep(1)}
                            className="btn-secondary flex-1 py-4"
                        >
                            Geri
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={loading}
                            className="btn-primary flex-1 py-4 text-lg flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600"
                        >
                            {loading ? (
                                <span className="spinner !w-6 !h-6"></span>
                            ) : (
                                <>
                                    <span>🚨</span>
                                    Acil Talep Gönder
                                </>
                            )}
                        </button>
                    </div>
                </>
            )}

            {/* WhatsApp Alternative */}
            <div className="mt-8 pt-8 border-t border-[var(--secondary-grey)]/20">
                <p className="text-center text-[var(--text-cream)]/60 mb-4">
                    veya doğrudan iletişime geçin
                </p>
                <a
                    href="https://wa.me/905441995035?text=Acil%20yardım%20istiyorum"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-3 w-full py-4 bg-green-500 hover:bg-green-600 text-white rounded-2xl font-bold text-lg transition-all"
                >
                    <span className="text-2xl">💬</span>
                    WhatsApp ile Acil Ulaş
                </a>
            </div>
        </div>
    );
}
