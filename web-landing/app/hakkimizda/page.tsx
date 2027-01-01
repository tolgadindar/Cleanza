import type { Metadata } from "next";
import { LegalPage, legalPageMetadata } from "@/components/LegalPage";
import { PILOT_CITY, PILOT_DISCLAIMER } from "@/lib/pilot-locations";

export const metadata: Metadata = legalPageMetadata({
  title: "Hakkımızda",
  description: "Cleanza platformu hakkında bilgi.",
  path: "/hakkimizda",
});

export default function HakkimizdaPage() {
  return (
    <LegalPage
      title="Hakkımızda"
      description="Cleanza, bağımsız hizmet sağlayıcıları ile müşterileri buluşturan bir teknoloji platformudur."
      breadcrumbLabel="Hakkımızda"
    >
      <section className="backdrop-card rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">Cleanza nedir?</h2>
        <p className="mt-3 text-white/85">
          Cleanza; temizlik, tadilat, tesisat, montaj ve benzeri alanlarda müşteri taleplerini bağımsız
          ustalarla eşleştiren bir teknoloji platformudur. Hizmetin bizzat ifasından ustalar sorumludur;
          platform talep, teklif, mesajlaşma ve güven süreçlerini yönetir.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Hizmet bölgeleri</h2>
        <p className="mt-3 text-white/85">
          <strong>{PILOT_CITY}</strong>&apos;de hizmet talebi açılabilir. Diğer illerde ilçeler, onaylı usta oldukça açılır. {PILOT_DISCLAIMER}
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Güvenli hizmet modeli</h2>
        <p className="mt-3 text-white/85">
          Onaylanan işlemlerde ödeme güvenli altyapı üzerinden yürütülür. Süreçler kayıt altına alınır;
          mutlak sonuç garantisi verilmez.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Usta ağı</h2>
        <p className="mt-3 text-white/85">
          Platforma dahil ustalar başvuru ve değerlendirme sürecinden geçer. Eşleştirme; konum, kategori
          ve uygunluk kriterlerine göre yapılır.
        </p>
      </section>
    </LegalPage>
  );
}
