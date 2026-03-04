'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';

function RegisterForm() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { signUp, signInGoogle, user, userModel, loading: authLoading } = useAuth();

    const userType = (searchParams.get('type') as 'customer' | 'provider') || 'customer';

    const [displayName, setDisplayName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [acceptTerms, setAcceptTerms] = useState(false);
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

        if (!displayName.trim()) { setError('Lütfen adınızı girin'); return; }
        if (!email.trim()) { setError('Lütfen e-posta adresinizi girin'); return; }
        if (!password) { setError('Lütfen şifrenizi girin'); return; }
        if (password.length < 6) { setError('Şifre en az 6 karakter olmalı'); return; }
        if (password !== confirmPassword) { setError('Şifreler eşleşmiyor'); return; }
        if (!acceptTerms) { setError('Kullanım koşullarını kabul etmelisiniz'); return; }

        setLoading(true);
        try {
            await signUp(email, password, userType, displayName);
        } catch (err: any) {
            if (err.code === 'auth/email-already-in-use') {
                setError('Bu e-posta adresi zaten kullanımda');
            } else {
                setError('Kayıt başarısız. Lütfen tekrar deneyin.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignUp = async () => {
        if (!acceptTerms) { setError('Kullanım koşullarını kabul etmelisiniz'); return; }
        setError('');
        setLoading(true);
        try {
            await signInGoogle(userType);
        } catch (err: any) {
            setError(err.message || 'Google ile kayıt başarısız');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full max-w-md">
            <div className="card p-8">
                <h1 className="text-2xl font-bold text-[var(--text-cream)] text-center mb-2">
                    {userType === 'customer' ? 'Müşteri Kaydı' : 'Usta Kaydı'}
                </h1>
                <p className="text-[var(--text-cream)]/70 text-center mb-8">
                    {userType === 'customer' ? 'Hizmet almak için hesap oluşturun' : 'Hizmet vermek için hesap oluşturun'}
                </p>

                {error && (
                    <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 mb-6">
                        <p className="text-red-400 text-sm">{error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Ad Soyad</label>
                        <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="input" placeholder="Adınız Soyadınız" />
                    </div>

                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">E-posta</label>
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="ornek@email.com" />
                    </div>

                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Telefon (Opsiyonel)</label>
                        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="05XX XXX XX XX" />
                    </div>

                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Şifre</label>
                        <div className="relative">
                            <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} className="input pr-12" placeholder="En az 6 karakter" />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-cream)]/60">
                                {showPassword ? '🙈' : '👁️'}
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm text-[var(--text-cream)]/80 mb-2">Şifre Tekrar</label>
                        <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" placeholder="Şifrenizi tekrar girin" />
                    </div>

                    <label className="flex items-start gap-3 cursor-pointer">
                        <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1 w-4 h-4" />
                        <span className="text-sm text-[var(--text-cream)]/70">
                            <Link href="/terms" className="text-[var(--accent-mustard)] hover:underline">Kullanım Koşulları</Link> ve{' '}
                            <Link href="/privacy" className="text-[var(--accent-mustard)] hover:underline">Gizlilik Politikası</Link>'nı okudum ve kabul ediyorum.
                        </span>
                    </label>

                    <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                        {loading ? <span className="spinner !w-5 !h-5"></span> : 'Kayıt Ol'}
                    </button>
                </form>

                <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px bg-[var(--secondary-grey)]/30"></div>
                    <span className="text-sm text-[var(--text-cream)]/50">veya</span>
                    <div className="flex-1 h-px bg-[var(--secondary-grey)]/30"></div>
                </div>

                <button onClick={handleGoogleSignUp} disabled={loading} className="btn-secondary w-full flex items-center justify-center gap-2">
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Google ile Kayıt Ol
                </button>

                <p className="text-center mt-8 text-[var(--text-cream)]/70">
                    Zaten hesabınız var mı?{' '}
                    <Link href={`/login?type=${userType}`} className="text-[var(--accent-mustard)] font-semibold hover:underline">Giriş Yap</Link>
                </p>
            </div>

            <p className="text-center mt-4 text-sm text-[var(--text-cream)]/50">
                {userType === 'customer' ? (
                    <>Usta mı olmak istiyorsunuz? <Link href="/register?type=provider" className="text-[var(--accent-mustard)] hover:underline">Usta kaydı yapın</Link></>
                ) : (
                    <>Hizmet mi almak istiyorsunuz? <Link href="/register?type=customer" className="text-[var(--accent-mustard)] hover:underline">Müşteri kaydı yapın</Link></>
                )}
            </p>
        </div>
    );
}

export default function RegisterPage() {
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
                    <RegisterForm />
                </Suspense>
            </main>
        </div>
    );
}
