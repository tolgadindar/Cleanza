"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerRequestLinkCron = exports.customerRequestLink = void 0;
exports.loadRequestLinkSettings = loadRequestLinkSettings;
exports.sendRequestLinkAfterCall = sendRequestLinkAfterCall;
exports.customerRequestLinkHandler = customerRequestLinkHandler;
exports.runCustomerRequestLinks = runCustomerRequestLinks;
/**
 * Personal link that turns a phone request into a real one (owner, 2026-12-26:
 * "Yapalım uygun"): Elif's call ends -> SMS with a link -> prefilled request
 * form in the customer web app (lib/features/job_create/phone_request_screen.dart,
 * landing page web/t.html) -> SMS code, membership, job -> tracking SMS.
 *
 * The link is NOT a sign-in. Holding it shows only the service, the district and
 * the problem said on the phone: never the number, an address or an account. The
 * session comes from the SMS code (verifyPhoneOtp) and the job from
 * createCustomerJobRequest, as for every other customer.
 *
 * Off until system_settings/customerRequestLink.enabled is true. State per
 * request: customer_quick_leads/{id}.requestLink (server only; staff read it).
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const sms_provider_1 = require("../notifications/sms_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const voice_outbound_satisfaction_call_1 = require("../support/voice_outbound_satisfaction_call");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_lead_follow_up_1 = require("./customer_lead_follow_up");
const customer_quick_lead_1 = require("./customer_quick_lead");
const customer_request_link_core_1 = require("./customer_request_link_core");
const product_order_core_1 = require("./product_order_core");
const resolve_service_availability_1 = require("./resolve_service_availability");
const db = () => (0, admin_sdk_1.adminFirestore)();
const TOKEN_BYTES = 12;
/** Used and expired links are deleted this long after they stop working. */
const LINK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** Calls older than this are not looked at by the cron any more. */
const CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000;
/** The webhook normally answers first. */
const CATCH_UP_AFTER_MS = 10 * 60 * 1000;
const INVALID_LINK_MESSAGE = 'Bu bağlantı çalışmıyor. Süresi dolmuş olabilir.';
async function loadRequestLinkSettings() {
    const snap = await db().collection('system_settings').doc(customer_request_link_core_1.REQUEST_LINK_SETTINGS_DOC).get();
    return (0, customer_request_link_core_1.readRequestLinkSettings)(snap.data());
}
const leadRef = (leadId) => db().collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION).doc(leadId);
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
/** One unit of the daily ceiling for this feature's SMS; false = used up. */
async function takeDailySms(cap, nowMs) {
    const ref = db().collection(customer_lead_follow_up_1.DAILY_LIMITS_COLLECTION).doc(`link_${(0, customer_lead_follow_up_1.istanbulDayKey)(nowMs)}`);
    return db().runTransaction(async (tx) => {
        const used = Number((await tx.get(ref)).data()?.sms) || 0;
        if (used >= cap)
            return false;
        tx.set(ref, { sms: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
        return true;
    });
}
async function createLink(leadId, nowMs) {
    const token = (0, crypto_1.randomBytes)(TOKEN_BYTES).toString('base64url');
    await db().collection(customer_request_link_core_1.REQUEST_LINKS_COLLECTION).doc((0, customer_request_link_core_1.requestLinkId)(token)).set({
        leadId,
        createdAt: new Date(nowMs),
        expiresAt: new Date(nowMs + customer_request_link_core_1.REQUEST_LINK_TTL_MS),
    });
    return (0, customer_request_link_core_1.requestLinkUrl)(token);
}
async function sendSms(toPhone, message) {
    return (await (0, sms_provider_1.sendSmsNotification)({ toPhone, message })).status === 'sent';
}
/** false only when we know that nobody can take the job there; an unknown place or error is not a no. */
async function someoneCanTakeIt(service, prefill) {
    const categoryId = customer_request_link_core_1.SERVICE_CATEGORY_IDS[service];
    if (!categoryId || !prefill.city || !prefill.district)
        return true;
    try {
        const result = await (0, resolve_service_availability_1.resolveServiceAvailability)({
            city: prefill.city,
            district: prefill.district,
            categoryId,
            categoryName: service,
        });
        return result.available;
    }
    catch (error) {
        console.error('REQUEST_LINK_AVAILABILITY_FAILED', { message: errorMessage(error) });
        return true;
    }
}
/**
 * Sends the SMS Elif announced. Called by the ElevenLabs webhook right after the
 * call and, if that never came, by the cron. The claim on the request makes it
 * go at most once. Never throws.
 */
async function sendRequestLinkAfterCall(call, nowMs = Date.now()) {
    try {
        const settings = await loadRequestLinkSettings();
        if (!settings.enabled)
            return 'off';
        if (!(0, customer_request_link_core_1.linkWasPromised)(call.agentLines, call.userLines))
            return 'not_promised';
        const ref = leadRef(call.leadId);
        const prefill = (0, customer_request_link_core_1.prefillFromAnswers)(call.answers, (0, product_order_core_1.izmirDistricts)());
        const lead = await db().runTransaction(async (tx) => {
            const data = (await tx.get(ref)).data();
            if (!data || typeof data.phone !== 'string' || !data.phone || data.requestLink)
                return null;
            if (data.followUp?.optOut === true)
                return null;
            tx.update(ref, {
                requestLink: { state: 'sending', conversationId: call.conversationId, sentAt: nowMs },
                phoneAnswers: prefill,
            });
            return data;
        });
        if (!lead)
            return 'already_handled';
        const category = String(lead.category ?? '');
        const available = await someoneCanTakeIt((0, customer_lead_follow_up_1.serviceLabelForCall)(category), prefill);
        let sent = false;
        if (await takeDailySms(settings.dailySmsCap, nowMs)) {
            const message = available
                ? customer_request_link_core_1.REQUEST_LINK_SMS.link(await createLink(call.leadId, nowMs))
                : customer_request_link_core_1.REQUEST_LINK_SMS.noUsta();
            sent = await sendSms(lead.phone, message);
        }
        const state = !sent ? 'failed' : available ? 'sent' : 'no_usta';
        await ref.update({
            'requestLink.state': state,
            ...(state === 'sent' ? { 'requestLink.remindAt': (0, customer_request_link_core_1.reminderTime)(nowMs) } : {}),
        });
        // The caller was told an SMS would come, or there is no usta: someone has to look.
        if (state === 'failed')
            await (0, customer_quick_lead_1.sendLeadStillWaitingAlert)(call.leadId, category, 'link_failed');
        if (!available)
            await (0, customer_quick_lead_1.sendLeadStillWaitingAlert)(call.leadId, category, 'no_usta');
        console.log('REQUEST_LINK_SMS', { leadId: call.leadId, state });
        return state;
    }
    catch (error) {
        console.error('REQUEST_LINK_FAILED', { leadId: call.leadId, message: errorMessage(error) });
        return 'failed';
    }
}
// ---- Page and app ----
function invalidLink() {
    return new https_1.HttpsError('failed-precondition', INVALID_LINK_MESSAGE, { reasonCode: 'request_link_invalid' });
}
async function customerJob(jobId, uid) {
    if (!jobId || jobId.includes('/'))
        return null;
    const job = (await db().collection('jobs').doc(jobId).get()).data();
    return job && job.customerId === uid ? job : null;
}
/** The new member's own, proven number; a forwarded link never sends an SMS to somebody else's. */
async function sendTrackingSms(uid, job, nowMs) {
    const user = (await db().collection('users').doc(uid).get()).data();
    const phone = user?.phoneVerified === true ? String(user.phoneNumberE164 ?? user.phoneNumber ?? '') : '';
    if (!phone)
        return false;
    const { dailySmsCap } = await loadRequestLinkSettings();
    if (!(await takeDailySms(dailySmsCap, nowMs)))
        return false;
    return sendSms(phone, job.cleanzaManaged === true ? customer_request_link_core_1.REQUEST_LINK_SMS.trackManaged() : customer_request_link_core_1.REQUEST_LINK_SMS.track());
}
/**
 * Public, the token is the key.
 *  - `action: 'open'`: what the form is filled with.
 *  - `action: 'attach'`: (signed in) the job this link became; optional firm
 *    invoice details. Uses the link up and sends the tracking SMS once.
 */
async function customerRequestLinkHandler(request) {
    const ip = String(request.rawRequest?.ip ?? 'unknown');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: (0, crypto_1.createHash)('sha256').update(ip).digest('hex').slice(0, 32),
        action: 'customerRequestLink',
        maxAttempts: 40,
        windowSeconds: 60 * 60,
    });
    const token = request.data?.token;
    if (!(0, customer_request_link_core_1.isRequestLinkToken)(token))
        throw invalidLink();
    const link = (await db().collection(customer_request_link_core_1.REQUEST_LINKS_COLLECTION).doc((0, customer_request_link_core_1.requestLinkId)(token)).get()).data();
    const nowMs = Date.now();
    if (!link || ((0, customer_lead_follow_up_1.millisOf)(link.expiresAt) ?? 0) <= nowMs)
        throw invalidLink();
    const ref = leadRef(String(link.leadId));
    const lead = (await ref.get()).data();
    // A deleted request takes its links with it.
    if (!lead)
        throw invalidLink();
    const state = lead.requestLink;
    if (request.data?.action !== 'attach') {
        if (state?.state === 'used')
            return { ok: true, status: 'used' };
        if (!state?.openedAt)
            await ref.update({ 'requestLink.openedAt': nowMs });
        const service = (0, customer_lead_follow_up_1.serviceLabelForCall)(lead.category);
        const answers = (lead.phoneAnswers ?? {});
        return {
            ok: true,
            status: 'ready',
            // Same for every link of this request: the page keeps a half-filled form by it.
            requestKey: (0, customer_request_link_core_1.requestLinkId)(`request:${link.leadId}`).slice(0, 16),
            service: customer_request_link_core_1.SERVICE_CATEGORY_IDS[service] ? service : '',
            city: answers.city ?? '',
            district: answers.district ?? '',
            neighborhood: answers.neighborhood ?? '',
            problem: answers.problem ?? '',
            when: answers.when ?? '',
        };
    }
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = String(request.data?.jobId ?? '').trim();
    const job = await customerJob(jobId, uid);
    if (!job)
        throw new https_1.HttpsError('permission-denied', 'Talep bulunamadı.');
    const invoice = (0, customer_request_link_core_1.readFirmInvoice)(request.data?.invoice);
    if (invoice === 'invalid') {
        throw new https_1.HttpsError('invalid-argument', 'Firma unvanını, vergi dairesini ve 10 haneli vergi numarasını kontrol edin.');
    }
    // Before the link is used up, so that a failed write can be repeated.
    if (invoice) {
        await db().collection(customer_request_link_core_1.FIRM_INVOICES_COLLECTION).doc(jobId).set({ ...invoice, customerId: uid, createdAt: new Date(nowMs) });
    }
    const first = await db().runTransaction(async (tx) => {
        const fresh = (await tx.get(ref)).data();
        if (!fresh || fresh.requestLink?.state === 'used')
            return false;
        tx.update(ref, {
            'requestLink.state': 'used',
            'requestLink.jobId': jobId,
            'requestLink.usedAt': nowMs,
            ...(fresh.followUp?.state === 'active'
                ? { 'followUp.state': 'stopped', 'followUp.reason': 'job_created' }
                : {}),
        });
        return true;
    });
    if (!first)
        return { ok: true, status: 'used' };
    const smsSent = await sendTrackingSms(uid, job, nowMs).catch((error) => {
        console.error('REQUEST_LINK_TRACKING_SMS_FAILED', { jobId, message: errorMessage(error) });
        return false;
    });
    return { ok: true, status: 'attached', smsSent };
}
// ---- Cron ----
/** The job exists but the app could not report it: do not nag, just close. */
async function finishedElsewhere(phone, sinceMs) {
    const users = await db().collection('users').where('phoneNumberE164', '==', phone).limit(3).get();
    for (const user of users.docs) {
        const jobs = await db().collection('jobs').where('customerId', '==', user.id).limit(50).get();
        const job = jobs.docs.find((d) => ((0, customer_lead_follow_up_1.millisOf)(d.data().createdAt) ?? 0) >= sinceMs);
        if (job)
            return job.id;
    }
    return '';
}
async function careForSentLinks(settings, nowMs) {
    const snap = await db()
        .collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION)
        .where('requestLink.state', 'in', ['sent', 'sending'])
        .limit(300)
        .get();
    for (const doc of snap.docs) {
        const lead = doc.data();
        const action = (0, customer_request_link_core_1.decideLinkCare)(lead, nowMs);
        if (action === 'none')
            continue;
        try {
            if (action === 'interrupted') {
                await doc.ref.update({ 'requestLink.state': 'failed' });
                await (0, customer_quick_lead_1.sendLeadStillWaitingAlert)(doc.id, String(lead.category ?? ''), 'link_failed');
                continue;
            }
            const jobId = await finishedElsewhere(String(lead.phone ?? ''), lead.requestLink.sentAt ?? nowMs);
            if (jobId) {
                await doc.ref.update({ 'requestLink.state': 'used', 'requestLink.jobId': jobId });
            }
            else if (action === 'expire') {
                await doc.ref.update({ 'requestLink.state': 'expired' });
            }
            else {
                // Recorded first: a crash loses one reminder, never sends two.
                await doc.ref.update({ 'requestLink.reminded': true });
                if (!(await takeDailySms(settings.dailySmsCap, nowMs)))
                    continue;
                const ok = await sendSms(String(lead.phone ?? ''), customer_request_link_core_1.REQUEST_LINK_SMS.reminder(await createLink(doc.id, nowMs)));
                console.log('REQUEST_LINK_REMINDER', { leadId: doc.id, ok });
            }
        }
        catch (error) {
            console.error('REQUEST_LINK_CARE_FAILED', { leadId: doc.id, message: errorMessage(error) });
        }
    }
}
/** Calls whose webhook never came. Each conversation is read until it has a result, then once. */
async function catchUpMissedCalls(nowMs) {
    const snap = await db()
        .collection(customer_quick_lead_1.CUSTOMER_QUICK_LEADS_COLLECTION)
        .where('followUp.lastActionAt', '>=', nowMs - CATCH_UP_WINDOW_MS)
        .limit(100)
        .get();
    for (const doc of snap.docs) {
        const lead = doc.data();
        const followUp = lead.followUp;
        const conversationId = followUp.callConversationIds?.slice(-1)[0];
        if (lead.requestLink || !conversationId || lead.linkCheckedConversationId === conversationId)
            continue;
        if (nowMs - (followUp.lastActionAt ?? nowMs) < CATCH_UP_AFTER_MS)
            continue;
        const call = await (0, voice_outbound_satisfaction_call_1.fetchCallWithAnswers)(conversationId);
        if (!call || call === 'unreadable')
            continue;
        await sendRequestLinkAfterCall({
            leadId: doc.id,
            conversationId,
            agentLines: call.report.agentLines,
            userLines: call.report.userLines,
            answers: call.answers,
        }, nowMs);
        await doc.ref
            .update({ linkCheckedConversationId: conversationId })
            .catch((error) => console.error('REQUEST_LINK_CARE_FAILED', { leadId: doc.id, message: errorMessage(error) }));
    }
}
async function deleteOldLinks(nowMs) {
    const snap = await db()
        .collection(customer_request_link_core_1.REQUEST_LINKS_COLLECTION)
        .where('expiresAt', '<', new Date(nowMs - LINK_RETENTION_MS))
        .limit(200)
        .get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
}
async function runCustomerRequestLinks(nowMs = Date.now()) {
    const settings = await loadRequestLinkSettings();
    if (!settings.enabled)
        return;
    await catchUpMissedCalls(nowMs);
    await careForSentLinks(settings, nowMs);
    await deleteOldLinks(nowMs);
}
exports.customerRequestLink = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, customerRequestLinkHandler);
exports.customerRequestLinkCron = (0, scheduler_1.onSchedule)({
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS, voice_outbound_satisfaction_call_1.ELEVENLABS_API_KEY],
    maxInstances: 1,
    timeoutSeconds: 300,
}, async () => {
    await runCustomerRequestLinks();
});
