import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalPageMetadata } from "@/components/LegalPage";
import { LEGAL_ENTITY_PLACEHOLDER } from "@/lib/site";

export const metadata: Metadata = legalPageMetadata({
  title: "Mesafeli Satış",
  description: "Mesafeli satış sözleşmesi bilgileri.",
  path: "/mesafeli-satis",
});

export default function MesafeliSatisPage() {
  return (
    <LegalPage
      title="Mesafeli Satış Sözleşmesi"
      description="Platform üzerinden hizmet talebi ve ödeme süreçlerine ilişkin bilgilendirme."
      breadcrumbLabel="Mesafeli Satış"
    >
      <section className="backdrop-card rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">1. Taraflar</h2>
        <p className="mt-3 text-white/85">
          İşbu metin; bir tarafta {LEGAL_ENTITY_PLACEHOLDER} (&quot;Platform/Aracı&quot;) ile diğer
          tarafta platform üzerinden hizmet talebinde bulunan kullanıcı (&quot;Alıcı&quot;) arasında,
          elektronik ortamda verilen hizmet talebi ve ödeme onayı ile ilişkilidir.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">2. Konu</h2>
        <p className="mt-3 text-white/85">
          Konu; Alıcı&apos;nın bağımsız hizmet sağlayıcılardan (&quot;Usta&quot;) talep ettiği hizmetin
          organizasyonu, eşleştirme ve ödeme güvenliğinin sağlanmasıdır.{" "}
          <strong>Cleanza aracı hizmet sağlayıcıdır; hizmetin ifasından Usta sorumludur.</strong>
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">3. Hizmet ve ödeme</h2>
        <p className="mt-3 text-white/85">
          Hizmetin niteliği ve bedeli onaylanan teklif formunda belirtilir. Ödemeler güvenli ödeme
          altyapısı ile tahsil edilir. İade koşulları{" "}
          <Link href="/teslimat-iade" className="text-[var(--accent)] hover:underline">
            Teslimat ve İade
          </Link>{" "}
          sayfasında açıklanır.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">4. Cayma hakkı</h2>
        <p className="mt-3 text-white/85">
          İfasına başlanmış veya anında ifa edilen hizmetlerde kural olarak cayma hakkı bulunmayabilir.
          Hizmet başlamadan önce yapılan iptallerde iade koşulları uygulanır.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">5. Yetkili merciler</h2>
        <p className="mt-3 text-white/85">
          İhtilaflarda Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
        </p>
      </section>
    </LegalPage>
  );
}
