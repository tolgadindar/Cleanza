import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { CallableRequest, onCall } from 'firebase-functions/v2/https';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';

const db = () => admin.firestore();

type Json = Record<string, unknown>;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function isCustomer(user: Json): boolean {
  const roles = Array.isArray(user.roles) ? (user.roles as unknown[]) : [];
  return user.isCustomer === true || user.userType === 'customer' || roles.includes('customer');
}

type Tier = { key: string; afterHours: number; title: string; body: string; smsBody: string };

const CUSTOMER_SITE = 'https://www.cleanza.com.tr';

// Minimum spacing between two reminders to the same customer, regardless of
// how many tier thresholds are simultaneously overdue — prevents the
// back-to-back h1/d1/d3 cascade that hit real people on 2026-10-11.
const MIN_HOURS_BETWEEN_REMINDERS = 20;

const TIERS: Tier[] = [
  {
    key: 'h1',
    afterHours: 1,
    title: 'İlk işinizi oluşturmaya ne dersiniz?',
    body:
      'Cleanza\'da hesabınız hazır! İhtiyacınızı birkaç adımda anlatın, ' +
      'doğrulanmış ustalar size teklif versin.',
    smsBody: `Cleanza: Hesabınız hazır. İlk iş talebinizi oluşturun: ${CUSTOMER_SITE}`,
  },
  {
    key: 'd1',
    afterHours: 24,
    title: 'Hâlâ bir iş talebi oluşturmadınız',
    body: 'Temizlik, tesisat, elektrik... hangi iş olursa olsun, birkaç dakikada talep oluşturup teklifleri karşılaştırabilirsiniz.',
    smsBody: `Cleanza: Birkaç dakikada iş talebi oluşturun, teklifleri karşılaştırın: ${CUSTOMER_SITE}`,
  },
  {
    key: 'd3',
    afterHours: 72,
    title: 'Size nasıl yardımcı olabiliriz?',
    body: 'Cleanza\'da iş kayıtlıdır, ödeme iş bitene kadar güvencededir. Aklınıza takılan bir şey varsa bu bildirime dokunup bize ulaşabilirsiniz.',
    smsBody: `Cleanza: Sorunuz mu var? Yardımcı olalım: ${CUSTOMER_SITE}`,
  },
  // 2026-10-12 (owner: "unutmasın ama zorbalık yapma"): tek bir son
  // hatırlatma, d3'ten dört gün sonra, sonra tamamen sessiz — h1/d1/d3 üç
  // mesajı bir haftaya yaymak yerine son bir kapanış dokunuşu.
  {
    key: 'd7',
    afterHours: 168,
    title: 'Hâlâ buradayız',
    body: 'Bir ihtiyacınız olduğunda Cleanza\'dayız — istediğiniz zaman birkaç dakikada iş talebi oluşturabilirsiniz.',
    smsBody: `Cleanza: İhtiyacınız olduğunda buradayız: ${CUSTOMER_SITE}`,
  },
];

/**
 * Finds customers who signed up but never created a single job, and nags
 * them on an escalating schedule — same gap the provider-onboarding nurture
 * (provider_onboarding_nurture.ts) closed for ustas, now closed for
 * customers too (owner decision 2026-10-10). Push+SMS+email only for now
 * (no outbound call tier) — add one later the same way the provider flow
 * does if it's worth it. Stops automatically once the customer creates
 * their first job (checked fresh on every run, not cached).
 */
async function runCustomerOnboardingNurture(onlyCustomerId?: string): Promise<{ checked: number; sent: number }> {
  const snapshot = onlyCustomerId
    ? await db().collection('users').doc(onlyCustomerId).get().then((snap) => ({
        docs: snap.exists ? [snap] : [],
      }))
    : await db().collection('users').where('userType', '==', 'customer').limit(300).get();

  const now = Date.now();
  let sent = 0;

  for (const doc of snapshot.docs) {
    const user = doc.data() as Json;
    if (!isCustomer(user)) continue;

    const createdAt = user.createdAt as admin.firestore.Timestamp | undefined;
    const createdAtMs = createdAt?.toMillis?.();
    if (!createdAtMs) continue;
    const hoursElapsed = (now - createdAtMs) / (1000 * 60 * 60);
    // Guards against the 2026-10-11 incident: a backlog of long-stale
    // accounts all matched every tier at once on first run, cascading
    // through h1->d1->d3 within hours and flooding real people. This
    // feature is for nurturing NEW signups, not retroactively contacting
    // old ones — skip anyone past the last tier's window.
    if (hoursElapsed > TIERS[TIERS.length - 1].afterHours + 24) continue;

    const sentTiers = new Set<string>((user.onboardingReminderTiersSent as string[] | undefined) ?? []);
    const nextTier = TIERS.find((t) => hoursElapsed >= t.afterHours && !sentTiers.has(t.key));
    if (!nextTier) continue;

    const lastSentAt = user.lastOnboardingReminderAt as admin.firestore.Timestamp | undefined;
    const lastSentMs = lastSentAt?.toMillis?.();
    if (lastSentMs && (now - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS) continue;

    // Checked fresh (not cached on the user doc) — a customer could create
    // their first job between two cron ticks, and we must not nag them
    // right after.
    const jobsSnap = await db().collection('jobs').where('customerId', '==', doc.id).limit(1).get();
    if (!jobsSnap.empty) continue;

    try {
      await createNotificationForUser(
        doc.id,
        'customerOnboardingReminder',
        { title: nextTier.title, body: nextTier.body, actionRoute: '/home' },
        { smsOverride: nextTier.smsBody },
      );

      await doc.ref.set(
        {
          onboardingReminderTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
          lastOnboardingReminderAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      sent += 1;
      console.log('CUSTOMER_ONBOARDING_REMINDER_SENT', { customerId: doc.id, tier: nextTier.key });
    } catch (error) {
      console.error('CUSTOMER_ONBOARDING_REMINDER_FAILED', {
        customerId: doc.id,
        tier: nextTier.key,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  console.log('CUSTOMER_ONBOARDING_NURTURE_RUN_DONE', {
    checked: snapshot.docs.length,
    sent,
    onlyCustomerId: onlyCustomerId ?? null,
  });
  return { checked: snapshot.docs.length, sent };
}

export const customerOnboardingNurtureCron = onSchedule(
  { schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async () => {
    await runCustomerOnboardingNurture();
  },
);

export const adminRunCustomerOnboardingNurture = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async (request: CallableRequest<{ customerId?: string }>) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.force_closure');
    const customerId = text(request.data?.customerId) || undefined;
    const result = await runCustomerOnboardingNurture(customerId);
    return { ok: true, ...result };
  },
);
