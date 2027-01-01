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
exports.providerDocumentNudgeCron = exports.LEAD_SMS = exports.SMS_MAX_CHARS = exports.SMS_END_HOUR = exports.SMS_START_HOUR = exports.ACCOUNT_SMS_BEFORE_MS = exports.ACCOUNT_SMS_AFTER_MS = exports.LEAD_MAX_AGE_MS = exports.LEAD_MIN_GAP_MS = exports.LEAD_SECOND_SMS_AFTER_MS = exports.LEAD_FIRST_SMS_AFTER_MS = exports.DOCUMENT_NUDGE_LAUNCH_MS = exports.HOUR_MS = exports.MINUTE_MS = void 0;
exports.accountSms = accountSms;
exports.millisOf = millisOf;
exports.isWithinSmsHours = isWithinSmsHours;
exports.missingDocumentLabels = missingDocumentLabels;
exports.decideLeadNudge = decideLeadNudge;
exports.decideAccountNudge = decideAccountNudge;
/**
 * Early document SMS for new ustas (owner decision 2026-12-06: "Ustalar hızlı
 * kayıt olunca belge yüklemeleri için SMS ile belgeleri tamamlamalarını
 * isteyin"; texts approved by Tolga the same day).
 *
 * Two gaps it closes; everything later stays with provider_onboarding_nurture.ts
 * (day-1 SMS, day-3/7 Elif call, day-8 suspension):
 * 1. Ad form applicants (provider_quick_leads, no account yet) got no message
 *    at all: SMS 1 a few minutes after the application, SMS 2 a day later if
 *    they still have no account. At most 2 SMS per lead.
 * 2. Quick-signup accounts got their first SMS only after 24 hours: one SMS
 *    ~15 minutes after sign-up naming the missing documents.
 *
 * SMS only between 09:00 and 21:00 Istanbul time. Every send is claimed in a
 * transaction before the SMS goes out, so a retry or an overlapping run never
 * sends the same SMS twice (a failed send is recorded, never retried).
 * WhatsApp is not automated (no WhatsApp Business API here); staff use the
 * CRM's one-tap WhatsApp follow-up (ProviderOnboardingGuide.whatsappMessage).
 */
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const provider_quick_lead_1 = require("./provider_quick_lead");
const db = () => admin.firestore();
exports.MINUTE_MS = 60 * 1000;
exports.HOUR_MS = 60 * exports.MINUTE_MS;
/** Nothing created before this moment is ever messaged (no backlog blast). */
exports.DOCUMENT_NUDGE_LAUNCH_MS = Date.parse('2026-12-06T16:00:00Z');
exports.LEAD_FIRST_SMS_AFTER_MS = 5 * exports.MINUTE_MS;
exports.LEAD_SECOND_SMS_AFTER_MS = 24 * exports.HOUR_MS;
exports.LEAD_MIN_GAP_MS = 20 * exports.HOUR_MS;
/** A lead older than this is no longer messaged at all. */
exports.LEAD_MAX_AGE_MS = 72 * exports.HOUR_MS;
exports.ACCOUNT_SMS_AFTER_MS = 15 * exports.MINUTE_MS;
/** After this the day-1 SMS of provider_onboarding_nurture.ts takes over. */
exports.ACCOUNT_SMS_BEFORE_MS = 20 * exports.HOUR_MS;
exports.SMS_START_HOUR = 9;
exports.SMS_END_HOUR = 21;
const MAX_SMS_PER_RUN = 40;
const ISTANBUL_OFFSET_MS = 3 * exports.HOUR_MS; // Türkiye: UTC+3 all year
const PROVIDER_HOST = 'https://cleanza-app-35ca2.web.app';
// Netgsm's OTP endpoint (sms_provider.ts) sends a single SMS only: longer texts
// fail with netgsm_20 (seen live 2026-12-07 with 168/178-char texts). Keep every
// text <= SMS_MAX_CHARS; Tolga approved these shortened texts on 2026-12-07.
exports.SMS_MAX_CHARS = 150;
// 2026-12-09 (Tolga approved): first contact asks for the account, not the
// documents — the old "upload ID, residence and criminal record" text left
// almost every lead without an account. Documents follow from the account SMS
// and the onboarding nurture.
exports.LEAD_SMS = 'Cleanza: Usta başvurun alındı. Telefonunla 1 dakikada hesabını aç, ' +
    `bölgendeki işleri gör. Belgeleri sonra yüklersin: ${PROVIDER_HOST}`;
