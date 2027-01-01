/**
 * Daily automatic report to the business owner summarizing CRM agent (staff)
 * activity on provider applications — approvals, rejections, suspensions,
 * capability/document reviews. Requested directly by the owner: "Bana rapor
 * gönderilmeli otomatikmen" (2026-09-01, Funda Çelik agent onboarding).
 *
 * Reads only from `adminAuditEvents`, the single audit trail every relevant
 * staff action already writes to via writeStaffAudit() (staff_permissions.ts)
 * — no new logging was added, this only aggregates what already exists.
 *
 * Delivery is intentionally dual: email (sendEmailNotification, whose SMTP
 * reliability is not yet fully confirmed end-to-end — see email_provider.ts)
 * AND a Firestore doc under `ownerReports/{dateId}` so the report exists even
 * if the email send fails silently.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';

import { adminFirestore, adminFieldValue } from '../test_accounts/admin_sdk';
import { sendEmailNotification } from '../notifications/email_provider';
import { NOTIFICATION_EMAIL_SECRETS } from '../notifications/notification_secrets';
import { loadStaffContext } from './staff_permissions';

const db = () => adminFirestore();

const REPORTED_EVENT_TYPES = [
  'provider_account_status_changed',
  'provider_capability_status_changed',
  'verification_document_status_changed',
] as const;

// Owner's own inbox by default — this report exists specifically because the
// owner asked to receive it. Override by writing
// system_settings/ownerReports.recipientEmail if a different inbox is wanted.
const DEFAULT_RECIPIENT_EMAIL = 'tolgaadindaar3535@gmail.com';

type AuditRow = {
  eventType: string;
  actorUid: string;
  providerId?: string;
  status?: string;
  categoryId?: string;
  docType?: string;
  reason?: string;
  isTestData: boolean;
  /** 'ofis_automation' for approvals the office made without a staff member. */
  actorType?: string;
  actorLabel?: string;
  note?: string;
};

type ActorTotals = {
  displayName: string;
  approved: number;
  rejected: number;
  suspended: number;
  capabilityApproved: number;
  capabilityRejected: number;
  docApproved: number;
  docRejected: number;
};

export async function resolveRecipientEmail(): Promise<string> {
  const snap = await db().collection('system_settings').doc('ownerReports').get();
  const configured = String(snap.data()?.recipientEmail ?? '').trim();
  return configured || DEFAULT_RECIPIENT_EMAIL;
}

async function resolveActorName(uid: string, cache: Map<string, string>): Promise<string> {
  if (cache.has(uid)) return cache.get(uid) as string;
  const snap = await db().collection('staff').doc(uid).get();
  const name = String(snap.data()?.displayName ?? '').trim() || uid;
  cache.set(uid, name);
  return name;
}

async function resolveProviderName(uid: string, cache: Map<string, string>): Promise<string> {
  if (cache.has(uid)) return cache.get(uid) as string;
  const snap = await db().collection('users').doc(uid).get();
  const name = String(snap.data()?.fullName ?? '').trim() || uid;
  cache.set(uid, name);
  return name;
}

function emptyTotals(displayName: string): ActorTotals {
  return {
    displayName,
    approved: 0,
    rejected: 0,
    suspended: 0,
    capabilityApproved: 0,
    capabilityRejected: 0,
    docApproved: 0,
    docRejected: 0,
  };
}

/** Pure tally step, factored out so the counting rules are unit-testable
 * without a live Firestore (see agent_activity_report.test.ts). */
export function applyRowToTotals(totals: ActorTotals, row: AuditRow): void {
  if (row.eventType === 'provider_account_status_changed') {
    if (row.status === 'approved') totals.approved += 1;
    else if (row.status === 'rejected') totals.rejected += 1;
    else if (row.status === 'suspended') totals.suspended += 1;
  } else if (row.eventType === 'provider_capability_status_changed') {
    if (row.status === 'approved') totals.capabilityApproved += 1;
    else if (row.status === 'rejected') totals.capabilityRejected += 1;
  } else if (row.eventType === 'verification_document_status_changed') {
    if (row.status === 'approved') totals.docApproved += 1;
    else if (row.status === 'rejected') totals.docRejected += 1;
  }
}

