const stats = [
  { label: "81 ilde hizmet", value: "81" },
  { label: "Dakikalar içinde teklif", value: "3-5 dk" },
  { label: "Memnuniyet skoru", value: "4.8/5" },
  { label: "Güvenli ödeme (Iyzico)", value: "PCI-DSS" },
];

const steps = [
  {
    title: "Talep oluştur",
    desc: "İhtiyacını seç, adresini gir, fotoğraf ekle; tamamı 2 dakikada.",
  },
  {
    title: "Teklifleri gör",
    desc: "Ustalar anlık bildirimle haberdar olur, tekliflerini gönderir.",
  },
  {
    title: "Onayla ve öde",
    desc: "Teklifi onaylayıp Iyzico güvencesiyle ödemeni yap, sohbet açılır.",
  },
  {
    title: "İşi takip et",
    desc: "Zaman çizelgesi, sohbet ve bildirimlerle işi uçtan uca yönet.",
  },
];

const highlights = [
  "Konum bazlı en yakın ustalar",
  "Gerçek zamanlı teklif ve sohbet",
  "Teklif kredisi mantığı (100 başlangıç)",
  "Rol bazlı güvenli erişim",
  "İç bildirim + push (FCM) altyapısı",
  "Iyzico uyumlu ödeme akışı",
];

