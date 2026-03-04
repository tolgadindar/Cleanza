'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { updateUser } from '@/lib/firestore';
import { storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const turkishCities = [
    'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya',
    'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik',
    'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum',
    'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir',
    'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkâri', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
    'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kırıkkale',
    'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
    'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye',
    'Rize', 'Sakarya', 'Samsun', 'Şanlıurfa', 'Siirt', 'Sinop', 'Şırnak', 'Sivas',
    'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak'
];

export default function CustomerProfilePage() {
    const { userModel, signOut } = useAuth();
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [displayName, setDisplayName] = useState(userModel?.displayName || '');
    const [phone, setPhone] = useState(userModel?.phoneNumber || '');
    const [city, setCity] = useState(userModel?.city || '');
    const [district, setDistrict] = useState(userModel?.district || '');
    const [address, setAddress] = useState(userModel?.address || '');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [photoUrl, setPhotoUrl] = useState(userModel?.photoUrl || '');
    const [uploadingPhoto, setUploadingPhoto] = useState(false);

    const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userModel?.uid) return;

        setUploadingPhoto(true);
        try {
            // Upload to Firebase Storage
            const storageRef = ref(storage, `users/${userModel.uid}/profile.${file.name.split('.').pop()}`);
            await uploadBytes(storageRef, file);
            const url = await getDownloadURL(storageRef);

            // Update user profile
            await updateUser(userModel.uid, { photoUrl: url });
            setPhotoUrl(url);
            setMessage('Profil fotoğrafı güncellendi!');
        } catch (error) {
            console.error('Error uploading photo:', error);
            setMessage('Fotoğraf yüklenirken hata oluştu');
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleSave = async () => {
        if (!userModel?.uid) return;

        setSaving(true);
        setMessage('');

        try {
            await updateUser(userModel.uid, {
                displayName,
                phoneNumber: phone,
                city,
                district,
                address,
            });
            setMessage('Profil güncellendi!');
        } catch (error) {
            console.error('Error updating profile:', error);
            setMessage('Hata oluştu');
        } finally {
            setSaving(false);
        }
    };

    const handleLogout = async () => {
        await signOut();
        router.replace('/welcome');
    };

    return (
        <div className="container py-6 max-w-lg mx-auto">
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">Profilim</h1>

            {/* Profile photo */}
            <div className="flex justify-center mb-6">
                <div className="relative">
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handlePhotoSelect}
                        accept="image/*"
                        className="hidden"
                    />
                    <div className="w-28 h-28 rounded-full bg-[var(--surface-olive)] border-4 border-[var(--accent-mustard)]/30 flex items-center justify-center overflow-hidden">
                        {uploadingPhoto ? (
                            <div className="spinner"></div>
                        ) : photoUrl ? (
                            <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-[var(--text-cream)] text-4xl font-semibold">
                                {displayName?.[0]?.toUpperCase() || 'U'}
                            </span>
                        )}
                    </div>
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhoto}
                        className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-[var(--accent-mustard)] flex items-center justify-center shadow-lg hover:scale-110 transition disabled:opacity-50"
                    >
                        <span className="text-[var(--primary-olive)] text-lg">📷</span>
                    </button>
                </div>
            </div>

            {/* Message */}
            {message && (
                <div className={`rounded-lg p-3 mb-4 ${message.includes('Hata') ? 'bg-red-500/20' : 'bg-green-500/20'
                    }`}>
                    <p className={message.includes('Hata') ? 'text-red-400' : 'text-green-400'}>
                        {message}
                    </p>
                </div>
            )}

            {/* Form */}
            <div className="space-y-4">
                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Ad Soyad</label>
                    <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="input"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">E-posta</label>
                    <input
                        type="email"
                        value={userModel?.email || ''}
                        disabled
                        className="input opacity-60"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Telefon</label>
                    <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="input"
                        placeholder="05XX XXX XX XX"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">İl</label>
                    <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="input"
                    >
                        <option value="">İl seçin</option>
                        {turkishCities.map((c) => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">İlçe</label>
                    <input
                        type="text"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="input"
                        placeholder="İlçe adı"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Adres</label>
                    <textarea
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        rows={3}
                        className="input resize-none"
                        placeholder="Açık adres"
                    />
                </div>

                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                >
                    {saving ? <span className="spinner !w-5 !h-5"></span> : 'Kaydet'}
                </button>
            </div>

            {/* Logout */}
            <button
                onClick={handleLogout}
                className="w-full mt-8 py-3 text-red-400 hover:text-red-300 transition text-center"
            >
                Çıkış Yap
            </button>
        </div>
    );
}
