import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { CallableRequest, onCall } from 'firebase-functions/v2/https';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { sweepUnansweredOutboundCases } from '../support/voice_outbound_no_answer';
import { ELEVENLABS_API_KEY, isWithinIstanbulBusinessHours } from '../support/voice_outbound_satisfaction_call';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import {
  hasRejectedDoc,
  isProviderApproved,
  isProviderBlocked,
  loadManualCalls,
  ManualCall,
  missingInterview,
  missingRequiredDocs,
  requestProviderCall,
} from './provider_outreach';
import { isWithinOutreachWindow, ONBOARDING_MAX_AGE_MS } from './provider_outreach_policy';
import { readPages } from './query_pages';

const db = () => admin.firestore();

type Json = Record<string, unknown>;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

type MissingState = { needsInterview: boolean; missingDocsText: string };

type Tier = {
  key: string;
  afterHours: number;
  title: string;
  body: (state: MissingState) => string;
  smsBody: (state: MissingState) => string;
  /** Held until 09:00-19:00 Istanbul. */
  businessHoursOnly?: boolean;
  /** Omit for all channels; restrict e.g. the gentle first tier to push-only. */
  channelAllowlist?: Array<'inApp' | 'email' | 'sms'>;
  /**
   * Only match providers created at/after this moment, so a new tier never
   * retroactively fires against the existing backlog of already-registered
   * providers — exactly the 2026-10-11 cascade this file already guards
   * against via MIN_HOURS_BETWEEN_REMINDERS.
   */
  minCreatedAtMs?: number;
};

const PROVIDER_HOST = 'https://cleanza-app-35ca2.web.app';

// Minimum spacing between two reminders to the same provider, regardless of
// how many tier thresholds are simultaneously overdue — prevents the
// back-to-back h1/d1/d3/d7 cascade (two calls included) that hit real
// people on 2026-10-11.
const MIN_HOURS_BETWEEN_REMINDERS = 20;

// Owner decision 2026-10-13: a full, explicit 8-day escalation ending in an
// auto-suspend (see SUSPEND_AFTER_HOURS below). Scoped to providers who
// registered from this moment on — never the existing backlog, which is
// exactly what cascaded into back-to-back calls on 2026-10-11. Applies to
// every tier below AND the 8-day suspension.
const SCHEDULE_LAUNCH_MS = Date.parse('2026-10-13T15:57:45Z');

const reminderBody = (s: MissingState) =>
  s.needsInterview
    ? 'Cleanza hesabını oluşturdun! Uygulamayı açıp hizmet kategorini ve ' +
      'şehrini seçerek başvurunu tamamla — iş tekliflerini ancak bu ' +
      'adımdan sonra görebilirsin.'
    : `${s.missingDocsText} yükleyip ekibimizin başvurunu incelemesini ` +
      'sağla — iş tekliflerini ancak belgelerin onaylandıktan sonra görebilirsin.';

const reminderSms = (s: MissingState) =>
  s.needsInterview
    ? `Cleanza: Uygulamayı açıp kategori/şehir bilginizi girerek başvurunuzu tamamlayın: ${PROVIDER_HOST}`
    : `Cleanza: ${s.missingDocsText} yükleyin, başvurunuz incelensin: ${PROVIDER_HOST}`;

