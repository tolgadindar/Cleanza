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
import { createHash, randomBytes } from 'crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { sendSmsNotification } from '../notifications/sms_provider';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { ELEVENLABS_API_KEY, fetchCallWithAnswers } from '../support/voice_outbound_satisfaction_call';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  DAILY_LIMITS_COLLECTION,
  istanbulDayKey,
  millisOf,
  serviceLabelForCall,
} from './customer_lead_follow_up';
import { CUSTOMER_QUICK_LEADS_COLLECTION, sendLeadStillWaitingAlert } from './customer_quick_lead';
import {
  decideLinkCare,
  FIRM_INVOICES_COLLECTION,
  isRequestLinkToken,
  LeadRequestLink,
  linkWasPromised,
  prefillFromAnswers,
  readFirmInvoice,
  readRequestLinkSettings,
  reminderTime,
  REQUEST_LINK_SETTINGS_DOC,
  REQUEST_LINK_SMS,
  REQUEST_LINK_TTL_MS,
  REQUEST_LINKS_COLLECTION,
  requestLinkId,
  RequestLinkSettings,
  RequestPrefill,
  requestLinkUrl,
  SERVICE_CATEGORY_IDS,
} from './customer_request_link_core';
import { izmirDistricts } from './product_order_core';
import { resolveServiceAvailability } from './resolve_service_availability';

const db = () => adminFirestore();
type Json = Record<string, unknown>;

const TOKEN_BYTES = 12;
/** Used and expired links are deleted this long after they stop working. */
const LINK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** Calls older than this are not looked at by the cron any more. */
const CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000;
/** The webhook normally answers first. */
const CATCH_UP_AFTER_MS = 10 * 60 * 1000;

const INVALID_LINK_MESSAGE = 'Bu bağlantı çalışmıyor. Süresi dolmuş olabilir.';

export async function loadRequestLinkSettings(): Promise<RequestLinkSettings> {
  const snap = await db().collection('system_settings').doc(REQUEST_LINK_SETTINGS_DOC).get();
  return readRequestLinkSettings(snap.data());
}

const leadRef = (leadId: string) => db().collection(CUSTOMER_QUICK_LEADS_COLLECTION).doc(leadId);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One unit of the daily ceiling for this feature's SMS; false = used up. */
async function takeDailySms(cap: number, nowMs: number): Promise<boolean> {
  const ref = db().collection(DAILY_LIMITS_COLLECTION).doc(`link_${istanbulDayKey(nowMs)}`);
  return db().runTransaction(async (tx) => {
    const used = Number((await tx.get(ref)).data()?.sms) || 0;
    if (used >= cap) return false;
    tx.set(ref, { sms: used + 1, updatedAt: new Date(nowMs) }, { merge: true });
    return true;
  });
}

async function createLink(leadId: string, nowMs: number): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  await db().collection(REQUEST_LINKS_COLLECTION).doc(requestLinkId(token)).set({
    leadId,
    createdAt: new Date(nowMs),
    expiresAt: new Date(nowMs + REQUEST_LINK_TTL_MS),
  });
  return requestLinkUrl(token);
}

async function sendSms(toPhone: string, message: string): Promise<boolean> {
  return (await sendSmsNotification({ toPhone, message })).status === 'sent';
}

/** false only when we know that nobody can take the job there; an unknown place or error is not a no. */
async function someoneCanTakeIt(service: string, prefill: RequestPrefill): Promise<boolean> {
  const categoryId = SERVICE_CATEGORY_IDS[service];
  if (!categoryId || !prefill.city || !prefill.district) return true;
  try {
    const result = await resolveServiceAvailability({
      city: prefill.city,
      district: prefill.district,
      categoryId,
      categoryName: service,
    });
    return result.available;
  } catch (error) {
    console.error('REQUEST_LINK_AVAILABILITY_FAILED', { message: errorMessage(error) });
    return true;
  }
}

export interface FinishedLeadCall {
  leadId: string;
  conversationId: string;
  agentLines: string[];
  userLines: string[];
  answers: Json;
}

