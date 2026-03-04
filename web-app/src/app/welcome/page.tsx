'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';

const services = [
    { icon: '🔧', name: 'Tesisat', color: 'from-blue-500/20 to-blue-600/5' },
    { icon: '⚡', name: 'Elektrik', color: 'from-yellow-500/20 to-yellow-600/5' },
    { icon: '🧹', name: 'Temizlik', color: 'from-green-500/20 to-green-600/5' },
    { icon: '🎨', name: 'Boya', color: 'from-purple-500/20 to-purple-600/5' },
    { icon: '🏗️', name: 'Tadilat', color: 'from-orange-500/20 to-orange-600/5' },
    { icon: '❄️', name: 'Klima', color: 'from-cyan-500/20 to-cyan-600/5' },
];

const reviews = [
    { name: 'Ayşe Y.', role: 'Ev Hanımı', text: 'Tesisat arızası için 2 dakikada usta buldum, çok memnun kaldım!', avatar: 'AY', bg: 'bg-pink-500/20' },
    { name: 'Mehmet K.', role: 'Öğretmen', text: 'Temizlik hizmeti aldım, gelen ekip çok profesyoneldi.', avatar: 'MK', bg: 'bg-blue-500/20' },
    { name: 'Zeynep S.', role: 'Hemşire', text: 'Boya işlerimi hızlıca hallettiler. Fiyatlar gayet makul.', avatar: 'ZS', bg: 'bg-green-500/20' },
    { name: 'Ali V.', role: 'Mühendis', text: 'Elektrik tesisatı yenileme işimi sorunsuz yaptırdım.', avatar: 'AV', bg: 'bg-yellow-500/20' },
    { name: 'Fatma D.', role: 'Emekli', text: 'Uygulama çok kullanışlı, ustalar hemen dönüş yapıyor.', avatar: 'FD', bg: 'bg-purple-500/20' },
    { name: 'Caner T.', role: 'Esnaf', text: 'Dükkan tadilatı için usta arıyordum, Cleanza ile tanıştım.', avatar: 'CT', bg: 'bg-red-500/20' },
];

const steps = [
    { num: '01', title: 'Talep Oluştur', desc: 'İhtiyacını seç, adresini gir, fotoğraf ekle - tamamı 2 dakikada.', icon: '📝' },
    { num: '02', title: 'Teklifleri Karşılaştır', desc: 'Ustalar anlık bildirimle haberdar olur, tekliflerini gönderir.', icon: '📊' },
    { num: '03', title: 'Güvenli Öde', desc: 'Teklifi onayla, Iyzico ile güvenli ödeme yap, sohbet açılır.', icon: '💳' },
    { num: '04', title: 'İşi Takip Et', desc: 'Zaman çizelgesi, sohbet ve bildirimlerle işi uçtan uca yönet.', icon: '✅' },
];

