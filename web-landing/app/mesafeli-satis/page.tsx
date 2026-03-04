import Link from "next/link";

export default function MesafeliSatisSozlesmesi() {
    return (
        <div className="min-h-screen bg-[#07090d] text-white selection:bg-cyan-500/30">
            <header className="mx-auto max-w-4xl px-6 pt-20 pb-10">
                <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
                    ← Ana Sayfaya Dön
                </Link>
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                    Mesafeli Satış Sözleşmesi
                </h1>
            </header>

            <main className="mx-auto max-w-4xl px-6 pb-20">
                <div className="prose prose-invert prose-slate max-w-none space-y-8 text-slate-300 leading-relaxed">
                    <section className="backdrop-card rounded-3xl border border-white/10 bg-white/5 p-8 sm:p-10">
                        <h2 className="text-2xl font-semibold text-white mb-4">1. Taraflar</h2>
                        <p>
                            İşbu Sözleşme, bir tarafta Cleanza ("Platform/Aracı") ile diğer tarafta Platform üzerinden hizmet talebinde bulunan kullanıcı ("Alıcı") arasında, Alıcı’nın Platform üzerinden elektronik ortamda verdiği hizmet talebi ve ödeme onayı ile akdedilmiştir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">2. Konu</h2>
                        <p>
                            İşbu Sözleşme'nin konusu, Alıcı'nın Platform üzerinden bağımsız hizmet sağlayıcılardan ("Satıcı/Usta") talep ettiği hizmetin organizasyonu, matchmaking süreci ve ödeme güvenliğinin sağlanmasına ilişkin hak ve yükümlülüklerin belirlenmesidir. <strong>Cleanza bir aracı hizmet sağlayıcıdır; hizmetin bizzat ifasından Usta sorumludur.</strong>
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">3. Hizmet ve Ödeme</h2>
                        <p>
                            Hizmetın niteliği, bedeli ve ödeme koşulları Alıcı tarafından onaylanan teklif formunda belirtildiği gibidir. Ödemeler iyzico güvenli ödeme altyapısı ile tahsil edilir. Alıcı tarafından ödenen bedel, hizmetin onaylanmasına kadar Cleanza havuz hesabında tutulur.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">4. Cayma Hakkı</h2>
                        <p>
                            Hizmet sektöründe, ifasına başlanmış veya anında ifa edilen hizmetlerde kural olarak cayma hakkı bulunmamaktadır. Ancak Alıcı, Usta henüz adrese yola çıkmadan veya makul bir süre öncesinde hizmeti iptal etmesi durumunda tam iade alma hakkına sahiptir. İptal ve iade detayları "Teslimat ve İade Şartları" belgesinde detaylandırılmıştır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">5. Genel Hükümler</h2>
                        <ul className="list-disc pl-5 mt-4 space-y-2">
                            <li>Alıcı, Platform'daki ön bilgilendirme metnini okuduğunu ve elektronik ortamda gerekli onayı verdiğini beyan eder.</li>
                            <li>Hizmetin eksik veya kusurlu ifasından doğrudan Usta sorumludur. Cleanza, uyuşmazlıkların çözümünde moderasyon sağlar.</li>
                            <li>Ücret iadeleri, işlemin yapıldığı kredi kartına/hesaba iyzico iade prosedürlerine uygun olarak gerçekleştirilir.</li>
                        </ul>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">6. Yetkili Mahkeme</h2>
                        <p>
                            İşbu sözleşmeden doğan ihtilaflarda Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
                        </p>
                    </section>
                </div>
            </main>
        </div>
    );
}
