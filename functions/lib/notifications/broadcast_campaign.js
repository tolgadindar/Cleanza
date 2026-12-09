"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBroadcastCampaign = exports.createBroadcastCampaign = exports.BROADCAST_ACTION_ROUTES = void 0;
exports.parseServiceCategories = parseServiceCategories;
exports.parseActionRoute = parseActionRoute;
exports.resolveAudience = resolveAudience;
exports.classifyRecipient = classifyRecipient;
exports.tallyResults = tallyResults;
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
const admin_operations_1 = require("../admin/admin_operations");
const provider_match_helpers_1 = require("../marketplace/provider_match_helpers");
const category_id_registry_1 = require("../marketplace/category_id_registry");
const db = () => (0, admin_sdk_1.adminFirestore)();
const AUDIENCE_QUERY_LIMIT = 500;
/** Bounded scan for the "has an active job" segment — approximate on very large
 * job volumes, but the staff sees the resolved count before sending, not a cached one. */
const ACTIVE_JOB_SCAN_LIMIT = 1000;
const SEND_CONCURRENCY = 25;
/** Upper bound on the "kategoriye göre usta" filter — the catalog has ~30 services. */
const MAX_SERVICE_CATEGORIES = 40;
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
/** Canonical service-category keys for the provider audience filter. Only
 * meaningful with audienceType 'providers'; any other audience ignores it, so
 * a stray value can never narrow (or widen) a customer send. Empty = all ustas. */
function parseServiceCategories(raw, audienceType) {
    if (audienceType !== 'providers' || !Array.isArray(raw))
        return [];
    const keys = new Set();
    for (const item of raw) {
        const key = (0, category_id_registry_1.canonicalCategoryKey)(text(item));
        if (key)
            keys.add(key);
    }
    if (keys.size > MAX_SERVICE_CATEGORIES) {
        throw new https_1.HttpsError('invalid-argument', 'Çok fazla kategori seçildi.');
    }
    return [...keys].sort();
}
/** Pages a broadcast may open on tap (in-app card + push). Allowlist only —
 * never a free-form route from the request, so a campaign can't deep-link
 * into an arbitrary/privileged screen. Mirrored by the CRM picker
 * (crm_broadcast_messaging_screen.dart) and the push handler
 * (push_notification_service.dart). */