// Same labels as provider_onboarding_nurture.ts ALWAYS_REQUIRED_DOCS
// (canonical list: lib/core/services/provider_document_status.dart).
const ALWAYS_REQUIRED_DOCS = [
    { id: 'identity_document', label: 'Kimlik Belgesi' },
    { id: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
    { id: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
];
function accountSms(missingDocsText) {
    return (`Cleanza: Kaydınız tamam. ${missingDocsText} yükleyin, ` +
        `başvurunuz incelensin: ${PROVIDER_HOST}`);
}
function millisOf(value) {
    if (typeof value === 'number')
        return value;
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}
function isWithinSmsHours(nowMs) {
    const hour = new Date(nowMs + ISTANBUL_OFFSET_MS).getUTCHours();
    return hour >= exports.SMS_START_HOUR && hour < exports.SMS_END_HOUR;
}
/** Uploaded and not rejected, same rule as provider_document_status.dart. */
function missingDocumentLabels(user) {
    const docs = user.verificationDocuments ?? {};
    return ALWAYS_REQUIRED_DOCS.filter((d) => {
        const entry = docs[d.id];
        return !entry || entry.status === 'rejected';
    }).map((d) => d.label);
}
/** Ad-form lead (no account). `hasAccount`: the phone already has a Cleanza account. */
function decideLeadNudge(lead, hasAccount, nowMs) {
    const createdAt = millisOf(lead.createdAt);
    if (createdAt == null || createdAt < exports.DOCUMENT_NUDGE_LAUNCH_MS)
        return { kind: 'done', reason: 'before_launch' };
    if (lead.status === 'registered' || lead.registeredUid || hasAccount) {
        return { kind: 'done', reason: 'has_account' };
    }
    if (lead.followUp?.optOut === true)
        return { kind: 'done', reason: 'opt_out' };
    if (typeof lead.phone !== 'string' || !(0, phone_verification_core_1.normalizePhoneE164)(lead.phone))
        return { kind: 'done', reason: 'no_phone' };
    const nudge = lead.documentNudge ?? {};
    const sent = Number(nudge.smsCount) || 0;
    if (sent >= 2)
        return { kind: 'done', reason: 'finished' };
    if (nowMs - createdAt > exports.LEAD_MAX_AGE_MS)
        return { kind: 'done', reason: 'too_old' };
    const dueAt = sent === 0
        ? createdAt + exports.LEAD_FIRST_SMS_AFTER_MS
        : Math.max(createdAt + exports.LEAD_SECOND_SMS_AFTER_MS, (millisOf(nudge.lastSentAt) ?? 0) + exports.LEAD_MIN_GAP_MS);
    if (nowMs < dueAt || !isWithinSmsHours(nowMs))
        return { kind: 'wait' };
    return { kind: 'send', step: sent };
}
function isApprovedOrBlocked(user) {
    const status = String(user.providerStatus ?? '').trim();
    return (user.isProviderApproved === true ||
        status === 'approved' ||
        status === 'suspended' ||
        status === 'rejected' ||
        status === 'closed');
}
/** Quick-signup account: one SMS ~15 minutes after sign-up when documents are missing. */
function decideAccountNudge(user, nowMs) {
    const createdAt = millisOf(user.createdAt);
    if (createdAt == null || createdAt < exports.DOCUMENT_NUDGE_LAUNCH_MS)
        return { kind: 'done', reason: 'before_launch' };
    if (user.userType !== 'provider')
        return { kind: 'done', reason: 'not_provider' };
    if (user.documentNudgeSmsAt != null)
        return { kind: 'done', reason: 'already_sent' };
    if (isApprovedOrBlocked(user))
        return { kind: 'done', reason: 'approved_or_blocked' };
    if (user.outreachOptOut === true)
        return { kind: 'done', reason: 'opt_out' };
    if (missingDocumentLabels(user).length === 0)
        return { kind: 'done', reason: 'documents_uploaded' };
    if (!(0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber))
        return { kind: 'done', reason: 'no_phone' };
    if (nowMs - createdAt >= exports.ACCOUNT_SMS_BEFORE_MS)
        return { kind: 'done', reason: 'nurture_takes_over' };
    if (nowMs - createdAt < exports.ACCOUNT_SMS_AFTER_MS || !isWithinSmsHours(nowMs))
        return { kind: 'wait' };
    return { kind: 'send', step: 0 };
}
async function hasAccountForPhone(phone) {
    const snap = await db().collection('phone_identity_claims').doc((0, phone_identity_registry_1.phoneIdentityKey)(phone)).get();
    return snap.exists && snap.data()?.status === 'active';
}
async function runLeadNudges(nowMs, budget) {
    const since = new Date(Math.max(nowMs - exports.LEAD_MAX_AGE_MS, exports.DOCUMENT_NUDGE_LAUNCH_MS));
    const snap = await db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).where('createdAt', '>=', since).orderBy('createdAt').get();
    let sent = 0;
    for (const doc of snap.docs) {
        if (budget.left <= 0)
            break;
        const lead = doc.data();
        if (lead.documentNudge?.state === 'done')
            continue;
        const phone = (0, phone_verification_core_1.normalizePhoneE164)(lead.phone);
        const hasAccount = phone ? await hasAccountForPhone(phone) : false;
        const decision = decideLeadNudge(lead, hasAccount, nowMs);
        if (decision.kind === 'wait')
            continue;
        if (decision.kind === 'done') {
            await doc.ref.set({ documentNudge: { ...(lead.documentNudge ?? {}), state: 'done', reason: decision.reason } }, { merge: true });
            continue;
        }
        // Claim first: a concurrent run or a retry can never send this step again.
        const claimed = await db().runTransaction(async (tx) => {
            const fresh = await tx.get(doc.ref);
            const current = (fresh.data()?.documentNudge ?? {});
            if ((Number(current.smsCount) || 0) !== decision.step)
                return false;
            tx.set(doc.ref, { documentNudge: { ...current, smsCount: decision.step + 1, lastSentAt: new Date(nowMs), state: 'active' } }, { merge: true });
            return true;
        });
        if (!claimed || !phone)
            continue;
        budget.left -= 1;
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: phone, message: exports.LEAD_SMS });
        if (result.status !== 'sent') {
            await doc.ref.set({ documentNudge: { lastError: result.status } }, { merge: true });
        }
        else {
            sent += 1;
        }
        console.log('PROVIDER_LEAD_DOCUMENT_SMS', { leadId: doc.id, step: decision.step, status: result.status });
    }
    return sent;
}
async function runAccountNudges(nowMs, budget) {
    const since = new Date(Math.max(nowMs - exports.ACCOUNT_SMS_BEFORE_MS, exports.DOCUMENT_NUDGE_LAUNCH_MS));
    // Single-field range query (no composite index); userType is checked in decideAccountNudge.
    const snap = await db().collection('users').where('createdAt', '>=', since).orderBy('createdAt').get();
    let sent = 0;
    for (const doc of snap.docs) {
        if (budget.left <= 0)
            break;
        const user = doc.data();
        if (decideAccountNudge(user, nowMs).kind !== 'send')
            continue;
        const claimed = await db().runTransaction(async (tx) => {
            const fresh = await tx.get(doc.ref);
            if (!fresh.exists || fresh.data()?.documentNudgeSmsAt != null)
                return false;
            // lastOnboardingReminderAt keeps provider_onboarding_nurture.ts's 20-hour spacing.
            tx.set(doc.ref, {
                documentNudgeSmsAt: new Date(nowMs),
                lastOnboardingReminderAt: admin.firestore.Timestamp.fromMillis(nowMs),
            }, { merge: true });
            return true;
        });
        if (!claimed)
            continue;
        budget.left -= 1;
        const phone = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber);
        if (!phone)
            continue;
        const result = await (0, sms_provider_1.sendSmsNotification)({
            toPhone: phone,
            message: accountSms(missingDocumentLabels(user).join(', ')),
        });
        if (result.status === 'sent')
            sent += 1;
        else
            await doc.ref.set({ documentNudgeSmsError: result.status }, { merge: true });
        console.log('PROVIDER_ACCOUNT_DOCUMENT_SMS', { providerId: doc.id, status: result.status });
    }
    return sent;
}
exports.providerDocumentNudgeCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS],
}, async () => {
    const nowMs = Date.now();
    if (!isWithinSmsHours(nowMs))
        return;
    const budget = { left: MAX_SMS_PER_RUN };
    const leads = await runLeadNudges(nowMs, budget);
    const accounts = await runAccountNudges(nowMs, budget);
    if (leads + accounts > 0)
        console.log('PROVIDER_DOCUMENT_NUDGE_RUN', { leads, accounts });
});
