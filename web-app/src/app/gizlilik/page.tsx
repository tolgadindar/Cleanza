import React from 'react';

export default function PrivacyPage() {
    return (
        <div className="min-h-screen bg-[var(--surface-olive)] text-[var(--text-cream)] py-32">
            <div className="container max-w-4xl mx-auto px-6">
                <h1 className="text-4xl font-bold text-[var(--accent-mustard)] mb-8">Gizlilik Politikası</h1>

                <div className="space-y-6 text-[var(--text-cream)]/80 leading-relaxed border border-[var(--secondary-grey)]/20 p-8 rounded-3xl bg-[var(--primary-olive)]/30 backdrop-blur-sm">
                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">1. Veri Sorumlusu</h2>
                        <p>
                            Cleanza olarak, kişisel verilerinizin güvenliği hususuna azami hassasiyet göstermekteyiz. 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca, veri sorumlusu sıfatıyla, kişisel verilerinizi aşağıda açıklanan çerçevede işlemekteyiz.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">2. Toplanan Veriler ve Amacı</h2>
                        <p>
                            Hizmetlerimizi sunabilmek, matchmaking (eşleştirme) sürecini yönetmek ve ödeme güvenliğini sağlamak amacıyla; ad-soyad, iletişim (telefon, e-posta), adres ve konum verilerinizi işlemekteyiz. Bu veriler, talebinizin ustalara iletilmesi ve hizmetin ifası için gereklidir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">3. Ödeme Verileri ve iyzico Entegrasyonu</h2>
                        <p>
                            Platformumuz üzerinde gerçekleştirdiğiniz ödemeler, <strong>iyzico</strong> güvenli ödeme sistemleri üzerinden tahsil edilir. Kredi kartı bilgileriniz doğrudan iyzico altyapısında PCI-DSS standartlarına uygun olarak işlenir; Cleanza sunucularında kart bilgileriniz saklanmaz. iyzico ile paylaşılan verileriniz, ödeme işleminin güvenliği ve sahtecilikle mücadele amacıyla sınırlıdır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">4. Veri Aktarımı</h2>
                        <p>
                            Kişisel verileriniz, yalnızca seçtiğiniz teklifi sunan hizmet sağlayıcıya (Usta) hizmetin ifası için gerekli olduğu ölçüde aktarılır. Ayrıca, yasal yükümlülükler gereği yetkili kamu kurum ve kuruluşları ile de paylaşılabilir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">5. Haklarınız</h2>
                        <p>
                            KVKK'nın 11. maddesi uyarınca, verilerinizin işlenip işlenmediğini öğrenme, yanlış işlenmişse düzeltilmesini isteme ve verilerinizin silinmesini talep etme haklarına sahipsiniz.
                        </p>
                    </section>

                    <div className="pt-8 border-t border-[var(--secondary-grey)]/20 text-sm opacity-60">
                        Son Güncelleme: {new Date().toLocaleDateString('tr-TR')}
                    </div>
                </div>
            </div>
        </div>
    );
}
