import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalPageMetadata } from "@/components/LegalPage";

export const metadata: Metadata = legalPageMetadata({
  title: "Teslimat ve İade",
  description: "Teslimat ve iade şartları.",
  path: "/teslimat-iade",
});

export default function TeslimatIadePage() {
  return (
    <LegalPage
      title="Teslimat ve İade Şartları"
      description="Hizmet teslimatı, iptal ve iade koşulları."
      breadcrumbLabel="Teslimat ve İade"
    >
      <section className="backdrop-card rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">1. Hizmet teslimatı</h2>
        <p className="mt-3 text-white/85">
          Cleanza üzerinden alınan hizmetler fiziksel ürün gönderimi değil, dijital eşleştirme ve
          organizasyon hizmetidir. Hizmet, Alıcı&apos;nın seçtiği tarih ve adreste Usta tarafından ifa
          edilir.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">2. İptal şartları</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-white/85">
          <li>
            <strong>Hizmet başlamadan önce:</strong> Genellikle tam iade mümkündür; süre koşulları
            uygulama içinde gösterilir.
          </li>
          <li>
            <strong>Geç iptal:</strong> Usta zaman kaybı ve operasyon maliyetleri nedeniyle kısmi kesinti
            uygulanabilir.
          </li>
          <li>
            <strong>Usta yolda:</strong> Yol maliyeti düşülerek kısmi iade değerlendirilebilir.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">3. İade süreci</h2>
        <p className="mt-3 text-white/85">
          Haklı iptal veya ifa edilmeme durumlarında onaylanan iadeler, ödeme altyapısı prosedürlerine
          uygun şekilde kartınıza yansıtılır; süre bankaya göre değişebilir.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">4. Şikâyet ve inceleme</h2>
        <p className="mt-3 text-white/85">
          Kusurlu veya eksik ifa iddialarında destek ekibine kanıt ile bildirim yapılmalıdır. İnceleme
          sonucuna göre kısmi iade, tam iade veya telafi değerlendirilir. Mutlak memnuniyet garantisi
          verilmez. Ayrıntılar için{" "}
          <Link href="/garanti-ve-uyusmazlik" className="text-[var(--accent)] hover:underline">
            Garanti ve Uyuşmazlık
          </Link>{" "}
          sayfasına bakın.
        </p>
      </section>
    </LegalPage>
  );
}