export default function WelcomePage() {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    return (
        <div className="min-h-screen overflow-hidden">
            {/* Animated background */}
            <div className="fixed inset-0 -z-10">
                <div className="absolute inset-0 bg-gradient-to-br from-[#2f3520] via-[#3b4130] to-[#2f3520]"></div>
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-[var(--accent-mustard)]/10 rounded-full blur-3xl animate-pulse"></div>
                <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-[var(--accent-mustard)]/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }}></div>
            </div>

            {/* Header */}
            <header className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md bg-[var(--surface-olive)]/80 border-b border-[var(--secondary-grey)]/20">
                <div className="container py-8">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="relative w-14 h-14 bg-white/10 rounded-xl p-1 overflow-hidden backdrop-blur-sm shadow-sm border border-white/10">
                                <Image src="/logo.png" alt="Cleanza" fill className="object-cover" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xl font-bold text-[var(--text-cream)] tracking-tight">Cleanza</span>
                                <span className="text-xs text-[var(--text-cream)]/70 font-medium">Hizmet Platformu</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <Link href="/login?type=customer" className="hidden sm:block px-4 py-2 text-[var(--text-cream)]/80 hover:text-[var(--text-cream)] transition font-medium">
                                Giriş Yap
                            </Link>
                            <Link href="/register?type=customer" className="px-4 py-2 text-sm bg-[var(--accent-mustard)] text-[var(--primary-olive)] rounded-lg font-bold hover:shadow-lg hover:shadow-[var(--accent-mustard)]/30 hover:-translate-y-0.5 transition-all">
                                Ücretsiz Başla
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section className="pt-96 mt-24 pb-20 container">
                <div className="grid lg:grid-cols-2 gap-12 items-start">
                    <div className={`mt-24 transition-all duration-1000 ${mounted ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-12'}`}>
                        <div className="flex items-center gap-2 mb-6">
                            <span className="px-3 py-1.5 bg-[var(--accent-mustard)]/20 text-[var(--accent-mustard)] rounded-full text-sm font-semibold">
                                🚀 Hizmet Platformu
                            </span>
                        </div>

                        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-[var(--text-cream)] leading-tight mb-6">
                            Ustanı Bul,
                            <br />
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent-mustard)] to-amber-400">
                                Hızla Çöz
                            </span>
                        </h1>

                        <p className="text-lg md:text-xl text-[var(--text-cream)]/70 mb-8 max-w-lg">
                            Temizlik, tadilat, tesisat ve daha fazlası için <strong className="text-[var(--text-cream)]">dakikalar içinde</strong> teklif al.
                            Doğrulanmış ustalar, güvenli ödeme.
                        </p>

                        <div className="flex flex-col sm:flex-row gap-4">
                            <Link href="/register?type=customer" className="group px-8 py-4 bg-[var(--accent-mustard)] text-[var(--primary-olive)] rounded-2xl font-bold text-lg hover:shadow-2xl hover:shadow-[var(--accent-mustard)]/40 hover:-translate-y-1 transition-all flex items-center justify-center gap-2">
                                Hemen Talep Oluştur
                                <span className="group-hover:translate-x-1 transition-transform">→</span>
                            </Link>
                            <Link href="/login?type=provider" className="px-8 py-4 bg-[var(--surface-olive)] text-[var(--text-cream)] rounded-2xl font-semibold text-lg border border-[var(--secondary-grey)]/40 hover:border-[var(--accent-mustard)] hover:-translate-y-1 transition-all text-center">
                                Usta Olarak Katıl
                            </Link>
                        </div>
                    </div>

                    {/* Service Cards Grid */}
                    <div className={`relative mt-24 transition-all duration-1000 delay-300 ${mounted ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-12'}`}>
                        <div className="grid grid-cols-3 gap-3">
                            {services.map((service, i) => (
                                <div key={i} className={`card p-4 flex flex-col items-center justify-center aspect-square gap-3 hover:scale-105 transition-transform cursor-pointer bg-gradient-to-br ${service.color} hover:border-[var(--accent-mustard)]/50`}>
                                    <span className="text-3xl">{service.icon}</span>
                                    <span className="text-sm font-medium text-[var(--text-cream)]">{service.name}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Marquee Reviews Section */}
            <section className="mt-20 pt-8 pb-24 bg-[var(--surface-olive)]/50 border-y border-[var(--secondary-grey)]/10 overflow-hidden">
                <div className="container mb-24 text-center">
                    <span className="text-[var(--accent-mustard)] font-semibold text-sm uppercase tracking-wider">Mutlu Müşteriler</span>
                    <h2 className="text-2xl font-bold text-[var(--text-cream)] mt-2">Kullanıcılarımız Ne Diyor?</h2>
                </div>

                <div className="flex animate-marquee gap-6 px-4">
                    {[...reviews, ...reviews].map((review, i) => (
                        <div key={i} className="w-80 flex-shrink-0 card p-6 bg-[var(--surface-olive)] border border-[var(--secondary-grey)]/20 hover:border-[var(--accent-mustard)]/30 transition-colors">
                            <div className="flex items-center gap-3 mb-4">
                                <div className={`w-10 h-10 rounded-full ${review.bg} flex items-center justify-center text-[var(--text-cream)] font-bold`}>
                                    {review.avatar}
                                </div>
                                <div>
                                    <p className="text-[var(--text-cream)] font-semibold">{review.name}</p>
                                    <p className="text-[var(--text-cream)]/50 text-xs">{review.role}</p>
                                </div>
                            </div>
                            <p className="text-[var(--text-cream)]/80 text-sm leading-relaxed">
                                "{review.text}"
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            {/* App Download Section */}
            <section className="py-20">
                <div className="container">
                    <div className="grid lg:grid-cols-2 gap-12 items-center">
                        <div>
                            <span className="text-[var(--accent-mustard)] font-semibold text-sm uppercase tracking-wider">Mobil Uygulama</span>
                            <h2 className="text-3xl md:text-4xl font-bold text-[var(--text-cream)] mt-2 mb-6">
                                Her Yerden Erişim İçin Uygulamayı İndir
                            </h2>
                            <p className="text-[var(--text-cream)]/70 mb-8">
                                Mobil uygulamamız ile istediğiniz yerden hizmet talebi oluşturun, teklifleri görüntüleyin ve
                                ustalarla iletişime geçin. Anlık bildirimlerle hiçbir şeyi kaçırmayın.
                            </p>

                            <div className="flex flex-wrap gap-4">
                                <a href="https://apps.apple.com/app/cleanza" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-6 py-3 bg-black rounded-xl hover:bg-black/80 transition">
                                    <svg className="w-8 h-8 text-white" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                                    </svg>
                                    <div className="text-left">
                                        <p className="text-[10px] text-white/70">App Store'dan</p>
                                        <p className="text-white font-semibold">İndirin</p>
                                    </div>
                                </a>

                                <a href="https://play.google.com/store/apps/details?id=com.cleanza" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-6 py-3 bg-black rounded-xl hover:bg-black/80 transition">
                                    <svg className="w-8 h-8 text-white" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M3.609 1.814L13.792 12 3.609 22.186a.996.996 0 01-.609-.92V2.734a1 1 0 01.609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.807 1.626a1 1 0 010 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z" />
                                    </svg>
                                    <div className="text-left">
                                        <p className="text-[10px] text-white/70">Google Play'den</p>
                                        <p className="text-white font-semibold">İndirin</p>
                                    </div>
                                </a>
                            </div>
                        </div>

                        <div className="flex justify-center">
                            <div className="relative">
                                <div className="w-64 h-[500px] bg-[var(--surface-olive)] rounded-[3rem] border-4 border-[var(--secondary-grey)]/30 flex items-center justify-center">
                                    <div className="text-center">
                                        <Image src="/logo.png" alt="Cleanza App" width={80} height={80} className="mx-auto mb-4 rounded-2xl" />
                                        <p className="text-[var(--text-cream)] font-semibold">Cleanza</p>
                                        <p className="text-[var(--text-cream)]/50 text-sm">Mobil Uygulama</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Contact & Support Section */}
            <section className="py-20 bg-[var(--surface-olive)]/30">
                <div className="container">
                    <div className="max-w-xl mx-auto text-center">
                        <span className="text-[var(--accent-mustard)] font-semibold text-sm uppercase tracking-wider">İletişim</span>
                        <h2 className="text-3xl md:text-4xl font-bold text-[var(--text-cream)] mt-2 mb-4">
                            Size Nasıl Yardımcı Olabiliriz?
                        </h2>
                        <p className="text-[var(--text-cream)]/60 mb-8">
                            Sorularınız için WhatsApp üzerinden bize ulaşabilirsiniz.
                        </p>

                        {/* WhatsApp Button */}
                        <a
                            href="https://wa.me/905441995035"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-4 px-8 py-5 bg-green-500 hover:bg-green-600 text-white rounded-2xl font-bold text-lg shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all"
                        >
                            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                            </svg>
                            <span>WhatsApp ile İletişime Geç</span>
                        </a>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-32">
                <div className="container">
                    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[var(--accent-mustard)] to-amber-500 p-16 md:p-24">
                        <div className="absolute inset-0 opacity-10">
                            <div className="absolute top-0 right-0 w-96 h-96 bg-white rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                        </div>

                        <div className="relative z-10 max-w-2xl">
                            <h2 className="text-3xl md:text-4xl font-bold text-[var(--primary-olive)] mb-4">
                                Hemen Başla
                            </h2>
                            <p className="text-[var(--primary-olive)]/80 text-lg mb-12">
                                Hesap oluştur, 2 dakikada talep yarat ve dakikalar içinde teklifleri gör.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-4">
                                <Link href="/register?type=customer" className="px-8 py-4 bg-[var(--primary-olive)] text-[var(--text-cream)] rounded-2xl font-bold text-lg hover:shadow-2xl hover:-translate-y-1 transition-all text-center">
                                    Müşteri Olarak Başla
                                </Link>
                                <Link href="/register?type=provider" className="px-8 py-4 bg-transparent text-[var(--primary-olive)] rounded-2xl font-bold text-lg border-2 border-[var(--primary-olive)]/40 hover:bg-[var(--primary-olive)]/10 transition-all text-center">
                                    Usta Olarak Katıl
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </section >

            {/* Footer */}
            <footer className="py-16 bg-[var(--primary-olive)] border-t border-[var(--secondary-grey)]/20">
                <div className="container">
                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-12 mb-12">
                        {/* Brand */}
                        <div>
                            <div className="flex items-center gap-3 mb-6">
                                <Image src="/logo.png" alt="Cleanza" width={48} height={48} className="rounded-xl border border-white/10" />
                                <span className="text-xl font-bold text-[var(--text-cream)] tracking-tight">Cleanza</span>
                            </div>
                            <p className="text-[var(--text-cream)]/60 text-sm leading-relaxed">
                                Bağımsız hizmet sağlayıcılarla müşterileri buluşturan profesyonel hizmet platformu.
                            </p>
                        </div>

                        {/* Kurumsal */}
                        <div>
                            <h4 className="text-[var(--text-cream)] font-bold mb-6 text-lg">Kurumsal</h4>
                            <div className="space-y-3 text-sm">
                                <Link href="/hakkimizda" className="block text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] transition-colors">Hakkımızda</Link>
                                <Link href="/gizlilik" className="block text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] transition-colors">Gizlilik Sözleşmesi</Link>
                                <Link href="/mesafeli-satis" className="block text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] transition-colors">Mesafeli Satış Sözleşmesi</Link>
                                <Link href="/teslimat-iade" className="block text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] transition-colors">Teslimat ve İade Şartları</Link>
                                <Link href="/terms" className="block text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] transition-colors">Kullanım Koşulları</Link>
                            </div>
                        </div>

                        {/* Güvenli Ödeme */}
                        <div className="lg:col-span-1">
                            <h4 className="text-[var(--text-cream)] font-bold mb-6 text-lg">Güvenli Ödeme</h4>
                            <p className="text-sm text-[var(--text-cream)]/60 mb-4 leading-relaxed">
                                Ödemeleriniz iyzico güvencesiyle 256-bit SSL sertifikası ile korunmaktadır.
                            </p>
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-4">
                                    <img src="/iyzico-logo.png" alt="iyzico" className="h-6 opacity-80" title="iyzico ile Güvenli Öde" />
                                </div>
                                <div className="flex items-center gap-3">
                                    <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" className="h-6 brightness-0 invert" />
                                    <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" className="h-8 brightness-0 invert" />
                                </div>
                            </div>
                        </div>

                        {/* Contact */}
                        <div>
                            <h4 className="text-[var(--text-cream)] font-bold mb-6 text-lg">İletişim</h4>
                            <div className="space-y-4 text-sm">
                                <a href="https://wa.me/905441995035" target="_blank" className="flex items-center gap-2 text-[var(--text-cream)]/60 hover:text-[var(--text-cream)] transition">
                                    <span className="text-xl">💬</span> WhatsApp Destek
                                </a>
                                <p className="text-[var(--text-cream)]/50 text-xs">
                                    Destek talepleriniz için uygulama içinden mesaj gönderebilirsiniz.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-[var(--secondary-grey)]/20 pt-8 flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="flex flex-col gap-2">
                            <p className="text-sm text-[var(--text-cream)]/40">
                                © {new Date().getFullYear()} Cleanza. Tüm hakları saklıdır. Professional Services Platform.
                            </p>
                        </div>

                        {/* Social */}
                        <div className="flex gap-4">
                            <a href="https://instagram.com/cleanza" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-[var(--surface-olive)] flex items-center justify-center text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] hover:bg-[var(--surface-olive)]/80 transition-all border border-white/5">
                                📷
                            </a>
                            <a href="https://twitter.com/cleanza" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-[var(--surface-olive)] flex items-center justify-center text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] hover:bg-[var(--surface-olive)]/80 transition-all border border-white/5">
                                🐦
                            </a>
                            <a href="https://linkedin.com/company/cleanza" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-[var(--surface-olive)] flex items-center justify-center text-[var(--text-cream)]/60 hover:text-[var(--accent-mustard)] hover:bg-[var(--surface-olive)]/80 transition-all border border-white/5">
                                💼
                            </a>
                        </div>
                    </div>
                </div>
            </footer>
        </div >
    );
}
