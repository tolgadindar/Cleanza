/**
 * Silent-failure watchdog (2026-10-04). Two things went wrong without anybody
 * noticing: the e-mail channel was dead in production for weeks, and a paid
 * order was invisible to staff. This scheduled check looks for the symptoms
 * every 30 minutes and tells staff (in-app + push) once per day per problem.
 *
 * It only reads and alerts - it never changes payments or jobs. Fixing a stuck
 * payment is the staff "iyzico'dan yeniden doğrula" action (reconcileIyzicoPayment).
 */
import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { checkEmailConfigPresence } from '../notifications/email_provider';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffAlert } from '../notifications/notification_triggers_helpers';
import { isSmsConfigured } from '../notifications/sms_provider';

const db = () => admin.firestore();

/** A payment that has been waiting on the customer/iyzico this long needs a human look. */
export const STUCK_PAYMENT_MINUTES = 45;

const PENDING_STATES = new Set(['awaiting_customer_payment', 'verification_pending', 'initialization_pending']);
const PAID_STATES = new Set(['paid_held', 'provider_release_approved']);

export type HealthPayment = {
  id: string;
  state: string;
  updatedAtMs: number | null;
  isTestData: boolean;
  jobIsPaid: boolean | null;
};

export type HealthProblem = { key: string; title: string; body: string };

/** Pure: turns a snapshot of the system into the list of problems worth alerting on. */
export function evaluateSystemHealth(input: {
  nowMs: number;
  payments: HealthPayment[];
  emailConfigured: boolean;
  /** Why e-mail is not configured (e.g. EMAIL_PROVIDER_not_smtp); a code, never a secret value. */
  emailMissingReason?: string;
  smsConfigured: boolean;
}): HealthProblem[] {
  const problems: HealthProblem[] = [];
  const real = input.payments.filter((p) => !p.isTestData);

  const stuck = real.filter(
    (p) =>
      PENDING_STATES.has(p.state) &&
      p.updatedAtMs !== null &&
      input.nowMs - p.updatedAtMs > STUCK_PAYMENT_MINUTES * 60 * 1000,
  );
  if (stuck.length > 0) {
    problems.push({
      key: 'payments_stuck',
      title: 'Bekleyen ödeme var',
      body:
        `${stuck.length} ödeme ${STUCK_PAYMENT_MINUTES} dakikadan uzun süredir tamamlanmadı. ` +
        "Müşteri ödeme yaptıysa CRM > Ödemeler'de \"iyzico'dan yeniden doğrula\" ile kontrol edin.",
    });
  }

  const unlinked = real.filter((p) => PAID_STATES.has(p.state) && p.jobIsPaid === false);
  if (unlinked.length > 0) {
    problems.push({
      key: 'paid_job_not_marked',
      title: 'Ödenmiş ama iş güncellenmemiş',
      body:
        `${unlinked.length} ödeme alınmış görünüyor ama işi "ödendi" değil. ` +
        "CRM > Ödemeler'den yeniden doğrulayın, iş otomatik düzelir.",
    });
  }

  if (!input.emailConfigured) {
    problems.push({
      key: 'email_channel_down',
      title: 'E-posta kanalı kapalı',
      body:
        'E-posta gönderimi yapılandırılmamış, hiçbir e-posta gitmiyor. ' +
        (input.emailMissingReason ? `Neden: ${emailReasonText(input.emailMissingReason)} ` : '') +
        'Firebase gizli anahtarlarını (SMTP ayarları) kontrol edin.',
    });
  }
  if (!input.smsConfigured) {
    problems.push({
      key: 'sms_channel_down',
      title: 'SMS kanalı kapalı',
      body: 'SMS gönderimi yapılandırılmamış. Giriş doğrulama kodları ve SMS bildirimleri gitmeyebilir.',
    });
  }
  return problems;
}

/** Plain-language cause for the codes checkEmailConfigPresence() returns. */
export function emailReasonText(reason: string): string {
  switch (reason) {
    case 'EMAIL_PROVIDER_missing':
      return 'EMAIL_PROVIDER tanımlı değil (değeri "smtp" olmalı).';
    case 'EMAIL_PROVIDER_not_smtp':
      return 'EMAIL_PROVIDER değeri "smtp" değil (olması gereken: smtp).';
    case 'SMTP_HOST_missing':
      return 'SMTP_HOST eksik.';
    case 'SMTP_USER_missing':
      return 'SMTP_USER eksik.';
    case 'SMTP_PASS_missing':
      return 'SMTP_PASS eksik.';
    case 'EMAIL_FROM_missing':
      return 'EMAIL_FROM eksik.';
    default:
      return `${reason}.`;
  }
}

const millis = (value: unknown): number | null => {
  const ts = value as { toMillis?: () => number } | null | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
};

async function loadRecentPayments(): Promise<HealthPayment[]> {
  const since = admin.firestore.Timestamp.fromMillis(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const snap = await db().collection('payments').where('updatedAt', '>=', since).limit(300).get();
  const jobIds = [...new Set(snap.docs.map((d) => String(d.data().jobId ?? '')).filter(Boolean))];
  const jobSnaps = jobIds.length ? await db().getAll(...jobIds.map((id) => db().collection('jobs').doc(id))) : [];
  const jobPaid = new Map(jobSnaps.map((j) => [j.id, j.exists ? j.data()?.isPaid === true : null]));
  return snap.docs.map((d) => {
    const p = d.data();
    return {
      id: d.id,
      state: String(p.state ?? ''),
      updatedAtMs: millis(p.updatedAt),
      isTestData: p.isTestData === true,
      jobIsPaid: jobPaid.get(String(p.jobId ?? '')) ?? null,
    };
  });
}

export async function runSystemHealthCheck(nowMs = Date.now()): Promise<HealthProblem[]> {
  const email = checkEmailConfigPresence();
  const problems = evaluateSystemHealth({
    nowMs,
    payments: await loadRecentPayments(),
    emailConfigured: email.configured,
    emailMissingReason: email.missingReason,
    smsConfigured: isSmsConfigured(),
  });
  const day = new Date(nowMs).toISOString().slice(0, 10);
  for (const problem of problems) {
    // One alert per problem per day: the id is deterministic, notifyStaffAlert dedups on it.
    await notifyStaffAlert({
      dedupeKey: `health_${problem.key}_${day}`,
      title: problem.title,
      body: problem.body,
    }).catch((error) =>
      console.error('SYSTEM_HEALTH_ALERT_FAILED', {
        key: problem.key,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  console.log('SYSTEM_HEALTH_CHECKED', { problems: problems.map((p) => p.key) });
  return problems;
}

export const systemHealthMonitor = onSchedule(
  {
    schedule: 'every 30 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_CHANNEL_SECRETS],
  },
  async () => {
    await runSystemHealthCheck();
  },
);
