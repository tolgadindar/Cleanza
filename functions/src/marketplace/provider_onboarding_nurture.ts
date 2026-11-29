import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { CallableRequest, onCall } from 'firebase-functions/v2/https';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import {
  ELEVENLABS_API_KEY,
  isWithinIstanbulBusinessHours,
  triggerProviderOnboardingCall,
} from '../support/voice_outbound_satisfaction_call';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';

const db = () => admin.firestore();

type Json = Record<string, unknown>;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

// Mirrors lib/core/services/provider_document_status.dart's
// ProviderDocumentType.alwaysRequired — canonical list lives there; this is
// the minimal server-side check needed to know whether to keep nagging
// (category-specific belge requirements aren't checked here, only the
// always-required three every usta needs regardless of specialty).
const ALWAYS_REQUIRED_DOCS: Array<{ id: string; label: string }> = [
  { id: 'identity_document', label: 'Kimlik Belgesi' },
  { id: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
  { id: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
];

function isProviderApproved(user: Json): boolean {
  const status = text(user.providerStatus);
  return (
    user.isProviderApproved === true ||
    status === 'approved' ||
    user.providerTier === 'approved' ||
    (user.canReceiveJobs === true && user.canSubmitOffers === true)
  );
}

function isProviderBlocked(user: Json): boolean {
  const status = text(user.providerStatus);
  return status === 'suspended' || status === 'rejected' || status === 'closed';
}

function missingRequiredDocs(user: Json): Array<{ id: string; label: string }> {
  const docs = (user.verificationDocuments as Json | undefined) ?? {};
  return ALWAYS_REQUIRED_DOCS.filter((d) => !docs[d.id]);
}

// Mirrors lib/models/user_model.dart's `needsProviderInterview` getter — a
// provider created via the phone-OTP quick-signup (provider_quick_signup_screen
// / provisionProviderSession) has no category/city at all until they complete
// ProviderInterviewScreen, which the post-login router already re-opens
// automatically next time they sign back in (canonical_post_auth_resolver.dart).
// Found 2026-10-11: this earlier stage wasn't checked here at all, so a
// quick-signup provider who never returned to finish the interview was both
// invisible in the CRM queue (separate fix) AND never nudged by this cron.
function missingInterview(user: Json): boolean {
  if (user.interviewCompleted === true) return false;
  const categories = user.serviceCategories as unknown[] | undefined;
  return !categories || categories.length === 0;
}

type MissingState = { needsInterview: boolean; missingDocsText: string };

type Tier = {
  key: string;
  afterHours: number;
  title: string;
  body: (state: MissingState) => string;
  smsBody: (state: MissingState) => string;
  call: boolean;
  /** Omit for all channels; restrict e.g. the gentle first tier to push-only. */
  channelAllowlist?: Array<'inApp' | 'email' | 'sms'>;
  /**
   * Only match providers created at/after this moment. Used solely by the
   * call-enabled tier below so turning the call on never retroactively fires
   * against the existing backlog of already-registered providers — exactly
   * the 2026-10-11 cascade this file already guards against via
   * MIN_HOURS_BETWEEN_REMINDERS. Omit for tiers that should apply to anyone.
   */
  minCreatedAtMs?: number;
};

const PROVIDER_HOST = 'https://cleanza-app-35ca2.web.app';

// Minimum spacing between two reminders to the same provider, regardless of
// how many tier thresholds are simultaneously overdue — prevents the
// back-to-back h1/d1/d3/d7 cascade (two calls included) that hit real
// people on 2026-10-11.
const MIN_HOURS_BETWEEN_REMINDERS = 20;

// Owner decision 2026-10-13: a full, explicit 8-day escalation — 1 day SMS,
// 3 day call, 7 day call, 8 day auto-suspend (see SUSPEND_AFTER_HOURS below).
// Scoped to providers who registered from this moment on — never the
// existing backlog, which is exactly what cascaded into back-to-back calls
// on 2026-10-11. Applies to every tier below AND the 8-day suspension.
const SCHEDULE_LAUNCH_MS = Date.parse('2026-10-13T15:57:45Z');

// Owner decision 2026-10-11: no contact in the first two days, then a
// graduated schedule. Revised 2026-10-12 ("unutmasın ama zorbalık yapma").
// Replaced 2026-10-13 (owner) with the explicit day-by-day spec below: 1 day
// SMS, 3 day call, 7 day call, then an 8-day auto-suspend of bidding if the
// provider still hasn't responded (see runProviderOnboardingNurture).
const TIERS: Tier[] = [
  {
    key: 'd1',
    afterHours: 24,
    title: 'Belgelerini yüklemeyi unutma',
    body: (s) =>
      s.needsInterview
        ? 'Cleanza hesabını oluşturdun! Uygulamayı açıp hizmet kategorini ve ' +
          'şehrini seçerek başvurunu tamamla — iş tekliflerini ancak bu ' +
          'adımdan sonra görebilirsin.'
        : `${s.missingDocsText} yükleyip ekibimizin başvurunu incelemesini ` +
          'sağla — iş tekliflerini ancak belgelerin onaylandıktan sonra görebilirsin.',
    smsBody: (s) =>
      s.needsInterview
        ? `Cleanza: Uygulamayı açıp kategori/şehir bilginizi girerek başvurunuzu tamamlayın: ${PROVIDER_HOST}`
        : `Cleanza: ${s.missingDocsText} yükleyin, başvurunuz incelensin: ${PROVIDER_HOST}`,
    call: false,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
  {
    key: 'd3Call',
    afterHours: 72,
    title: 'Başvurunuzu tamamlamanıza yardımcı olalım',
    body: (s) =>
      s.needsInterview
        ? 'Ekibimiz sizi arayıp hizmet kategorinizi ve şehrinizi seçmenize ' +
          'yardımcı olacak.'
        : `Ekibimiz sizi arayıp ${s.missingDocsText} yüklemenize yardımcı olacak.`,
    smsBody: (s) =>
      s.needsInterview
        ? `Cleanza: Başvurunuzu tamamlamanıza yardımcı olmak için sizi arıyoruz. Uygulamayı da açabilirsiniz: ${PROVIDER_HOST}`
        : `Cleanza: ${s.missingDocsText} yüklemenize yardımcı olmak için sizi arıyoruz: ${PROVIDER_HOST}`,
    call: true,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
  {
    key: 'd7Call',
    afterHours: 168,
    title: 'Başvurunuz hâlâ beklemede',
    body: (s) =>
      s.needsInterview
        ? 'Son bir hatırlatma: kategori ve şehir bilginizi girmeden başvurunuz ' +
          'tamamlanmıyor. Sizi tekrar arıyoruz.'
        : `Son bir hatırlatma: ${s.missingDocsText} hâlâ eksik. Sizi tekrar arıyoruz.`,
    smsBody: (s) =>
      s.needsInterview
        ? `Cleanza: Başvurunuz hâlâ beklemede, sizi arıyoruz. Kategori/şehir bilginizi de girebilirsiniz: ${PROVIDER_HOST}`
        : `Cleanza: Başvurunuz hâlâ beklemede, sizi arıyoruz. ${s.missingDocsText} eksik: ${PROVIDER_HOST}`,
    call: true,
    minCreatedAtMs: SCHEDULE_LAUNCH_MS,
  },
];

// Owner decision 2026-10-13: if a provider still hasn't responded 8 days
// after signup (no interview, or documents still missing), automatically
// stop them from submitting offers — `isActive: false` is the existing,
// canonical deactivation flag already checked by isActiveProvider()
// (provider_match_helpers.ts), which isEligibleNormalProvider /
// isEligibleDiscoveryProvider both depend on — so this reuses the real
// server-side bid gate (provider_offer_eligibility.ts) instead of inventing
// a parallel one. Scoped by minCreatedAtMs the same way as the call tiers:
// never retroactively deactivates the existing backlog.
const SUSPEND_AFTER_HOURS = 192;

/**
 * Finds providers stuck between "registered" and "approved" — either still
 * missing the category/city interview, or past that but missing the
 * always-required documents — and escalates: day 1 SMS, day 3 call, day 7
 * call, day 8 auto-suspend of bidding (owner spec, 2026-10-13). Immediate
 * contact at application time is handled elsewhere (createNotificationForUser
 * fires on the pending_review transition itself, see
 * notifyProviderApplicationStatus / onUserProviderStatusUpdated) — this cron
 * only covers the days-later escalation for providers who still haven't
 * responded. `onboardingReminderTiersSent` on the user doc prevents
 * re-sending a tier already delivered; `isActive` (once set false) prevents
 * re-suspending.
 *
 * Shared by the hourly cron and the staff-callable manual trigger below —
 * `onlyProviderId` scopes a run to one provider for that manual/test case;
 * omitted, it processes every eligible provider same as the cron.
 */
async function runProviderOnboardingNurture(onlyProviderId?: string): Promise<{ checked: number; sent: number }> {
  const snapshot = onlyProviderId
    ? await db().collection('users').doc(onlyProviderId).get().then((snap) => ({
        docs: snap.exists ? [snap] : [],
        size: snap.exists ? 1 : 0,
      }))
    : await db().collection('users').where('userType', '==', 'provider').limit(300).get();

  const now = Date.now();
  let sent = 0;

  for (const doc of snapshot.docs) {
      const user = doc.data() as Json;
      if (isProviderApproved(user) || isProviderBlocked(user)) continue;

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
      if (hoursElapsed > 24 * 30) continue;

      if (
        createdAtMs >= SCHEDULE_LAUNCH_MS &&
        hoursElapsed >= SUSPEND_AFTER_HOURS &&
        user.isActive !== false
      ) {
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

      const sentTiers = new Set<string>((user.onboardingReminderTiersSent as string[] | undefined) ?? []);
      const nextTier = TIERS.find(
        (t) =>
          hoursElapsed >= t.afterHours &&
          !sentTiers.has(t.key) &&
          (t.minCreatedAtMs === undefined || createdAtMs >= t.minCreatedAtMs) &&
          // A call-tier reached outside business hours is left unsent (not
          // consumed) so the next in-hours cron tick delivers it — the push/
          // SMS half of a call tier shouldn't fire hours before the call does.
          (!t.call || isWithinIstanbulBusinessHours()),
      );
      if (!nextTier) continue;

      const lastSentAt = user.lastOnboardingReminderAt as admin.firestore.Timestamp | undefined;
      const lastSentMs = lastSentAt?.toMillis?.();
      if (lastSentMs && (now - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS) continue;

      const missingText = missingDocs.map((d) => d.label).join(', ');
      const state: MissingState = { needsInterview, missingDocsText: missingText };
      const providerName = text(user.firstName) || text(user.displayName) || 'Usta';

      try {
        await createNotificationForUser(
          doc.id,
          'providerOnboardingReminder',
          {
            title: nextTier.title,
            body: nextTier.body(state),
            actionRoute: '/provider_home',
          },
          {
            smsOverride: nextTier.smsBody(state),
            channelAllowlist: nextTier.channelAllowlist,
          },
        );

        await doc.ref.set(
          {
            onboardingReminderTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
            lastOnboardingReminderAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        if (nextTier.call) {
          const toNumber = normalizePhoneE164(user.phoneNumberE164 ?? user.phoneNumber);
          if (toNumber) {
            void triggerProviderOnboardingCall({
              providerId: doc.id,
              providerName,
              toNumber,
              missingDocumentsText: missingText,
            });
          }
        }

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

  console.log('PROVIDER_ONBOARDING_NURTURE_RUN_DONE', {
    checked: snapshot.docs.length,
    sent,
    onlyProviderId: onlyProviderId ?? null,
  });
  return { checked: snapshot.docs.length, sent };
}

export const providerOnboardingNurtureCron = onSchedule(
  {
    schedule: 'every 60 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY],
  },
  async () => {
    await runProviderOnboardingNurture();
  },
);

/**
 * Staff-only manual trigger — lets CRM/ops re-run or test onboarding
 * reminders without waiting for the hourly cron tick. With `providerId`,
 * scopes to that one usta; omitted, runs the exact same full batch as the
 * cron. Ignores nothing about the tiering itself — still requires enough
 * hours to have elapsed since signup and still skips a tier already sent;
 * it only skips the wait for the next cron invocation.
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
