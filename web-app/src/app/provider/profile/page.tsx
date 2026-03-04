'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { updateUser } from '@/lib/firestore';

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

export default function ProviderProfilePage() {
    const { userModel, signOut } = useAuth();
    const router = useRouter();

    const [displayName, setDisplayName] = useState(userModel?.displayName || '');
    const [phone, setPhone] = useState(userModel?.phoneNumber || '');
    const [profession, setProfession] = useState(userModel?.profession || '');
    const [bio, setBio] = useState(userModel?.bio || '');
    const [city, setCity] = useState(userModel?.city || '');
    const [iban, setIban] = useState(userModel?.iban || '');
    const [workHours, setWorkHours] = useState(userModel?.workHours || '');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    const handleSave = async () => {
        if (!userModel?.uid) return;

        setSaving(true);
        setMessage('');

        try {
            await updateUser(userModel.uid, {
                displayName,
                phoneNumber: phone,
                profession,
                bio,
                city,
                iban,
                workHours,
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
                    <div className="w-24 h-24 rounded-full bg-[var(--surface-olive)] border-4 border-[var(--accent-mustard)]/30 flex items-center justify-center overflow-hidden">
                        {userModel?.photoUrl ? (
                            <img src={userModel.photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-[var(--text-cream)] text-3xl font-semibold">
                                {displayName?.[0]?.toUpperCase() || 'U'}
                            </span>
                        )}
                    </div>
                    <button className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[var(--accent-mustard)] flex items-center justify-center">
                        <span className="text-[var(--primary-olive)]">📷</span>
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="card p-3 text-center">
                    <p className="text-lg font-bold text-[var(--accent-mustard)]">⭐ {userModel?.rating?.toFixed(1) || '0.0'}</p>
                    <p className="text-xs text-[var(--text-cream)]/50">Puan</p>
                </div>
                <div className="card p-3 text-center">
                    <p className="text-lg font-bold text-[var(--text-cream)]">{userModel?.totalJobs || 0}</p>
                    <p className="text-xs text-[var(--text-cream)]/50">İş</p>
                </div>
                <div className="card p-3 text-center">
                    <p className="text-lg font-bold text-[var(--text-cream)]">{userModel?.performanceScore || 0}</p>
                    <p className="text-xs text-[var(--text-cream)]/50">Performans</p>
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
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Meslek / Uzmanlık</label>
                    <input
                        type="text"
                        value={profession}
                        onChange={(e) => setProfession(e.target.value)}
                        className="input"
                        placeholder="Örn: Tesisat Ustası"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Hakkımda</label>
                    <textarea
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        rows={3}
                        className="input resize-none"
                        placeholder="Kendinizi tanıtın..."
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
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Hizmet Bölgesi</label>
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
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Çalışma Saatleri</label>
                    <input
                        type="text"
                        value={workHours}
                        onChange={(e) => setWorkHours(e.target.value)}
                        className="input"
                        placeholder="Örn: 09:00 - 18:00"
                    />
                </div>

                <div>
                    <label className="block text-sm text-[var(--text-cream)]/80 mb-2">IBAN (Ödeme için)</label>
                    <input
                        type="text"
                        value={iban}
                        onChange={(e) => setIban(e.target.value)}
                        className="input font-mono"
                        placeholder="TR..."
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
