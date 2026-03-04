'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';
import { getCategories } from '@/lib/firestore';
import { Category } from '@/lib/types';

// Icon mapping for categories with larger emojis
const iconMap: Record<string, string> = {
    'water_drop_outlined': '💧',
    'bolt_outlined': '⚡',
    'fire_extinguisher_outlined': '🔥',
    'plumbing_outlined': '🔧',
    'format_paint_outlined': '🎨',
    'cleaning_services_outlined': '🧹',
    'handyman_outlined': '🛠️',
    'window_outlined': '🪟',
    'construction_outlined': '🏗️',
    'local_shipping_outlined': '🚚',
    'grid_view_outlined': '📦',
    'more_horiz_outlined': '➕',
    'ac_unit_outlined': '❄️',
    'pest_control_outlined': '🐛',
    'local_florist_outlined': '🌿',
    'security_outlined': '🔒',
    'camera_outlined': '📷',
    'computer_outlined': '💻',
};

export default function CustomerHomePage() {
    const { userModel } = useAuth();
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const cats = await getCategories();
                setCategories(cats);
            } catch (error) {
                console.error('Error fetching categories:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const filteredCategories = categories.filter(cat =>
        cat.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const location = userModel?.district && userModel?.city
        ? `${userModel.district}, ${userModel.city}`
        : userModel?.city || 'Konum seçilmedi';

    return (
        <div className="container py-6">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    {/* Profile photo */}
                    <Link href="/customer/profile">
                        <div className="w-14 h-14 rounded-full bg-[var(--surface-olive)] flex items-center justify-center overflow-hidden border-3 border-[var(--accent-mustard)]/40 shadow-lg">
                            {userModel?.photoUrl ? (
                                <img src={userModel.photoUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-[var(--text-cream)] text-xl font-bold">
                                    {userModel?.displayName?.[0]?.toUpperCase() || 'U'}
                                </span>
                            )}
                        </div>
                    </Link>

                    <div>
                        <p className="text-[var(--text-cream)] font-semibold text-lg">
                            Merhaba, {userModel?.displayName?.split(' ')[0] || 'Kullanıcı'} 👋
                        </p>
                        <div className="flex items-center gap-2">
                            <span className="text-[var(--accent-mustard)] text-lg">📍</span>
                            <span className="text-[var(--text-cream)]/70 text-sm">{location}</span>
                        </div>
                    </div>
                </div>

                {/* Notifications */}
                <button className="w-12 h-12 rounded-full bg-[var(--surface-olive)] border-2 border-[var(--secondary-grey)]/30 flex items-center justify-center hover:border-[var(--accent-mustard)]/50 transition">
                    <span className="text-2xl">🔔</span>
                </button>
            </div>

            {/* Search */}
            <div className="mb-8">
                <div className="relative">
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Hangi hizmete ihtiyacınız var?"
                        className="w-full bg-[var(--surface-olive)] border border-[var(--secondary-grey)]/30 rounded-xl pl-16 pr-4 py-4 text-lg text-[var(--text-cream)] placeholder:text-[var(--text-cream)]/40 focus:outline-none focus:border-[var(--accent-mustard)]"
                    />
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl pointer-events-none">
                        🔍
                    </span>
                </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-4 mb-8">
                {/* Emergency Button */}
                <Link href="/customer/emergency" className="block">
                    <div className="card p-5 bg-gradient-to-br from-red-500/30 to-red-600/10 border-red-500/40 hover:border-red-500/60 transition-all hover:-translate-y-1 hover:shadow-xl">
                        <div className="flex flex-col items-center text-center gap-3">
                            <div className="w-16 h-16 rounded-full bg-red-500/30 flex items-center justify-center">
                                <span className="text-4xl">🚨</span>
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-[var(--text-cream)]">Acil Usta</h3>
                                <p className="text-sm text-[var(--text-cream)]/60">7/24 müdahale</p>
                            </div>
                        </div>
                    </div>
                </Link>

                {/* My Jobs */}
                <Link href="/customer/jobs" className="block">
                    <div className="card p-5 bg-gradient-to-br from-blue-500/20 to-blue-600/5 border-blue-500/30 hover:border-blue-500/50 transition-all hover:-translate-y-1 hover:shadow-xl">
                        <div className="flex flex-col items-center text-center gap-3">
                            <div className="w-16 h-16 rounded-full bg-blue-500/20 flex items-center justify-center">
                                <span className="text-4xl">📋</span>
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-[var(--text-cream)]">İşlerim</h3>
                                <p className="text-sm text-[var(--text-cream)]/60">Talepleri gör</p>
                            </div>
                        </div>
                    </div>
                </Link>
            </div>

            {/* Campaign Banner */}
            <div className="card p-6 mb-8 border-[var(--accent-mustard)]/40 bg-gradient-to-r from-[var(--accent-mustard)]/20 to-[var(--surface-olive)]">
                <div className="flex items-center gap-5">
                    <div className="flex-1">
                        <span className="badge badge-mustard text-sm mb-3">🎉 KAMPANYA</span>
                        <h3 className="text-xl font-bold text-[var(--text-cream)] mb-1">
                            İlk Hizmetinde %20 İndirim
                        </h3>
                        <p className="text-[var(--text-cream)]/70">
                            Hemen talep oluştur, fırsatı kaçırma!
                        </p>
                    </div>
                    <span className="text-6xl">🎁</span>
                </div>
            </div>

            {/* WhatsApp Support */}
            <a
                href="https://wa.me/905441995035"
                target="_blank"
                rel="noopener noreferrer"
                className="block mb-8"
            >
                <div className="card p-5 bg-gradient-to-r from-green-500/20 to-green-600/5 border-green-500/30 hover:border-green-500/50 transition-all hover:-translate-y-1">
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-full bg-green-500/30 flex items-center justify-center">
                            <span className="text-3xl">💬</span>
                        </div>
                        <div className="flex-1">
                            <h3 className="text-lg font-bold text-[var(--text-cream)]">WhatsApp Destek</h3>
                            <p className="text-sm text-[var(--text-cream)]/60">Sorularınız için bize yazın</p>
                        </div>
                        <span className="text-green-400 text-2xl">→</span>
                    </div>
                </div>
            </a>

            {/* Categories */}
            <div className="mb-6">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-[var(--text-cream)]">
                        Tüm Hizmetler
                    </h2>
                    <span className="text-[var(--text-cream)]/50 text-sm">
                        {filteredCategories.length} kategori
                    </span>
                </div>

                {loading ? (
                    <div className="flex justify-center py-12">
                        <div className="spinner"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                        {filteredCategories.map((category) => (
                            <Link
                                key={category.id}
                                href={`/customer/services/${category.id}`}
                                className="card p-5 text-center hover:border-[var(--accent-mustard)]/50 hover:-translate-y-1 hover:shadow-xl transition-all cursor-pointer group"
                            >
                                <div className="text-5xl mb-3 group-hover:scale-110 transition-transform">
                                    {iconMap[category.icon] || '📦'}
                                </div>
                                <p className="text-sm font-semibold text-[var(--text-cream)]">
                                    {category.name}
                                </p>
                            </Link>
                        ))}
                    </div>
                )}
            </div>

            {/* Empty state for search */}
            {!loading && searchQuery && filteredCategories.length === 0 && (
                <div className="text-center py-16">
                    <span className="text-6xl mb-6 block">🔍</span>
                    <p className="text-[var(--text-cream)]/70 text-lg">
                        "{searchQuery}" için sonuç bulunamadı
                    </p>
                </div>
            )}

            {/* Bottom Padding for mobile nav */}
            <div className="h-8"></div>
        </div>
    );
}
