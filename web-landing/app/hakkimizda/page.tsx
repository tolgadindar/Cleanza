import Link from "next/link";

export default function Hakkimizda() {
    return (
        <div className="min-h-screen bg-[#07090d] text-white selection:bg-cyan-500/30">
            <header className="mx-auto max-w-4xl px-6 pt-20 pb-10">
                <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
                    ← Ana Sayfaya Dön
                </Link>
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                    Hakkımızda
                </h1>
            </header>

            <main className="mx-auto max-w-4xl px-6 pb-20">
                <div className="prose prose-invert prose-slate max-w-none space-y-8 text-lg text-slate-300 leading-relaxed">
                    <section className="backdrop-card rounded-3xl border border-white/10 bg-white/5 p-8 sm:p-10">
                        <h2 className="text-2xl font-semibold text-white mb-4">Cleanza Nedir?</h2>
                        <p>
                            Cleanza, profesyonel hizmet sağlayıcıları ile bu hizmetlere ihtiyaç duyan kullanıcıları bir araya getiren yenilikçi bir teknoloji platformudur. 81 ilde hizmet veren ağımızla, temizlikten tadilata, montajdan nakliyata kadar geniş bir yelpazede güvenilir çözümler sunuyoruz.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">Vizyonumuz</h2>
                        <p>
                            Hizmet sektörünü dijitalleştirerek, herkesin ihtiyaç duyduğu profesyonel yardıma dakikalar içinde, güvenli ve şeffaf bir şekilde ulaşmasını sağlamayı hedefliyoruz. Teknoloji odaklı yaklaşımımızla, iş arayan ustaların kazançlarını artırırken, müşterilerimizin hayatını kolaylaştırıyoruz.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">Güvenli Hizmet Modeli</h2>
                        <p>
                            Cleanza bir hizmet sağlayıcı değil, bir teknolojik aracıdır. Platformumuz üzerinde gerçekleşen tüm ödemeler <strong>iyzico</strong> güvencesiyle PCI-DSS standartlarında korunur. Teklif onaylandığında ödemeniz güvenli havuz hesabına alınır ve siz hizmetten memnun kalıp onay verene kadar korunur.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">Profesyonel Ağımız</h2>
                        <p>
                            Sistemimizdeki tüm hizmet sağlayıcılar, titiz bir değerlendirme sürecinden geçerek platforma dahil edilir. Lokasyon bazlı eşleştirme algoritmamız sayesinde, size en yakın ve en yüksek puanlı uzmanlardan hızlıca teklif almanızı sağlıyoruz.
                        </p>
                    </section>
                </div>
            </main>
        </div>
    );
}
