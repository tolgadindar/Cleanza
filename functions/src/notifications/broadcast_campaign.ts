import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { CUSTOMER_JOB_TERMINAL_STATUSES } from '../marketplace/customer_open_jobs_policy';
import { createNotificationForUser } from './notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from './notification_secrets';
import { sendPushToUser } from './push_provider';
import {
  matchesEnvironmentScope,
  isCustomerUser,
  isAnyProviderUser,
} from '../admin/admin_operations';

type Json = Record<string, unknown>;
type BroadcastChannel = 'inApp' | 'email' | 'sms' | 'push';
type AudienceType = 'all' | 'customers' | 'providers' | 'customers_with_active_job';

const db = () => adminFirestore();

const AUDIENCE_QUERY_LIMIT = 500;
/** Bounded scan for the "has an active job" segment — approximate on very large
 * job volumes, but the staff sees the resolved count before sending, not a cached one. */
const ACTIVE_JOB_SCAN_LIMIT = 1000;
const SEND_CONCURRENCY = 25;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseChannels(raw: unknown): BroadcastChannel[] {
  if (!Array.isArray(raw)) return [];
  const valid: BroadcastChannel[] = ['inApp', 'email', 'sms', 'push'];
  return raw.filter((c): c is BroadcastChannel => valid.includes(c as BroadcastChannel));
}

function parseAudienceType(raw: unknown): AudienceType {
  const v = text(raw);
  if (v === 'customers' || v === 'providers' || v === 'customers_with_active_job') return v;
  return 'all';
}

async function resolveCustomerIdsWithActiveJob(): Promise<Set<string>> {
  const snap = await db()
    .collection('jobs')
    .orderBy('updatedAt', 'desc')
    .limit(ACTIVE_JOB_SCAN_LIMIT)
    .get();
  const ids = new Set<string>();
  for (const doc of snap.docs) {
    const job = doc.data() as Json;
    const status = String(job.status ?? '');
    if (CUSTOMER_JOB_TERMINAL_STATUSES.has(status)) continue;
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    if (customerId) ids.add(customerId);
  }
  return ids;
}

/** A user doc's `accountStatus` field is only ever written by admin actions
 * (suspend/reactivate) — most real customer and provider docs never have it
 * set. Mirror the same fallback convention `customerIdentityProjection`
 * (admin_operations.ts) already uses for display, so a user with no
 * `accountStatus` field counts as active. */
function isActiveUser(data: Json): boolean {
  if (typeof data.accountStatus === 'string') return data.accountStatus === 'active';
  return data.isActive !== false;
}

export async function resolveAudience(
  audienceType: AudienceType,
  isTestData: boolean,
): Promise<string[]> {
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
      const data = d.data() as Json;
      // Same environment scope as every other admin list (matchesEnvironmentScope
      // in admin_operations.ts). "Customer" here means "has a customer flag and
      // never touched a provider application at all" (isAnyProviderUser, not the
      // narrower isApprovedProviderUser listAdminCustomersHandler uses) — a
      // pending usta applicant is still mid-provider-signup and must not be
      // addressed as a regular customer in a marketing send. This is the exact
      // same rule the CRM "Tüm Kullanıcılar" directory uses to label a row
      // "Müşteri" vs "Müşteri + Usta", so the two stay consistent.
      if (!matchesEnvironmentScope(data, isTestData)) return false;
      if (!isActiveUser(data)) return false;
      // A real signup (customer job-create flow, provider quick-signup, phone
      // OTP) always writes a non-empty `roles` array alongside isCustomer/
      // isProvider/userType. Found 2026-10-29: dozens of docs in this project
      // carry only a bare `userType` string with no roles/isCustomer/isProvider
      // at all — ad hoc/manual test records, not real accounts — which inflated
      // "Herkes" from the real ~37 to 89. Require roles so a broadcast only
      // ever reaches accounts that went through a real signup path.
      if (!Array.isArray(data.roles) || data.roles.length === 0) return false;
      if (audienceType === 'all') return true;
      if (audienceType === 'providers') return isAnyProviderUser(data);
      // 'customers' and 'customers_with_active_job'
      return isCustomerUser(data) && !isAnyProviderUser(data);
    })
    .map((d) => d.id);

  if (audienceType === 'customers_with_active_job') {
    const activeCustomerIds = await resolveCustomerIdsWithActiveJob();
    uids = uids.filter((uid) => activeCustomerIds.has(uid));
  }
  return uids;
}

type SendOutcome = 'sent' | 'skipped' | 'failed';

