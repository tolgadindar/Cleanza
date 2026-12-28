/**
 * "Geri aranmak istiyorum" on a support request: Elif rings the customer
 * (owner, 2026-12-28: "Elif arasın"). Requests that arrive between 19:00 and
 * 09:00 wait for the morning. The call only collects details, so the support
 * case stays open for the owner afterwards.
 *
 * State lives in `crm_cases.callback` (server only). A request made before this
 * file existed has no such field and is never called by itself.
 */
import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { normalizePhoneE164 } from '../identity/phone_verification_core';
import { phoneIdentityKey, separateBuyerOwnerUid } from '../identity/phone_identity_registry';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffAlert } from '../notifications/notification_triggers_helpers';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  ELEVENLABS_API_KEY,
  fetchCallResult,
  isWithinIstanbulBusinessHours,
  triggerCustomerSupportCallbackCall,
} from './voice_outbound_satisfaction_call';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const text = (value: unknown) => String(value ?? '').trim();

export const MAX_CALLBACK_ATTEMPTS = 3;
export const RESULT_AFTER_MS = 10 * 60_000;
export const RETRY_AFTER_MS = 2 * 3600_000;

/** queued: to be called. calling: waiting for the result. The rest are ends. */
export type CallbackState = 'queued' | 'calling' | 'reached' | 'team' | 'stopped' | 'merged';
const ACTIVE_STATES: CallbackState[] = ['queued', 'calling'];

export type Callback = {
  state: CallbackState;
  category: string;
  attempts: number;
  nextAtMs: number;
  calledAtMs?: number;
  conversationId?: string;
  /** The customer insisted on a person: the webhook has already told the owner. */
  ownerAlerted?: boolean;
};

const callbackOf = (data: Json | undefined) => data?.callback as Callback | undefined;
/** Closed, or somebody on the team has already contacted the customer. */
const isHandled = (data: Json | undefined) =>
  ['resolved', 'closed'].includes(text(data?.status)) || Boolean(data?.lastManualContactKind);

/** One running callback per customer; a second request joins the first call. */
export async function queueSupportCallback(params: {
  caseId: string;
  customerId: string;
  category: string;
  nowMs?: number;
}): Promise<CallbackState> {
  const earlier = await db().collection('crm_cases').where('customerId', '==', params.customerId).limit(100).get();
  const running = earlier.docs.some((doc) => {
    const data = doc.data() as Json;
    const state = callbackOf(data)?.state;
    return doc.id !== params.caseId && !isHandled(data) && state !== undefined && ACTIVE_STATES.includes(state);
  });
  const callback: Callback = {
    state: running ? 'merged' : 'queued',
    category: params.category,
    attempts: 0,
    nextAtMs: params.nowMs ?? Date.now(),
  };
  await db().collection('crm_cases').doc(params.caseId).set({ callback }, { merge: true });
  return callback.state;
}

/**
 * The number to ring, or '' when this account has not proven it by SMS. The
 * profile (`users.phoneNumber`, `phoneVerified`) is the account holder's to
 * write, so on its own it could send Elif to a stranger.
 */
export async function provenPhoneOf(customerId: string): Promise<string> {
  const user = (await db().collection('users').doc(customerId).get()).data() as Json | undefined;
  if (!user || user.isTestAccount === true) return '';
  const phone = normalizePhoneE164(text(user.phoneNumberE164) || text(user.phoneNumber));
  if (!phone) return '';
  const claim = (await db().collection('phone_identity_claims').doc(phoneIdentityKey(phone)).get()).data();
  if (claim?.proven === true) {
    const owner = text(claim.uid);
    if (owner === customerId) return phone;
    // A staff member's or usta's own customer account: the claim is on the owner.
    if (owner && owner === (await separateBuyerOwnerUid(customerId))) return phone;
  }
  const record = await admin.auth().getUser(customerId).catch(() => null);
  return record?.phoneNumber === phone ? phone : '';
}

type Alert = 'reached' | 'unreached' | 'no_phone';
const ALERTS: Record<Alert, { title: string; body: string }> = {
  reached: {
    title: 'Elif destek müşterisiyle görüştü',
    body: 'Talep açık, cevabınızı bekliyor. Görüşme CRM vakasında.',
  },
  unreached: {
    title: 'Destek müşterisine ulaşılamadı',
    body: 'Elif aradı ama görüşemedi. Müşteriyi elle arayın, numara CRM vakasında.',
  },
  no_phone: {
    title: 'Destek müşterisi geri arama bekliyor',
    body: 'Numarası SMS ile doğrulanmadığı için Elif aramadı. CRM vakasından elle arayın.',
  },
};

