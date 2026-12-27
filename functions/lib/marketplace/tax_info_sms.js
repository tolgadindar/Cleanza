"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.taxInfoSmsCron = exports.TAX_INFO_MAX_LIST = exports.TAX_INFO_SMS_SETTINGS = exports.TAX_INFO_SMS = void 0;
exports.taxInfoSmsSkip = taxInfoSmsSkip;
exports.planTaxInfoSms = planTaxInfoSms;
exports.runTaxInfoSms = runTaxInfoSms;
/**
 * One SMS, once, to the ustas on a fixed list whose tax and payment details
 * are missing. The text only says what is missing in the member's own account
 * and advertises nothing, because it is sent as informational content. Change
 * it only with the owner's approval of the exact words.
 *
 * The list lives in system_settings/taxInfoSms.uids (server only), never here.
 * Nothing happens after a deploy: the run does nothing until `enabled` is true,
 * and then it only counts and checks the Netgsm login until `dryRun` is false.
 *
 * Never twice: the run is claimed in a transaction before the request leaves,
 * and all messages go in that single request. Netgsm refusing the login is
 * checked before the claim, so a refused login does not use up the attempt.
 */
const scheduler_1 = require("firebase-functions/v2/scheduler");
const incomplete_signups_1 = require("../admin/incomplete_signups");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const notification_secrets_1 = require("../notifications/notification_secrets");
const sms_provider_1 = require("../notifications/sms_provider");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_document_nudge_1 = require("./provider_document_nudge");
const provider_match_helpers_1 = require("./provider_match_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.TAX_INFO_SMS = 'Cleanza: Hesabinizda vergi ve odeme bilgisi (IBAN) eksik. Uygulamada Profil > Vergi & Odeme Bilgileri bolumunden tamamlayin. SMS istemezseniz 08503031235';
exports.TAX_INFO_SMS_SETTINGS = 'taxInfoSms';
/** A longer list than the approved one is a mistake, not a bigger campaign. */
exports.TAX_INFO_MAX_LIST = 22;
function userPhone(user) {
    const phone = (0, phone_verification_core_1.normalizePhoneE164)(user.phoneNumberE164 || user.phoneNumber || user.phone) ?? '';
    return (0, phone_verification_core_1.isValidTurkishMobileE164)(phone) ? phone : '';
}
/** Null = may get it. */
function taxInfoSmsSkip(user, finance) {
    if (!user)
        return 'no_account';
    if (finance.isTestData === true ||
        user.isTestData === true ||
        user.isTestAccount === true ||
        (0, incomplete_signups_1.isInternalOrTestEmail)(String(user.email ?? ''))) {
        return 'test';
    }
    const review = String(finance.reviewStatus ?? '');
    const status = String(user.providerStatus ?? '').trim().toLowerCase();
    if (['rejected', 'suspended', 'closed'].includes(status) || user.isActive === false || review === 'suspended') {
        return 'closed';
    }
    if (!(0, provider_match_helpers_1.isApprovedProviderDoc)({ uid: '', ...user }))
        return 'not_approved';
    if (user.outreachOptOut === true)
        return 'opt_out';
    if (review.startsWith('pending_') || review.startsWith('approved'))
        return 'already_filled';
    return userPhone(user) ? null : 'no_phone';
}
/** Who would get it now. Reads only. */
async function planTaxInfoSms(uids) {
    const phones = new Set();
    const targets = [];
    const skipped = {};
    for (const uid of new Set(uids)) {
        const user = (await db().collection('users').doc(uid).get()).data();
        const finance = ((await db().collection('providerFinancePrivate').doc(uid).get()).data() ?? {});
        let skip = taxInfoSmsSkip(user, finance);
        const phone = skip ? '' : userPhone(user);
        if (!skip && phones.has(phone))
            skip = 'same_phone';
        if (skip) {
            skipped[skip] = (skipped[skip] ?? 0) + 1;
            continue;
        }
        phones.add(phone);
        targets.push({ uid, phone });
    }
    return { targets, skipped };
}
/** One pass. Returns null when switched off or already used. */
async function runTaxInfoSms(nowMs) {
    const ref = db().collection('system_settings').doc(exports.TAX_INFO_SMS_SETTINGS);
    const settings = ((await ref.get()).data() ?? {});
    if (settings.enabled !== true || settings.claimedAt)
        return null;
    const dryRun = settings.dryRun !== false;
    const uids = Array.isArray(settings.uids) ? settings.uids.map(String).filter(Boolean) : [];
    const listOk = uids.length > 0 && uids.length <= exports.TAX_INFO_MAX_LIST;
    const access = await (0, sms_provider_1.checkNetgsmAccess)();
    const plan = listOk ? await planTaxInfoSms(uids) : { targets: [], skipped: {} };
    const lastRun = {
        at: new Date(nowMs),
        dryRun,
        listed: uids.length,
        listOk,
        eligible: plan.targets.length,
        skipped: plan.skipped,
        netgsmAccess: access,
        status: 'counted',
    };
    if (!dryRun && access.ok && plan.targets.length > 0 && (0, provider_document_nudge_1.isWithinSmsHours)(nowMs)) {
        const claimed = await db().runTransaction(async (tx) => {
            const now = ((await tx.get(ref)).data() ?? {});
            if (now.enabled !== true || now.dryRun !== false || now.claimedAt)
                return false;
            tx.set(ref, { claimedAt: new Date(nowMs), claimedUids: plan.targets.map((t) => t.uid) }, { merge: true });
            return true;
        });
        if (!claimed)
            return null;
        const result = await (0, sms_provider_1.sendInfoSmsBatch)({ toPhones: plan.targets.map((t) => t.phone), message: exports.TAX_INFO_SMS });
        lastRun.status = result.status;
        lastRun.errorCode = result.errorCode ?? null;
        lastRun.jobId = result.jobId ?? null;
    }
    // A count or a refused login switches itself off: repeated failed logins could
    // lock the account that also sends the sign-in codes.
    await ref.update(dryRun || !access.ok || !listOk ? { lastRun, enabled: false } : { lastRun });
    return lastRun;
}
exports.taxInfoSmsCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    retryCount: 0,
    maxInstances: 1,
    secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS],
}, async () => {
    const run = await runTaxInfoSms(Date.now());
    if (run) {
        console.log('TAX_INFO_SMS_RUN', {
            dryRun: run.dryRun,
            eligible: run.eligible,
            netgsmAccess: run.netgsmAccess,
            status: run.status,
            errorCode: run.errorCode,
        });
    }
});