/** Sandbox/test-account rows never belong in a report about real business
 * activity — factored out so the exclusion rule itself is unit-testable. */
export function filterRealRows(rows: AuditRow[]): AuditRow[] {
  return rows.filter((row) => !row.isTestData && row.actorUid);
}

/** Office (Ofis İK) approvals get their own line, apart from the staff summary. */
export function officeSummaryLine(rows: AuditRow[]): string | null {
  const office = rows.filter((row) => row.actorType === 'ofis_automation');
  if (office.length === 0) return null;
  const totals = emptyTotals(office[0].actorLabel ?? 'Ofis İK');
  for (const row of office) applyRowToTotals(totals, row);
  return (
    `OFİS ONAYLARI (otomatik, ${totals.displayName}): ${totals.approved} usta onayı` +
    ` | kategori belgesi: ${totals.capabilityApproved} | evrak: ${totals.docApproved}`
  );
}

export async function buildAgentActivityReport(
  rangeStart: Date,
  rangeEnd: Date,
): Promise<{ subject: string; body: string; totalEvents: number }> {
  const snap = await db()
    .collection('adminAuditEvents')
    .where('eventType', 'in', REPORTED_EVENT_TYPES as unknown as string[])
    .where('serverTimestamp', '>=', Timestamp.fromDate(rangeStart))
    .where('serverTimestamp', '<', Timestamp.fromDate(rangeEnd))
    .limit(500)
    .get();

  const rows: AuditRow[] = snap.docs
    .map((doc) => {
      const d = doc.data() as Record<string, unknown>;
      return {
        eventType: String(d.eventType ?? ''),
        actorUid: String(d.actorUid ?? ''),
        providerId: d.providerId ? String(d.providerId) : undefined,
        status: d.status ? String(d.status) : undefined,
        categoryId: d.categoryId ? String(d.categoryId) : undefined,
        docType: d.docType ? String(d.docType) : undefined,
        reason: d.reason ? String(d.reason) : undefined,
        isTestData: d.isTestData === true,
        actorType: d.actorType ? String(d.actorType) : undefined,
        actorLabel: d.actorLabel ? String(d.actorLabel) : undefined,
        note: d.note ? String(d.note) : undefined,
      };
    });

  // Sandbox/test-account actions never belong in a report about real
  // business activity (see .claude/instructions/testing-acceptance.md /
  // TEST_DATA_POLICY.md — test data must stay out of real reporting).
  const realRows = filterRealRows(rows);

  const actorCache = new Map<string, string>();
  const providerCache = new Map<string, string>();
  const totalsByActor = new Map<string, ActorTotals>();
  const detailLines: string[] = [];

  for (const row of realRows) {
    const isOffice = row.actorType === 'ofis_automation';
    const actorName = isOffice
      ? (row.actorLabel ?? 'Ofis İK')
      : await resolveActorName(row.actorUid, actorCache);
    if (!isOffice) {
      const totals = totalsByActor.get(row.actorUid) ?? emptyTotals(actorName);
      applyRowToTotals(totals, row);
      totalsByActor.set(row.actorUid, totals);
    }

    const providerName = row.providerId
      ? await resolveProviderName(row.providerId, providerCache)
      : null;

    if (row.eventType === 'provider_account_status_changed') {
      detailLines.push(
        `  • ${actorName} → usta "${providerName ?? row.providerId}" — ${row.status ?? '?'}` +
          (row.reason ? ` (gerekçe: ${row.reason})` : '') +
          (isOffice && row.note ? ` (not: ${row.note})` : ''),
      );
    } else if (row.eventType === 'provider_capability_status_changed') {
      detailLines.push(
        `  • ${actorName} → "${providerName ?? row.providerId}" kategori belgesi (${row.categoryId ?? '?'}) — ${row.status ?? '?'}`,
      );
    } else if (row.eventType === 'verification_document_status_changed') {
      detailLines.push(
        `  • ${actorName} → "${providerName ?? row.providerId}" belgesi (${row.docType ?? '?'}) — ${row.status ?? '?'}`,
      );
    }
  }

  const dateLabel = rangeStart.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
  const lines: string[] = [];
  lines.push(`Cleanza Günlük Operasyon Raporu — ${dateLabel}`);
  lines.push('');

  const officeLine = officeSummaryLine(realRows);
  if (officeLine) {
    lines.push(officeLine);
    lines.push('');
  }

  if (totalsByActor.size === 0) {
    lines.push('Bugün hiçbir personel tarafından usta onay/reddet/belge işlemi yapılmadı.');
  } else {
    lines.push('PERSONEL ÖZETİ');
    for (const totals of totalsByActor.values()) {
      lines.push(
        `- ${totals.displayName}: ${totals.approved} onay, ${totals.rejected} red, ${totals.suspended} askıya alma` +
          ` | kategori belgesi: ${totals.capabilityApproved} onay / ${totals.capabilityRejected} red` +
          ` | evrak: ${totals.docApproved} onay / ${totals.docRejected} red`,
      );
    }
  }
  if (detailLines.length > 0) {
    lines.push('');
    lines.push('DETAY');
    lines.push(...detailLines);
  }

  lines.push('');
  lines.push('Bu rapor adminAuditEvents koleksiyonundan otomatik oluşturulmuştur.');

  return {
    subject: `Cleanza Günlük Operasyon Raporu — ${dateLabel}`,
    body: lines.join('\n'),
    totalEvents: rows.length,
  };
}

