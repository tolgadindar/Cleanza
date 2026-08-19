import Link from "next/link";
import Image from "next/image";

export default function Hakkimizda() {
    return (
        <div className="min-h-screen text-[var(--text-cream)] selection:bg-[var(--accent-mustard)]/30">
            {/* Header */}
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
                    <section className="backdrop-card p-8 sm:p-12 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--accent-mustard)]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                        <h1 className="text-4xl font-bold mb-6 text-[var(--accent-mustard)]">Hakkımızda</h1>
                        <p className="text-lg text-[var(--text-cream)]/80 leading-relaxed">
                            Cleanza, profesyonel hizmet sağlayıcıları ile bu hizmetlere ihtiyaç duyan kullanıcıları bir araya getiren yenilikçi bir teknoloji platformudur. 81 ilde hizmet veren ağımızla, temizlikten tadilata, montajdan nakliyata kadar geniş bir yelpazede güvenilir çözümler sunuyoruz.
                        </p>
                    </section>

                    <div className="grid gap-8 sm:grid-cols-2">
                        <div className="card p-8">
                            <h2 className="text-2xl font-semibold mb-4 text-[var(--text-cream)]">Vizyonumuz</h2>
                            <p className="text-[var(--text-cream)]/70 leading-relaxed">
                                Hizmet sektörünü dijitalleştirerek, herkesin ihtiyaç duyduğu profesyonel yardıma dakikalar içinde, güvenli ve şeffaf bir şekilde ulaşmasını sağlamayı hedefliyoruz.
                            </p>
                        </div>
                        <div className="card p-8">
                            <h2 className="text-2xl font-semibold mb-4 text-[var(--text-cream)]">Misyonumuz</h2>
                            <p className="text-[var(--text-cream)]/70 leading-relaxed">
                                Teknoloji odaklı yaklaşımımızla, iş arayan ustaların kazançlarını artırırken, müşterilerimizin hayatını kolaylaştırmak ve güvenli bir ekosistem yaratmak.
                            </p>
                        </div>
                    </div>

                    <section className="space-y-6">
                        <h2 className="text-3xl font-bold text-[var(--text-cream)]">Güvenli Hizmet Modeli</h2>
                        <div className="grid gap-6">
                            <div className="flex gap-4 items-start">
                                <div className="w-12 h-12 rounded-xl bg-[var(--accent-mustard)]/20 flex items-center justify-center shrink-0 text-xl">🛡️</div>
                                <div>
                                    <h3 className="text-xl font-semibold mb-1">iyzico Güvencesi</h3>
                                    <p className="text-[var(--text-cream)]/70">
                                        Platformumuz üzerinde gerçekleşen tüm ödemeler iyzico güvenli ödeme altyapısı ile korunur. Ödemeniz, hizmet onaylanana kadar güvenli havuz hesabında saklanır.
                                    </p>
                                </div>
                            </div>
                            <div className="flex gap-4 items-start">
                                <div className="w-12 h-12 rounded-xl bg-[var(--accent-mustard)]/20 flex items-center justify-center shrink-0 text-xl">⭐</div>
                                <div>
                                    <h3 className="text-xl font-semibold mb-1">Doğrulanmış Uzmanlar</h3>
                                    <p className="text-[var(--text-cream)]/70">
                                        Sistemimizdeki tüm hizmet sağlayıcılar, titiz bir değerlendirme sürecinden geçerek platforma dahil edilir.
                                    </p>
                                </div>
                            </div>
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
