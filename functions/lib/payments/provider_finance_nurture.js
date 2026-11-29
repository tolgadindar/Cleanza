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
exports.adminRunProviderFinanceNurture = exports.providerFinanceNurtureCron = void 0;
exports.isProviderApproved = isProviderApproved;
exports.runProviderFinanceNurture = runProviderFinanceNurture;
/**
 * Proactive multi-channel (push/SMS/AI-call) nurture for providers who are
 * approved but still haven't completed their IBAN/company finance profile —
 * owner mandate 2026-11-05: an usta missing this info can't submit offers
 * (see provider_offer_eligibility.ts's `finance-profile-incomplete` gate),
 * and the owner wants providers told proactively *why* this matters, not
 * just blocked silently at bid time.
 *
 * Mirrors provider_onboarding_nurture.ts's tiered escalation exactly (SMS at
 * 24h, AI call at 72h/168h, MIN_HOURS_BETWEEN_REMINDERS spacing) and its
 * launch-date scoping lesson from the 2026-10-11 incident: never
 * retroactively blast the existing backlog of already-approved providers.
 * Owner chose (2026-11-05, AskUserQuestion) "only providers approved from
 * here on" — the existing backlog is already visible to staff via CRM
 * (listAllProviderFinanceStatuses, already live — see
 * crm_expense_voucher_reviews_screen.dart) and gets the reactive
 * notifyFinanceProfileIncomplete trigger at checkout time; neither of those
 * is duplicated here.
 *
 * No suspend step: unlike the document-onboarding nurture, bidding is
 * already hard-blocked server-side the moment the profile is incomplete
 * (assertProviderCanSubmitOffer -> finance-profile-incomplete), so there is
 * nothing additional to enforce here beyond notifying.
 */
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const staff_permissions_1 = require("../admin/staff_permissions");
const provider_finance_private_1 = require("./provider_finance_private");
const db = () => admin.firestore();
function text(value) {
    return String(value ?? '').trim();
}
const PROVIDER_HOST = 'https://cleanza-app-35ca2.web.app';
// Same spacing guard as provider_onboarding_nurture.ts, same reason: never
// let two tiers (a call included) land back-to-back on a real person.
const MIN_HOURS_BETWEEN_REMINDERS = 20;
// Owner decision 2026-11-05 ("Sadece bundan sonra onaylanan ustalar"): scope
// to providers approved from this moment on — the existing approved backlog
// never gets a call/SMS cascade, exactly the 2026-10-11 lesson already
// encoded in provider_onboarding_nurture.ts. Set to the start of the day
// after this feature was authored so nothing already mid-approval on
// deploy day is accidentally swept in.
const FINANCE_NURTURE_LAUNCH_MS = Date.parse('2026-11-05T21:00:00Z');
const TIERS = [
    {
        key: 'finance_d1',
        afterHours: 24,
        title: 'IBAN ve şirket bilgilerinizi kaydedin',
        body: "Teklif verebilmek için önce Vergi Ayarları'ndan IBAN ve şirket/vergi " +
            'bilgilerinizi kaydetmelisiniz — bu bilgiler olmadan iş tamamlasanız da ödemeniz çıkamaz.',
        smsBody: `Cleanza: Teklif verebilmek için IBAN/şirket bilgilerinizi kaydedin: ${PROVIDER_HOST}`,
        call: false,
    },
    {
        key: 'finance_d3Call',
        afterHours: 72,
        title: 'Ödeme bilgilerinizi tamamlamanıza yardımcı olalım',
        body: 'IBAN ve şirket/vergi bilgileriniz hâlâ eksik. Ekibimiz sizi arayıp ' +
            'tamamlamanıza yardımcı olacak — bu bilgiler olmadan teklif veremezsiniz.',
        smsBody: `Cleanza: IBAN/şirket bilgilerinizi tamamlamanıza yardımcı olmak için sizi arıyoruz: ${PROVIDER_HOST}`,
        call: true,
    },
    {
        key: 'finance_d7Call',
        afterHours: 168,
        title: 'Ödeme bilgileriniz hâlâ eksik',
        body: 'Son bir hatırlatma: IBAN ve şirket/vergi bilgileriniz eksik olduğu için ' +
            'hâlâ teklif veremiyorsunuz. Sizi tekrar arıyoruz.',
        smsBody: `Cleanza: Ödeme bilgileriniz hâlâ eksik, sizi arıyoruz: ${PROVIDER_HOST}`,
        call: true,
    },
];
function isProviderApproved(user) {
    return user.isProviderApproved === true || text(user.providerStatus) === 'approved';
}
/**
 * Finds providers approved (after FINANCE_NURTURE_LAUNCH_MS) whose
 * providerFinancePrivate doc isn't self-reported-complete, and escalates:
 * day-1 SMS, day-3 AI call, day-7 AI call. Shared by the hourly cron and the
 * staff manual trigger — `onlyProviderId` scopes a run to one usta for
 * test/manual use, same convention as provider_onboarding_nurture.ts.
 */
