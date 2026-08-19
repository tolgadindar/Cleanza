import Link from "next/link";
import Image from "next/image";

export default function MesafeliSatisSozlesmesi() {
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
                        <h1 className="text-4xl font-bold mb-6 text-[var(--accent-mustard)]">Mesafeli Satış Sözleşmesi</h1>
                        <div className="prose-custom text-[var(--text-cream)]/80 space-y-8 leading-relaxed">
                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">1. Taraflar</h2>
                                <p>
                                    İşbu Sözleşme, bir tarafta Cleanza ("Platform/Aracı") ile diğer tarafta Platform üzerinden hizmet talebinde bulunan kullanıcı ("Alıcı") arasında, Alıcı’nın Platform üzerinden elektronik ortamda verdiği hizmet talebi ve ödeme onayı ile akdedilmiştir.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">2. Konu</h2>
                                <p>
                                    İşbu Sözleşme'nin konusu, Alıcı'nın Platform üzerinden bağımsız hizmet sağlayıcılardan ("Satıcı/Usta") talep ettiği hizmetin organizasyonu, matchmaking süreci ve ödeme güvenliğinin sağlanmasına ilişkin hak ve yükümlülüklerin belirlenmesidir. <strong>Cleanza bir aracı hizmet sağlayıcıdır; hizmetin bizzat ifasından Usta sorumludur.</strong>
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">3. Hizmet ve Ödeme</h2>
                                <p>
                                    Hizmetin niteliği, bedeli ve ödeme koşulları Alıcı tarafından onaylanan teklif formunda belirtildiği gibidir. Ödemeler iyzico güvenli ödeme altyapısı ile tahsil edilir. Alıcı tarafından ödenen bedel, hizmetin onaylanmasına kadar Cleanza havuz hesabında tutulur.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">4. Cayma Hakkı</h2>
                                <p>
                                    Hizmet sektöründe, ifasına başlanmış veya anında ifa edilen hizmetlerde kural olarak cayma hakkı bulunmamaktadır. Ancak Alıcı, Usta henüz adrese yola çıkmadan veya makul bir süre öncesinde hizmeti iptal etmesi durumunda tam iade alma hakkına sahiptir. İptal ve iade detayları "Teslimat ve İade Şartları" belgesinde detaylandırılmıştır.
                                </p>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">5. Genel Hükümler</h2>
                                <ul className="list-disc pl-5 space-y-2">
                                    <li>Alıcı, Platform'daki ön bilgilendirme metnini okuduğunu ve elektronik ortamda gerekli onayı verdiğini beyan eder.</li>
                                    <li>Hizmetin eksik veya kusurlu ifasından doğrudan Usta sorumludur. Cleanza, uyuşmazlıkların çözümünde moderasyon sağlar.</li>
                                    <li>Ücret iadeleri, işlemin yapıldığı kredi kartına/hesaba iyzico iade prosedürlerine uygun olarak gerçekleştirilir.</li>
                                </ul>
                            </section>

                            <section>
                                <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">6. Yetkili Mahkeme</h2>
                                <p>
                                    İşbu sözleşmeden doğan ihtilaflarda Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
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
