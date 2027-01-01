"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRunProviderOnboardingNurture = exports.providerOnboardingNurtureCron = void 0;
exports.pickNextTier = pickNextTier;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const voice_outbound_no_answer_1 = require("../support/voice_outbound_no_answer");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const staff_permissions_1 = require("../admin/staff_permissions");
const provider_outreach_1 = require("./provider_outreach");
const provider_outreach_policy_1 = require("./provider_outreach_policy");
const query_pages_1 = require("./query_pages");
const db = () => admin.firestore();
function text(value) {
    return String(value ?? '').trim();
}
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
const reminderBody = (s) => s.needsInterview
    ? 'Cleanza hesabını oluşturdun! Uygulamayı açıp hizmet kategorini ve ' +
        'şehrini seçerek başvurunu tamamla — iş tekliflerini ancak bu ' +
        'adımdan sonra görebilirsin.'
    : `${s.missingDocsText} yükleyip ekibimizin başvurunu incelemesini ` +
        'sağla — iş tekliflerini ancak belgelerin onaylandıktan sonra görebilirsin.';
const reminderSms = (s) => s.needsInterview
    ? `Cleanza: Uygulamayı açıp kategori/şehir bilginizi girerek başvurunuzu tamamlayın: ${PROVIDER_HOST}`
    : `Cleanza: ${s.missingDocsText} yükleyin, başvurunuz incelensin: ${PROVIDER_HOST}`;
