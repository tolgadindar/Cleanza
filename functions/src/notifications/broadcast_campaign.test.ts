import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { classifyRecipient, tallyResults } from './broadcast_campaign';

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

  it('audience resolution does not filter Firestore by the literal accountStatus/userType fields (most real user docs never set them) — it fetches and matches in memory, reusing the exact same customer/provider definition as the Müşteriler/Ustalar/Tüm Kullanıcılar admin lists instead of re-deriving its own', () => {
    assert.doesNotMatch(broadcastSrc, /where\('accountStatus', '==', 'active'\)/);
    assert.doesNotMatch(broadcastSrc, /where\('userType', '==', 'customer'\)/);
    assert.doesNotMatch(broadcastSrc, /where\('userType', '==', 'provider'\)/);
    assert.doesNotMatch(broadcastSrc, /where\('status', '==', 'active'\)/);
    assert.match(broadcastSrc, /function isActiveUser\(data: Json\)/);
    assert.match(broadcastSrc, /data\.isActive !== false/);
    assert.match(broadcastSrc, /import \{\s*matchesEnvironmentScope,\s*isCustomerUser,\s*isAnyProviderUser,\s*\} from '\.\.\/admin\/admin_operations'/);
    assert.match(broadcastSrc, /isCustomerUser\(data\) && !isAnyProviderUser\(data\)/);
  });

  it("audience query orders by createdAt, matching listAdminCustomersHandler/listAdminAllUsersHandler so a doc with no createdAt (invisible on every other admin list) can't receive a broadcast either", () => {
    assert.match(broadcastSrc, /collection\('users'\)\s*\.orderBy\('createdAt', 'desc'\)/);
  });

  it('audience resolution requires a non-empty roles array, excluding ad hoc/manual test docs that carry only a bare userType string with no real signup fields', () => {
    assert.match(broadcastSrc, /!Array\.isArray\(data\.roles\) \|\| data\.roles\.length === 0\) return false/);
  });

  it('sandbox/test campaigns are scoped to isTestData users only, and live campaigns exclude test/sandbox users, never the other way round', () => {
    assert.match(broadcastSrc, /matchesEnvironmentScope\(data, isTestData\)/);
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

  it('a campaign only sends push directly and reuses createNotificationForUser(eventKey, ...) for the other channels — no parallel consent bypass', () => {
    assert.match(broadcastSrc, /const notificationId = await createNotificationForUser\(uid, eventKey, payload, \{ channelAllowlist \}\)/);
    assert.match(broadcastSrc, /sendPushToUser\(\s*uid,\s*title,\s*body,/);
  });

  it("a recipient whose every requested channel is consent-gated off (createNotificationForUser returns null) counts as 'skipped', not 'sent' — the 2026-10-29 incident where a campaign reported sent === targeted and failed === 0 while nothing actually went out, because marketingSms/marketingEmail default to false and no recipient had opted in yet", () => {
    assert.match(broadcastSrc, /type SendOutcome = 'sent' \| 'skipped' \| 'failed'/);
    assert.match(broadcastSrc, /reachedViaEngine = notificationId !== null/);
    assert.equal(classifyRecipient(true, null), 'sent');
    assert.equal(classifyRecipient(false, null), 'skipped');
  });

  it("push counts as reaching a recipient only when FCM accepted it (status 'sent'); no_token is skipped and failed is failed — 2026-12-09: every push attempt used to count, so '54/54 sent' hid users with no token or an expired one", () => {
    assert.equal(classifyRecipient(false, 'sent'), 'sent');
    assert.equal(classifyRecipient(false, 'no_token'), 'skipped');
    assert.equal(classifyRecipient(false, 'failed'), 'failed');
    // Another channel got through: the recipient is reached, the push detail stays honest.
    assert.equal(classifyRecipient(true, 'failed'), 'sent');
    assert.equal(classifyRecipient(true, 'no_token'), 'sent');
    // The push result is read, not ignored.
    assert.match(broadcastSrc, /push = result\.status;/);
    assert.doesNotMatch(broadcastSrc, /reachedViaPush = true/);
  });

  it('stats keep targeted/sent/skipped/failed and add a per-channel push breakdown that adds up', () => {
    const tally = tallyResults([
      { outcome: 'sent', push: 'sent' },
      { outcome: 'skipped', push: 'no_token' },
      { outcome: 'skipped', push: 'no_token' },
      { outcome: 'failed', push: 'failed' },
      { outcome: 'sent', push: 'failed' }, // reached through in-app
      { outcome: 'skipped', push: null }, // no push channel, consent off
      { outcome: 'failed', push: null }, // threw
    ]);
    assert.deepEqual(tally, {
      sent: 2,
      skipped: 3,
      failed: 2,
      push: { sent: 1, noToken: 2, failed: 2 },
    });
    assert.equal(tally.sent + tally.skipped + tally.failed, 7);
  });

  it('isCommercial defaults to true (safe/marketing-gated) on both create and send — a staff member must explicitly pass false per campaign to use the non-commercial (always-on transactional) path, so the default never silently bypasses marketing consent', () => {
    assert.match(broadcastSrc, /const isCommercial = request\.data\?\.isCommercial !== false;/);
    assert.match(broadcastSrc, /const isCommercial = campaign\.isCommercial !== false;/);
    assert.match(broadcastSrc, /const eventKey = isCommercial \? 'marketing' : 'broadcastAnnouncement';/);
    assert.match(broadcastSrc, /isCommercial,\n\s*status: 'draft'/);
  });

  it("broadcastAnnouncement is a real, registered non-marketing event key using the always-on transactional consent bucket, not a new parallel bypass mechanism", () => {
    const typesSrc = readFileSync(join(root, 'src', 'notifications', 'notification_types.ts'), 'utf8');
    const catalogSrc = readFileSync(join(root, 'src', 'notifications', 'event_catalog.ts'), 'utf8');
    const defaultsSrc = readFileSync(join(root, 'src', 'notifications', 'notification_settings_defaults.ts'), 'utf8');
    assert.match(typesSrc, /\| 'broadcastAnnouncement'/);
    assert.match(catalogSrc, /broadcastAnnouncement: \{[\s\S]{0,80}\}/);
    assert.doesNotMatch(catalogSrc, /broadcastAnnouncement: \{[\s\S]{0,120}isMarketing/);
    assert.match(defaultsSrc, /broadcastAnnouncement: \{ email: true, sms: true, inApp: true \}/);
  });

  it('sendBroadcastCampaignHandler tallies sent/skipped/failed separately and persists + returns all three, instead of folding skipped into sent', () => {
    assert.match(broadcastSrc, /const \{ sent, skipped, failed, push \} = tallyResults\(results\);/);
    assert.match(broadcastSrc, /stats: \{ targeted: audience\.length, sent, skipped, failed, push \}/);
    assert.match(broadcastSrc, /return \{ ok: true, targeted: audience\.length, sent, skipped, failed, push \};/);
  });

  it('broadcast_campaigns is locked to Admin-SDK-only writes in firestore.rules', () => {
    assert.match(rulesSrc, /match \/broadcast_campaigns\/\{campaignId\}\s*\{[\s\S]{0,200}allow create, update, delete: if false;/);
  });
  it('"kategoriye göre usta" filter: only narrows the providers audience, uses the exact canonical category helper, and is stored on the draft so send re-resolves the same audience', () => {
    assert.match(broadcastSrc, /if \(audienceType !== 'providers' \|\| !Array\.isArray\(raw\)\) return \[\];/);
    assert.match(broadcastSrc, /providerHasAnyCategory\(\{ \.\.\.data, uid: d\.id \}, serviceCategories\)/);
    assert.match(broadcastSrc, /serviceCategories,\s*actionRoute,\s*isCommercial,\s*status: 'draft'/);
    assert.match(broadcastSrc, /parseServiceCategories\(campaign\.serviceCategories, audienceType\)/);
    assert.equal((broadcastSrc.match(/resolveAudience\(audienceType, isTestData, serviceCategories\)/g) ?? []).length, 2);
  });
  it('tap target: only allowlisted routes, stored on the draft, re-validated at send, and carried to both the in-app card (actionRoute) and push (data.route)', () => {
    assert.match(broadcastSrc, /BROADCAST_ACTION_ROUTES = \['\/provider_products', '\/products'\] as const/);
    assert.match(broadcastSrc, /parseActionRoute\(request\.data\?\.actionRoute\)/);
    assert.match(broadcastSrc, /parseActionRoute\(campaign\.actionRoute\)/);
    assert.match(broadcastSrc, /serviceCategories,\s*actionRoute,\s*isCommercial,/);
    assert.match(broadcastSrc, /\{ title, body, actionRoute \}/);
    assert.match(broadcastSrc, /\{ type: 'marketing', route: actionRoute \}/);
  });
});
