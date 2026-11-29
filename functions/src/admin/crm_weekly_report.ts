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
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { sendEmailNotification } from '../notifications/email_provider';
import { NOTIFICATION_EMAIL_SECRETS } from '../notifications/notification_secrets';
import { loadStaffContext } from './staff_permissions';

const db = () => adminFirestore();

const DEFAULT_RECIPIENT_EMAIL = 'tolgaadindaar3535@gmail.com';
const OPEN_CASE_STATUSES = [
  'new',
  'assigned',
  'in_progress',
  'waiting_for_internal_team',
  'waiting_for_customer',
  'waiting_for_provider',
  'reopened',
] as const;
const STALE_HOURS = 24;

type Json = Record<string, unknown>;
type CaseRow = Json & { id: string };

async function resolveRecipientEmail(): Promise<string> {
  const snap = await db().collection('system_settings').doc('ownerReports').get();
  const configured = String(snap.data()?.recipientEmail ?? '').trim();
  return configured || DEFAULT_RECIPIENT_EMAIL;
}

function toMillis(value: unknown): number | null {
  const ts = value as Timestamp | undefined;
  return ts?.toMillis?.() ?? null;
}

function wasContacted(data: Json): boolean {
  return (
    data.outboundCallTriggered === true ||
    Boolean(data.lastManualContactKind) ||
    data.source === 'voice_ai'
  );
}

