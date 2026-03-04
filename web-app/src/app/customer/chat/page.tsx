'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getChats } from '@/lib/firestore';
import { ChatModel } from '@/lib/types';
import Link from 'next/link';

export default function ChatListPage() {
    const { userModel } = useAuth();
    const [chats, setChats] = useState<ChatModel[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchChats = async () => {
            if (!userModel?.uid) return;
            try {
                const data = await getChats(userModel.uid, 'customer');
                setChats(data);
            } catch (error) {
                console.error('Error fetching chats:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchChats();
    }, [userModel?.uid]);

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="container py-6">
            <h1 className="text-2xl font-bold text-[var(--text-cream)] mb-6">Mesajlar</h1>

            {chats.length === 0 ? (
                <div className="text-center py-12">
                    <span className="text-4xl mb-4 block">💬</span>
                    <p className="text-[var(--text-cream)]/70 mb-4">Henüz mesajınız yok</p>
                    <p className="text-sm text-[var(--text-cream)]/50">
                        Bir teklif kabul ettiğinizde sohbet otomatik açılır
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {chats.map((chat) => (
                        <Link
                            key={chat.id}
                            href={`/customer/chat/${chat.id}`}
                            className="card p-4 flex items-center gap-4 card-hover"
                        >
                            <div className="w-12 h-12 rounded-full bg-[var(--primary-olive)] flex items-center justify-center">
                                <span className="text-[var(--text-cream)] font-semibold">
                                    {chat.providerName?.[0]?.toUpperCase() || 'U'}
                                </span>
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-[var(--text-cream)] font-semibold truncate">
                                        {chat.providerName}
                                    </h3>
                                    {chat.lastMessageAt && (
                                        <span className="text-xs text-[var(--text-cream)]/50">
                                            {new Date(chat.lastMessageAt).toLocaleDateString('tr-TR')}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-[var(--text-cream)]/60 truncate">
                                    {chat.lastMessage || 'Henüz mesaj yok'}
                                </p>
                            </div>

                            {chat.unreadCount > 0 && (
                                <span className="badge badge-mustard">
                                    {chat.unreadCount}
                                </span>
                            )}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
