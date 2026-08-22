import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalPageMetadata } from "@/components/LegalPage";
import { APP_LINKS, EMAIL_SUPPORT } from "@/lib/site";

export const metadata: Metadata = legalPageMetadata({
  title: "Cleanza Hesap Silme",
  description: "Cleanza hesabınızı ve ilişkili kişisel verilerinizi silme talebi oluşturun.",
  path: "/hesap-silme",
});

export default function HesapSilmePage() {
  const subject = encodeURIComponent("Cleanza hesap silme talebi");
  const body = encodeURIComponent(
    "Cleanza hesabımın silinmesini talep ediyorum.\n\nHesap e-posta adresim:\nKayıtlı telefonumun son 4 hanesi:\n",
  );

  return (
    <LegalPage
      title="Hesap ve veri silme"
      description="Hesabınızın silinmesini uygulama içinden veya destek kanalımızdan talep edebilirsiniz."
      breadcrumbLabel="Hesap Silme"
    >
      <section className="backdrop-card rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-white">Uygulama içinden</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-white/85">
          <li>Cleanza hesabınıza giriş yapın.</li>
          <li>Hesap → Hesabı Kapatma bölümünü açın.</li>
          <li>“Hesabımı Kalıcı Olarak Sil” seçeneğini kullanın.</li>
        </ol>
        <Link
          href={APP_LINKS.customerLogin}
          className="mt-5 inline-flex rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[#1c2b22]"
        >
          Cleanza uygulamasını aç
        </Link>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Uygulamaya erişemiyorsanız</h2>
        <p className="mt-3 text-white/85">
          Kimliğinizi doğrulayabilmemiz için hesabınızda kayıtlı e-posta adresinden aşağıdaki bağlantıyla
          silme talebi gönderin. Şifrenizi veya doğrulama kodunuzu hiçbir zaman paylaşmayın.
        </p>
        <a
          className="mt-5 inline-flex rounded-full border border-white/25 px-5 py-3 font-semibold text-white"
          href={`mailto:${EMAIL_SUPPORT}?subject=${subject}&body=${body}`}
        >
          {EMAIL_SUPPORT} adresine talep gönder
        </a>
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white">Silinen ve saklanan veriler</h2>
        <p className="mt-3 text-white/85">
          Kimlik ve profil verileri ile yasal olarak saklanması gerekmeyen ilişkili veriler en geç 30 gün
          içinde silinir veya anonimleştirilir. Fatura, ödeme, dolandırıcılık önleme, uyuşmazlık ve hukuki
          yükümlülük kayıtları yalnızca zorunlu süre boyunca, erişimi kısıtlı biçimde saklanabilir.
        </p>
      </section>
    </LegalPage>
  );
}