async function alertStaff(caseId: string, alert: Alert): Promise<void> {
  await notifyStaffAlert({ dedupeKey: `support_callback_${alert}_${caseId}`, ...ALERTS[alert] }).catch((error) =>
    console.error('SUPPORT_CALLBACK_ALERT_FAILED', {
      caseId,
      message: error instanceof Error ? error.message : String(error),
    }),
  );
}

async function finish(caseId: string, state: CallbackState, alert?: Alert): Promise<void> {
  await db().collection('crm_cases').doc(caseId).set({ callback: { state } }, { merge: true });
  if (alert) await alertStaff(caseId, alert);
}

/** Takes the case for this run; null when it was closed or taken meanwhile. */
async function claim(caseId: string, nowMs: number): Promise<{ customerId: string; callback: Callback } | null> {
  const ref = db().collection('crm_cases').doc(caseId);
  return db().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as Json | undefined;
    const callback = callbackOf(data);
    if (!callback || callback.state !== 'queued' || isHandled(data)) return null;
    const next = {
      ...callback,
      state: 'calling' as const,
      attempts: callback.attempts + 1,
      calledAtMs: nowMs,
      conversationId: '',
    };
    tx.set(ref, { callback: next }, { merge: true });
    return { customerId: text(data?.customerId), callback: next };
  });
}

async function placeCall(caseId: string, nowMs: number): Promise<void> {
  const claimed = await claim(caseId, nowMs);
  if (!claimed) return;
  const phone = await provenPhoneOf(claimed.customerId);
  if (!phone) return finish(caseId, 'team', 'no_phone');
  const result = await triggerCustomerSupportCallbackCall({
    caseId,
    customerId: claimed.customerId,
    toNumber: phone,
    category: claimed.callback.category,
  });
  if (result.ok) {
    await db()
      .collection('crm_cases')
      .doc(caseId)
      .set({ callback: { conversationId: result.conversationId } }, { merge: true });
  }
  // A call that could not be placed keeps no conversation id and is tried again below.
}

async function readResult(caseId: string, callback: Callback, nowMs: number): Promise<void> {
  if (nowMs - (callback.calledAtMs ?? 0) < RESULT_AFTER_MS) return;
  const result = callback.conversationId ? await fetchCallResult(caseId, callback.conversationId) : 'not_reached';
  if (result === 'reached') {
    return finish(caseId, 'reached', callback.ownerAlerted === true ? undefined : 'reached');
  }
  // Results we may not read at all: calling blindly could ring the same person again and again.
  if (result === 'unreadable' || callback.attempts >= MAX_CALLBACK_ATTEMPTS) {
    return finish(caseId, 'team', 'unreached');
  }
  await db()
    .collection('crm_cases')
    .doc(caseId)
    .set({ callback: { state: 'queued', nextAtMs: nowMs + RETRY_AFTER_MS } }, { merge: true });
}

export async function runCustomerSupportCallbacks(nowMs: number = Date.now()): Promise<void> {
  const snap = await db().collection('crm_cases').where('callback.state', 'in', ACTIVE_STATES).limit(50).get();
  for (const doc of snap.docs) {
    const data = doc.data() as Json;
    const callback = callbackOf(data);
    if (!callback) continue;
    try {
      if (isHandled(data)) await finish(doc.id, 'stopped');
      else if (callback.state === 'calling') await readResult(doc.id, callback, nowMs);
      else if (callback.nextAtMs <= nowMs && isWithinIstanbulBusinessHours(new Date(nowMs))) {
        await placeCall(doc.id, nowMs);
      }
    } catch (error) {
      console.error('SUPPORT_CALLBACK_FAILED', {
        caseId: doc.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export const customerSupportCallbackCron = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...NOTIFICATION_CHANNEL_SECRETS, ELEVENLABS_API_KEY],
    maxInstances: 1,
    timeoutSeconds: 300,
  },
  async () => {
    await runCustomerSupportCallbacks();
  },
);
