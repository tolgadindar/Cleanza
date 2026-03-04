'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ChatModel, MessageModel } from '@/lib/types';

export default function ChatClient({ chatId }: { chatId: string }) {
    const { userModel } = useAuth();

    const [chat, setChat] = useState<ChatModel | null>(null);
    const [messages, setMessages] = useState<MessageModel[]>([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Fetch chat info
    useEffect(() => {
        const fetchChat = async () => {
            try {
                const chatDoc = await getDoc(doc(db, 'chats', chatId));
                if (chatDoc.exists()) {
                    setChat({ id: chatDoc.id, ...chatDoc.data() } as ChatModel);
                }
            } catch (error) {
                console.error('Error fetching chat:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchChat();
    }, [chatId]);

    // Subscribe to messages
    useEffect(() => {
        const messagesRef = collection(db, 'chats', chatId, 'messages');
        const q = query(messagesRef, orderBy('createdAt', 'asc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const msgs: MessageModel[] = [];
            snapshot.forEach((doc) => {
                const data = doc.data();
                msgs.push({
                    id: doc.id,
                    chatId: chatId,
                    senderId: data.senderId,
                    senderName: data.senderName,
                    content: data.content || data.text,
                    type: data.type || 'text',
                    createdAt: data.createdAt?.toDate() || new Date(),
                    isRead: data.isRead || false,
                });
            });
            setMessages(msgs);
        });

        return () => unsubscribe();
    }, [chatId]);

    // Scroll to bottom on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Mark messages as read
    useEffect(() => {
        if (!userModel || !chat) return;

        const markAsRead = async () => {
            try {
                await updateDoc(doc(db, 'chats', chatId), {
                    [`unreadCount_${userModel.uid}`]: 0,
                });
            } catch (error) {
                console.error('Error marking as read:', error);
            }
        };
        markAsRead();
    }, [chatId, userModel, chat]);

    const handleSend = async () => {
        if (!newMessage.trim() || !userModel || sending) return;

        setSending(true);
        try {
            const messagesRef = collection(db, 'chats', chatId, 'messages');
            await addDoc(messagesRef, {
                senderId: userModel.uid,
                senderName: userModel.displayName || 'Kullanıcı',
                content: newMessage.trim(),
                type: 'text',
                createdAt: serverTimestamp(),
                isRead: false,
            });

            // Update last message
            await updateDoc(doc(db, 'chats', chatId), {
                lastMessage: newMessage.trim(),
                lastMessageAt: serverTimestamp(),
            });

            setNewMessage('');
        } catch (error) {
            console.error('Error sending message:', error);
        } finally {
            setSending(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const otherName = userModel?.userType === 'customer' ? chat?.providerName : chat?.customerName;

    if (loading) {
        return (
            <div className="container py-8 flex justify-center">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-[calc(100vh-140px)]">
            {/* Header */}
            <div className="bg-[var(--surface-olive)] border-b border-[var(--secondary-grey)]/20 px-4 py-3">
                <div className="container flex items-center gap-4">
                    <Link href="/customer/chat" className="w-10 h-10 rounded-full bg-[var(--primary-olive)] flex items-center justify-center">
                        <span className="text-lg">←</span>
                    </Link>

                    <div className="w-10 h-10 rounded-full bg-[var(--primary-olive)] flex items-center justify-center">
                        <span className="text-[var(--text-cream)] font-semibold">
                            {otherName?.[0]?.toUpperCase() || 'U'}
                        </span>
                    </div>

                    <div className="flex-1">
                        <h2 className="text-[var(--text-cream)] font-semibold">{otherName || 'Sohbet'}</h2>
                        <p className="text-xs text-[var(--text-cream)]/50">Çevrimiçi</p>
                    </div>

                    {/* WhatsApp fallback */}
                    <a
                        href="https://wa.me/905441995035"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center"
                    >
                        <span className="text-lg">💬</span>
                    </a>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="container max-w-2xl">
                    {messages.length === 0 ? (
                        <div className="text-center py-12">
                            <span className="text-4xl mb-4 block">💬</span>
                            <p className="text-[var(--text-cream)]/60">Henüz mesaj yok</p>
                            <p className="text-sm text-[var(--text-cream)]/40 mt-1">İlk mesajı gönderin!</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {messages.map((msg) => {
                                const isMe = msg.senderId === userModel?.uid;
                                return (
                                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                        <div className={`max-w-[75%] rounded-2xl px-4 py-3 ${isMe
                                            ? 'bg-[var(--accent-mustard)] text-[var(--primary-olive)]'
                                            : 'bg-[var(--surface-olive)] text-[var(--text-cream)]'
                                            }`}>
                                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                                            <p className={`text-xs mt-1 ${isMe ? 'text-[var(--primary-olive)]/60' : 'text-[var(--text-cream)]/40'}`}>
                                                {new Date(msg.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                            <div ref={messagesEndRef} />
                        </div>
                    )}
                </div>
            </div>

            {/* Input */}
            <div className="bg-[var(--surface-olive)] border-t border-[var(--secondary-grey)]/20 px-4 py-3">
                <div className="container max-w-2xl flex items-center gap-3">
                    <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Mesajınızı yazın..."
                        className="flex-1 bg-[var(--primary-olive)] border border-[var(--secondary-grey)]/30 rounded-full px-5 py-3 text-[var(--text-cream)] placeholder:text-[var(--text-cream)]/40 focus:outline-none focus:border-[var(--accent-mustard)]"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!newMessage.trim() || sending}
                        className="w-12 h-12 rounded-full bg-[var(--accent-mustard)] flex items-center justify-center disabled:opacity-50 transition"
                    >
                        {sending ? (
                            <span className="spinner !w-5 !h-5"></span>
                        ) : (
                            <span className="text-xl">➤</span>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