export async function sendAgentActivityReportCore(
  rangeStart: Date,
  rangeEnd: Date,
): Promise<{ emailStatus: string; totalEvents: number; reportId: string }> {
  const { subject, body, totalEvents } = await buildAgentActivityReport(rangeStart, rangeEnd);
  const recipientEmail = await resolveRecipientEmail();

  const emailResult = await sendEmailNotification({
    toEmail: recipientEmail,
    subject,
    body,
  });

  const reportId = rangeStart.toISOString().slice(0, 10);
  await db()
    .collection('ownerReports')
    .doc(reportId)
    .set({
      subject,
      body,
      totalEvents,
      recipientEmail,
      emailStatus: emailResult.status,
      emailError: emailResult.errorMessage ?? null,
      rangeStart: Timestamp.fromDate(rangeStart),
      rangeEnd: Timestamp.fromDate(rangeEnd),
      createdAt: adminFieldValue().serverTimestamp(),
    });

  console.log('OWNER_AGENT_ACTIVITY_REPORT_SENT', {
    reportId,
    totalEvents,
    emailStatus: emailResult.status,
    recipientEmail,
  });

  return { emailStatus: emailResult.status, totalEvents, reportId };
}

/**
 * Runs once a day covering the previous 24h (Europe/Istanbul). 21:00 is after
 * Funda's typical working hours so the report reflects a full day's work.
 */
export const sendDailyAgentActivityReport = onSchedule(
  { schedule: '0 21 * * *', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_EMAIL_SECRETS] },
  async () => {
    const rangeEnd = new Date();
    const rangeStart = new Date(rangeEnd.getTime() - 24 * 60 * 60 * 1000);
    await sendAgentActivityReportCore(rangeStart, rangeEnd);
  },
);

/**
 * Manual trigger for testing/on-demand use — owner-only (protected super
 * admin), since this can email the owner's own inbox on request.
 */
export const sendAgentActivityReportNow = onCall(
  { region: 'us-central1', secrets: [...NOTIFICATION_EMAIL_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    if (!ctx.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Bu işlem yalnızca kurucu hesap için.');
    }
    const rangeEnd = new Date();
    const rangeStart = new Date(rangeEnd.getTime() - 24 * 60 * 60 * 1000);
    return sendAgentActivityReportCore(rangeStart, rangeEnd);
  },
);
