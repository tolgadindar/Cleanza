import Link from "next/link";
import Image from "next/image";
import CtaButton from "./CtaButton";
import {
  APP_LINKS,
  EMAIL_INFO,
  GOOGLE_PLAY_URL,
  PUBLIC_WHATSAPP_DISPLAY,
  PUBLIC_WHATSAPP_URL,
  REGISTERED_LEGAL_ENTITY,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_NORMALIZED,
} from "@/lib/site";

function StoreBadge({
  href,
  store,
  label,
  disabled,
}: {
  href: string;
  store: string;
  label: string;
  disabled?: boolean;
}) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-bold"
      >
        {store === "ios" ? "" : "▶"}
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] uppercase tracking-wide text-white/60">{label}</span>
        <span className="text-sm font-semibold text-white">{store === "ios" ? "App Store" : "Google Play"}</span>
      </span>
    </>
  );
  const className =
    "inline-flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-2 transition" +
    (disabled ? " cursor-not-allowed opacity-50" : " hover:bg-white/10");
  if (disabled) {
    return (
      <span className={className} aria-disabled="true" title="iOS sürümü yakında">
        {inner}
      </span>
    );
  }
  return (
    <a href={href} className={className} rel="noopener noreferrer">
      {inner}
    </a>
  );
}

export default function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mx-auto mb-12 max-w-[90rem] px-6">
      <div className="backdrop-card relative overflow-hidden rounded-3xl p-8 sm:p-10">
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--accent)]/10 via-transparent to-white/5" />
        <div className="relative flex flex-col gap-10 text-white">
          <div className="flex flex-col gap-4">
            <Link href="/" className="flex w-fit items-center gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]" aria-label="Cleanza ana sayfa">
              <Image src="/cleanza-logo.png" alt="Cleanza logosu" width={64} height={64} />
              <h2 className="text-2xl font-bold sm:text-3xl">Cleanza ile başlayın</h2>
            </Link>
            <p className="max-w-2xl text-sm text-white/80 sm:text-base">
              Hizmet talebi oluşturmak, teklif almak veya usta olarak başvurmak için web uygulamasını kullanın.
            </p>
            <div className="flex flex-wrap gap-3">
              <CtaButton href={APP_LINKS.guestJobStart} trackingRole="customer">Hizmet Al</CtaButton>
              <CtaButton href={APP_LINKS.providerEntry} variant="secondary" trackingRole="provider">
                Usta Olarak Katıl
              </CtaButton>
            </div>
            <div className="flex flex-wrap gap-3">
              <StoreBadge href="#" store="ios" label="Yakında" disabled />
              <StoreBadge href={GOOGLE_PLAY_URL} store="android" label="İndirin" />
            </div>
          </div>

          <div className="grid gap-8 border-t border-white/10 pt-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <h3 className="mb-3 text-lg font-semibold">Platform</h3>
              <nav className="flex flex-col gap-2 text-sm text-white/75">
                <Link href="/hizmetler">Hizmetler</Link>
                <Link href="/nasil-calisir">Nasıl Çalışır</Link>
                <Link href="/fiyat-arastir">Fiyat Araştır</Link>
                <Link href="/kurumsal">Kurumsal</Link>
                <Link href="/hizmet-bolgeleri">Hizmet Bölgeleri</Link>
                <Link href="/sss">SSS</Link>
              </nav>
            </div>
            <div>
              <h3 className="mb-3 text-lg font-semibold">Güven</h3>
              <nav className="flex flex-col gap-2 text-sm text-white/75">
                <Link href="/guvenlik">Güvenlik</Link>
                <Link href="/garanti-ve-uyusmazlik">Garanti ve Uyuşmazlık</Link>
                <Link href="/ustalar-icin">Ustalar İçin</Link>
              </nav>
            </div>
            <div>
              <h3 className="mb-3 text-lg font-semibold">Yasal</h3>
              <nav className="flex flex-col gap-2 text-sm text-white/75">
                <Link href="/hakkimizda">Hakkımızda</Link>
                <Link href="/gizlilik">Gizlilik</Link>
                <Link href="/hesap-silme">Hesap Silme</Link>
                <Link href="/mesafeli-satis">Mesafeli Satış</Link>
                <Link href="/teslimat-iade">Teslimat ve İade</Link>
              </nav>
            </div>
            <div>
              <h3 className="mb-3 text-lg font-semibold">İletişim</h3>
              <div className="flex flex-col gap-1 text-sm text-white/75">
                <a href={`mailto:${EMAIL_INFO}`}>{EMAIL_INFO}</a>
                <a href={`tel:${SUPPORT_PHONE_NORMALIZED}`}>Telefon: {SUPPORT_PHONE_DISPLAY}</a>
                <a href={PUBLIC_WHATSAPP_URL} rel="noopener noreferrer">
                  WhatsApp: {PUBLIC_WHATSAPP_DISPLAY}
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6 text-xs text-white/55">
            <p>
              Ticari ünvan: {REGISTERED_LEGAL_ENTITY}. Cleanza bir hizmet sağlayıcı değil; bağımsız
              ustalar ile müşterileri buluşturan teknoloji platformudur.
            </p>
            <p className="mt-2">
              Zorunlu teknik çerezler dışında analitik yalnızca açık tercihinizle etkinleştirilir;
              tercih verilmeden veya reddedildiğinde analitik veri toplanmaz.
            </p>
            <p className="mt-4">© {year} Cleanza. Tüm hakları saklıdır.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
