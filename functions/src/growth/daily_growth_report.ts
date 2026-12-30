/**
 * Daily 08:00 Europe/Istanbul advertising/analytics report to the owner —
 * requested 2026-11-05: "her gün reklam analizini saat 08.00'de bana ilet,
 * o gün neler yaşadık hangi alanda yaşadık görmemiz gerekiyor" plus a
 * standing rule that every ad must be direct-response (job creation / usta
 * application), never brand-awareness/engagement.
 *
 * Reuses the exact GA4/Meta fetchers already built for the CRM "Dönüşüm
 * Analizi" screen (growth_dashboard.ts) rather than re-querying the APIs —
 * only the time window differs (yesterday's calendar day, not the CRM's
 * rolling 7/30-day window).
 *
 * Google Ads is intentionally NOT included yet — owner chose "Önce GA4+Meta
 * ile başla" (2026-11-02); Google Ads API integration is separate future
 * work, called out explicitly in the report body so a reader doesn't mistake
 * its absence for "no Google Ads activity".
 *
 * Mirrors agent_activity_report.ts's dual-delivery pattern (email +
 * Firestore fallback) under its own `ownerGrowthReports/{id}` doc so it
 * never collides with the staff-activity report's `ownerReports` doc for
 * the same date.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { sendEmailNotification } from '../notifications/email_provider';
import { NOTIFICATION_EMAIL_SECRETS } from '../notifications/notification_secrets';
import { loadStaffContext } from '../admin/staff_permissions';
import {
  fetchGa4Snapshot,
  fetchMetaAdsSnapshot,
  fetchMetaActiveCampaignsAudit,
  META_ADS_READ_TOKEN,
  type Ga4Snapshot,
  type MetaAdsSnapshot,
  type MetaCampaignAudit,
} from './growth_dashboard';
import { HALLETSIN_STEPS, LANDING_FUNNEL_COLLECTION, SATICI_STEPS, URUN_STEPS, URUNLER_STEPS, USTA_STEPS, istanbulDay } from './landing_funnel_steps';
import { formatSellerApplicationFunnel, readSellerApplicationFunnel } from './seller_application_funnel';

const db = () => adminFirestore();

const DEFAULT_RECIPIENT_EMAIL = 'tolgaadindaar3535@gmail.com';

async function resolveRecipientEmail(): Promise<string> {
  const snap = await db().collection('system_settings').doc('ownerReports').get();
  const configured = String(snap.data()?.recipientEmail ?? '').trim();
  return configured || DEFAULT_RECIPIENT_EMAIL;
}

/** Pure formatting step, factored out so the report text is unit-testable
 * without live GA4/Meta calls (see daily_growth_report.test.ts). */
/** Yesterday's cookie-free step totals of one ad page, or null if unread. */
export type LandingFunnelDay = Record<string, Record<string, number>> | null;

const LANDING_PAGES = {
  satici: { title: 'SATICI BAŞVURUSU (ürün + montaj)', steps: SATICI_STEPS },
  usta: { title: 'USTA BAŞVURUSU (/go/usta-basvuru)', steps: USTA_STEPS },
  halletsin: { title: 'MÜŞTERİ REKLAM SAYFASI (/go/halletsin)', steps: HALLETSIN_STEPS },
  urunler: { title: 'ÜRÜN LİSTESİ (/go/urunler)', steps: URUNLER_STEPS },
  urun: { title: 'ÜRÜN SAYFASI (/go/urun)', steps: URUN_STEPS },
} as const;