// Written reminders only (push/email/SMS): day 1, 3 and 7. Phone calls are not
// tiers: they follow provider_outreach_policy.ts (owner, 2026-12-10). The
// d3Call/d7Call keys are kept so nobody who already got them gets them again;
// they no longer promise a call.
const TIERS: Tier[] = [
  {
    key: 'd1',
    afterHours: 24,
    title: 'Belgelerini yüklemeyi unutma',
    body: reminderBody,
    smsBody: reminderSms,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
  {
    key: 'd3Call',
    afterHours: 72,
    title: 'Başvurunuzu tamamlamanıza yardımcı olalım',
    body: reminderBody,
    smsBody: reminderSms,
    businessHoursOnly: true,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
  {
    key: 'd7Call',
    afterHours: 168,
    title: 'Başvurunuz hâlâ beklemede',
    body: reminderBody,
    smsBody: reminderSms,
    businessHoursOnly: true,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
];

/** Which written reminder (if any) a still-incomplete usta gets on this run. */
export function pickNextTier(input: {
  createdAtMs: number;
  nowMs: number;
  sentTiers: ReadonlySet<string>;
  lastSentMs?: number;
}): Tier | null {
  const { createdAtMs, nowMs, sentTiers, lastSentMs } = input;
  const hoursElapsed = (nowMs - createdAtMs) / (1000 * 60 * 60);
  const inHours = isWithinIstanbulBusinessHours(new Date(nowMs));
  const next = TIERS.find(
    (t) =>
      hoursElapsed >= t.afterHours &&
      !sentTiers.has(t.key) &&
      (t.minCreatedAtMs === undefined || createdAtMs >= t.minCreatedAtMs) &&
      (!t.businessHoursOnly || inHours),
  );
  if (!next) return null;
  if (lastSentMs && (nowMs - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS) return null;
  return next;
}

// Owner decision 2026-10-13: if a provider still hasn't responded 8 days
// after signup (no interview, or documents still missing), automatically
// stop them from submitting offers — `isActive: false` is the existing,
// canonical deactivation flag already checked by isActiveProvider()
// (provider_match_helpers.ts), which isEligibleNormalProvider /
// isEligibleDiscoveryProvider both depend on — so this reuses the real
// server-side bid gate (provider_offer_eligibility.ts) instead of inventing
// a parallel one. Scoped by SCHEDULE_LAUNCH_MS the same way as the tiers:
// never retroactively deactivates the existing backlog.
const SUSPEND_AFTER_HOURS = 192;

/**
 * The moment automatic application calls went live: written by the first run
 * after deploy, then fixed. Only later sign-ups are called by this cron; older
 * ones only when the office asks (providerOutreachAutomation).
 */
async function loadInstantCallFromMs(nowMs: number): Promise<number> {
  const ref = db().collection('system_settings').doc('providerOnboardingNurture');
  return db().runTransaction(async (tx) => {
    const stored = (await tx.get(ref)).data()?.instantCallFrom as admin.firestore.Timestamp | undefined;
    if (stored?.toMillis) return stored.toMillis();
    tx.set(ref, { instantCallFrom: admin.firestore.Timestamp.fromMillis(nowMs) }, { merge: true });
    return nowMs;
  });
}

async function loadProviderDocs(nowMs: number, onlyProviderId?: string) {
  const users = db().collection('users');
  if (onlyProviderId) {
    const snap = await users.doc(onlyProviderId).get();
    return snap.exists ? [snap] : [];
  }
  // Exactly the sign-ups this cron works on. All of them: a fixed limit would
  // skip the same ustas on every run.
  const recent = await readPages(
    users
      .where('createdAt', '>=', admin.firestore.Timestamp.fromMillis(nowMs - ONBOARDING_MAX_AGE_MS))
      .orderBy('createdAt'),
  );
  return recent.filter((d) => d.data().userType === 'provider');
}

/**
 * Finds providers stuck between "registered" and "approved" — either still
 * missing the category/city interview, or past that but missing the
 * always-required documents — and:
 *   - phones new sign-ups as the calling rules allow (Elif first, then at most
 *     three more times; provider_outreach_policy.ts),
 *   - sends written reminders on day 1, 3 and 7,
 *   - suspends bidding on day 8 (owner spec, 2026-10-13).
 * `onboardingReminderTiersSent` on the user doc prevents re-sending a reminder;
 * `isActive` (once set false) prevents re-suspending.
 *
 * Shared by the 5-minute cron and the staff-callable manual trigger below —
 * `onlyProviderId` scopes a run to one provider for that manual/test case;
 * omitted, it processes every eligible provider same as the cron.
 */
async function runProviderOnboardingNurture(onlyProviderId?: string): Promise<{ checked: number; sent: number }> {
  const now = Date.now();
  const instantCallFromMs = await loadInstantCallFromMs(now);
  const docs = await loadProviderDocs(now, onlyProviderId);
  let manualCalls: ManualCall[] | undefined;
  let sent = 0;

  for (const doc of docs) {
    const user = doc.data() as Json;
    if (isProviderApproved(user) || isProviderBlocked(user)) continue;
    // A second record of an usta who is active under another account.
    if (user.duplicateOfUid) continue;
    // "Beni aramayın" holds for every channel, not only for calls.
    if (user.outreachOptOut === true) continue;

    const needsInterview = missingInterview(user);
    // Checking docs before the interview is even done would nag about the
    // wrong missing step — a quick-signup provider has no documents UI
    // until after they pick a category, so the interview gap always wins.
    const missingDocs = needsInterview ? [] : missingRequiredDocs(user);
    if (!needsInterview && missingDocs.length === 0) continue; // nothing missing, staff review pending — different problem

    const createdAt = user.createdAt as admin.firestore.Timestamp | undefined;
    const createdAtMs = createdAt?.toMillis?.();
    if (!createdAtMs) continue;
    const hoursElapsed = (now - createdAtMs) / (1000 * 60 * 60);
    // Don't nurture long-abandoned accounts (signed up before this feature
    // existed, or before the 2026-10-11 fixes) — one SMS five+ days late is
    // still fine, but a months-old dead lead should stay quiet forever.
    if (now - createdAtMs > ONBOARDING_MAX_AGE_MS) continue;

    // Somebody whose document was turned down did respond.
    const noResponse = needsInterview || !hasRejectedDoc(user);
    if (noResponse && createdAtMs >= SCHEDULE_LAUNCH_MS && hoursElapsed >= SUSPEND_AFTER_HOURS && user.isActive !== false) {
      try {
        await doc.ref.set(
          {
            isActive: false,
            offerSuspendedReason: 'onboarding_no_response_8d',
            offerSuspendedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        await createNotificationForUser(doc.id, 'providerOfferSuspended', {
          title: 'Teklif verme geçici olarak durduruldu',
          body:
            'Başvurunuzu 8 gündür tamamlamadığınız için teklif verme özelliğiniz geçici ' +
            'olarak durduruldu. Eksik belgelerinizi yükleyin, ekibimiz incelesin ve yeniden açalım.',
          actionRoute: '/provider_home',
        });
        console.log('PROVIDER_ONBOARDING_OFFERS_SUSPENDED', { providerId: doc.id });
      } catch (error) {
        console.error('PROVIDER_ONBOARDING_SUSPEND_FAILED', {
          providerId: doc.id,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // The team wrote or spoke to this usta itself (usta_follow_up.ts).
    const staffContactAt = (user.staffContactAt as admin.firestore.Timestamp | undefined)?.toMillis?.() ?? 0;
    if (now - staffContactAt < MIN_HOURS_BETWEEN_REMINDERS * 3600_000) continue;

    const lastSentAt = user.lastOnboardingReminderAt as admin.firestore.Timestamp | undefined;
    const nextTier = pickNextTier({
      createdAtMs,
      nowMs: now,
      sentTiers: new Set<string>((user.onboardingReminderTiersSent as string[] | undefined) ?? []),
      lastSentMs: lastSentAt?.toMillis?.(),
    });
    if (nextTier) {
      const state: MissingState = { needsInterview, missingDocsText: missingDocs.map((d) => d.label).join(', ') };
      try {
        await createNotificationForUser(
          doc.id,
          'providerOnboardingReminder',
          { title: nextTier.title, body: nextTier.body(state), actionRoute: '/provider_home' },
          { smsOverride: nextTier.smsBody(state), channelAllowlist: nextTier.channelAllowlist },
        );
        await doc.ref.set(
          {
            onboardingReminderTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
            lastOnboardingReminderAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        sent += 1;
        console.log('PROVIDER_ONBOARDING_REMINDER_SENT', { providerId: doc.id, tier: nextTier.key });
      } catch (error) {
        console.error('PROVIDER_ONBOARDING_REMINDER_FAILED', {
          providerId: doc.id,
          tier: nextTier.key,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Owner 2026-12-09: "Gelen her usta anında aransın" — never the backlog.
    // 2026-12-26: Elif calls first again (the one-hour wait of 12-24 ended).
    if (createdAtMs >= instantCallFromMs && isWithinOutreachWindow(now)) {
      try {
        manualCalls ??= await loadManualCalls(now);
        const result = await requestProviderCall({
          providerId: doc.id,
          reason: 'belge_eksik',
          nowMs: now,
          manualCalls,
        });
        if (result.called) sent += 1;
      } catch (error) {
        console.error('PROVIDER_ONBOARDING_CALL_FAILED', {
          providerId: doc.id,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  console.log('PROVIDER_ONBOARDING_NURTURE_RUN_DONE', {
    checked: docs.length,
    sent,
    onlyProviderId: onlyProviderId ?? null,
  });
  return { checked: docs.length, sent };
}

export const providerOnboardingNurtureCron = onSchedule(
  {
    // 5 minutes so a call goes out soon after it falls due. A cron rather than a
    // sign-up trigger: it already handles "outside calling hours, call later".
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    timeoutSeconds: 300,
    secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY],
  },
  async () => {
    // Rides on this 5-minute cron: closes Elif calls whose result never came.
    await sweepUnansweredOutboundCases(Date.now()).catch((error) =>
      console.error('VOICE_NO_ANSWER_SWEEP_FAILED', error instanceof Error ? error.message : String(error)),
    );
    await runProviderOnboardingNurture();
  },
);

/**
 * Staff-only manual trigger — lets CRM/ops re-run or test onboarding
 * reminders without waiting for the next cron tick. With `providerId`,
 * scopes to that one usta; omitted, runs the exact same full batch as the
 * cron. Ignores nothing about the tiering or the calling rules; it only skips
 * the wait for the next cron invocation.
 */
export const adminRunProviderOnboardingNurture = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY] },
  async (request: CallableRequest<{ providerId?: string }>) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.force_closure');

    const providerId = text(request.data?.providerId) || undefined;
    const result = await runProviderOnboardingNurture(providerId);
    return { ok: true, ...result };
  },
);