export type LinkSendResult = 'off' | 'not_promised' | 'already_handled' | 'sent' | 'no_usta' | 'failed';

/**
 * Sends the SMS Elif announced. Called by the ElevenLabs webhook right after the
 * call and, if that never came, by the cron. The claim on the request makes it
 * go at most once. Never throws.
 */
export async function sendRequestLinkAfterCall(call: FinishedLeadCall, nowMs = Date.now()): Promise<LinkSendResult> {
  try {
    const settings = await loadRequestLinkSettings();
    if (!settings.enabled) return 'off';
    if (!linkWasPromised(call.agentLines, call.userLines)) return 'not_promised';
    const ref = leadRef(call.leadId);
    const prefill = prefillFromAnswers(call.answers, izmirDistricts());
    const lead = await db().runTransaction(async (tx) => {
      const data = (await tx.get(ref)).data() as Json | undefined;
      if (!data || typeof data.phone !== 'string' || !data.phone || data.requestLink) return null;
      if ((data.followUp as { optOut?: boolean } | undefined)?.optOut === true) return null;
      tx.update(ref, {
        requestLink: { state: 'sending', conversationId: call.conversationId, sentAt: nowMs },
        phoneAnswers: prefill,
      });
      return data;
    });
    if (!lead) return 'already_handled';

    const category = String(lead.category ?? '');
    const available = await someoneCanTakeIt(serviceLabelForCall(category), prefill);
    let sent = false;
    if (await takeDailySms(settings.dailySmsCap, nowMs)) {
      const message = available
        ? REQUEST_LINK_SMS.link(await createLink(call.leadId, nowMs))
        : REQUEST_LINK_SMS.noUsta();
      sent = await sendSms(lead.phone as string, message);
    }
    const state = !sent ? 'failed' : available ? 'sent' : 'no_usta';
    await ref.update({
      'requestLink.state': state,
      ...(state === 'sent' ? { 'requestLink.remindAt': reminderTime(nowMs) } : {}),
    });
    // The caller was told an SMS would come, or there is no usta: someone has to look.
    if (state === 'failed') await sendLeadStillWaitingAlert(call.leadId, category, 'link_failed');
    if (!available) await sendLeadStillWaitingAlert(call.leadId, category, 'no_usta');
    console.log('REQUEST_LINK_SMS', { leadId: call.leadId, state });
    return state;
  } catch (error) {
    console.error('REQUEST_LINK_FAILED', { leadId: call.leadId, message: errorMessage(error) });
    return 'failed';
  }
}

// ---- Page and app ----

function invalidLink(): HttpsError {
  return new HttpsError('failed-precondition', INVALID_LINK_MESSAGE, { reasonCode: 'request_link_invalid' });
}

async function customerJob(jobId: string, uid: string): Promise<Json | null> {
  if (!jobId || jobId.includes('/')) return null;
  const job = (await db().collection('jobs').doc(jobId).get()).data() as Json | undefined;
  return job && job.customerId === uid ? job : null;
}

/** The new member's own, proven number; a forwarded link never sends an SMS to somebody else's. */
async function sendTrackingSms(uid: string, job: Json, nowMs: number): Promise<boolean> {
  const user = (await db().collection('users').doc(uid).get()).data() as Json | undefined;
  const phone = user?.phoneVerified === true ? String(user.phoneNumberE164 ?? user.phoneNumber ?? '') : '';
  if (!phone) return false;
  const { dailySmsCap } = await loadRequestLinkSettings();
  if (!(await takeDailySms(dailySmsCap, nowMs))) return false;
  return sendSms(phone, job.cleanzaManaged === true ? REQUEST_LINK_SMS.trackManaged() : REQUEST_LINK_SMS.track());
}

/**
 * Public, the token is the key.
 *  - `action: 'open'`: what the form is filled with.
 *  - `action: 'attach'`: (signed in) the job this link became; optional firm
 *    invoice details. Uses the link up and sends the tracking SMS once.
 */
