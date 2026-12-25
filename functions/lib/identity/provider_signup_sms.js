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
exports.providerSignupSmsCron = exports.sendProviderSignupSms = exports.SIGNUP_SMS_MIN_GAP_MS = exports.SIGNUP_SMS_MAX_TOTAL = exports.SIGNUP_SMS_COLLECTION = void 0;
exports.signupSmsText = signupSmsText;
exports.planSignupSms = planSignupSms;
exports.queueSignupSmsForApplication = queueSignupSmsForApplication;
exports.sendQueuedSignupSms = sendQueuedSignupSms;
exports.sendProviderSignupSmsHandler = sendProviderSignupSmsHandler;
/**
 * The SMS that carries the personal sign-up link (owner, 2026-12-10:
 * "başvurunuz alınmıştır, linke tıklayarak başvurunuza devam edebilirsiniz").
 * Informational only, no campaign content (İYS).
 *
 * Who gets it: an applicant whose number has no account anyone can sign in to.
 * Never test data, never someone who asked us to stop; at most one a day and
 * three in total per number (provider_signup_sms/{phone hash}, server only).
 *
 * Two ways out, neither sends on its own after a deploy:
 *  - new applications: only while system_settings/providerSignupSms.enabled;
 *  - older ones: a staff call, which only counts (dryRun) unless told to send.
 * Both replace the older "open your account" SMS of provider_document_nudge.ts
 * for that person, so nobody gets two.
 */
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const incomplete_signups_1 = require("../admin/incomplete_signups");
const staff_permissions_1 = require("../admin/staff_permissions");
const provider_document_nudge_1 = require("../marketplace/provider_document_nudge");
const provider_quick_lead_1 = require("../marketplace/provider_quick_lead");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const phone_otp_1 = require("./phone_otp");
const phone_identity_registry_1 = require("./phone_identity_registry");
const phone_verification_core_1 = require("./phone_verification_core");
const provider_signup_link_1 = require("./provider_signup_link");
const db = () => admin.firestore();
exports.SIGNUP_SMS_COLLECTION = 'provider_signup_sms';
exports.SIGNUP_SMS_MAX_TOTAL = 3;
exports.SIGNUP_SMS_MIN_GAP_MS = 24 * 60 * 60 * 1000;
/** A queued application older than this is left to the staff send. */
const QUEUE_MAX_AGE_MS = 72 * 60 * 60 * 1000;
const MAX_PER_RUN = 100;
/** Approved by Tolga 2026-12-10. The link must survive: the name is dropped first. */
function signupSmsText(firstName, url) {
    const rest = `usta başvurunuz alınmıştır. Devam etmek için tıklayın: ${url}`;
    const named = `Cleanza: Merhaba ${firstName}, ${rest}`;
    return firstName && named.length <= provider_document_nudge_1.SMS_MAX_CHARS ? named : `Cleanza: Merhaba, ${rest}`;
}
function millis(value) {
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}
function isTestLead(lead) {
    const email = String(lead.email ?? '');
    return lead.isTestData === true || (!!email && (0, incomplete_signups_1.isInternalOrTestEmail)(email));
}
function optedOut(lead) {
    return lead.followUp?.optOut === true;
}
function limitReason(state, nowMs) {
    if ((Number(state.count) || 0) >= exports.SIGNUP_SMS_MAX_TOTAL)
        return 'limit_reached';
    return nowMs - millis(state.lastSentAt) < exports.SIGNUP_SMS_MIN_GAP_MS ? 'sent_today' : null;
}
const stateRef = (phone) => db().collection(exports.SIGNUP_SMS_COLLECTION).doc((0, phone_identity_registry_1.phoneIdentityKey)(phone));
/** `leads`: every application from this number, newest first. Reads only. */
async function evaluate(phone, leads, nowMs) {
    if (leads.some((l) => isTestLead(l.data)))
        return { skip: 'test' };
    if (leads.some((l) => optedOut(l.data)))
        return { skip: 'opt_out' };
    const limit = limitReason(((await stateRef(phone).get()).data() ?? {}), nowMs);
    if (limit)
        return { skip: limit };
    const newest = leads[0];
    const account = await (0, provider_signup_link_1.leadAccount)(newest.data, phone);
    if (account.kind === 'taken')
        return { skip: 'has_account' };
    const formAccountUid = account.kind === 'form_account' ? account.uid : '';
    if (formAccountUid) {
        const user = ((await db().collection('users').doc(formAccountUid).get()).data() ?? {});
        if (user.outreachOptOut === true)
            return { skip: 'opt_out' };
        if (user.isTestData === true)
            return { skip: 'test' };
    }
    return {
        target: {
            leadId: newest.id,
            phone,
            firstName: (0, phone_otp_1.sanitizeDisplayName)(newest.data.fullName).split(' ')[0] ?? '',
            formAccountUid,
        },
    };
}
/** Everyone the staff send would reach now. Writes nothing. */
async function planSignupSms(nowMs) {
    const snap = await db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).orderBy('createdAt', 'desc').limit(1000).get();
    const byPhone = new Map();
    const skipped = {};
    const skip = (reason) => (skipped[reason] = (skipped[reason] ?? 0) + 1);
    for (const doc of snap.docs) {
        const data = doc.data();
        const phone = (0, phone_verification_core_1.normalizePhoneE164)(data.phone);
        if (!phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone)) {
            skip('no_phone');
            continue;
        }
        byPhone.set(phone, [...(byPhone.get(phone) ?? []), { id: doc.id, data }]);
    }
    const targets = [];
    for (const [phone, leads] of byPhone) {
        const result = await evaluate(phone, leads, nowMs);
        if ('skip' in result)
            skip(result.skip);
        else
            targets.push(result.target);
    }
    return { applications: snap.docs.length, targets, skipped };
}
/** The older nudge SMS ("open your account", "upload documents") stands down. */
async function silenceOlderSms(target, nowMs) {
    await db()
        .collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION)
        .doc(target.leadId)
        .set({ documentNudge: { state: 'done', reason: 'signup_link_sms' } }, { merge: true });
    if (target.formAccountUid) {
        await db().collection('users').doc(target.formAccountUid).set({ documentNudgeSmsAt: new Date(nowMs) }, { merge: true });
    }
}
async function sendOne(target, createdBy, nowMs) {
    const ref = stateRef(target.phone);
    // Claimed first: two runs at once cannot send twice.
    const count = await db().runTransaction(async (tx) => {
        const state = ((await tx.get(ref)).data() ?? {});
        if (limitReason(state, nowMs))
            return 0;
        const next = (Number(state.count) || 0) + 1;
        tx.set(ref, { count: next, lastSentAt: new Date(nowMs) }, { merge: true });
        return next;
    });
    if (!count)
        return 'skipped';
    const link = await (0, provider_signup_link_1.createSignupLinkForLead)(target.leadId, createdBy, nowMs);
    if (!link.created)
        return 'skipped';
    await silenceOlderSms(target, nowMs);
    const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: target.phone, message: signupSmsText(target.firstName, link.url) });
    const sent = result.status === 'sent';
    // An SMS that never left does not use up one of the three.
    if (!sent)
        await ref.set({ count: count - 1, lastError: result.errorCode ?? result.status }, { merge: true });
    await db()
        .collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION)
        .doc(target.leadId)
        .set({ signupSms: { queued: false, status: result.status, ...(sent ? { sentAt: new Date(nowMs), count } : {}) } }, { merge: true });
    console.log('PROVIDER_SIGNUP_SMS', { leadId: target.leadId, status: result.status });
    return sent ? 'sent' : 'failed';
}
async function autoSendEnabled() {
    return (await db().collection('system_settings').doc('providerSignupSms').get()).data()?.enabled === true;
}
async function evaluateLead(leadId, nowMs) {
    const lead = (await db().collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId).get()).data();
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(lead?.phone);
    if (!lead || !phone || !(0, phone_verification_core_1.isValidTurkishMobileE164)(phone))
        return null;
    const result = await evaluate(phone, [{ id: leadId, data: lead }], nowMs);
    return 'target' in result ? result.target : null;
}
/**
 * Called when the application form is submitted. Sends at once in SMS hours,
 * otherwise leaves it for the morning run. Never throws: the application is
 * already saved.
 */
