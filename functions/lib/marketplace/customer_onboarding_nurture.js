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
exports.adminRunCustomerOnboardingNurture = exports.customerOnboardingNurtureCron = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_permissions_1 = require("../admin/staff_permissions");
const db = () => admin.firestore();
function text(value) {
    return String(value ?? '').trim();
}
function isCustomer(user) {
    const roles = Array.isArray(user.roles) ? user.roles : [];
    return user.isCustomer === true || user.userType === 'customer' || roles.includes('customer');
}
const CUSTOMER_SITE = 'https://www.cleanza.com.tr';
// Minimum spacing between two reminders to the same customer, regardless of
// how many tier thresholds are simultaneously overdue — prevents the
// back-to-back h1/d1/d3 cascade that hit real people on 2026-10-11.
const MIN_HOURS_BETWEEN_REMINDERS = 20;
const TIERS = [
    {
        key: 'h1',
        afterHours: 1,
        title: 'İlk işinizi oluşturmaya ne dersiniz?',
        body: 'Cleanza\'da hesabınız hazır! İhtiyacınızı birkaç adımda anlatın, ' +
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
async function runCustomerOnboardingNurture(onlyCustomerId) {
    const snapshot = onlyCustomerId
        ? await db().collection('users').doc(onlyCustomerId).get().then((snap) => ({
            docs: snap.exists ? [snap] : [],
        }))
        : await db().collection('users').where('userType', '==', 'customer').limit(300).get();
    const now = Date.now();
    let sent = 0;
    for (const doc of snapshot.docs) {
        const user = doc.data();
        if (!isCustomer(user))
            continue;
        const createdAt = user.createdAt;
        const createdAtMs = createdAt?.toMillis?.();
        if (!createdAtMs)
            continue;
        const hoursElapsed = (now - createdAtMs) / (1000 * 60 * 60);
        // Guards against the 2026-10-11 incident: a backlog of long-stale
        // accounts all matched every tier at once on first run, cascading
        // through h1->d1->d3 within hours and flooding real people. This
        // feature is for nurturing NEW signups, not retroactively contacting
        // old ones — skip anyone past the last tier's window.
        if (hoursElapsed > TIERS[TIERS.length - 1].afterHours + 24)
            continue;
        const sentTiers = new Set(user.onboardingReminderTiersSent ?? []);
        const nextTier = TIERS.find((t) => hoursElapsed >= t.afterHours && !sentTiers.has(t.key));
        if (!nextTier)
            continue;
        const lastSentAt = user.lastOnboardingReminderAt;
        const lastSentMs = lastSentAt?.toMillis?.();
        if (lastSentMs && (now - lastSentMs) / (1000 * 60 * 60) < MIN_HOURS_BETWEEN_REMINDERS)
            continue;
        // Checked fresh (not cached on the user doc) — a customer could create
        // their first job between two cron ticks, and we must not nag them
        // right after.
        const jobsSnap = await db().collection('jobs').where('customerId', '==', doc.id).limit(1).get();
        if (!jobsSnap.empty)
            continue;
        try {
            await (0, notification_engine_1.createNotificationForUser)(doc.id, 'customerOnboardingReminder', { title: nextTier.title, body: nextTier.body, actionRoute: '/home' }, { smsOverride: nextTier.smsBody });
            await doc.ref.set({
                onboardingReminderTiersSent: admin.firestore.FieldValue.arrayUnion(nextTier.key),
                lastOnboardingReminderAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
            sent += 1;
            console.log('CUSTOMER_ONBOARDING_REMINDER_SENT', { customerId: doc.id, tier: nextTier.key });
        }
        catch (error) {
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
exports.customerOnboardingNurtureCron = (0, scheduler_1.onSchedule)({ schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async () => {
    await runCustomerOnboardingNurture();
});
exports.adminRunCustomerOnboardingNurture = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'jobs.force_closure');
    const customerId = text(request.data?.customerId) || undefined;
    const result = await runCustomerOnboardingNurture(customerId);
    return { ok: true, ...result };
});