export async function customerRequestLinkHandler(request: CallableRequest) {
  const ip = String(request.rawRequest?.ip ?? 'unknown');
  await assertUserRateLimit({
    subjectId: createHash('sha256').update(ip).digest('hex').slice(0, 32),
    action: 'customerRequestLink',
    maxAttempts: 40,
    windowSeconds: 60 * 60,
  });
  const token = request.data?.token;
  if (!isRequestLinkToken(token)) throw invalidLink();
  const link = (await db().collection(REQUEST_LINKS_COLLECTION).doc(requestLinkId(token)).get()).data();
  const nowMs = Date.now();
  if (!link || (millisOf(link.expiresAt) ?? 0) <= nowMs) throw invalidLink();
  const ref = leadRef(String(link.leadId));
  const lead = (await ref.get()).data() as Json | undefined;
  // A deleted request takes its links with it.
  if (!lead) throw invalidLink();
  const state = lead.requestLink as LeadRequestLink | undefined;

  if (request.data?.action !== 'attach') {
    if (state?.state === 'used') return { ok: true, status: 'used' };
    if (!state?.openedAt) await ref.update({ 'requestLink.openedAt': nowMs });
    const service = serviceLabelForCall(lead.category);
    const answers = (lead.phoneAnswers ?? {}) as Partial<RequestPrefill>;
    return {
      ok: true,
      status: 'ready',
      // Same for every link of this request: the page keeps a half-filled form by it.
      requestKey: requestLinkId(`request:${link.leadId}`).slice(0, 16),
      service: SERVICE_CATEGORY_IDS[service] ? service : '',
      city: answers.city ?? '',
      district: answers.district ?? '',
      neighborhood: answers.neighborhood ?? '',
      problem: answers.problem ?? '',
      when: answers.when ?? '',
    };
  }

  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = String(request.data?.jobId ?? '').trim();
  const job = await customerJob(jobId, uid);
  if (!job) throw new HttpsError('permission-denied', 'Talep bulunamadı.');
  const invoice = readFirmInvoice(request.data?.invoice);
  if (invoice === 'invalid') {
    throw new HttpsError('invalid-argument', 'Firma unvanını, vergi dairesini ve 10 haneli vergi numarasını kontrol edin.');
  }
  // Before the link is used up, so that a failed write can be repeated.
  if (invoice) {
    await db().collection(FIRM_INVOICES_COLLECTION).doc(jobId).set({ ...invoice, customerId: uid, createdAt: new Date(nowMs) });
  }
  const first = await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() as Json | undefined;
    if (!fresh || (fresh.requestLink as LeadRequestLink | undefined)?.state === 'used') return false;
    tx.update(ref, {
      'requestLink.state': 'used',
      'requestLink.jobId': jobId,
      'requestLink.usedAt': nowMs,
      ...((fresh.followUp as Json | undefined)?.state === 'active'
        ? { 'followUp.state': 'stopped', 'followUp.reason': 'job_created' }
        : {}),
    });
    return true;
  });
  if (!first) return { ok: true, status: 'used' };
  const smsSent = await sendTrackingSms(uid, job, nowMs).catch((error) => {
    console.error('REQUEST_LINK_TRACKING_SMS_FAILED', { jobId, message: errorMessage(error) });
    return false;
  });
  return { ok: true, status: 'attached', smsSent };
}

// ---- Cron ----

/** The job exists but the app could not report it: do not nag, just close. */
async function finishedElsewhere(phone: string, sinceMs: number): Promise<string> {
  const users = await db().collection('users').where('phoneNumberE164', '==', phone).limit(3).get();
  for (const user of users.docs) {
    const jobs = await db().collection('jobs').where('customerId', '==', user.id).limit(50).get();
    const job = jobs.docs.find((d) => (millisOf(d.data().createdAt) ?? 0) >= sinceMs);
    if (job) return job.id;
  }
  return '';
}

