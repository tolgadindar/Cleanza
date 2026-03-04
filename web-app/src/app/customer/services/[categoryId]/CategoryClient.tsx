'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { getCategories, createJob } from '@/lib/firestore';
import { Category, AddressModel } from '@/lib/types';
import { storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const subServices = [
    'Arıza Tespit / Onarım',
    'Montaj / Kurulum',
    'Yenileme / Tadilat',
    'Periyodik Bakım',
    'Diğer'
];

export default function CategoryClient({ categoryId }: { categoryId: string }) {
    const router = useRouter();
    const { userModel } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [category, setCategory] = useState<Category | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // Form state
    const [selectedSubService, setSelectedSubService] = useState<string>('');
    const [selectedDate, setSelectedDate] = useState<'today' | 'tomorrow' | 'custom'>('today');
    const [customDate, setCustomDate] = useState('');
    const [materialIncluded, setMaterialIncluded] = useState(false);
    const [description, setDescription] = useState('');
    const [error, setError] = useState('');

    // Photo upload state
    const [photos, setPhotos] = useState<File[]>([]);
    const [photoPreview, setPhotoPreview] = useState<string[]>([]);
    const [uploadingPhotos, setUploadingPhotos] = useState(false);

    useEffect(() => {
        const fetchCategory = async () => {
            try {
                const cats = await getCategories();
                const found = cats.find(c => c.id === categoryId);
                setCategory(found || null);
            } catch (error) {
                console.error('Error fetching category:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchCategory();
    }, [categoryId]);

    const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        const newFiles = Array.from(files).slice(0, 5 - photos.length); // Max 5 photos
        setPhotos([...photos, ...newFiles]);

        // Create previews
        newFiles.forEach(file => {
            const reader = new FileReader();
            reader.onloadend = () => {
                setPhotoPreview(prev => [...prev, reader.result as string]);
            };
            reader.readAsDataURL(file);
        });
    };

    const removePhoto = (index: number) => {
        setPhotos(photos.filter((_, i) => i !== index));
        setPhotoPreview(photoPreview.filter((_, i) => i !== index));
    };

    const uploadPhotos = async (jobId: string): Promise<string[]> => {
        const urls: string[] = [];

        for (const photo of photos) {
            const storageRef = ref(storage, `jobs/${jobId}/${Date.now()}_${photo.name}`);
            await uploadBytes(storageRef, photo);
            const url = await getDownloadURL(storageRef);
            urls.push(url);
        }

        return urls;
    };

    const handleSubmit = async () => {
        setError('');

        if (!selectedSubService) {
            setError('Lütfen iş türü seçin');
            return;
        }
        if (!description.trim()) {
            setError('Lütfen açıklama girin');
            return;
        }
        if (!userModel?.city) {
            setError('Lütfen profilinizde konum bilgisi ekleyin');
            return;
        }

        setSubmitting(true);
        try {
            // Calculate scheduled date
            let scheduledDate = new Date();
            if (selectedDate === 'tomorrow') {
                scheduledDate.setDate(scheduledDate.getDate() + 1);
            } else if (selectedDate === 'custom' && customDate) {
                scheduledDate = new Date(customDate);
            }

            const address: AddressModel = {
                title: 'Varsayılan',
                city: userModel.city,
                district: userModel.district || '',
                fullAddress: userModel.address || `${userModel.district || ''}, ${userModel.city}`,
            };

            const jobId = await createJob({
                customerId: userModel.uid,
                customerName: userModel.displayName,
                categoryId: categoryId,
                categoryName: category?.name || '',
                subService: selectedSubService,
                description: description,
                address: address,
                scheduledDate: scheduledDate,
                materialIncluded: materialIncluded,
                status: 'pending',
                paymentStatus: 'odeme_alinmadi',
            });

            // Upload photos if any
            if (photos.length > 0) {
                setUploadingPhotos(true);
                await uploadPhotos(jobId);
            }

            router.push('/customer/jobs?success=true');
        } catch (error) {
            console.error('Error creating job:', error);
            setError('İş talebi oluşturulurken hata oluştu');
        } finally {
            setSubmitting(false);
            setUploadingPhotos(false);
        }
    };

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    if (!category) {
        return (
            <div className="container py-8 text-center">
                <p className="text-[var(--text-cream)]/70">Kategori bulunamadı</p>
                <Link href="/customer" className="text-[var(--accent-mustard)] mt-4 inline-block">
                    Ana sayfaya dön
                </Link>
            </div>
        );
    }

    return (
        <div className="container py-6">
            {/* Progress bar */}
            <div className="flex gap-1 mb-2">
                <div className="flex-1 h-1 rounded bg-[var(--accent-mustard)]"></div>
                <div className="flex-1 h-1 rounded bg-[var(--surface-olive)]"></div>
                <div className="flex-1 h-1 rounded bg-[var(--surface-olive)]"></div>
            </div>
            <p className="text-xs text-[var(--text-cream)]/60 mb-6">Adım 1: Detaylar</p>

            {/* Title */}
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">{category.name}</h1>

            {/* Error */}
            {error && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 mb-6">
                    <p className="text-red-400 text-sm">{error}</p>
                </div>
            )}

            {/* Job type selection */}
            <div className="mb-6">
                <h2 className="text-[var(--text-cream)] font-semibold mb-3">İşin Türü Nedir?</h2>
                <div className="flex flex-wrap gap-2">
                    {subServices.map((service) => (
                        <button
                            key={service}
                            onClick={() => setSelectedSubService(service)}
                            className={`chip ${selectedSubService === service ? 'chip-selected' : ''}`}
                        >
                            {service}
                        </button>
                    ))}
                </div>
            </div>

            {/* Date selection */}
            <div className="mb-6">
                <h2 className="text-[var(--text-cream)] font-semibold mb-3">Ne Zaman?</h2>
                <div className="card p-1 flex">
                    {[
                        { key: 'today', label: 'Bugün' },
                        { key: 'tomorrow', label: 'Yarın' },
                        { key: 'custom', label: 'Tarih Seç' },
                    ].map((option) => (
                        <button
                            key={option.key}
                            onClick={() => setSelectedDate(option.key as any)}
                            className={`flex-1 py-3 rounded-xl text-sm font-medium transition ${selectedDate === option.key
                                ? 'bg-[var(--accent-mustard)]/20 text-[var(--text-cream)]'
                                : 'text-[var(--text-cream)]/60'
                                }`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
                {selectedDate === 'custom' && (
                    <input
                        type="date"
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        className="input mt-3"
                    />
                )}
            </div>

            {/* Material switch */}
            <div className="card p-4 mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[var(--accent-mustard)]/20 flex items-center justify-center">
                            <span className="text-lg">📦</span>
                        </div>
                        <div>
                            <p className="text-[var(--text-cream)] font-medium">Malzeme Gerekli mi?</p>
                            <p className="text-xs text-[var(--text-cream)]/60">Malzemeyi usta getirsin</p>
                        </div>
                    </div>
                    <button
                        onClick={() => setMaterialIncluded(!materialIncluded)}
                        className={`w-12 h-6 rounded-full transition ${materialIncluded ? 'bg-[var(--accent-mustard)]' : 'bg-[var(--secondary-grey)]/40'
                            }`}
                    >
                        <div className={`w-5 h-5 rounded-full bg-white transition-transform ${materialIncluded ? 'translate-x-6' : 'translate-x-0.5'
                            }`}></div>
                    </button>
                </div>
            </div>

            {/* Description */}
            <div className="mb-6">
                <h2 className="text-[var(--text-cream)] font-semibold mb-3">Ek Açıklama</h2>
                <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    className="input resize-none"
                    placeholder="Sorunu kısaca anlat (Örn: Musluk damlatıyor, contası değişmeli...)"
                />
            </div>

            {/* Photo upload */}
            <div className="mb-6">
                <h2 className="text-[var(--text-cream)] font-semibold mb-3">Fotoğraf / Video Ekle</h2>

                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePhotoSelect}
                    accept="image/*,video/*"
                    multiple
                    className="hidden"
                />

                <div className="flex flex-wrap gap-3">
                    {/* Photo previews */}
                    {photoPreview.map((preview, index) => (
                        <div key={index} className="relative w-20 h-20">
                            <img
                                src={preview}
                                alt=""
                                className="w-full h-full object-cover rounded-xl border border-[var(--secondary-grey)]/30"
                            />
                            <button
                                onClick={() => removePhoto(index)}
                                className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-white text-xs"
                            >
                                ✕
                            </button>
                        </div>
                    ))}

                    {/* Add button */}
                    {photos.length < 5 && (
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-20 h-20 rounded-xl border-2 border-dashed border-[var(--secondary-grey)]/30 flex flex-col items-center justify-center text-[var(--text-cream)]/60 hover:border-[var(--accent-mustard)]/50 hover:text-[var(--accent-mustard)] transition"
                        >
                            <span className="text-2xl">📷</span>
                            <span className="text-xs mt-1">Ekle</span>
                        </button>
                    )}
                </div>

                <p className="text-xs text-[var(--text-cream)]/50 mt-2">
                    En fazla 5 fotoğraf/video ekleyebilirsiniz
                </p>
            </div>

            {/* Info box */}
            <div className="info-box mb-8">
                <div className="flex gap-3">
                    <span className="text-[var(--accent-mustard)]">ℹ️</span>
                    <div>
                        <p className="text-[var(--text-cream)] font-medium text-sm">
                            Fotoğraf/video ekleyin, gerekirse usta fiziksel keşif isteyebilir.
                        </p>
                        <p className="text-xs text-[var(--text-cream)]/60 mt-1">
                            Fiziksel keşif talep edilirse keşif sonrası net fiyat verilir.
                        </p>
                    </div>
                </div>
            </div>

            {/* Submit button */}
            <button
                onClick={handleSubmit}
                disabled={submitting}
                className="btn-primary w-full flex items-center justify-center gap-2"
            >
                {submitting ? (
                    <>
                        <span className="spinner !w-5 !h-5"></span>
                        {uploadingPhotos ? 'Fotoğraflar yükleniyor...' : 'Oluşturuluyor...'}
                    </>
                ) : (
                    'Talep Oluştur'
                )}
            </button>
        </div>
    );
}
