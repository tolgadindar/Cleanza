"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function Footer() {
    const [year, setYear] = useState(new Date().getFullYear());

    useEffect(() => {
        setYear(new Date().getFullYear());
    }, []);

    return (
        <footer className="mx-auto mb-12 max-w-6xl px-6">
            <div className="backdrop-card relative overflow-hidden rounded-3xl p-10">
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-400/10 via-transparent to-[#0a7cff]/20" />
                <div className="relative flex flex-col gap-10 text-white">
                    <div className="flex flex-col gap-4">
                        <h2 className="text-3xl font-bold">Cleanza’yı denemeye hazır mısın?</h2>
                        <p className="text-slate-100/85">
                            App Store veya Google Play’den indir, 2 dakikada talep oluştur; ilk
                            tekliflerini dakikalar içinde gör.
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <a
                                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/30 transition hover:-translate-y-0.5 hover:shadow-xl"
                                href="https://apps.apple.com/"
                                target="_blank"
                                rel="noreferrer"
                            >
                                App Store
                            </a>
                            <a
                                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/5"
                                href="https://play.google.com/"
                                target="_blank"
                                rel="noreferrer"
                            >
                                Google Play
                            </a>
                        </div>
                    </div>

                    <div className="grid gap-8 border-t border-white/10 pt-10 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="flex flex-col gap-4">
                            <h3 className="text-lg font-semibold">Kurumsal</h3>
                            <nav className="flex flex-col gap-2 text-sm text-slate-100/70">
                                <Link href="/hakkimizda" className="hover:text-white transition-colors">Hakkımızda</Link>
                                <Link href="/gizlilik" className="hover:text-white transition-colors">Gizlilik Sözleşmesi</Link>
                                <Link href="/mesafeli-satis" className="hover:text-white transition-colors">Mesafeli Satış Sözleşmesi</Link>
                                <Link href="/teslimat-iade" className="hover:text-white transition-colors">Teslimat ve İade Şartları</Link>
                            </nav>
                        </div>

                        <div className="flex flex-col gap-4">
                            <h3 className="text-lg font-semibold">Güvenli Ödeme</h3>
                            <p className="text-sm text-slate-100/70">
                                Ödemeleriniz iyzico güvencesiyle 256-bit SSL sertifikası ile korunmaktadır.
                            </p>
                            <div className="flex items-center gap-4">
                                <img
                                    src="/iyzico-logo.png"
                                    alt="iyzico"
                                    className="h-8 brightness-0 invert"
                                    title="iyzico ile Güvenli Öde"
                                />
                                <div className="flex gap-2">
                                    <img src="/visa.svg" alt="Visa" className="h-5 w-auto brightness-0 invert object-contain" />
                                    <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" className="h-8 brightness-0 invert object-contain" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-4 lg:col-span-2">
                        <h3 className="text-lg font-semibold">İletişim & Şirket Bilgileri</h3>
                        <div className="flex flex-col gap-1 text-sm text-slate-100/70">
                            <p><strong>Ticari Ünvan:</strong> TDİ BİLİŞİM TİCARET LİMİTED ŞİRKETİ</p>
                            <p><strong>Adres:</strong> Akdeniz Mah. Mimar Kemalettin Cad. T. Ülkü Çarşısı No: 107 İç Kapı No: 506 Konak / İzmir</p>
                            <p><strong>MERSİS No:</strong> 0833125608400001</p>
                            <p><strong>Vergi Dairesi & No:</strong> Konak V.D. - 8331256084</p>
                            <p><strong>E-posta:</strong> info@cleanza.com</p>
                        </div>
                        <p className="text-sm text-slate-100/70 mt-2">
                            Sorularınız için mobil uygulama üzerinden destek talebi oluşturabilir veya bize e-posta yoluyla ulaşabilirsiniz.
                        </p>
                        <div className="text-xs text-slate-100/50 mt-auto pt-4">
                            © {year} Cleanza. Tüm hakları saklıdır. Professional Services Platform.
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