async function careForSentLinks(settings: RequestLinkSettings, nowMs: number): Promise<void> {
  const snap = await db()
    .collection(CUSTOMER_QUICK_LEADS_COLLECTION)
    .where('requestLink.state', 'in', ['sent', 'sending'])
    .limit(300)
    .get();
  for (const doc of snap.docs) {
    const lead = doc.data();
    const action = decideLinkCare(lead, nowMs);
    if (action === 'none') continue;
    try {
      if (action === 'interrupted') {
        await doc.ref.update({ 'requestLink.state': 'failed' });
        await sendLeadStillWaitingAlert(doc.id, String(lead.category ?? ''), 'link_failed');
        continue;
      }
      const jobId = await finishedElsewhere(String(lead.phone ?? ''), (lead.requestLink as LeadRequestLink).sentAt ?? nowMs);
      if (jobId) {
        await doc.ref.update({ 'requestLink.state': 'used', 'requestLink.jobId': jobId });
      } else if (action === 'expire') {
        await doc.ref.update({ 'requestLink.state': 'expired' });
      } else {
        // Recorded first: a crash loses one reminder, never sends two.
        await doc.ref.update({ 'requestLink.reminded': true });
        if (!(await takeDailySms(settings.dailySmsCap, nowMs))) continue;
        const ok = await sendSms(String(lead.phone ?? ''), REQUEST_LINK_SMS.reminder(await createLink(doc.id, nowMs)));
        console.log('REQUEST_LINK_REMINDER', { leadId: doc.id, ok });
      }
    } catch (error) {
      console.error('REQUEST_LINK_CARE_FAILED', { leadId: doc.id, message: errorMessage(error) });
    }
  }
}

/** Calls whose webhook never came. Each conversation is read until it has a result, then once. */
async function catchUpMissedCalls(nowMs: number): Promise<void> {
  const snap = await db()
    .collection(CUSTOMER_QUICK_LEADS_COLLECTION)
    .where('followUp.lastActionAt', '>=', nowMs - CATCH_UP_WINDOW_MS)
    .limit(100)
    .get();
  for (const doc of snap.docs) {
    const lead = doc.data();
    const followUp = lead.followUp as { callConversationIds?: string[]; lastActionAt?: number };
    const conversationId = followUp.callConversationIds?.slice(-1)[0];
    if (lead.requestLink || !conversationId || lead.linkCheckedConversationId === conversationId) continue;
    if (nowMs - (followUp.lastActionAt ?? nowMs) < CATCH_UP_AFTER_MS) continue;
    const call = await fetchCallWithAnswers(conversationId);
    if (!call || call === 'unreadable') continue;
    await sendRequestLinkAfterCall({
      leadId: doc.id,
      conversationId,
      agentLines: call.report.agentLines,
      userLines: call.report.userLines,
      answers: call.answers,
    }, nowMs);
    await doc.ref
      .update({ linkCheckedConversationId: conversationId })
      .catch((error: unknown) => console.error('REQUEST_LINK_CARE_FAILED', { leadId: doc.id, message: errorMessage(error) }));
  }
}

async function deleteOldLinks(nowMs: number): Promise<void> {
  const snap = await db()
    .collection(REQUEST_LINKS_COLLECTION)
    .where('expiresAt', '<', new Date(nowMs - LINK_RETENTION_MS))
    .limit(200)
    .get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

export async function runCustomerRequestLinks(nowMs = Date.now()): Promise<void> {
  const settings = await loadRequestLinkSettings();
  if (!settings.enabled) return;
  await catchUpMissedCalls(nowMs);
  await careForSentLinks(settings, nowMs);
  await deleteOldLinks(nowMs);
}

export const customerRequestLink = onCall({ secrets: [...NOTIFICATION_CHANNEL_SECRETS] }, customerRequestLinkHandler);

export const customerRequestLinkCron = onSchedule(
  {
    schedule: 'every 10 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY],
    maxInstances: 1,
    timeoutSeconds: 300,
  },
  async () => {
    await runCustomerRequestLinks();
  },
);
