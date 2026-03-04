import Link from "next/link";

export default function GizlilikSozlesmesi() {
    return (
        <div className="min-h-screen bg-[#07090d] text-white selection:bg-cyan-500/30">
            <header className="mx-auto max-w-4xl px-6 pt-20 pb-10">
                <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
                    ← Ana Sayfaya Dön
                </Link>
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                    Gizlilik Sözleşmesi
                </h1>
            </header>

            <main className="mx-auto max-w-4xl px-6 pb-20">
                <div className="prose prose-invert prose-slate max-w-none space-y-8 text-slate-300 leading-relaxed">
                    <section className="backdrop-card rounded-3xl border border-white/10 bg-white/5 p-8 sm:p-10">
                        <h2 className="text-2xl font-semibold text-white mb-4">1. Giriş</h2>
                        <p>
                            İşbu Gizlilik Sözleşmesi, Cleanza platformunun ("Platform") kullanıcılarının ("Kullanıcı") kişisel verilerinin toplanması, kullanımı ve korunmasına ilişkin esasları belirler. Cleanza, kullanıcı gizliliğine azami önem verir ve 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) ile uyumludur.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">2. Toplanan Veriler</h2>
                        <p>Platformumuzu kullandığınızda aşağıdaki veriler toplanabilir:</p>
                        <ul className="list-disc pl-5 mt-4 space-y-2">
                            <li>Kimlik Bilgileri (Ad, soyad)</li>
                            <li>İletişim Bilgileri (E-posta adresi, telefon numarası)</li>
                            <li>Konum Verileri (Hizmet talebi için gerekli adres bilgisi)</li>
                            <li>İşlem Bilgileri (Hizmet talepleri, teklifler, ödeme geçmişi)</li>
                            <li>Teknik Veriler (IP adresi, cihaz bilgileri, kullanım istatistikleri)</li>
                        </ul>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">3. Verilerin Kullanım Amacı</h2>
                        <p>Toplanan veriler aşağıdaki amaçlarla kullanılır:</p>
                        <ul className="list-disc pl-5 mt-4 space-y-2">
                            <li>Hizmet taleplerinin ulaştırılması ve teklif sürecinin yönetilmesi</li>
                            <li>Ödeme işlemlerinin güvenli bir şekilde gerçekleştirilmesi</li>
                            <li>Kullanıcı desteği sağlanması ve teknik sorunların giderilmesi</li>
                            <li>Yasal yükümlülüklerin yerine getirilmesi</li>
                            <li>Platformun geliştirilmesi ve kişiselleştirilmiş deneyim sunulması</li>
                        </ul>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">4. Veri Paylaşımı</h2>
                        <p>
                            Kişisel verileriniz, yalnızca hizmetin ifası için gerekli olan durumlarda (örneğin; teklifi kabul edilen hizmet sağlayıcı ile iletişim bilgilerinin paylaşılması) veya yasal zorunluluklar çerçevesinde yetkili mercilerle paylaşılır. Ödeme bilgileri, doğrudan <strong>iyzico</strong> güvenli ödeme altyapısı üzerinden işlenir; Cleanza tam kart bilgilerini saklamaz.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">5. Veri Güvenliği</h2>
                        <p>
                            Verileriniz, yetkisiz erişimi engellemek amacıyla endüstri standartlarında güvenlik önlemleri ve şifreleme yöntemleri ile korunmaktadır.
                        </p>
                    </section>

                    <section>
                        <h2 className="text-2xl font-semibold text-white mb-4">6. Kullanıcı Hakları</h2>
                        <p>
                            Kullanıcılar, KVKK kapsamında verilerine erişme, düzeltme talep etme, silme ve işlenmesine itiraz etme haklarına sahiptir. Bu talepleriniz için bize destek kanallarımız üzerinden ulaşabilirsiniz.
                        </p>
                    </section>
                </div>
            </main>
        </div>
    );
}