/** Report lines for the customer ad page's step counter (see landing_funnel_steps.ts). */
export function formatLandingFunnel(
  day: LandingFunnelDay,
  dayLabel: string,
  page: { title: string; steps: ReadonlyArray<{ step: string; label: string }> } = LANDING_PAGES.halletsin,
): string[] {
  const lines: string[] = [];
  lines.push(`${page.title} — çerezsiz adım sayacı, ${dayLabel}`);
  if (day === null) {
    lines.push('  Veri okunamadı.');
    return lines;
  }
  const opened = Number(day.acildi?.toplam ?? 0);
  if (opened === 0 && Object.keys(day).length === 0) {
    lines.push('  Bu gün sayfa hiç açılmadı (ya da sayaç henüz yayında değildi).');
    return lines;
  }
  for (const { step, label } of page.steps) {
    const c = day[step] ?? {};
    const total = Number(c.toplam ?? 0);
    const pct = opened > 0 && step !== 'acildi' ? ` (%${Math.round((total / opened) * 100)})` : '';
    const meta = Number(c.kaynak_meta ?? 0);
    const inApp = Number(c.uygulama_instagram ?? 0) + Number(c.uygulama_facebook ?? 0);
    lines.push(`  • ${label}: ${total}${pct} — Meta reklamından: ${meta} · Instagram/Facebook içinden: ${inApp}`);
    // The district steps also keep a total per district (landing_funnel_steps.ts).
    const districts = Object.entries(((c as Record<string, unknown>).ilce ?? {}) as Record<string, unknown>)
      .map(([name, n]) => [name, Number(n) || 0] as const)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'));
    if (districts.length) lines.push(`      İlçeler: ${districts.map(([name, n]) => `${name} ${n}`).join(' · ')}`);
  }
  lines.push('  (Kimlik/çerez tutmaz; yalnız günlük toplamlar. Yüzdeler "Sayfa açıldı"ya göre.)');
  return lines;
}

export function formatDailyGrowthReport(
  dateLabel: string,
  ga4: Ga4Snapshot,
  meta: MetaAdsSnapshot,
  campaignAudit: MetaCampaignAudit,
  landing: {
    day: LandingFunnelDay;
    dayLabel: string;
    urunler?: LandingFunnelDay;
    urun?: LandingFunnelDay;
    satici?: LandingFunnelDay;
    usta?: LandingFunnelDay;
    commerce?: string;
  } | null = null,
): { subject: string; body: string } {
  const lines: string[] = [];
  lines.push(`Cleanza Günlük Reklam ve Analiz Raporu — ${dateLabel}`);
  lines.push('');

  lines.push('META ADS (TL hesap — act_884339110614522)');
  if (meta.status === 'ok') {
    lines.push(
      `  Harcama: ${(meta.spend ?? 0).toFixed(2)} TL · Gösterim: ${meta.impressions ?? 0} · Tıklama: ${meta.clicks ?? 0} · Erişim: ${meta.reach ?? 0}`,
    );
    lines.push(`  Sonuç (İş Oluşturma): ${meta.results ?? 0}`);
    const action = (key: string) =>
      meta.actionsBreakdown?.find(a => a.actionType === 'offsite_conversion.fb_pixel_' + key)?.count ?? 0;
    const purchases = action('purchase'), leads = action('lead');
    lines.push(`  Meta web (tüm hesap): ödeme başlangıcı ${action('initiate_checkout')} · satın alma ${purchases} · başvuru ${leads} (tüm formlar). Eksik eylem satırı 0 gösterilir.`);
    if ((meta.spend ?? 0) > 0 && (meta.results ?? 0) === 0 && !purchases && !leads) {
      lines.push('  UYARI: Harcama var ama hiç iş oluşturma sonucu yok — izleme veya hedefleme sorunu olabilir.');
    }
  } else if (meta.status === 'config_missing') {
    lines.push('  Yapılandırılmamış (META_ADS_READ_TOKEN eksik).');
  } else {
    lines.push(`  Veri alınamadı (${meta.reason ?? 'bilinmeyen hata'}).`);
  }
  lines.push('');

  lines.push('DOĞRUDAN-TEPKİ KURALI DENETİMİ (dolaylı/marka bilinirliği reklamı yasak)');
  if (campaignAudit.status === 'ok') {
    const violations = campaignAudit.nonDirectResponseCampaigns ?? [];
    lines.push(`  Aktif kampanya sayısı: ${campaignAudit.activeCampaignCount ?? 0}`);
    if (violations.length === 0) {
      lines.push('  Tüm aktif kampanyalar doğrudan-tepki (lead/satış) hedefli. Kural ihlali yok.');
    } else {
      lines.push(`  UYARI: ${violations.length} aktif kampanya doğrudan-tepki kuralına aykırı:`);
      for (const v of violations) {
        lines.push(`    • "${v.name}" — hedef: ${v.objective || 'bilinmiyor'}`);
      }
    }
  } else if (campaignAudit.status === 'config_missing') {
    lines.push('  Denetlenemedi (META_ADS_READ_TOKEN eksik).');
  } else {
    lines.push(`  Denetlenemedi (${campaignAudit.reason ?? 'bilinmeyen hata'}).`);
  }
  lines.push('');

  lines.push('GA4 — SİTE TRAFİĞİ (dün)');
  if (ga4.status === 'ok') {
    lines.push(`  Oturum: ${ga4.sessions ?? 0} · Toplam kullanıcı: ${ga4.totalUsers ?? 0}`);
    lines.push('');
    lines.push('  MÜŞTERİ HUNİSİ (uygulama ekranları; ürün ve reklam sayfaları aşağıda)');
    for (const step of ga4.customerFunnel ?? []) {
      lines.push(`    • ${step.label}: ${step.count}`);
    }
    lines.push('');
    lines.push('  USTA HUNİSİ');
    for (const step of ga4.providerFunnel ?? []) {
      lines.push(`    • ${step.label}: ${step.count}`);
    }
  } else if (ga4.status === 'config_missing') {
    lines.push('  Yapılandırılmamış (GA4 servis hesabı erişimi eksik).');
  } else {
    lines.push(`  Veri alınamadı (${ga4.reason ?? 'bilinmeyen hata'}).`);
  }
  lines.push('');

  if (landing) {
    if (landing.commerce) lines.push(landing.commerce, '');
    lines.push(...formatLandingFunnel(landing.day, landing.dayLabel));
    lines.push('');
    for (const name of ['urunler', 'urun', 'satici', 'usta'] as const) {
      const day = landing[name];
      if (day === undefined) continue;
      lines.push(...formatLandingFunnel(day, landing.dayLabel, LANDING_PAGES[name]));
      lines.push('');
    }
  }

  lines.push('GOOGLE ADS');
  lines.push('  Bu rapora henüz dahil değil (ayrı API entegrasyonu bekliyor) — Google Ads panelini manuel kontrol edin.');
  lines.push('');

  lines.push("Bu rapor GA4 Data API ve Meta Ads Insights API'den otomatik oluşturulmuştur.");

  return {
    subject: `Cleanza Günlük Reklam Raporu — ${dateLabel}`,
    body: lines.join('\n'),
  };
}

