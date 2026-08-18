"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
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
    (0, node_test_1.it)('audience resolution uses the real user schema fields (accountStatus, userType) not the broken legacy `status` field', () => {
        strict_1.default.match(broadcastSrc, /where\('accountStatus', '==', 'active'\)/);
        strict_1.default.match(broadcastSrc, /where\('userType', '==', 'customer'\)/);
        strict_1.default.match(broadcastSrc, /where\('userType', '==', 'provider'\)/);
        strict_1.default.doesNotMatch(broadcastSrc, /where\('status', '==', 'active'\)/);
    });
    (0, node_test_1.it)('sandbox/test campaigns are scoped to isTestData users only, never real ones', () => {
        strict_1.default.match(broadcastSrc, /where\('isTestData', '==', true\)/);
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
    (0, node_test_1.it)('a campaign only sends push directly and reuses createNotificationForUser("marketing", ...) for the other channels — no parallel consent bypass', () => {
        strict_1.default.match(broadcastSrc, /createNotificationForUser\(uid, 'marketing', \{ title, body \}, \{ channelAllowlist \}\)/);
        strict_1.default.match(broadcastSrc, /sendPushToUser\(uid, title, body/);
    });
    (0, node_test_1.it)('broadcast_campaigns is locked to Admin-SDK-only writes in firestore.rules', () => {
        strict_1.default.match(rulesSrc, /match \/broadcast_campaigns\/\{campaignId\}\s*\{[\s\S]{0,200}allow create, update, delete: if false;/);
    });
});
