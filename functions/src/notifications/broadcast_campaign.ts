import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { CUSTOMER_JOB_TERMINAL_STATUSES } from '../marketplace/customer_open_jobs_policy';
import { createNotificationForUser } from './notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from './notification_secrets';
import { sendPushToUser } from './push_provider';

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

export async function resolveAudience(
  audienceType: AudienceType,
  isTestData: boolean,
): Promise<string[]> {
  let query: FirebaseFirestore.Query = db().collection('users').where('accountStatus', '==', 'active');
  if (audienceType === 'customers' || audienceType === 'customers_with_active_job') {
    query = query.where('userType', '==', 'customer');
  } else if (audienceType === 'providers') {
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

async function sendToRecipient(
  uid: string,
  title: string,
  body: string,
  channels: BroadcastChannel[],
): Promise<boolean> {
  try {
    const channelAllowlist = channels.filter(
      (c): c is 'inApp' | 'email' | 'sms' => c !== 'push',
    );
    if (channelAllowlist.length > 0) {
      await createNotificationForUser(uid, 'marketing', { title, body }, { channelAllowlist });
    }
    if (channels.includes('push')) {
      await sendPushToUser(uid, title, body, { type: 'marketing' });
    }
    return true;
  } catch (error) {
    console.error('BROADCAST_RECIPIENT_FAILED', { uid, error: (error as Error)?.message });
    return false;
  }
}

export async function createBroadcastCampaignHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'messaging.manage');

  const title = text(request.data?.title);
  const body = text(request.data?.body);
  const channels = parseChannels(request.data?.channels);
  const audienceType = parseAudienceType(request.data?.audienceType);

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
  const audience = await resolveAudience(audienceType, isTestData);

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < audience.length; i += SEND_CONCURRENCY) {
    const batch = audience.slice(i, i + SEND_CONCURRENCY);
    const results = await Promise.all(
      batch.map((uid) => sendToRecipient(uid, title, body, channels)),
    );
    for (const ok of results) {
      if (ok) sent += 1;
      else failed += 1;
    }
  }

  await ref.set(
    {
      status: 'completed',
      stats: { targeted: audience.length, sent, failed },
      sendCompletedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true, targeted: audience.length, sent, failed };
}

export const createBroadcastCampaign = onCall(createBroadcastCampaignHandler);
export const sendBroadcastCampaign = onCall(
  { secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  sendBroadcastCampaignHandler,
);
