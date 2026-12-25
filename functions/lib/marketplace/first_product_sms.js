"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.firstProductSmsCron = exports.FIRST_PRODUCT_SMS_SETTINGS = exports.FIRST_PRODUCT_SMS = void 0;
exports.firstProductSmsSkip = firstProductSmsSkip;
exports.planFirstProductSms = planFirstProductSms;
exports.runFirstProductSms = runFirstProductSms;
/**
 * One SMS to an usta who may now sell and has no product yet. Text and rules
 * approved by the owner 2026-12-11; change them only with a new approval.
 *
 * Who gets it: approved usta + finance profile approved for invoice + no
 * product listing in any state. Never a test account, never someone who asked
 * us to stop, never twice (providerFinancePrivate/{uid}.firstProductSms,
 * server only). 09:00-21:00 only.
 *
 * Nothing happens after a deploy: the hourly run does nothing until
 * system_settings/firstProductSms.enabled is true, and even then it only
 * counts (writes `lastRun`) until `dryRun` is set to false.
 */
const scheduler_1 = require("firebase-functions/v2/scheduler");
const incomplete_signups_1 = require("../admin/incomplete_signups");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_document_nudge_1 = require("./provider_document_nudge");
const provider_match_helpers_1 = require("./provider_match_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.FIRST_PRODUCT_SMS = "Cleanza: Hesabiniz onaylandi. Ilk urununuzu uygulamada Urunlerim'den ekleyin.";
exports.FIRST_PRODUCT_SMS_SETTINGS = 'firstProductSms';
const MAX_PER_RUN = 50;
/** Everything but the listing check, which needs a query. Null = may get it. */
function firstProductSmsSkip(user, finance) {
    if (finance.isTestData === true ||
        user.isTestData === true ||
        user.isTestAccount === true ||
        (0, incomplete_signups_1.isInternalOrTestEmail)(String(user.email ?? ''))) {
        return 'test';
    }
    if (!(0, provider_finance_private_1.canInvoiceBuyer)(finance) || !(0, provider_match_helpers_1.isApprovedProviderDoc)({ uid: '', ...user }))
        return 'not_approved';
    if (user.outreachOptOut === true)
        return 'opt_out';
    // Claimed before sending, so a run that died mid-way never sends a second one.
    if (finance.firstProductSms?.claimedAt)
        return 'already_sent';
    return userPhone(user) ? null : 'no_phone';
}
function userPhone(user) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 ?? user.phoneNumber) ?? '';
    return (0, phone_verification_core_1.isValidTurkishMobileE164)(phone) ? phone : '';
}
async function hasListing(uid) {
    return !(await db().collection('productListings').where('providerId', '==', uid).limit(1).get()).empty;
}
/** Who would get it now. Reads only. */
async function planFirstProductSms() {
    const snap = await db()
        .collection('providerFinancePrivate')
        .where('reviewStatus', '==', 'approved_for_invoice')
        .limit(500)
        .get();
    const targets = [];
    const skipped = {};
    for (const doc of snap.docs) {
        const finance = doc.data();
        const user = ((await db().collection('users').doc(doc.id).get()).data() ?? {});
        const skip = firstProductSmsSkip(user, finance) ?? ((await hasListing(doc.id)) ? 'has_listing' : null);
        if (skip)
            skipped[skip] = (skipped[skip] ?? 0) + 1;
        else
            targets.push({ uid: doc.id, phone: userPhone(user) });
    }
    return { candidates: snap.docs.length, targets, skipped };
}
async function sendOne(uid, phone, nowMs) {
    const ref = db().collection('providerFinancePrivate').doc(uid);
    const claimed = await db().runTransaction(async (tx) => {
        const state = ((await tx.get(ref)).data()?.firstProductSms ?? {});
        if (state.claimedAt)
            return false;
        tx.set(ref, { firstProductSms: { claimedAt: new Date(nowMs) } }, { merge: true });
        return true;
    });
    if (!claimed)
        return false;
    const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: phone, message: exports.FIRST_PRODUCT_SMS });
    await ref.set({ firstProductSms: { status: result.status } }, { merge: true });
    console.log('FIRST_PRODUCT_SMS', { uid, status: result.status });
    return result.status === 'sent';
}
/** One hourly pass. Returns null when switched off. */
async function runFirstProductSms(nowMs) {
    const settingsRef = db().collection('system_settings').doc(exports.FIRST_PRODUCT_SMS_SETTINGS);
    const settings = ((await settingsRef.get()).data() ?? {});
    if (settings.enabled !== true)
        return null;
    const dryRun = settings.dryRun !== false;
    const plan = await planFirstProductSms();
    let sent = 0;
    if (!dryRun && (0, provider_document_nudge_1.isWithinSmsHours)(nowMs)) {
        for (const target of plan.targets.slice(0, MAX_PER_RUN)) {
            if (await sendOne(target.uid, target.phone, nowMs))
                sent += 1;
        }
    }
    const lastRun = {
        at: new Date(nowMs),
        dryRun,
        candidates: plan.candidates,
        eligible: plan.targets.length,
        sent,
        skipped: plan.skipped,
    };
    // update, not merge: last run's skip counts must not linger.
    await settingsRef.update({ lastRun });
    return lastRun;
}
exports.firstProductSmsCron = (0, scheduler_1.onSchedule)({ schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async () => {
    const run = await runFirstProductSms(Date.now());
    if (run)
        console.log('FIRST_PRODUCT_SMS_RUN', { dryRun: run.dryRun, eligible: run.eligible, sent: run.sent });
});
