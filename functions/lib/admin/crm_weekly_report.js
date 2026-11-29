"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendCrmWeeklyRedTeamReportNow = exports.sendCrmWeeklyRedTeamReport = void 0;
exports.buildCrmWeeklyRedTeamReport = buildCrmWeeklyRedTeamReport;
exports.sendCrmWeeklyRedTeamReportCore = sendCrmWeeklyRedTeamReportCore;
/**
 * Weekly automated "red-team" CRM health report for the owner — requested
 * 2026-10-13: the owner runs Cleanza with no human CRM staff, so the AI
 * automation (voice calls, SMS, nurture reminders) IS the team, and the one
 * thing a solo owner can't see without this report is whether that
 * automation is actually reaching everyone or quietly letting leads churn.
 *
 * Mirrors agent_activity_report.ts's pattern (dual delivery: email +
 * `ownerReports/{id}` Firestore fallback, scheduled + manual-trigger) but
 * answers a different question — not "what did staff do" (there is no
 * staff) but "is the automation keeping up, and who is falling through."
 *
 * Every query here is a single range or single `in` filter with no second
 * field combined in the same query — deliberately, after the 2026-10-07
 * incident where a `where(a,'==',x).orderBy(b)` query on a different field
 * needed a composite index that didn't exist and broke in production. All
 * cross-field filtering happens in JS after a bounded fetch.
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const DEFAULT_RECIPIENT_EMAIL = 'tolgaadindaar3535@gmail.com';
const OPEN_CASE_STATUSES = [
    'new',
    'assigned',
    'in_progress',
    'waiting_for_internal_team',
    'waiting_for_customer',
    'waiting_for_provider',
    'reopened',
];
const STALE_HOURS = 24;
async function resolveRecipientEmail() {
    const snap = await db().collection('system_settings').doc('ownerReports').get();
    const configured = String(snap.data()?.recipientEmail ?? '').trim();
    return configured || DEFAULT_RECIPIENT_EMAIL;
}
function toMillis(value) {
    const ts = value;
    return ts?.toMillis?.() ?? null;
}
function wasContacted(data) {
    return (data.outboundCallTriggered === true ||
        Boolean(data.lastManualContactKind) ||
        data.source === 'voice_ai');
}
async function buildCrmWeeklyRedTeamReport(rangeStart, rangeEnd) {
    const now = rangeEnd.getTime();
    const staleCutoffMs = now - STALE_HOURS * 60 * 60 * 1000;
    // 1) Every currently-open case, regardless of when it was created — this is
    // the backlog check, not a this-week check.
    const openSnap = await db()
        .collection('crm_cases')
        .where('status', 'in', OPEN_CASE_STATUSES)
        .limit(500)
        .get();
    const openCases = openSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.isTestData !== true);
    const staleUncontacted = openCases.filter((c) => {
        const createdMs = toMillis(c.createdAt);
        return createdMs !== null && createdMs < staleCutoffMs && !wasContacted(c);
    });
    // 2) Cases created this week.
    const newCasesSnap = await db()
        .collection('crm_cases')
        .where('createdAt', '>=', firestore_1.Timestamp.fromDate(rangeStart))
        .limit(500)
        .get();
    const newCases = newCasesSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.isTestData !== true && toMillis(c.createdAt) !== null && toMillis(c.createdAt) < rangeEnd.getTime());
    const newContacted = newCases.filter(wasContacted).length;
    // 3) Case activities this week — tells us how much contact was placed by
    // the AI vs logged manually by the owner.
    const activitiesSnap = await db()
        .collection('crm_case_activities')
        .where('createdAt', '>=', firestore_1.Timestamp.fromDate(rangeStart))
        .limit(1000)
        .get();
    const activities = activitiesSnap.docs
        .map((d) => d.data())
        .filter((a) => a.isTestData !== true);
    const aiCallsByKind = new Map();
    let manualContactCount = 0;
    for (const a of activities) {
        if (a.action === 'customer_contacted' && a.actorRole === 'system') {
            const meta = a.metadata ?? {};
            const kind = String(meta.kind ?? 'unknown');
            aiCallsByKind.set(kind, (aiCallsByKind.get(kind) ?? 0) + 1);
        }
        else if (a.action === 'manual_contact_logged') {
            manualContactCount += 1;
        }
    }
    // 4) Nurture notifications this week (push/SMS reminder volume).
    const notificationsSnap = await db()
        .collection('notifications')
        .where('createdAt', '>=', firestore_1.Timestamp.fromDate(rangeStart))
        .limit(1000)
        .get();
    const nurtureCounts = new Map();
    for (const doc of notificationsSnap.docs) {
        const eventKey = String(doc.data().eventKey ?? '');
        if (eventKey === 'providerOnboardingReminder' ||
            eventKey === 'customerOnboardingReminder' ||
            eventKey === 'customerSupportCaseReceived') {
            nurtureCounts.set(eventKey, (nurtureCounts.get(eventKey) ?? 0) + 1);
        }
    }
    const dateLabel = rangeEnd.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
    const lines = [];
    lines.push(`Cleanza Haftalık Red-Team CRM Raporu — ${dateLabel}`);
    lines.push('(Personel yok — bu rapor yapay zeka otomasyonunun ne yaptığını ve kimin gözden kaçtığını gösterir.)');
    lines.push('');
    lines.push('1) AÇIK AMA HİÇ İLETİŞİME GEÇİLMEMİŞ KAYITLAR (24 saatten eski)');
    if (staleUncontacted.length === 0) {
        lines.push('  Yok — tüm açık kayıtlara en az bir kez dokunulmuş.');
    }
    else {
        lines.push(`  ${staleUncontacted.length} kayıt — hiç aranmamış/mesaj atılmamış, dikkat gerekiyor:`);
        for (const c of staleUncontacted.slice(0, 15)) {
            lines.push(`  • ${c.caseNumber ?? c.id} — "${c.subject ?? ''}" (${c.status})`);
        }
        if (staleUncontacted.length > 15)
            lines.push(`  ... ve ${staleUncontacted.length - 15} kayıt daha.`);
    }
    lines.push('');
    lines.push('2) BU HAFTA AÇILAN YENİ KAYITLAR');
    lines.push(`  Toplam: ${newCases.length} · İletişime geçilen: ${newContacted} · Henüz geçilmeyen: ${newCases.length - newContacted}`);
    lines.push('');
    lines.push('3) BU HAFTA YAPAY ZEKA TARAFINDAN YERLEŞTİRİLEN ARAMALAR');
    if (aiCallsByKind.size === 0) {
        lines.push('  Bu hafta AI tarafından yerleştirilmiş kayıtlı arama yok.');
    }
    else {
        for (const [kind, count] of aiCallsByKind) {
            const label = kind === 'satisfaction'
                ? 'Memnuniyet araması'
                : kind === 'provider_onboarding'
                    ? 'Usta onboarding araması'
                    : kind === 'customer_support_callback'
                        ? 'Destek geri araması'
                        : kind;
            lines.push(`  • ${label}: ${count}`);
        }
    }
    lines.push(`  Personel tarafından elle işaretlenen iletişim: ${manualContactCount} (personel yoksa bu 0 olmalı)`);
    lines.push('');
    lines.push('4) BU HAFTA GÖNDERİLEN OTOMATİK HATIRLATMA/BİLDİRİMLER');
    lines.push(`  Usta onboarding hatırlatma: ${nurtureCounts.get('providerOnboardingReminder') ?? 0}`);
    lines.push(`  Müşteri onboarding hatırlatma: ${nurtureCounts.get('customerOnboardingReminder') ?? 0}`);
    lines.push(`  Destek talebi alındı bildirimi: ${nurtureCounts.get('customerSupportCaseReceived') ?? 0}`);
    lines.push('');
    lines.push('Bu rapor crm_cases, crm_case_activities ve notifications koleksiyonlarından otomatik oluşturulmuştur.');
    return {
        subject: `Cleanza Haftalık Red-Team CRM Raporu — ${dateLabel}`,
        body: lines.join('\n'),
        staleCount: staleUncontacted.length,
    };
}
async function sendCrmWeeklyRedTeamReportCore(rangeStart, rangeEnd) {
    const { subject, body, staleCount } = await buildCrmWeeklyRedTeamReport(rangeStart, rangeEnd);
    const recipientEmail = await resolveRecipientEmail();
    const emailResult = await (0, email_provider_1.sendEmailNotification)({ toEmail: recipientEmail, subject, body });
    const reportId = `week_${rangeEnd.toISOString().slice(0, 10)}`;
    await db().collection('ownerReports').doc(reportId).set({
        subject,
        body,
        staleCount,
        recipientEmail,
        emailStatus: emailResult.status,
        emailError: emailResult.errorMessage ?? null,
        rangeStart: firestore_1.Timestamp.fromDate(rangeStart),
        rangeEnd: firestore_1.Timestamp.fromDate(rangeEnd),
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    console.log('OWNER_CRM_WEEKLY_REDTEAM_REPORT_SENT', {
        reportId,
        staleCount,
        emailStatus: emailResult.status,
        recipientEmail,
    });
    return { emailStatus: emailResult.status, staleCount, reportId };
}
/** Monday 09:00 Europe/Istanbul — start of the owner's work week. */
exports.sendCrmWeeklyRedTeamReport = (0, scheduler_1.onSchedule)({ schedule: '0 9 * * 1', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async () => {
    const rangeEnd = new Date();
    const rangeStart = new Date(rangeEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    await sendCrmWeeklyRedTeamReportCore(rangeStart, rangeEnd);
});
/** Manual trigger for testing/on-demand use — owner-only. */
exports.sendCrmWeeklyRedTeamReportNow = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (!ctx.isProtectedSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
    }
    const rangeEnd = new Date();
    const rangeStart = new Date(rangeEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    return sendCrmWeeklyRedTeamReportCore(rangeStart, rangeEnd);
});
