import type { Metadata } from "next";
import { LegalPage, legalPageMetadata } from "@/components/LegalPage";

export const metadata: Metadata = legalPageMetadata({
  title: "Gizlilik",
  description: "Gizlilik ve KVKK bilgilendirmesi.",
  path: "/gizlilik",
});

export default function GizlilikPage() {
  return (
    <LegalPage
      title="Gizlilik Sözleşmesi"
      description="Kişisel verilerinizin toplanması, kullanımı ve korunmasına ilişkin bilgilendirme."
      breadcrumbLabel="Gizlilik"
    >
      <section className="backdrop-card rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">1. Giriş</h2>
        <p className="mt-3 text-white/85">
          İşbu metin, Cleanza platformunun kullanıcılarının kişisel verilerinin toplanması, kullanımı ve
          korunmasına ilişkin esasları açıklar. Cleanza, 6698 sayılı Kişisel Verilerin Korunması Kanunu
          (KVKK) kapsamında veri güvenliğine önem verir.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">2. Toplanan veriler</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-white/85">
          <li>Kimlik bilgileri (ad, soyad)</li>
          <li>İletişim bilgileri (e-posta, telefon)</li>
          <li>Konum ve adres bilgileri (hizmet talebi için)</li>
          <li>İşlem bilgileri (talepler, teklifler, ödeme kayıtları)</li>
          <li>Teknik veriler (IP, cihaz, oturum günlükleri)</li>
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">3. Kullanım amaçları</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-white/85">
          <li>Hizmet taleplerinin yönetimi ve eşleştirme</li>
          <li>Ödeme işlemlerinin güvenli şekilde yürütülmesi</li>
          <li>Destek ve teknik sorun giderme</li>
          <li>Yasal yükümlülüklerin yerine getirilmesi</li>
          <li>Platform güvenliği ve kötüye kullanım önleme</li>
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">4. Veri paylaşımı</h2>
        <p className="mt-3 text-white/85">
          Verileriniz yalnızca hizmetin ifası için gerekli olduğunda (örneğin kabul edilen teklif sonrası
          iletişim) veya yasal zorunluluk halinde paylaşılır. Ödeme bilgileri güvenli ödeme altyapısı
          üzerinden işlenir; tam kart bilgileri Cleanza tarafından saklanmaz.
        </p>
        <h3 id="yapay-zeka" className="mt-5 text-base font-semibold text-white">
          Cleanza Rehber ve Usta Rehber (yapay zekâ)
        </h3>
        <p className="mt-2 text-white/85">
          Rehber sohbetindeki yanıtları yapay zekâ hazırlar. Yazdığınız mesajlar ve aynı sohbetin son
          mesajları, yalnızca yanıt üretilmesi için Anthropic PBC&apos;nin (ABD) Claude hizmetine
          iletilir. Adınız, telefonunuz ve hesap bilgileriniz tarafımızdan eklenmez. Sohbet, siz
          onay vermeden başlamaz; onay vermezseniz 0850 303 12 35 numaralı destek hattını
          kullanabilirsiniz. Rehber&apos;e kart bilgisi, şifre veya kimlik numarası yazmayın.
        </p>
      </section>

      <section id="cerezler">
        <h2 className="text-xl font-semibold text-white">5. Çerezler</h2>
        <p className="mt-3 text-white/85">
          Site işlevleri için zorunlu teknik çerezler her zaman kullanılır. İsteğe bağlı analitik
          çerezler yalnızca sitedeki çerez bildirimi üzerinden açık onayınızla etkinleştirilir;
          onay vermediğiniz veya reddettiğiniz sürece analitik veri toplanmaz. Üçüncü taraf
          pazarlama çerezi için önceden onay alınmaz.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">6. Haklarınız</h2>
        <p className="mt-3 text-white/85">
          KVKK kapsamında erişim, düzeltme, silme ve itiraz haklarınızı destek e-posta kanallarımız
          üzerinden kullanabilirsiniz.
        </p>
      </section>
    </LegalPage>
  );
}
