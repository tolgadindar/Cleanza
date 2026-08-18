import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const broadcastSrc = readFileSync(
  join(root, 'src', 'notifications', 'broadcast_campaign.ts'),
  'utf8',
);
const engineSrc = readFileSync(
  join(root, 'src', 'notifications', 'notification_engine.ts'),
  'utf8',
);
const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
const permissionsSrc = readFileSync(
  join(root, 'src', 'admin', 'staff_permissions.ts'),
  'utf8',
);
const rulesSrc = readFileSync(
  join(root, '..', 'firestore.rules'),
  'utf8',
);

describe('broadcast campaigns: permission-gated bulk messaging replaces the insecure legacy callables', () => {
  it('sendNotificationToUser / sendNotificationToSegment no longer exist (were unauthenticated, wrong field name, zero client callers)', () => {
    assert.doesNotMatch(indexSrc, /export const sendNotificationToUser/);
    assert.doesNotMatch(indexSrc, /export const sendNotificationToSegment/);
  });

  it('createBroadcastCampaign / sendBroadcastCampaign are registered in index.ts', () => {
    assert.match(indexSrc, /createBroadcastCampaign/);
    assert.match(indexSrc, /sendBroadcastCampaign/);
  });

  it('every broadcast handler requires staff auth and the correct permission scope', () => {
    assert.match(broadcastSrc, /createBroadcastCampaignHandler[\s\S]{0,200}assertStaffPermission\(ctx, 'messaging\.manage'\)/);
    assert.match(broadcastSrc, /sendBroadcastCampaignHandler[\s\S]{0,200}assertStaffPermission\(ctx, 'messaging\.send'\)/);
  });

  it('audience resolution uses the real user schema fields (accountStatus, userType) not the broken legacy `status` field', () => {
    assert.match(broadcastSrc, /where\('accountStatus', '==', 'active'\)/);
    assert.match(broadcastSrc, /where\('userType', '==', 'customer'\)/);
    assert.match(broadcastSrc, /where\('userType', '==', 'provider'\)/);
    assert.doesNotMatch(broadcastSrc, /where\('status', '==', 'active'\)/);
  });

  it('sandbox/test campaigns are scoped to isTestData users only, never real ones', () => {
    assert.match(broadcastSrc, /where\('isTestData', '==', true\)/);
    assert.match(broadcastSrc, /isTestData = ctx\.environment === 'sandbox'/);
  });

  it('messaging.* scopes exist in the permission catalog', () => {
    assert.match(permissionsSrc, /'messaging\.read'/);
    assert.match(permissionsSrc, /'messaging\.manage'/);
    assert.match(permissionsSrc, /'messaging\.send'/);
  });

  it('createNotificationForUser supports an optional channelAllowlist that narrows (not widens) the user\'s own channel/consent gates', () => {
    assert.match(engineSrc, /channelAllowlist\?: Array<'inApp' \| 'email' \| 'sms'>/);
    assert.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'inApp'\) && inAllowlist\('inApp'\)/);
    assert.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'email'\) && inAllowlist\('email'\)/);
    assert.match(engineSrc, /resolveChannelEnabled\(rawSettings, eventKey, 'sms'\) && inAllowlist\('sms'\)/);
  });

  it('a campaign only sends push directly and reuses createNotificationForUser("marketing", ...) for the other channels — no parallel consent bypass', () => {
    assert.match(broadcastSrc, /createNotificationForUser\(uid, 'marketing', \{ title, body \}, \{ channelAllowlist \}\)/);
    assert.match(broadcastSrc, /sendPushToUser\(uid, title, body/);
  });

  it('broadcast_campaigns is locked to Admin-SDK-only writes in firestore.rules', () => {
    assert.match(rulesSrc, /match \/broadcast_campaigns\/\{campaignId\}\s*\{[\s\S]{0,200}allow create, update, delete: if false;/);
  });
});
