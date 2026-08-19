import Link from "next/link";
import Image from "next/image";

export default function TeslimatVeIadeSartlari() {
    return (
        <div className="min-h-screen text-[var(--text-cream)] selection:bg-[var(--accent-mustard)]/30">
            <header className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md bg-[var(--surface-olive)]/80 border-b border-[var(--secondary-grey)]/20">
                <div className="container py-6">
                    <div className="flex items-center justify-between">
                        <Link href="/welcome" className="flex items-center gap-4 group">
                            <div className="relative w-10 h-10 bg-white/10 rounded-xl p-1 overflow-hidden backdrop-blur-sm border border-white/10 group-hover:border-[var(--accent-mustard)]/50 transition-colors">
                                <Image src="/cleanza-logo.png" alt="Cleanza" fill className="object-contain" />
                            </div>
                            <span className="text-xl font-bold text-[var(--text-cream)] tracking-tight">Cleanza</span>
                        </Link>
                        <Link href="/welcome" className="text-sm font-medium text-[var(--text-cream)]/70 hover:text-[var(--accent-mustard)] transition-colors">
                            Ana Sayfa
                        </Link>
                    </div>
                </div>
            </header>

            <main className="container pt-32 pb-20 max-w-4xl">
                <div className="space-y-12">
                    <section className="backdrop-card p-8 sm:p-12">
                        <h1 className="text-4xl font-bold mb-6 text-[var(--accent-mustard)]">Teslimat ve İade Şartları</h1>
                        <div className="prose-custom text-[var(--text-cream)]/80 space-y-8 leading-relaxed">
                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">1. Hizmet Teslimatı</h2>
                                <p>
                                    Cleanza üzerinden satın alınan hizmetler, fiziksel bir ürün gönderimi değil, dijital eşleştirme ve organizasyon hizmetidir. Hizmet teslimatı, Alıcı'nın seçtiği tarih ve saatte, belirttiği adreste hizmet sağlayıcı (Usta) tarafından gerçekleştirilir.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">2. İptal Şartları</h2>
                                <p>Hizmet iptalleri aşağıdaki koşullara tabidir:</p>
                                <ul className="list-disc pl-5 mt-4 space-y-2">
                                    <li><strong>Hizmet Başlamadan Önce:</strong> Hizmet saatinden 24 saat öncesine kadar yapılan iptallerde ödemenin %100'ü iade edilir.</li>
                                    <li><strong>Son Dakika İptalleri:</strong> Hizmete 24 saatten az süre kala yapılan iptallerde, Usta'nın zaman kaybı ve platform operasyon maliyetleri nedeniyle %20 oranında kesinti uygulanabilir.</li>
                                    <li><strong>Usta Yolda:</strong> Usta adrese gitmek üzere yola çıktıktan sonra yapılan iptallerde, yol maliyeti düşülerek kısmi iade yapılır.</li>
                                </ul>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">3. İade Süreci</h2>
                                <p>
                                    Hizmetin ifa edilmemesi veya Alıcı tarafından haklı bir sebeple (Usta'nın gelmemesi vb.) iptal edilmesi durumunda, iade talebi onaylandıktan sonra iade işlemi 7-10 iş günü içerisinde iyzico aracılığıyla Alıcı'nın kartına yansıtılır.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">4. Memnuniyet Garantisi ve Şikayet</h2>
                                <p>
                                    Hizmetun kusurlu veya eksik ifa edildiği iddia edilen durumlarda, Alıcı hizmet tamamlandıktan sonraki 24 saat içinde Cleanza destek ekibine bildirimde bulunmalıdır. Yapılan inceleme neticesinde; kısmi iade, tam iade veya ücretsiz telafi hizmeti sağlanabilir.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">5. İade Edilemeyen Durumlar</h2>
                                <p>
                                    Hizmetin tam ve kusursuz olarak ifa edildiği ve Alıcı tarafından onay verildiği durumlarda, hizmetin doğası gereği sonradan cayma veya iade hakkı kullanılamaz.
                                </p>
                            </section>
                        </div>
                    </section>
                </div>
            </main>

            <footer className="py-12 bg-[var(--primary-olive)] border-t border-[var(--secondary-grey)]/20 text-center">
                <p className="text-sm text-[var(--text-cream)]/40">
                    © {new Date().getFullYear()} Cleanza. Tüm hakları saklıdır.
                </p>
            </footer>
        </div>
    );
}