/** createNotificationForUser returns null specifically when every requested
 * channel is off for this user (no marketing consent, or the user turned the
 * event off) — a deliberate, silent no-op, not an error. Counting that as
 * "sent" is exactly how a campaign with real targetedCount can finish with
 * sent === targeted and failed === 0 while nothing actually went out
 * (2026-10-29: happened to every recipient on the first real campaign, since
 * marketingSms/marketingEmail default to false and no one had opted in yet).
 * Distinguish 'skipped' so staff see the true delivered count, not a count
 * that only means "did not throw". */
async function sendToRecipient(
  uid: string,
  title: string,
  body: string,
  channels: BroadcastChannel[],
  isCommercial: boolean,
): Promise<SendOutcome> {
  try {
    const channelAllowlist = channels.filter(
      (c): c is 'inApp' | 'email' | 'sms' => c !== 'push',
    );
    let reachedViaEngine = false;
    if (channelAllowlist.length > 0) {
      // 'marketing' requires marketingSms/marketingEmail opt-in consent
      // (defaults off). 'broadcastAnnouncement' is the non-commercial path —
      // a staff member explicitly marked this specific campaign as having no
      // sales/discount/campaign content, so it uses the always-on
      // transactional bucket instead. Never inferred from message text.
      const eventKey = isCommercial ? 'marketing' : 'broadcastAnnouncement';
      const notificationId = await createNotificationForUser(uid, eventKey, { title, body }, { channelAllowlist });
      reachedViaEngine = notificationId !== null;
    }
    let reachedViaPush = false;
    if (channels.includes('push')) {
      await sendPushToUser(uid, title, body, { type: 'marketing' });
      reachedViaPush = true;
    }
    if (reachedViaEngine || reachedViaPush) return 'sent';
    // Every requested channel was consent-gated off for this user.
    return 'skipped';
  } catch (error) {
    console.error('BROADCAST_RECIPIENT_FAILED', { uid, error: (error as Error)?.message });
    return 'failed';
  }
}

export async function createBroadcastCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'messaging.manage');

  const title = text(request.data?.title);
  const body = text(request.data?.body);
  const channels = parseChannels(request.data?.channels);
  const audienceType = parseAudienceType(request.data?.audienceType);
  // Defaults true (commercial/marketing-gated) — a staff member must
  // explicitly pass false, per send, to use the non-commercial path. Never
  // flip this default: it is what keeps an ordinary promotional campaign
  // behind real marketing consent.
  const isCommercial = request.data?.isCommercial !== false;

  if (!title || !body) {
    throw new HttpsError('invalid-argument', 'Başlık ve mesaj metni gerekli.');
  }
  if (channels.length === 0) {
    throw new HttpsError('invalid-argument', 'En az bir kanal seçilmeli.');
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
    isCommercial,
    status: 'draft',
    targetedCount: audience.length,
    isTestData,
    testRunId: ctx.testRunId || null,
    createdBy: ctx.staffId,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, campaignId: ref.id, targetedCount: audience.length };
}

export async function sendBroadcastCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'messaging.send');

  const campaignId = text(request.data?.campaignId);
  if (!campaignId) throw new HttpsError('invalid-argument', 'campaignId gerekli.');

  const ref = db().collection('broadcast_campaigns').doc(campaignId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kampanya bulunamadı.');
  const campaign = snap.data() as Json;
  if (campaign.status !== 'draft') {
    throw new HttpsError('failed-precondition', 'Bu kampanya zaten gönderilmiş veya işleniyor.');
  }

  await ref.set(
    { status: 'sending', sendStartedAt: FieldValue.serverTimestamp(), sentBy: ctx.staffId },
    { merge: true },
  );

  const title = String(campaign.title ?? '');
  const body = String(campaign.body ?? '');
  const channels = parseChannels(campaign.channels);
  const audienceType = parseAudienceType(campaign.audienceType);
  const isTestData = campaign.isTestData === true;
  // Old drafts created before this field existed default to commercial —
  // same safe default as createBroadcastCampaignHandler.
  const isCommercial = campaign.isCommercial !== false;
  const audience = await resolveAudience(audienceType, isTestData);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (let i = 0; i < audience.length; i += SEND_CONCURRENCY) {
    const batch = audience.slice(i, i + SEND_CONCURRENCY);
    const results = await Promise.all(
      batch.map((uid) => sendToRecipient(uid, title, body, channels, isCommercial)),
    );
    for (const outcome of results) {
      if (outcome === 'sent') sent += 1;
      else if (outcome === 'skipped') skipped += 1;
      else failed += 1;
    }
  }

  await ref.set(
    {
      status: 'completed',
      stats: { targeted: audience.length, sent, skipped, failed },
      sendCompletedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true, targeted: audience.length, sent, skipped, failed };
}

export const createBroadcastCampaign = onCall(createBroadcastCampaignHandler);
export const sendBroadcastCampaign = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  sendBroadcastCampaignHandler,
);