const faqs = [
  {
    q: "Cleanza nedir?",
    a: "Temizlik, tadilat, montaj gibi hizmetler için ustalarla müşterileri buluşturan, teklif ve ödeme akışını yöneten bir platform.",
  },
  {
    q: "Ödeme nasıl çalışıyor?",
    a: "Teklif onaylandığında Iyzico üzerinden güvenli ödeme ekranına yönlendiriyoruz; işlem sonrası sohbet açılır ve işe başlanır.",
  },
  {
    q: "Usta seçimi nasıl yapılıyor?",
    a: "Konum, kategori, skor ve geçmiş işler üzerinden puanlanan ustaların teklifleri arasından müşteriler seçimini yapar.",
  },
  {
    q: "Bildirimleri nasıl alıyorum?",
    a: "Uygulama içi bildirim kutusu ve push (FCM) ile; kritik aksiyonlar e-posta / webhook ile de tetiklenebilir.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen text-white">
      <header className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pt-16 pb-10">
        <div className="backdrop-card relative overflow-hidden rounded-3xl p-10">
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a7cff]/20 via-transparent to-emerald-400/10" />
          <div className="relative flex flex-col gap-8">
            <div className="flex items-center gap-3">
              <img
                src="/cleanza-logo.png"
                alt="Cleanza logo"
                className="h-12 w-12 rounded-xl border border-[rgba(161,122,47,0.35)] bg-[rgba(243,241,230,0.05)] object-contain"
              />
              <div className="text-sm font-semibold text-[rgba(243,241,230,0.8)]">
                Cleanza · Bağımsız hizmet sağlayıcılar için platform
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-cyan-200">
              <span className="rounded-full bg-white/5 px-3 py-1 ring-1 ring-white/10">
                Temizlik, tadilat, montaj, nakliyat
              </span>
              <span className="rounded-full bg-white/5 px-3 py-1 ring-1 ring-white/10">
                Dakikalar içinde teklif
              </span>
            </div>
            <div className="flex flex-col gap-4">
              <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
                Cleanza Platformu: Bağımsız hizmet sağlayıcılara en hızlı erişim.
              </h1>
              <p className="max-w-3xl text-lg text-slate-100/90">
                Talebini oluştur, 3-5 dakikada teklifleri gör, Iyzico güvencesiyle
                öde ve sohbeti aç. Cleanza organizasyon ve yönlendirme sağlar; hizmeti
                bağımsız sağlayıcılar sunar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-cyan-500/20 transition hover:-translate-y-0.5 hover:shadow-xl"
                href="https://apps.apple.com/"
                target="_blank"
                rel="noreferrer"
              >
                App Store’dan indir
              </a>
              <a
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/5"
                href="https://play.google.com/"
                target="_blank"
                rel="noreferrer"
              >
                Google Play’den indir
              </a>
              <span className="text-sm text-slate-100/70">
                iOS & Android · Dakikada teklif · Güvenli ödeme
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                  <div className="text-sm text-slate-100/80">{item.label}</div>
                  <div className="text-2xl font-bold">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-6 pb-16">
        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-[rgba(107,114,124,0.35)] bg-[var(--card)] p-8 text-[var(--foreground)] shadow-2xl shadow-black/30">
            <p className="text-sm font-semibold text-[var(--accent)]">Nasıl Çalışır</p>
            <h2 className="mt-2 text-3xl font-bold text-[var(--foreground)]">
              4 adımda uçtan uca platform akışı
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {steps.map((step) => (
                <div
                  key={step.title}
                  className="rounded-2xl border border-[rgba(107,114,124,0.35)] bg-[rgba(243,241,230,0.04)] p-4"
                >
                  <h3 className="text-lg font-semibold text-[var(--foreground)]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-[rgba(243,241,230,0.8)]">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-white shadow-xl shadow-slate-900/30">
            <p className="text-sm font-semibold text-cyan-200">
              Öne çıkan başlıklar
            </p>
            <h2 className="mt-2 text-3xl font-bold">Neden Cleanza?</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-100/90">
              {highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-xl bg-white/5 px-3 py-2"
                >
                  <span className="mt-0.5 text-emerald-300">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-100/80">
              Teklif kredisi, rol tabanlı erişim, güvenli ödeme ve bildirim
              altyapısı aynı mimari altında kurgulandı; mobil uygulama ve admin
              paneli hazır durumda.
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[rgba(107,114,124,0.35)] bg-[var(--card)] p-8 text-[var(--foreground)] shadow-2xl shadow-black/30">
            <h2 className="text-3xl font-bold text-[var(--foreground)]">Güven & Ödeme</h2>
            <ul className="mt-4 space-y-3 text-sm text-[rgba(243,241,230,0.85)]">
              <li className="flex gap-2">
                <span className="text-[var(--accent)]">●</span>
                Iyzico ile kart saklama, 3DS ve PCI-DSS uyumlu işlem akışı.
              </li>
              <li className="flex gap-2">
                <span className="text-[var(--accent)]">●</span>
                Teklif onayı sonrası ödeme → sohbet açılır, iş takibi başlar.
              </li>
              <li className="flex gap-2">
                <span className="text-[var(--accent)]">●</span>
                Fatura, bildirim ve webhook entegrasyonları için hazır uçlar.
              </li>
              <li className="flex gap-2">
                <span className="text-[var(--accent)]">●</span>
                Firebase güvenlik kuralları + custom claims ile rol denetimi.
              </li>
            </ul>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-white shadow-xl shadow-slate-900/30">
            <h2 className="text-3xl font-bold">Bildirim ve CRM</h2>
            <p className="mt-2 text-sm text-slate-100/85">
              Push (FCM), uygulama içi kutu ve e-posta tetikleyicileri tek
              modelde toplanır. Admin panelden test bildirimi gönderme,
              şablonlama ve log takibi planlandı.
            </p>
            <div className="mt-4 grid gap-3 text-sm text-slate-100/85">
              <div className="rounded-2xl bg-white/5 p-3">
                • Teklif, mesaj, ödeme, atama ve durum değişikliği event’leri
              </div>
              <div className="rounded-2xl bg-white/5 p-3">
                • Admin panelden bulk / test bildirim tetikleme
              </div>
              <div className="rounded-2xl bg-white/5 p-3">
                • Log’lar Firestore’da saklanır; Cloud Functions ile webhook
                entegrasyonu
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[rgba(107,114,124,0.35)] bg-[var(--card)] p-8 text-[var(--foreground)] shadow-2xl shadow-black/30">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--accent)]">
                Ustalar ve müşteriler için
              </p>
              <h2 className="text-3xl font-bold text-[var(--foreground)]">
                Tek platform, iki rol
              </h2>
            </div>
            <div className="flex gap-2">
              <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-sm font-semibold text-[var(--foreground)]">
                Usta tarafı
              </span>
              <span className="rounded-full bg-[rgba(243,241,230,0.08)] px-3 py-1 text-sm font-semibold text-[var(--foreground)]">
                Müşteri tarafı
              </span>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[rgba(107,114,124,0.35)] bg-[rgba(243,241,230,0.05)] p-4">
              <h3 className="text-lg font-semibold text-[var(--foreground)]">
                Ustalar
              </h3>
              <p className="mt-2 text-sm text-[rgba(243,241,230,0.85)]">
                Başlangıç 100 teklif kredisi, paket satın alma (Iyzico),
                profil/puan, hizmet alanı ve takvim yönetimi.
              </p>
            </div>
            <div className="rounded-2xl border border-[rgba(107,114,124,0.35)] bg-[rgba(243,241,230,0.05)] p-4">
              <h3 className="text-lg font-semibold text-[var(--foreground)]">
                Müşteriler
              </h3>
              <p className="mt-2 text-sm text-[rgba(243,241,230,0.85)]">
                Fotoğraflı talep, anlık teklifler, ödeme sonrası sohbet, iş
                durumu ve bildirim akışı.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-white/10 bg-white/5 p-8 text-white shadow-xl shadow-slate-900/30">
          <h2 className="text-3xl font-bold">Sık sorulan sorular</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {faqs.map((item) => (
              <div
                key={item.q}
                className="rounded-2xl bg-white/5 p-4 text-sm text-slate-100/90"
              >
                <div className="font-semibold text-white">{item.q}</div>
                <p className="mt-2 text-slate-100/80">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
