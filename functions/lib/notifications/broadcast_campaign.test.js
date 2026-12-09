"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const broadcast_campaign_1 = require("./broadcast_campaign");
const root = (0, node_path_1.join)(__dirname, '..', '..');
const broadcastSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'broadcast_campaign.ts'), 'utf8');
const engineSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'notification_engine.ts'), 'utf8');
const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
const permissionsSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'admin', 'staff_permissions.ts'), 'utf8');
const rulesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
(0, node_test_1.describe)('broadcast campaigns: permission-gated bulk messaging replaces the insecure legacy callables', () => {
    (0, node_test_1.it)('sendNotificationToUser / sendNotificationToSegment no longer exist (were unauthenticated, wrong field name, zero client callers)', () => {
        strict_1.default.doesNotMatch(indexSrc, /export const sendNotificationToUser/);
        strict_1.default.doesNotMatch(indexSrc, /export const sendNotificationToSegment/);
    });
    (0, node_test_1.it)('createBroadcastCampaign / sendBroadcastCampaign are registered in index.ts', () => {
        strict_1.default.match(indexSrc, /createBroadcastCampaign/);
        strict_1.default.match(indexSrc, /sendBroadcastCampaign/);
    });
    (0, node_test_1.it)('every broadcast handler requires staff auth and the correct permission scope', () => {
        strict_1.default.match(broadcastSrc, /createBroadcastCampaignHandler[\s\S]{0,200}assertStaffPermission\(ctx, 'messaging\.manage'\)/);
        strict_1.default.match(broadcastSrc, /sendBroadcastCampaignHandler[\s\S]{0,200}assertStaffPermission\(ctx, 'messaging\.send'\)/);
    });
    (0, node_test_1.it)('audience resolution does not filter Firestore by the literal accountStatus/userType fields (most real user docs never set them) — it fetches and matches in memory, reusing the exact same customer/provider definition as the Müşteriler/Ustalar/Tüm Kullanıcılar admin lists instead of re-deriving its own', () => {
        strict_1.default.doesNotMatch(broadcastSrc, /where\('accountStatus', '==', 'active'\)/);
        strict_1.default.doesNotMatch(broadcastSrc, /where\('userType', '==', 'customer'\)/);
        strict_1.default.doesNotMatch(broadcastSrc, /where\('userType', '==', 'provider'\)/);
        strict_1.default.doesNotMatch(broadcastSrc, /where\('status', '==', 'active'\)/);
        strict_1.default.match(broadcastSrc, /function isActiveUser\(data: Json\)/);
        strict_1.default.match(broadcastSrc, /data\.isActive !== false/);
        strict_1.default.match(broadcastSrc, /import \{\s*matchesEnvironmentScope,\s*isCustomerUser,\s*isAnyProviderUser,\s*\} from '\.\.\/admin\/admin_operations'/);
        strict_1.default.match(broadcastSrc, /isCustomerUser\(data\) && !isAnyProviderUser\(data\)/);
    });
    (0, node_test_1.it)("audience query orders by createdAt, matching listAdminCustomersHandler/listAdminAllUsersHandler so a doc with no createdAt (invisible on every other admin list) can't receive a broadcast either", () => {
        strict_1.default.match(broadcastSrc, /collection\('users'\)\s*\.orderBy\('createdAt', 'desc'\)/);
    });
    (0, node_test_1.it)('audience resolution requires a non-empty roles array, excluding ad hoc/manual test docs that carry only a bare userType string with no real signup fields', () => {
        strict_1.default.match(broadcastSrc, /!Array\.isArray\(data\.roles\) \|\| data\.roles\.length === 0\) return false/);
    });
    (0, node_test_1.it)('sandbox/test campaigns are scoped to isTestData users only, and live campaigns exclude test/sandbox users, never the other way round', () => {
        strict_1.default.match(broadcastSrc, /matchesEnvironmentScope\(data, isTestData\)/);
        strict_1.default.match(broadcastSrc, /isTestData = ctx\.environment === 'sandbox'/);
    });
    (0, node_test_1.it)('messaging.* scopes exist in the permission catalog', () => {
        strict_1.default.match(permissionsSrc, /'messaging\.read'/);
        strict_1.default.match(permissionsSrc, /'messaging\.manage'/);
        strict_1.default.match(permissionsSrc, /'messaging\.send'/);
    });
    (0, node_test_1.it)('createNotificationForUser supports an optional channelAllowlist that narrows (not widens) the user\'s own channel/consent gates', () => {
        strict_1.default.match(engineSrc, /channelAllowlist\?: Array<'inApp' \| 'email' \| 'sms'>/);
        strict_1.default.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'inApp'\) && inAllowlist\('inApp'\)/);
        strict_1.default.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'email'\) && inAllowlist\('email'\)/);
        strict_1.default.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'sms'\) && inAllowlist\('sms'\)/);
    });
    (0, node_test_1.it)('a campaign only sends push directly and reuses createNotificationForUser(eventKey, ...) for the other channels — no parallel consent bypass', () => {
        strict_1.default.match(broadcastSrc, /const notificationId = await createNotificationForUser\(uid, eventKey, payload, \{ channelAllowlist \}\)/);
        strict_1.default.match(broadcastSrc, /sendPushToUser\(\s*uid,\s*title,\s*body,/);
    });
    (0, node_test_1.it)("a recipient whose every requested channel is consent-gated off (createNotificationForUser returns null) counts as 'skipped', not 'sent' — the 2026-10-29 incident where a campaign reported sent === targeted and failed === 0 while nothing actually went out, because marketingSms/marketingEmail default to false and no recipient had opted in yet", () => {
        strict_1.default.match(broadcastSrc, /type SendOutcome = 'sent' \| 'skipped' \| 'failed'/);
        strict_1.default.match(broadcastSrc, /reachedViaEngine = notificationId !== null/);
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(true, null), 'sent');
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(false, null), 'skipped');
    });
    (0, node_test_1.it)("push counts as reaching a recipient only when FCM accepted it (status 'sent'); no_token is skipped and failed is failed — 2026-12-09: every push attempt used to count, so '54/54 sent' hid users with no token or an expired one", () => {
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(false, 'sent'), 'sent');
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(false, 'no_token'), 'skipped');
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(false, 'failed'), 'failed');
        // Another channel got through: the recipient is reached, the push detail stays honest.
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(true, 'failed'), 'sent');
        strict_1.default.equal((0, broadcast_campaign_1.classifyRecipient)(true, 'no_token'), 'sent');
        // The push result is read, not ignored.
        strict_1.default.match(broadcastSrc, /push = result\.status;/);
        strict_1.default.doesNotMatch(broadcastSrc, /reachedViaPush = true/);
    });
    (0, node_test_1.it)('stats keep targeted/sent/skipped/failed and add a per-channel push breakdown that adds up', () => {
        const tally = (0, broadcast_campaign_1.tallyResults)([
            { outcome: 'sent', push: 'sent' },
            { outcome: 'skipped', push: 'no_token' },
            { outcome: 'skipped', push: 'no_token' },
            { outcome: 'failed', push: 'failed' },
            { outcome: 'sent', push: 'failed' }, // reached through in-app
            { outcome: 'skipped', push: null }, // no push channel, consent off
            { outcome: 'failed', push: null }, // threw
        ]);
        strict_1.default.deepEqual(tally, {
            sent: 2,
            skipped: 3,
            failed: 2,
            push: { sent: 1, noToken: 2, failed: 2 },
        });
        strict_1.default.equal(tally.sent + tally.skipped + tally.failed, 7);
    });
    (0, node_test_1.it)('isCommercial defaults to true (safe/marketing-gated) on both create and send — a staff member must explicitly pass false per campaign to use the non-commercial (always-on transactional) path, so the default never silently bypasses marketing consent', () => {
        strict_1.default.match(broadcastSrc, /const isCommercial = request\.data\?\.isCommercial !== false;/);
        strict_1.default.match(broadcastSrc, /const isCommercial = campaign\.isCommercial !== false;/);
        strict_1.default.match(broadcastSrc, /const eventKey = isCommercial \? 'marketing' : 'broadcastAnnouncement';/);
        strict_1.default.match(broadcastSrc, /isCommercial,\n\s*status: 'draft'/);
    });
    (0, node_test_1.it)("broadcastAnnouncement is a real, registered non-marketing event key using the always-on transactional consent bucket, not a new parallel bypass mechanism", () => {
        const typesSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'notification_types.ts'), 'utf8');
        const catalogSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'event_catalog.ts'), 'utf8');
        const defaultsSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'notifications', 'notification_settings_defaults.ts'), 'utf8');
        strict_1.default.match(typesSrc, /\| 'broadcastAnnouncement'/);
        strict_1.default.match(catalogSrc, /broadcastAnnouncement: \{[\s\S]{0,80}\}/);
        strict_1.default.doesNotMatch(catalogSrc, /broadcastAnnouncement: \{[\s\S]{0,120}isMarketing/);
        strict_1.default.match(defaultsSrc, /broadcastAnnouncement: \{ email: true, sms: true, inApp: true \}/);
    });
    (0, node_test_1.it)('sendBroadcastCampaignHandler tallies sent/skipped/failed separately and persists + returns all three, instead of folding skipped into sent', () => {
        strict_1.default.match(broadcastSrc, /const \{ sent, skipped, failed, push \} = tallyResults\(results\);/);
        strict_1.default.match(broadcastSrc, /stats: \{ targeted: audience\.length, sent, skipped, failed, push \}/);
        strict_1.default.match(broadcastSrc, /return \{ ok: true, targeted: audience\.length, sent, skipped, failed, push \};/);
    });
    (0, node_test_1.it)('broadcast_campaigns is locked to Admin-SDK-only writes in firestore.rules', () => {
        strict_1.default.match(rulesSrc, /match \/broadcast_campaigns\/\{campaignId\}\s*\{[\s\S]{0,200}allow create, update, delete: if false;/);
    });
    (0, node_test_1.it)('"kategoriye göre usta" filter: only narrows the providers audience, uses the exact canonical category helper, and is stored on the draft so send re-resolves the same audience', () => {
        strict_1.default.match(broadcastSrc, /if \(audienceType !== 'providers' \|\| !Array\.isArray\(raw\)\) return \[\];/);
        strict_1.default.match(broadcastSrc, /providerHasAnyCategory\(\{ \.\.\.data, uid: d\.id \}, serviceCategories\)/);
        strict_1.default.match(broadcastSrc, /serviceCategories,\s*actionRoute,\s*isCommercial,\s*status: 'draft'/);
        strict_1.default.match(broadcastSrc, /parseServiceCategories\(campaign\.serviceCategories, audienceType\)/);
        strict_1.default.equal((broadcastSrc.match(/resolveAudience\(audienceType, isTestData, serviceCategories\)/g) ?? []).length, 2);
    });
    (0, node_test_1.it)('tap target: only allowlisted routes, stored on the draft, re-validated at send, and carried to both the in-app card (actionRoute) and push (data.route)', () => {
        strict_1.default.match(broadcastSrc, /BROADCAST_ACTION_ROUTES = \['\/provider_products', '\/products'\] as const/);
        strict_1.default.match(broadcastSrc, /parseActionRoute\(request\.data\?\.actionRoute\)/);
        strict_1.default.match(broadcastSrc, /parseActionRoute\(campaign\.actionRoute\)/);
        strict_1.default.match(broadcastSrc, /serviceCategories,\s*actionRoute,\s*isCommercial,/);
        strict_1.default.match(broadcastSrc, /\{ title, body, actionRoute \}/);
        strict_1.default.match(broadcastSrc, /\{ type: 'marketing', route: actionRoute \}/);
    });
});
