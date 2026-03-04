import React from 'react';

export default function KvkkPage() {
    return (
        <div className="min-h-screen bg-[var(--surface-olive)] text-[var(--text-cream)] py-32">
            <div className="container max-w-4xl mx-auto px-6">
                <h1 className="text-4xl font-bold text-[var(--accent-mustard)] mb-8">KVKK Aydınlatma Metni</h1>

                <div className="space-y-6 text-[var(--text-cream)]/80 leading-relaxed border border-[var(--secondary-grey)]/20 p-8 rounded-3xl bg-[var(--primary-olive)]/30 backdrop-blur-sm">
                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">1. Veri Sorumlusu</h2>
                        <p>
                            6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca, kişisel verileriniz;
                            veri sorumlusu olarak Cleansa Teknoloji A.Ş. tarafından aşağıda açıklanan kapsamda işlenebilecektir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">2. Kişisel Verilerin İşlenme Amacı</h2>
                        <p>
                            Toplanan kişisel verileriniz, şirketimiz tarafından sunulan ürün ve hizmetlerden sizleri
                            faydalandırmak için gerekli çalışmaların iş birimlerimiz tarafından yapılması amacıyla işlenmektedir.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">3. İşlenen Kişisel Veriler</h2>
                        <ul className="list-disc pl-5 mt-2 space-y-2">
                            <li>Kimlik Bilgileri (Ad, Soyad)</li>
                            <li>İletişim Bilgileri (Telefon, E-posta, Adres)</li>
                            <li>Müşteri İşlem Bilgileri</li>
                            <li>İşlem Güvenliği Bilgileri</li>
                        </ul>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-[var(--text-cream)] mb-4">4. Haklarınız</h2>
                        <p>
                            KVKK'nın 11. maddesi uyarınca, kişisel verilerinizin işlenip işlenmediğini öğrenme,
                            işlenmişse buna ilişkin bilgi talep etme hakkına sahipsiniz.
                        </p>
                    </section>

                    <div className="pt-8 border-t border-[var(--secondary-grey)]/20 text-sm opacity-60">
                        Son Güncelleme: 19 Ocak 2026
                    </div>
                </div>
            </div>
        </div>
    );
}