async function readLandingFunnelDay(
  dayId: string,
): Promise<{ day: LandingFunnelDay; urunler: LandingFunnelDay; urun: LandingFunnelDay; satici: LandingFunnelDay; usta: LandingFunnelDay }> {
  try {
    const data = (await db().collection(LANDING_FUNNEL_COLLECTION).doc(dayId).get()).data() ?? {};
    const page = (name: string) =>
      data[name] && typeof data[name] === 'object' ? (data[name] as Record<string, Record<string, number>>) : {};
    return { day: page('halletsin'), urunler: page('urunler'), urun: page('urun'), satici: page('satici'), usta: page('usta') };
  } catch (error) {
    console.log('LANDING_FUNNEL_READ_FAILED', { error: error instanceof Error ? error.message : String(error) });
    return { day: null, urunler: null, urun: null, satici: null, usta: null };
  }
}

async function commerceDay(day: string): Promise<string> {
  const start = new Date(day + 'T00:00:00+03:00');
  const end = new Date(start.getTime() + 86400000);
  const rows = async (collection: string, field: string, ...columns: string[]) => {
    const snap = await db().collection(collection).where(field, '>=', start).where(field, '<', end)
      .select('isTestData', 'isTestAccount', 'testRunId', ...columns).get();
    return snap.docs.map(doc => doc.data()).filter(d => !d.isTestData && !d.isTestAccount && !d.testRunId);
  };
  try {
    const [jobs, paid, done, forms, listings, approved] = await Promise.all([
      rows('jobs','createdAt','jobKind'), rows('jobs','paidAt','jobKind','isPaid'),
      rows('jobs','completedAt','jobKind'), rows('provider_quick_leads','createdAt','trades','attribution.utm_campaign'),
      rows('productListings','createdAt','status'), rows('productListings','approvedAt','status','providerId'),
    ]);
    const sellers = forms.filter(d => d.attribution?.utm_campaign === 'usta_urun_montaj' ||
      (Array.isArray(d.trades) && d.trades.includes('Ürün satışı ve montajı')));
    const active = approved.filter(d => d.status === 'active');
    return [
      `CRM · ${day} TSİ (tüm kaynaklar, işaretli testler hariç; Meta atfı değildir)`,
      `Sipariş: ${jobs.filter(d => d.jobKind === 'product_install').length} · Ödenen: ${paid.filter(d => d.jobKind === 'product_install' && d.isPaid === true).length} · Tamamlanan montaj: ${done.filter(d => d.jobKind === 'product_install').length}`,
      `Yeni satıcı ön başvurusu: ${sellers.length} · Eklenen ürün: ${listings.length} · O gün onaylanan ve hâlen aktif ürün: ${active.length} · Bu ürünlerin farklı satıcıları (mevcut dahil): ${new Set(active.map(d => d.providerId).filter(Boolean)).size}`,
    ].join('\n');
  } catch {
    return 'CRM günlük işlem sayıları okunamadı; sıfır kabul etmeyin.';
  }
}

