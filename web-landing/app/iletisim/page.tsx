import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import {
  APP_LINKS,
  EMAIL_INFO,
  EMAIL_SUPPORT,
  PUBLIC_WHATSAPP_DISPLAY,
  PUBLIC_WHATSAPP_URL,
} from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "İletişim",
  description: "Cleanza ile iletişime geçin.",
  path: "/iletisim",
});

export default function IletisimPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "İletişim" }]}>
      <PageTitle
        title="İletişim"
        lead="Sorularınız için e-posta kanallarımızı kullanabilirsiniz."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="E-posta" id="email">
          <dl className="space-y-4">
            <div>
              <dt className="text-sm font-semibold text-white">Genel bilgi</dt>
              <dd>
                <a href={`mailto:${EMAIL_INFO}`} className="text-[var(--accent)] hover:underline">
                  {EMAIL_INFO}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-white">Destek</dt>
              <dd>
                <a href={`mailto:${EMAIL_SUPPORT}`} className="text-[var(--accent)] hover:underline">
                  {EMAIL_SUPPORT}
                </a>
              </dd>
            </div>
          </dl>
        </Section>
        <Section title="WhatsApp" id="whatsapp">
          <p>
            Soft launch, hizmet talebi ve usta başvurusu hakkında doğrudan WhatsApp hattımıza yazabilirsiniz.
          </p>
          <a href={PUBLIC_WHATSAPP_URL} className="font-semibold text-[var(--accent)] hover:underline" rel="noopener noreferrer">
            WhatsApp: {PUBLIC_WHATSAPP_DISPLAY}
          </a>
          <p className="mt-3 text-sm text-white/70">
            Müşteri temsilcisi telefon hattı kamuya açık değildir; gerekli destek numarası yalnızca
            uygulama içindeki yetkili destek akışında gösterilir.
          </p>
        </Section>
      </div>
      <Section title="İletişim formu" id="form">
        <p>
          Güvenli, kimlik doğrulamalı bir iletişim formu uç noktası şu anda kamuya açık değildir.
          Doğrudan Firestore yazımı kullanılmamaktadır. Talepleriniz için lütfen yukarıdaki e-posta
          adreslerini kullanın veya uygulama içi destek akışını tercih edin.
        </p>
        <p className="text-sm text-white/70">
          Planlanan: hız sınırlı (rate-limit) ve spam korumalı bir iletişim API’si; dağıtım onayı
          gerektirir.
        </p>
        <CtaButton href={APP_LINKS.customerLogin} variant="secondary" trackingRole="customer">
          Uygulamaya Git
        </CtaButton>
      </Section>
    </PageShell>
  );
}
