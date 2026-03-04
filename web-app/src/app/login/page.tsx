'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';

function LoginForm() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { signIn, signInGoogle, user, userModel, loading: authLoading } = useAuth();

    const userType = (searchParams.get('type') as 'customer' | 'provider') || 'customer';

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!authLoading && user && userModel) {
            if (userModel.userType === 'provider') {
                router.replace('/provider/dashboard');
            } else {
                router.replace('/customer');
            }
        }
    }, [user, userModel, authLoading, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!email.trim()) {
            setError('Lütfen e-posta adresinizi girin');
            return;
        }
        if (!password) {
            setError('Lütfen şifrenizi girin');
            return;
        }

        setLoading(true);
        try {
            const result = await signIn(email, password);
            if (result) {
                if (result.userType !== userType) {
                    setError(userType === 'customer'
                        ? 'Bu hesap müşteri hesabı değil'
                        : 'Bu hesap usta hesabı değil');
                    return;
                }
            }
        } catch (err: any) {
            setError('E-posta veya şifre hatalı');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignIn = async () => {
        setError('');
        setLoading(true);
        try {
            await signInGoogle(userType);
        } catch (err: any) {
            setError(err.message || 'Google ile giriş başarısız');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full max-w-md">
            <div className="card p-8">
                <h1 className="text-2xl font-bold text-[var(--text-cream)] text-center mb-2">
                    {userType === 'customer' ? 'Müşteri Girişi' : 'Usta Girişi'}
                </h1>
                <p className="text-[var(--text-cream)]/70 text-center mb-8">
                    {userType === 'customer'
                        ? 'Bağımsız hizmet sağlayıcılarla güvenli şekilde eşleş.'
                        : 'Platformda listelenen ilanlara teklif ver, kazancını yönet.'}
                </p>

                {error && (
                    <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 mb-6">
                        <p className="text-red-400 text-sm">{error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">E-posta</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="input"
                            placeholder="ornek@email.com"
                        />
                    </div>

                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Şifre</label>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="input pr-12"
                                placeholder="••••••••"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-cream)]/60"
                            >
                                {showPassword ? '🙈' : '👁️'}
                            </button>
                        </div>
                    </div>

                    <div className="text-right">
                        <Link href="/forgot-password" className="text-sm text-[var(--accent-mustard)] hover:underline">
                            Şifremi Unuttum?
                        </Link>
                    </div>

                    <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                        {loading ? <span className="spinner !w-5 !h-5"></span> : 'Giriş Yap'}
                    </button>
                </form>

                <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px bg-[var(--secondary-grey)]/30"></div>
                    <span className="text-sm text-[var(--text-cream)]/50">veya</span>
                    <div className="flex-1 h-px bg-[var(--secondary-grey)]/30"></div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <button onClick={handleGoogleSignIn} disabled={loading} className="btn-secondary flex items-center justify-center gap-2">
                        <svg className="w-5 h-5" viewBox="0 0 24 24">
                            <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                            <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                        Google
                    </button>
                    <button disabled={loading} className="btn-secondary flex items-center justify-center gap-2">
                        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                        </svg>
                        Apple
                    </button>
                </div>

                <p className="text-center mt-8 text-[var(--text-cream)]/70">
                    Hesabınız yok mu?{' '}
                    <Link href={`/register?type=${userType}`} className="text-[var(--accent-mustard)] font-semibold hover:underline">
                        Kayıt Ol
                    </Link>
                </p>
            </div>

            <p className="text-center mt-4 text-sm text-[var(--text-cream)]/50">
                {userType === 'customer' ? (
                    <>Usta mısınız? <Link href="/login?type=provider" className="text-[var(--accent-mustard)] hover:underline">Usta girişi yapın</Link></>
                ) : (
                    <>Müşteri misiniz? <Link href="/login?type=customer" className="text-[var(--accent-mustard)] hover:underline">Müşteri girişi yapın</Link></>
                )}
            </p>
        </div>
    );
}

export default function LoginPage() {
    return (
        <div className="min-h-screen flex flex-col">
            <header className="container py-6">
                <Link href="/welcome" className="flex items-center gap-3">
                    <Image src="/logo.png" alt="Cleanza" width={40} height={40} className="rounded-xl" />
                    <span className="font-semibold text-[var(--text-cream)]">Cleanza</span>
                </Link>
            </header>

            <main className="container flex-1 flex items-center justify-center py-8">
                <Suspense fallback={<div className="spinner"></div>}>
                    <LoginForm />
                </Suspense>
            </main>
        </div>
    );
}
