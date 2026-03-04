import Link from "next/link";

export default function TeslimatVeIadeSartlari() {
    return (
        <div className="min-h-screen bg-[#07090d] text-white selection:bg-cyan-500/30">
            <header className="mx-auto max-w-4xl px-6 pt-20 pb-10">
                <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
                    ← Ana Sayfaya Dön
                </Link>
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                    Teslimat ve İade Şartları
                </h1>
            </header>

            <main className="mx-auto max-w-4xl px-6 pb-20">
                <div className="prose prose-invert prose-slate max-w-none space-y-8 text-slate-300 leading-relaxed">
                    <section className="backdrop-card rounded-3xl border border-white/10 bg-white/5 p-8 sm:p-10">
                        <h2 className="text-2xl font-semibold text-white mb-4">1. Hizmet Teslimatı</h2>
                        <p>
                            Cleanza üzerinden satın alınan hizmetler, fiziksel bir ürün gönderimi değil, dijital eşleştirme ve organizasyon hizmetidir. Hizmet teslimatı, Alıcı'nın seçtiği tarih ve saatte, belirttiği adreste hizmet sağlayıcı (Usta) tarafından gerçekleştirilir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">2. İptal Şartları</h2>
                        <p>Hizmet iptalleri aşağıdaki koşullara tabidir:</p>
                        <ul className="list-disc pl-5 mt-4 space-y-2">
                            <li><strong>Hizmet Başlamadan Önce:</strong> Hizmet saatinden 24 saat öncesine kadar yapılan iptallerde ödemenin %100'ü iade edilir.</li>
                            <li><strong>Son Dakika İptalleri:</strong> Hizmete 24 saatten az süre kala yapılan iptallerde, Usta'nın zaman kaybı ve platform operasyon maliyetleri nedeniyle %20 oranında kesinti uygulanabilir.</li>
                            <li><strong>Usta Yolda:</strong> Usta adrese gitmek üzere yola çıktıktan sonra yapılan iptallerde, yol maliyeti düşülerek kısmi iade yapılır.</li>
                        </ul>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">3. İade Süreci</h2>
                        <p>
                            Hizmetin ifa edilmemesi veya Alıcı tarafından haklı bir sebeple (Usta'nın gelmemesi vb.) iptal edilmesi durumunda, iade talebi onaylandıktan sonra iade işlemi 7-10 iş günü içerisinde iyzico aracılığıyla Alıcı'nın kartına yansıtılır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">4. Memnuniyet Garantisi ve Şikayet</h2>
                        <p>
                            Hizmetin kusurlu veya eksik ifa edildiği iddia edilen durumlarda, Alıcı hizmet tamamlandıktan sonraki 24 saat içinde Cleanza destek ekibine fotoğraf veya video kanıtları ile bildirimde bulunmalıdır. Yapılan inceleme neticesinde; kısmi iade, tam iade veya ücretsiz telafi hizmeti sağlanabilir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">5. İade Edilemeyen Durumlar</h2>
                        <p>
                            Hizmetin tam ve kusursuz olarak ifa edildiği ve Alıcı tarafından onay verildiği durumlarda, hizmetın doğası gereği sonradan cayma veya iade hakkı kullanılamaz.
                        </p>
                    </section>
                </div>
            </main>
        </div>
    );
}