exports.BROADCAST_ACTION_ROUTES = ['/provider_products', '/products'];
function parseActionRoute(raw) {
    const v = text(raw);
    return exports.BROADCAST_ACTION_ROUTES.includes(v) ? v : null;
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
/** A user doc's `accountStatus` field is only ever written by admin actions
 * (suspend/reactivate) — most real customer and provider docs never have it
 * set. Mirror the same fallback convention `customerIdentityProjection`
 * (admin_operations.ts) already uses for display, so a user with no
 * `accountStatus` field counts as active. */
function isActiveUser(data) {
    if (typeof data.accountStatus === 'string')
        return data.accountStatus === 'active';
    return data.isActive !== false;
}
async function resolveAudience(audienceType, isTestData, serviceCategories = []) {
    // orderBy('createdAt') is deliberate, not just display ordering: Firestore
    // excludes any doc missing the ordered field, which is exactly what
    // listAdminCustomersHandler/listAdminAllUsersHandler (admin_operations.ts)
    // already rely on to keep legacy/malformed docs with no createdAt out of
    // every admin-facing user list. Without it this query saw ~27 extra docs
    // invisible everywhere else in the CRM (2026-10-29).
    const snap = await db().collection('users')
        .orderBy('createdAt', 'desc')
        .limit(AUDIENCE_QUERY_LIMIT)
        .get();
    let uids = snap.docs
        .filter((d) => {
        const data = d.data();
        // Same environment scope as every other admin list (matchesEnvironmentScope
        // in admin_operations.ts). "Customer" here means "has a customer flag and
        // never touched a provider application at all" (isAnyProviderUser, not the
        // narrower isApprovedProviderUser listAdminCustomersHandler uses) — a
        // pending usta applicant is still mid-provider-signup and must not be
        // addressed as a regular customer in a marketing send. This is the exact
        // same rule the CRM "Tüm Kullanıcılar" directory uses to label a row
        // "Müşteri" vs "Müşteri + Usta", so the two stay consistent.
        if (!(0, admin_operations_1.matchesEnvironmentScope)(data, isTestData))
            return false;
        if (!isActiveUser(data))
            return false;
        // A real signup (customer job-create flow, provider quick-signup, phone
        // OTP) always writes a non-empty `roles` array alongside isCustomer/
        // isProvider/userType. Found 2026-10-29: dozens of docs in this project
        // carry only a bare `userType` string with no roles/isCustomer/isProvider
        // at all — ad hoc/manual test records, not real accounts — which inflated
        // "Herkes" from the real ~37 to 89. Require roles so a broadcast only
        // ever reaches accounts that went through a real signup path.
        if (!Array.isArray(data.roles) || data.roles.length === 0)
            return false;
        if (audienceType === 'all')
            return true;
        if (audienceType === 'providers') {
            if (!(0, admin_operations_1.isAnyProviderUser)(data))
                return false;
            return serviceCategories.length === 0
                || (0, provider_match_helpers_1.providerHasAnyCategory)({ ...data, uid: d.id }, serviceCategories);
        }
        // 'customers' and 'customers_with_active_job'
        return (0, admin_operations_1.isCustomerUser)(data) && !(0, admin_operations_1.isAnyProviderUser)(data);
    })
        .map((d) => d.id);
    if (audienceType === 'customers_with_active_job') {
        const activeCustomerIds = await resolveCustomerIdsWithActiveJob();
        uids = uids.filter((uid) => activeCustomerIds.has(uid));
    }
    return uids;
}
/** A push counts as reaching the recipient only when FCM accepted it. Before
 * 2026-12-09 any push attempt counted, so a campaign to ~54 ustas showed
 * "54 sent" although most had no token or an expired one. `no_token` is not an
 * error (nothing to send to), so it is 'skipped'; `failed` is 'failed'. */
function classifyRecipient(reachedViaEngine, push) {
    if (reachedViaEngine || push === 'sent')
        return 'sent';
    return push === 'failed' ? 'failed' : 'skipped';
}
function tallyResults(results) {
    const tally = { sent: 0, skipped: 0, failed: 0, push: { sent: 0, noToken: 0, failed: 0 } };
    for (const { outcome, push } of results) {
        tally[outcome] += 1;
        if (push === 'sent')
            tally.push.sent += 1;
        else if (push === 'no_token')
            tally.push.noToken += 1;
        else if (push === 'failed')
            tally.push.failed += 1;
    }
    return tally;
}
/** createNotificationForUser returns null specifically when every requested
 * channel is off for this user (no marketing consent, or the user turned the
 * event off) — a deliberate, silent no-op, not an error. Counting that as
 * "sent" is exactly how a campaign with real targetedCount can finish with
 * sent === targeted and failed === 0 while nothing actually went out
 * (2026-10-29: happened to every recipient on the first real campaign, since
 * marketingSms/marketingEmail default to false and no one had opted in yet).
 * Distinguish 'skipped' so staff see the true delivered count, not a count
 * that only means "did not throw". */
async function sendToRecipient(uid, title, body, channels, isCommercial, actionRoute) {
    try {
        const channelAllowlist = channels.filter((c) => c !== 'push');
        let reachedViaEngine = false;
        if (channelAllowlist.length > 0) {
            // 'marketing' requires marketingSms/marketingEmail opt-in consent
            // (defaults off). 'broadcastAnnouncement' is the non-commercial path —
            // a staff member explicitly marked this specific campaign as having no
            // sales/discount/campaign content, so it uses the always-on
            // transactional bucket instead. Never inferred from message text.
            const eventKey = isCommercial ? 'marketing' : 'broadcastAnnouncement';
            const payload = actionRoute ? { title, body, actionRoute } : { title, body };
            const notificationId = await (0, notification_engine_1.createNotificationForUser)(uid, eventKey, payload, { channelAllowlist });
            reachedViaEngine = notificationId !== null;
        }
        let push = null;
        if (channels.includes('push')) {
            const result = await (0, push_provider_1.sendPushToUser)(uid, title, body, actionRoute ? { type: 'marketing', route: actionRoute } : { type: 'marketing' });
            push = result.status;
        }
        // 'skipped': every requested channel was consent-gated off, or the only
        // channel was push and the user has no push token.
        return { outcome: classifyRecipient(reachedViaEngine, push), push };
    }
    catch (error) {
        console.error('BROADCAST_RECIPIENT_FAILED', { uid, error: error?.message });
        return { outcome: 'failed', push: null };
    }
}
async function createBroadcastCampaignHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'messaging.manage');
    const title = text(request.data?.title);
    const body = text(request.data?.body);
    const channels = parseChannels(request.data?.channels);
    const audienceType = parseAudienceType(request.data?.audienceType);
    const serviceCategories = parseServiceCategories(request.data?.serviceCategories, audienceType);
    const actionRoute = parseActionRoute(request.data?.actionRoute);
    // Defaults true (commercial/marketing-gated) — a staff member must
    // explicitly pass false, per send, to use the non-commercial path. Never
    // flip this default: it is what keeps an ordinary promotional campaign
    // behind real marketing consent.
    const isCommercial = request.data?.isCommercial !== false;
    if (!title || !body) {
        throw new https_1.HttpsError('invalid-argument', 'Başlık ve mesaj metni gerekli.');
    }
    if (channels.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'En az bir kanal seçilmeli.');
    }
    const isTestData = ctx.environment === 'sandbox';
    const audience = await resolveAudience(audienceType, isTestData, serviceCategories);
    const ref = db().collection('broadcast_campaigns').doc();
    await ref.set({
        campaignId: ref.id,
        title,
        body,
        channels,
        audienceType,
        serviceCategories,
        actionRoute,
        isCommercial,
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
    // Re-resolved from the stored draft (old drafts have none = all ustas).
    const serviceCategories = parseServiceCategories(campaign.serviceCategories, audienceType);
    const isTestData = campaign.isTestData === true;
    // Old drafts created before this field existed default to commercial —
    // same safe default as createBroadcastCampaignHandler.
    const isCommercial = campaign.isCommercial !== false;
    const actionRoute = parseActionRoute(campaign.actionRoute);
    const audience = await resolveAudience(audienceType, isTestData, serviceCategories);
    const results = [];
    for (let i = 0; i < audience.length; i += SEND_CONCURRENCY) {
        const batch = audience.slice(i, i + SEND_CONCURRENCY);
        results.push(...(await Promise.all(batch.map((uid) => sendToRecipient(uid, title, body, channels, isCommercial, actionRoute)))));
    }
    const { sent, skipped, failed, push } = tallyResults(results);
    await ref.set({
        status: 'completed',
        // push: per-channel detail; targeted/sent/skipped/failed keep their meaning.
        stats: { targeted: audience.length, sent, skipped, failed, push },
        sendCompletedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, targeted: audience.length, sent, skipped, failed, push };
}
exports.createBroadcastCampaign = (0, https_1.onCall)(createBroadcastCampaignHandler);
exports.sendBroadcastCampaign = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, sendBroadcastCampaignHandler);