// Written reminders only (push/email/SMS): day 1, 3 and 7. Phone calls are not
// tiers: they follow provider_outreach_policy.ts (owner, 2026-12-10). The
// d3Call/d7Call keys are kept so nobody who already got them gets them again;
// they no longer promise a call.
const TIERS = [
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
function pickNextTier(input) {
    const { createdAtMs, nowMs, sentTiers, lastSentMs } = input;
    const hoursElapsed = (nowMs - createdAtMs) / (1000 * 60 * 60);
    const inHours = (0, voice_outbound_satisfaction_call_1.isWithinIstanbulBusinessHours)(new Date(nowMs));
    const next = TIERS.find((t) => hoursElapsed >= t.afterHours &&
        !sentTiers.has(t.key) &&
        (t.minCreatedAtMs === undefined || createdAtMs >= t.minCreatedAtMs) &&
        (!t.businessHoursOnly || inHours));
    if (!next)
        return null;
    if (lastSentMs && (nowMs - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS)
        return null;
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
async function loadInstantCallFromMs(nowMs) {
    const ref = db().collection('system_settings').doc('providerOnboardingNurture');
    return db().runTransaction(async (tx) => {
        const stored = (await tx.get(ref)).data()?.instantCallFrom;
        if (stored?.toMillis)
            return stored.toMillis();
        tx.set(ref, { instantCallFrom: admin.firestore.Timestamp.fromMillis(nowMs) }, { merge: true });
        return nowMs;
    });
}
async function loadProviderDocs(nowMs, onlyProviderId) {
    const users = db().collection('users');
    if (onlyProviderId) {
        const snap = await users.doc(onlyProviderId).get();
        return snap.exists ? [snap] : [];
    }
    // Exactly the sign-ups this cron works on. All of them: a fixed limit would
    // skip the same ustas on every run.
    const recent = await (0, query_pages_1.readPages)(users
        .where('createdAt', '>=', admin.firestore.Timestamp.fromMillis(nowMs - provider_outreach_policy_1.ONBOARDING_MAX_AGE_MS))
        .orderBy('createdAt'));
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
async function runProviderOnboardingNurture(onlyProviderId) {
    const now = Date.now();
    const instantCallFromMs = await loadInstantCallFromMs(now);
    const docs = await loadProviderDocs(now, onlyProviderId);
    let manualCalls;
    let sent = 0;
    for (const doc of docs) {
        const user = doc.data();
        if ((0, provider_outreach_1.isProviderApproved)(user) || (0, provider_outreach_1.isProviderBlocked)(user))
            continue;
        // A second record of an usta who is active under another account.
        if (user.duplicateOfUid)
            continue;
        // "Beni aramayın" holds for every channel, not only for calls.
        if (user.outreachOptOut === true)
            continue;
        const needsInterview = (0, provider_outreach_1.missingInterview)(user);
        // Checking docs before the interview is even done would nag about the
        // wrong missing step — a quick-signup provider has no documents UI
        // until after they pick a category, so the interview gap always wins.
        const missingDocs = needsInterview ? [] : (0, provider_outreach_1.missingRequiredDocs)(user);
        if (!needsInterview && missingDocs.length === 0)
            continue; // nothing missing, staff review pending — different problem
        const createdAt = user.createdAt;
        const createdAtMs = createdAt?.toMillis?.();
        if (!createdAtMs)
            continue;
        const hoursElapsed = (now - createdAtMs) / (1000 * 60 * 60);
        // Don't nurture long-abandoned accounts (signed up before this feature
        // existed, or before the 2026-10-11 fixes) — one SMS five+ days late is
        // still fine, but a months-old dead lead should stay quiet forever.
        if (now - createdAtMs > provider_outreach_policy_1.ONBOARDING_MAX_AGE_MS)
            continue;
        // Somebody whose document was turned down did respond.
        const noResponse = needsInterview || !(0, provider_outreach_1.hasRejectedDoc)(user);
        if (noResponse && createdAtMs >= SCHEDULE_LAUNCH_MS && hoursElapsed >= SUSPEND_AFTER_HOURS && user.isActive !== false) {
            try {
                await doc.ref.set({
                    isActive: false,
                    offerSuspendedReason: 'onboarding_no_response_8d',
                    offerSuspendedAt: admin.firestore.FieldValue.serverTimestamp(),
                }, { merge: true });
                await (0, notification_engine_1.createNotificationForUser)(doc.id, 'providerOfferSuspended', {
                    title: 'Teklif verme geçici olarak durduruldu',
                    body: 'Başvurunuzu 8 gündür tamamlamadığınız için teklif verme özelliğiniz geçici ' +
                        'olarak durduruldu. Eksik belgelerinizi yükleyin, ekibimiz incelesin ve yeniden açalım.',
                    actionRoute: '/provider_home',
                });
                console.log('PROVIDER_ONBOARDING_OFFERS_SUSPENDED', { providerId: doc.id });
            }
            catch (error) {
                console.error('PROVIDER_ONBOARDING_SUSPEND_FAILED', {
                    providerId: doc.id,
                    message: error instanceof Error ? error.message : String(error),
                });
            }
        }
        // The team wrote or spoke to this usta itself (usta_follow_up.ts).
        const staffContactAt = user.staffContactAt?.toMillis?.() ?? 0;
        if (now - staffContactAt < MIN_HOURS_BETWEEN_REMINDERS * 3600000)
            continue;
        const lastSentAt = user.lastOnboardingReminderAt;
        const nextTier = pickNextTier({
            createdAtMs,
            nowMs: now,
            sentTiers: new Set(user.onboardingReminderTiersSent ?? []),
            lastSentMs: lastSentAt?.toMillis?.(),
        });
        if (nextTier) {
            const state = { needsInterview, missingDocsText: missingDocs.map((d) => d.label).join(', ') };
            try {
                await (0, notification_engine_1.createNotificationForUser)(doc.id, 'providerOnboardingReminder', { title: nextTier.title, body: nextTier.body(state), actionRoute: '/provider_home' }, { smsOverride: nextTier.smsBody(state), channelAllowlist: nextTier.channelAllowlist });
                await doc.ref.set({
                    onboardingReminderTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
                    lastOnboardingReminderAt: admin.firestore.FieldValue.serverTimestamp(),
                }, { merge: true });
                sent += 1;
                console.log('PROVIDER_ONBOARDING_REMINDER_SENT', { providerId: doc.id, tier: nextTier.key });
            }
            catch (error) {
                console.error('PROVIDER_ONBOARDING_REMINDER_FAILED', {
                    providerId: doc.id,
                    tier: nextTier.key,
                    message: error instanceof Error ? error.message : String(error),
                });
            }
        }
        // Owner 2026-12-09: "Gelen her usta anında aransın" — never the backlog.
        // 2026-12-26: Elif calls first again (the one-hour wait of 12-24 ended).
        if (createdAtMs >= instantCallFromMs && (0, provider_outreach_policy_1.isWithinOutreachWindow)(now)) {
            try {
                manualCalls ?? (manualCalls = await (0, provider_outreach_1.loadManualCalls)(now));
                const result = await (0, provider_outreach_1.requestProviderCall)({
                    providerId: doc.id,
                    reason: 'belge_eksik',
                    nowMs: now,
                    manualCalls,
                });
                if (result.called)
                    sent += 1;
            }
            catch (error) {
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
exports.providerOnboardingNurtureCron = (0, scheduler_1.onSchedule)({
    // 5 minutes so a call goes out soon after it falls due. A cron rather than a
    // sign-up trigger: it already handles "outside calling hours, call later".
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    timeoutSeconds: 300,
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
}, async () => {
    // Rides on this 5-minute cron: closes Elif calls whose result never came.
    await (0, voice_outbound_no_answer_1.sweepUnansweredOutboundCases)(Date.now()).catch((error) => console.error('VOICE_NO_ANSWER_SWEEP_FAILED', error instanceof Error ? error.message : String(error)));
    await runProviderOnboardingNurture();
});
/**
 * Staff-only manual trigger — lets CRM/ops re-run or test onboarding
 * reminders without waiting for the next cron tick. With `providerId`,
 * scopes to that one usta; omitted, runs the exact same full batch as the
 * cron. Ignores nothing about the tiering or the calling rules; it only skips
 * the wait for the next cron invocation.
 */
exports.adminRunProviderOnboardingNurture = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const providerId = text(request.data?.providerId) || undefined;
    const result = await runProviderOnboardingNurture(providerId);
    return { ok: true, ...result };
});