export async function sendDailyGrowthReportCore(): Promise<{ emailStatus: string; reportId: string }> {
  const now = new Date();
  const dateLabel = now.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });

  const landingDayId = istanbulDay(now.getTime() - 86400e3);
  const [commerce, ga4, meta, campaignAudit, landingDay, sellerFunnel] = await Promise.all([
    commerceDay(landingDayId),
    fetchGa4Snapshot(1),
    fetchMetaAdsSnapshot(1),
    fetchMetaActiveCampaignsAudit(),
    readLandingFunnelDay(landingDayId),
    readSellerApplicationFunnel(db(), now).catch(error => {
      console.error('SELLER_APPLICATION_FUNNEL_UNAVAILABLE', error?.code ?? 'unknown');
      return null;
    }),
  ]);

  const { subject, body } = formatDailyGrowthReport(dateLabel, ga4, meta, campaignAudit, {
    ...landingDay,
    commerce: commerce + '\n\n' + (sellerFunnel
      ? formatSellerApplicationFunnel(sellerFunnel)
      : 'Satıcı başvurusu → ilk ürün yayını takibi okunamadı; sıfır kabul etmeyin.'),
    dayLabel: landingDayId,
  });
  const recipientEmail = await resolveRecipientEmail();
  const emailResult = await sendEmailNotification({ toEmail: recipientEmail, subject, body });

  const reportId = now.toISOString().slice(0, 10);
  await db()
    .collection('ownerGrowthReports')
    .doc(reportId)
    .set({
      subject,
      body,
      recipientEmail,
      emailStatus: emailResult.status,
      emailError: emailResult.errorMessage ?? null,
      sellerFunnel,
      createdAt: adminFieldValue().serverTimestamp(),
    });

  console.log('OWNER_DAILY_GROWTH_REPORT_SENT', { reportId, emailStatus: emailResult.status, recipientEmail });

  return { emailStatus: emailResult.status, reportId };
}

/** 08:00 Europe/Istanbul — owner's explicit request (2026-11-05). */
export const sendDailyGrowthReport = onSchedule(
  { schedule: '0 8 * * *', timeZone: 'Europe/Istanbul', secrets: [META_ADS_READ_TOKEN, ...NOTIFICATION_EMAIL_SECRETS] },
  async () => {
    await sendDailyGrowthReportCore();
  },
);

/** Manual trigger for testing/on-demand use — owner-only. */
export const sendDailyGrowthReportNow = onCall(
  { region: 'us-central1', secrets: [META_ADS_READ_TOKEN, ...NOTIFICATION_EMAIL_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    if (!ctx.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
    }
    return sendDailyGrowthReportCore();
  },
);