async function queueSignupSmsForApplication(leadId, nowMs = Date.now()) {
    try {
        if (!(await autoSendEnabled()))
            return;
        const target = await evaluateLead(leadId, nowMs);
        if (!target)
            return;
        await silenceOlderSms(target, nowMs);
        await db()
            .collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION)
            .doc(leadId)
            .set({ signupSms: { queued: true } }, { merge: true });
        if ((0, provider_document_nudge_1.isWithinSmsHours)(nowMs))
            await sendOne(target, 'application', nowMs);
    }
    catch (error) {
        console.error('PROVIDER_SIGNUP_SMS_QUEUE_FAILED', {
            leadId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
}
/** Applications that arrived outside SMS hours. */
async function sendQueuedSignupSms(nowMs) {
    if (!(0, provider_document_nudge_1.isWithinSmsHours)(nowMs) || !(await autoSendEnabled()))
        return 0;
    const snap = await db()
        .collection(provider_quick_lead_1.PROVIDER_QUICK_LEADS_COLLECTION)
        .where('createdAt', '>=', new Date(nowMs - QUEUE_MAX_AGE_MS))
        .limit(200)
        .get();
    let sent = 0;
    for (const doc of snap.docs) {
        if (doc.data().signupSms?.queued !== true)
            continue;
        const target = await evaluateLead(doc.id, nowMs);
        if (target && (await sendOne(target, 'application', nowMs)) === 'sent')
            sent += 1;
    }
    return sent;
}
/** Staff: `{dryRun: true}` (the default) counts; `{dryRun: false}` sends. */
async function sendProviderSignupSmsHandler(request) {
    if (!request.auth?.uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    (0, staff_permissions_1.assertStaffPermission)(await (0, staff_permissions_1.loadStaffContext)(request), 'providers.approve');
    const dryRun = request.data?.dryRun !== false;
    const nowMs = Date.now();
    const plan = await planSignupSms(nowMs);
    const summary = {
        ok: true,
        dryRun,
        applications: plan.applications,
        eligible: plan.targets.length,
        skipped: plan.skipped,
        sampleText: signupSmsText('Ahmet', (0, provider_signup_link_1.signupLinkUrl)('x'.repeat(16))),
    };
    if (dryRun)
        return summary;
    if (!(0, provider_document_nudge_1.isWithinSmsHours)(nowMs)) {
        throw new https_1.HttpsError('failed-precondition', 'SMS yalnız 09.00 ile 21.00 arasında gönderilir.');
    }
    let sent = 0;
    let failed = 0;
    for (const target of plan.targets.slice(0, MAX_PER_RUN)) {
        const outcome = await sendOne(target, request.auth.uid, nowMs);
        if (outcome === 'sent')
            sent += 1;
        if (outcome === 'failed')
            failed += 1;
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'provider_signup_sms_send',
        actorUid: request.auth.uid,
        targetType: 'provider_quick_leads',
        sent,
        failed,
    });
    return { ...summary, sent, failed };
}
exports.sendProviderSignupSms = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS], timeoutSeconds: 300 }, sendProviderSignupSmsHandler);
exports.providerSignupSmsCron = (0, scheduler_1.onSchedule)({ schedule: 'every 15 minutes', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async () => {
    const sent = await sendQueuedSignupSms(Date.now());
    if (sent > 0)
        console.log('PROVIDER_SIGNUP_SMS_RUN', { sent });
});
