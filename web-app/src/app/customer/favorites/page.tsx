'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getFavoriteProviders, removeFavorite } from '@/lib/firestore';
import { UserModel } from '@/lib/types';
import Link from 'next/link';

export default function FavoritesPage() {
    const { userModel } = useAuth();
    const [providers, setProviders] = useState<UserModel[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchFavorites = async () => {
            if (!userModel?.uid) return;
            try {
                const data = await getFavoriteProviders(userModel.uid);
                setProviders(data);
            } catch (error) {
                console.error('Error fetching favorites:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchFavorites();
    }, [userModel?.uid]);

    const handleRemove = async (providerId: string) => {
        if (!userModel?.uid) return;
        try {
            await removeFavorite(userModel.uid, providerId);
            setProviders(providers.filter(p => p.uid !== providerId));
        } catch (error) {
            console.error('Error removing favorite:', error);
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
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">Favori Ustalarım</h1>

            {providers.length === 0 ? (
                <div className="text-center py-12">
                    <span className="text-4xl mb-4 block">❤️</span>
                    <p className="text-[var(--text-cream)]/70 mb-4">Henüz favori ustanız yok</p>
                    <Link href="/customer" className="text-[var(--accent-mustard)] hover:underline">
                        Ustaları keşfet
                    </Link>
                </div>
            ) : (
                <div className="space-y-4">
                    {providers.map((provider) => (
                        <div key={provider.uid} className="card p-4">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 rounded-full bg-[var(--primary-olive)] flex items-center justify-center overflow-hidden">
                                    {provider.photoUrl ? (
                                        <img src={provider.photoUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-[var(--text-cream)] text-xl font-semibold">
                                            {provider.displayName?.[0]?.toUpperCase() || 'U'}
                                        </span>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <h3 className="text-[var(--text-cream)] font-semibold">{provider.displayName}</h3>
                                    <p className="text-sm text-[var(--text-cream)]/60">{provider.profession}</p>
                                    {provider.rating && (
                                        <div className="flex items-center gap-1 mt-1">
                                            <span className="text-[var(--accent-mustard)]">⭐</span>
                                            <span className="text-sm text-[var(--text-cream)]">{provider.rating.toFixed(1)}</span>
                                            <span className="text-xs text-[var(--text-cream)]/50">
                                                ({provider.totalJobs || 0} iş)
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <button
                                    onClick={() => handleRemove(provider.uid)}
                                    className="text-red-400 hover:text-red-300 transition"
                                    title="Favorilerden çıkar"
                                >
                                    ❤️
                                </button>
                            </div>

                            {provider.serviceCategories && provider.serviceCategories.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-3">
                                    {provider.serviceCategories.slice(0, 3).map((cat, i) => (
                                        <span key={i} className="badge badge-grey text-xs">{cat}</span>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
