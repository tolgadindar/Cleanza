import React from 'react';

export default function TermsPage() {
    return (
        <div className="min-h-screen bg-[var(--surface-olive)] text-[var(--text-cream)] py-32">
            <div className="container max-w-4xl mx-auto px-6">
                <h1 className="text-4xl font-bold text-[var(--accent-mustard)] mb-8">Kullanım Koşulları</h1>

                <div className="space-y-6 text-[var(--text-cream)]/80 leading-relaxed border border-[var(--secondary-grey)]/20 p-8 rounded-3xl bg-[var(--primary-olive)]/30 backdrop-blur-sm">
                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">1. Hizmetin Niteliği</h2>
                        <p>
                            Cleanza, bağımsız hizmet sağlayıcılar (Ustalar) ile bu hizmetlere ihtiyaç duyan kullanıcıları (Müşteriler) buluşturan aracı bir platformdur. Cleanza bir hizmet sağlayıcı değildir; hizmetin kalitesi, süresi ve güvenliği bizzat Usta’nın sorumluluğundadır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">2. Ödeme ve Güvenli Havuz</h2>
                        <p>
                            Platform üzerinden onaylanan tekliflerin ödemesi <strong>iyzico</strong> aracılığıyla yapılır. Ödenen tutar, hizmet tamamlanıp Müşteri tarafından sistem üzerinden onay verilene kadar güvenli havuz hesabında tutulur. Onay verilmesiyle birlikte tutar, varsa Platform komisyonu düşülerek Usta’ya aktarılır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">3. İptal ve İade Koşulları</h2>
                        <p>
                            Hizmet başlamadan önce yapılan iptallerde ödeme iadesi esastır. Hizmet başladıktan veya tamamlandıktan sonraki iade talepleri, "Teslimat ve İade Şartları" belgesine göre değerlendirilir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">4. Kullanıcı Yükümlülükleri</h2>
                        <p>
                            Kullanıcılar, Platform üzerinde verdikleri bilgilerin doğruluğundan sorumludur. Başkasına ait kredi kartı veya hesap bilgileriyle işlem yapmak kesinlikle yasaktır ve yasal sorumluluk kullanıcıya aittir.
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
