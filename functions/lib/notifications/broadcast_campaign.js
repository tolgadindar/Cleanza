"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBroadcastCampaign = exports.createBroadcastCampaign = void 0;
exports.resolveAudience = resolveAudience;
exports.createBroadcastCampaignHandler = createBroadcastCampaignHandler;
exports.sendBroadcastCampaignHandler = sendBroadcastCampaignHandler;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_open_jobs_policy_1 = require("../marketplace/customer_open_jobs_policy");
const notification_engine_1 = require("./notification_engine");
const notification_secrets_1 = require("./notification_secrets");
const push_provider_1 = require("./push_provider");
const db = () => (0, admin_sdk_1.adminFirestore)();
const AUDIENCE_QUERY_LIMIT = 500;
/** Bounded scan for the "has an active job" segment — approximate on very large
 * job volumes, but the staff sees the resolved count before sending, not a cached one. */
const ACTIVE_JOB_SCAN_LIMIT = 1000;
const SEND_CONCURRENCY = 25;
function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}
function parseChannels(raw) {
    if (!Array.isArray(raw))
        return [];
    const valid = ['inApp', 'email', 'sms', 'push'];
    return raw.filter((c) => valid.includes(c));
}
function parseAudienceType(raw) {
    const v = text(raw);
    if (v === 'customers' || v === 'providers' || v === 'customers_with_active_job')
        return v;
    return 'all';
}
async function resolveCustomerIdsWithActiveJob() {
    const snap = await db()
        .collection('jobs')
        .orderBy('updatedAt', 'desc')
        .limit(ACTIVE_JOB_SCAN_LIMIT)
        .get();
    const ids = new Set();
    for (const doc of snap.docs) {
        const job = doc.data();
        const status = String(job.status ?? '');
        if (customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES.has(status))
            continue;
        const customerId = String(job.customerId ?? job.userId ?? '').trim();
        if (customerId)
            ids.add(customerId);
    }
    return ids;
}
async function resolveAudience(audienceType, isTestData) {
    let query = db().collection('users').where('accountStatus', '==', 'active');
    if (audienceType === 'customers' || audienceType === 'customers_with_active_job') {
        query = query.where('userType', '==', 'customer');
    }
    else if (audienceType === 'providers') {
        query = query.where('userType', '==', 'provider');
    }
    if (isTestData) {
        query = query.where('isTestData', '==', true);
    }
    const snap = await query.limit(AUDIENCE_QUERY_LIMIT).get();
    let uids = snap.docs.map((d) => d.id);
    if (audienceType === 'customers_with_active_job') {
        const activeCustomerIds = await resolveCustomerIdsWithActiveJob();
        uids = uids.filter((uid) => activeCustomerIds.has(uid));
    }
    return uids;
}
async function sendToRecipient(uid, title, body, channels) {
    try {
        const channelAllowlist = channels.filter((c) => c !== 'push');
        if (channelAllowlist.length > 0) {
            await (0, notification_engine_1.createNotificationForUser)(uid, 'marketing', { title, body }, { channelAllowlist });
        }
        if (channels.includes('push')) {
            await (0, push_provider_1.sendPushToUser)(uid, title, body, { type: 'marketing' });
        }
        return true;
    }
    catch (error) {
        console.error('BROADCAST_RECIPIENT_FAILED', { uid, error: error?.message });
        return false;
    }
}
async function createBroadcastCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'messaging.manage');
    const title = text(request.data?.title);
    const body = text(request.data?.body);
    const channels = parseChannels(request.data?.channels);
    const audienceType = parseAudienceType(request.data?.audienceType);
    if (!title || !body) {
        throw new https_1.HttpsError('invalid-argument', 'Başlık ve mesaj metni gerekli.');
    }
    if (channels.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'En az bir kanal seçilmeli.');
    }
    const isTestData = ctx.environment === 'sandbox';
    const audience = await resolveAudience(audienceType, isTestData);
    const ref = db().collection('broadcast_campaigns').doc();
    await ref.set({
        campaignId: ref.id,
        title,
        body,
        channels,
        audienceType,
        status: 'draft',
        targetedCount: audience.length,
        isTestData,
        testRunId: ctx.testRunId || null,
        createdBy: ctx.staffId,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, campaignId: ref.id, targetedCount: audience.length };
}
async function sendBroadcastCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'messaging.send');
    const campaignId = text(request.data?.campaignId);
    if (!campaignId)
        throw new https_1.HttpsError('invalid-argument', 'campaignId gerekli.');
    const ref = db().collection('broadcast_campaigns').doc(campaignId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kampanya bulunamadı.');
    const campaign = snap.data();
    if (campaign.status !== 'draft') {
        throw new https_1.HttpsError('failed-precondition', 'Bu kampanya zaten gönderilmiş veya işleniyor.');
    }
    await ref.set({ status: 'sending', sendStartedAt: firestore_1.FieldValue.serverTimestamp(), sentBy: ctx.staffId }, { merge: true });
    const title = String(campaign.title ?? '');
    const body = String(campaign.body ?? '');
    const channels = parseChannels(campaign.channels);
    const audienceType = parseAudienceType(campaign.audienceType);
    const isTestData = campaign.isTestData === true;
    const audience = await resolveAudience(audienceType, isTestData);
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < audience.length; i += SEND_CONCURRENCY) {
        const batch = audience.slice(i, i + SEND_CONCURRENCY);
        const results = await Promise.all(batch.map((uid) => sendToRecipient(uid, title, body, channels)));
        for (const ok of results) {
            if (ok)
                sent += 1;
            else
                failed += 1;
        }
    }
    await ref.set({
        status: 'completed',
        stats: { targeted: audience.length, sent, failed },
        sendCompletedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, targeted: audience.length, sent, failed };
}
exports.createBroadcastCampaign = (0, https_1.onCall)(createBroadcastCampaignHandler);
exports.sendBroadcastCampaign = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, sendBroadcastCampaignHandler);