async function runProviderFinanceNurture(onlyProviderId) {
    const snapshot = onlyProviderId
        ? await db()
            .collection('users')
            .doc(onlyProviderId)
            .get()
            .then((snap) => ({ docs: snap.exists ? [snap] : [] }))
        : await db()
            .collection('users')
            .where('userType', '==', 'provider')
            .where('isProviderApproved', '==', true)
            .limit(300)
            .get();
    const now = Date.now();
    let sent = 0;
    let checked = 0;
    for (const doc of snapshot.docs) {
        const user = doc.data();
        checked += 1;
        if (!isProviderApproved(user))
            continue;
        const approvedAt = user.approvedAt;
        const approvedAtMs = approvedAt?.toMillis?.();
        // No approvedAt, or approved before the launch cutoff — backlog, never
        // retroactively nagged (owner's explicit 2026-11-05 scope choice).
        if (!approvedAtMs || approvedAtMs < FINANCE_NURTURE_LAUNCH_MS)
            continue;
        const hoursElapsed = (now - approvedAtMs) / (1000 * 60 * 60);
        if (hoursElapsed > 24 * 30)
            continue; // stale lead — stop nagging forever
        const financeSnap = await db().collection('providerFinancePrivate').doc(doc.id).get();
        if ((0, provider_finance_private_1.isCompleteFinanceProfile)(financeSnap.data() ?? {}))
            continue; // done, nothing to nudge
        const sentTiers = new Set(user.financeNurtureTiersSent ?? []);
        const nextTier = TIERS.find((t) => hoursElapsed >= t.afterHours && !sentTiers.has(t.key) && (!t.call || (0, voice_outbound_satisfaction_call_1.isWithinIstanbulBusinessHours)()));
        if (!nextTier)
            continue;
        const lastSentAt = user.lastFinanceNurtureAt;
        const lastSentMs = lastSentAt?.toMillis?.();
        if (lastSentMs && (now - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS)
            continue;
        const providerName = text(user.firstName) || text(user.displayName) || 'Usta';
        try {
            await (0, notification_engine_1.createNotificationForUser)(doc.id, 'financeProfileIncomplete', { title: nextTier.title, body: nextTier.body, actionRoute: '/provider_home' }, { smsOverride: nextTier.smsBody, notificationId: `${doc.id}_financeProfileIncomplete_${nextTier.key}` });
            await doc.ref.set({
                financeNurtureTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
                lastFinanceNurtureAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
            if (nextTier.call) {
                const toNumber = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber);
                if (toNumber) {
                    void (0, voice_outbound_satisfaction_call_1.triggerProviderOnboardingCall)({
                        providerId: doc.id,
                        providerName,
                        toNumber,
                        missingDocumentsText: 'IBAN ve şirket/vergi bilgileri',
                    });
                }
            }
            sent += 1;
            console.log('PROVIDER_FINANCE_NURTURE_SENT', { providerId: doc.id, tier: nextTier.key });
        }
        catch (error) {
            console.error('PROVIDER_FINANCE_NURTURE_FAILED', {
                providerId: doc.id,
                tier: nextTier.key,
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }
    console.log('PROVIDER_FINANCE_NURTURE_RUN_DONE', { checked, sent, onlyProviderId: onlyProviderId ?? null });
    return { checked, sent };
}
exports.providerFinanceNurtureCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 60 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
}, async () => {
    await runProviderFinanceNurture();
});
/** Staff-only manual trigger — re-run/test without waiting for the cron. */
exports.adminRunProviderFinanceNurture = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const providerId = text(request.data?.providerId) || undefined;
    const result = await runProviderFinanceNurture(providerId);
    return { ok: true, ...result };
});
