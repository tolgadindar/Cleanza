"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendDailyGrowthReportNow = exports.sendDailyGrowthReport = void 0;
exports.formatDailyGrowthReport = formatDailyGrowthReport;
exports.sendDailyGrowthReportCore = sendDailyGrowthReportCore;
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
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_permissions_1 = require("../admin/staff_permissions");
const growth_dashboard_1 = require("./growth_dashboard");
const db = () => (0, admin_sdk_1.adminFirestore)();
const DEFAULT_RECIPIENT_EMAIL = 'tolgaadindaar3535@gmail.com';
async function resolveRecipientEmail() {
    const snap = await db().collection('system_settings').doc('ownerReports').get();
    const configured = String(snap.data()?.recipientEmail ?? '').trim();
    return configured || DEFAULT_RECIPIENT_EMAIL;
}
/** Pure formatting step, factored out so the report text is unit-testable
 * without live GA4/Meta calls (see daily_growth_report.test.ts). */
function formatDailyGrowthReport(dateLabel, ga4, meta, campaignAudit) {
    const lines = [];
    lines.push(`Cleanza Günlük Reklam ve Analiz Raporu — ${dateLabel}`);
    lines.push('');
    lines.push('META ADS (TL hesap — act_884339110614522)');
    if (meta.status === 'ok') {
        lines.push(`  Harcama: ${(meta.spend ?? 0).toFixed(2)} TL · Gösterim: ${meta.impressions ?? 0} · Tıklama: ${meta.clicks ?? 0} · Erişim: ${meta.reach ?? 0}`);
        lines.push(`  Sonuç (İş Oluşturma): ${meta.results ?? 0}`);
        if ((meta.spend ?? 0) > 0 && (meta.results ?? 0) === 0) {
            lines.push('  UYARI: Harcama var ama hiç iş oluşturma sonucu yok — izleme veya hedefleme sorunu olabilir.');
        }
    }
    else if (meta.status === 'config_missing') {
        lines.push('  Yapılandırılmamış (META_ADS_READ_TOKEN eksik).');
    }
    else {
        lines.push(`  Veri alınamadı (${meta.reason ?? 'bilinmeyen hata'}).`);
    }
    lines.push('');
    lines.push('DOĞRUDAN-TEPKİ KURALI DENETİMİ (dolaylı/marka bilinirliği reklamı yasak)');
    if (campaignAudit.status === 'ok') {
        const violations = campaignAudit.nonDirectResponseCampaigns ?? [];
        lines.push(`  Aktif kampanya sayısı: ${campaignAudit.activeCampaignCount ?? 0}`);
        if (violations.length === 0) {
            lines.push('  Tüm aktif kampanyalar doğrudan-tepki (lead/satış) hedefli. Kural ihlali yok.');
        }
        else {
            lines.push(`  UYARI: ${violations.length} aktif kampanya doğrudan-tepki kuralına aykırı:`);
            for (const v of violations) {
                lines.push(`    • "${v.name}" — hedef: ${v.objective || 'bilinmiyor'}`);
            }
        }
    }
    else if (campaignAudit.status === 'config_missing') {
        lines.push('  Denetlenemedi (META_ADS_READ_TOKEN eksik).');
    }
    else {
        lines.push(`  Denetlenemedi (${campaignAudit.reason ?? 'bilinmeyen hata'}).`);
    }
    lines.push('');
    lines.push('GA4 — SİTE TRAFİĞİ (dün)');
    if (ga4.status === 'ok') {
        lines.push(`  Oturum: ${ga4.sessions ?? 0} · Toplam kullanıcı: ${ga4.totalUsers ?? 0}`);
        lines.push('');
        lines.push('  MÜŞTERİ HUNİSİ');
        for (const step of ga4.customerFunnel ?? []) {
            lines.push(`    • ${step.label}: ${step.count}`);
        }
        lines.push('');
        lines.push('  USTA HUNİSİ');
        for (const step of ga4.providerFunnel ?? []) {
            lines.push(`    • ${step.label}: ${step.count}`);
        }
    }
    else if (ga4.status === 'config_missing') {
        lines.push('  Yapılandırılmamış (GA4 servis hesabı erişimi eksik).');
    }
    else {
        lines.push(`  Veri alınamadı (${ga4.reason ?? 'bilinmeyen hata'}).`);
    }
    lines.push('');
    lines.push('GOOGLE ADS');
    lines.push('  Bu rapora henüz dahil değil (ayrı API entegrasyonu bekliyor) — Google Ads panelini manuel kontrol edin.');
    lines.push('');
    lines.push("Bu rapor GA4 Data API ve Meta Ads Insights API'den otomatik oluşturulmuştur.");
    return {
        subject: `Cleanza Günlük Reklam Raporu — ${dateLabel}`,
        body: lines.join('\n'),
    };
}
async function sendDailyGrowthReportCore() {
    const now = new Date();
    const dateLabel = now.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
    const [ga4, meta, campaignAudit] = await Promise.all([
        (0, growth_dashboard_1.fetchGa4Snapshot)(1),
        (0, growth_dashboard_1.fetchMetaAdsSnapshot)(1),
        (0, growth_dashboard_1.fetchMetaActiveCampaignsAudit)(),
    ]);
    const { subject, body } = formatDailyGrowthReport(dateLabel, ga4, meta, campaignAudit);
    const recipientEmail = await resolveRecipientEmail();
    const emailResult = await (0, email_provider_1.sendEmailNotification)({ toEmail: recipientEmail, subject, body });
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
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    console.log('OWNER_DAILY_GROWTH_REPORT_SENT', { reportId, emailStatus: emailResult.status, recipientEmail });
    return { emailStatus: emailResult.status, reportId };
}
/** 08:00 Europe/Istanbul — owner's explicit request (2026-11-05). */
exports.sendDailyGrowthReport = (0, scheduler_1.onSchedule)({ schedule: '0 8 * * *', timeZone: 'Europe/Istanbul', secrets: [growth_dashboard_1.META_ADS_READ_TOKEN, ...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async () => {
    await sendDailyGrowthReportCore();
});
/** Manual trigger for testing/on-demand use — owner-only. */
exports.sendDailyGrowthReportNow = (0, https_1.onCall)({ region: 'us-central1', secrets: [growth_dashboard_1.META_ADS_READ_TOKEN, ...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (!ctx.isProtectedSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
    }
    return sendDailyGrowthReportCore();
});