export async function buildCrmWeeklyRedTeamReport(
  rangeStart: Date,
  rangeEnd: Date,
): Promise<{ subject: string; body: string; staleCount: number }> {
  const now = rangeEnd.getTime();
  const staleCutoffMs = now - STALE_HOURS * 60 * 60 * 1000;

  // 1) Every currently-open case, regardless of when it was created — this is
  // the backlog check, not a this-week check.
  const openSnap = await db()
    .collection('crm_cases')
    .where('status', 'in', OPEN_CASE_STATUSES as unknown as string[])
    .limit(500)
    .get();
  const openCases = openSnap.docs
    .map((d): CaseRow => ({ id: d.id, ...(d.data() as Json) }))
    .filter((c) => c.isTestData !== true);
  const staleUncontacted = openCases.filter((c) => {
    const createdMs = toMillis(c.createdAt);
    return createdMs !== null && createdMs < staleCutoffMs && !wasContacted(c);
  });

  // 2) Cases created this week.
  const newCasesSnap = await db()
    .collection('crm_cases')
    .where('createdAt', '>=', Timestamp.fromDate(rangeStart))
    .limit(500)
    .get();
  const newCases = newCasesSnap.docs
    .map((d): CaseRow => ({ id: d.id, ...(d.data() as Json) }))
    .filter((c) => c.isTestData !== true && toMillis(c.createdAt) !== null && (toMillis(c.createdAt) as number) < rangeEnd.getTime());
  const newContacted = newCases.filter(wasContacted).length;

  // 3) Case activities this week — tells us how much contact was placed by
  // the AI vs logged manually by the owner.
  const activitiesSnap = await db()
    .collection('crm_case_activities')
    .where('createdAt', '>=', Timestamp.fromDate(rangeStart))
    .limit(1000)
    .get();
  const activities = activitiesSnap.docs
    .map((d) => d.data() as Json)
    .filter((a) => a.isTestData !== true);
  const aiCallsByKind = new Map<string, number>();
  let manualContactCount = 0;
  for (const a of activities) {
    if (a.action === 'customer_contacted' && a.actorRole === 'system') {
      const meta = (a.metadata as Json) ?? {};
      const kind = String(meta.kind ?? 'unknown');
      aiCallsByKind.set(kind, (aiCallsByKind.get(kind) ?? 0) + 1);
    } else if (a.action === 'manual_contact_logged') {
      manualContactCount += 1;
    }
  }

  // 4) Nurture notifications this week (push/SMS reminder volume).
  const notificationsSnap = await db()
    .collection('notifications')
    .where('createdAt', '>=', Timestamp.fromDate(rangeStart))
    .limit(1000)
    .get();
  const nurtureCounts = new Map<string, number>();
  for (const doc of notificationsSnap.docs) {
    const eventKey = String((doc.data() as Json).eventKey ?? '');
    if (
      eventKey === 'providerOnboardingReminder' ||
      eventKey === 'customerOnboardingReminder' ||
      eventKey === 'customerSupportCaseReceived'
    ) {
      nurtureCounts.set(eventKey, (nurtureCounts.get(eventKey) ?? 0) + 1);
    }
  }

  const dateLabel = rangeEnd.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
  const lines: string[] = [];
  lines.push(`Cleanza Haftalık Red-Team CRM Raporu — ${dateLabel}`);
  lines.push('(Personel yok — bu rapor yapay zeka otomasyonunun ne yaptığını ve kimin gözden kaçtığını gösterir.)');
  lines.push('');

  lines.push('1) AÇIK AMA HİÇ İLETİŞİME GEÇİLMEMİŞ KAYITLAR (24 saatten eski)');
  if (staleUncontacted.length === 0) {
    lines.push('  Yok — tüm açık kayıtlara en az bir kez dokunulmuş.');
  } else {
    lines.push(`  ${staleUncontacted.length} kayıt — hiç aranmamış/mesaj atılmamış, dikkat gerekiyor:`);
    for (const c of staleUncontacted.slice(0, 15)) {
      lines.push(`  • ${c.caseNumber ?? c.id} — "${c.subject ?? ''}" (${c.status})`);
    }
    if (staleUncontacted.length > 15) lines.push(`  ... ve ${staleUncontacted.length - 15} kayıt daha.`);
  }
  lines.push('');

  lines.push('2) BU HAFTA AÇILAN YENİ KAYITLAR');
  lines.push(`  Toplam: ${newCases.length} · İletişime geçilen: ${newContacted} · Henüz geçilmeyen: ${newCases.length - newContacted}`);
  lines.push('');

  lines.push('3) BU HAFTA YAPAY ZEKA TARAFINDAN YERLEŞTİRİLEN ARAMALAR');
  if (aiCallsByKind.size === 0) {
    lines.push('  Bu hafta AI tarafından yerleştirilmiş kayıtlı arama yok.');
  } else {
    for (const [kind, count] of aiCallsByKind) {
      const label =
        kind === 'satisfaction'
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

export async function sendCrmWeeklyRedTeamReportCore(
  rangeStart: Date,
  rangeEnd: Date,
): Promise<{ emailStatus: string; staleCount: number; reportId: string }> {
  const { subject, body, staleCount } = await buildCrmWeeklyRedTeamReport(rangeStart, rangeEnd);
  const recipientEmail = await resolveRecipientEmail();

  const emailResult = await sendEmailNotification({ toEmail: recipientEmail, subject, body });

  const reportId = `week_${rangeEnd.toISOString().slice(0, 10)}`;
  await db().collection('ownerReports').doc(reportId).set({
    subject,
    body,
    staleCount,
    recipientEmail,
    emailStatus: emailResult.status,
    emailError: emailResult.errorMessage ?? null,
    rangeStart: Timestamp.fromDate(rangeStart),
    rangeEnd: Timestamp.fromDate(rangeEnd),
    createdAt: adminFieldValue().serverTimestamp(),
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
export const sendCrmWeeklyRedTeamReport = onSchedule(
  { schedule: '0 9 * * 1', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_EMAIL_SECRETS] },
  async () => {
    const rangeEnd = new Date();
    const rangeStart = new Date(rangeEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    await sendCrmWeeklyRedTeamReportCore(rangeStart, rangeEnd);
  },
);

/** Manual trigger for testing/on-demand use — owner-only. */
export const sendCrmWeeklyRedTeamReportNow = onCall({ region: 'us-central1', secrets: [...NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
  const ctx = await loadStaffContext(request);
  if (!ctx.isProtectedSuperAdmin) {
    throw new HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
  }
  const rangeEnd = new Date();
  const rangeStart = new Date(rangeEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
  return sendCrmWeeklyRedTeamReportCore(rangeStart, rangeEnd);
});
