/**
 * Carries a customer's session from the web to a freshly installed Android app
 * (owner, 2026-12-26: "indirdikten sonra da direk hesabı açık bir şekilde olsun").
 *
 * The signed-in web page (web/indir.html) asks for a one-time code and opens the
 * Play Store with it in the install referrer; the app reads it on its first
 * launch and trades it for a session. The code never travels by SMS: whoever
 * only has the SMS gets the plain Play page and signs in with an SMS code.
 *
 *  - customers only, never usta, staff or separate buyer accounts, checked when
 *    the code is made and again when it is used;
 *  - 96 random bits, only the SHA-256 is stored, 1 hour, one use;
 *  - the app asks "is this you?" with the last digits of the number before it
 *    signs in, so a Play link made by somebody else cannot silently put a
 *    person into that somebody's account.
 * Same switch as the request link (system_settings/customerRequestLink).
 */
import { createHash, randomBytes } from 'crypto';
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  isRequestLinkToken,
  readRequestLinkSettings,
  REQUEST_LINK_SETTINGS_DOC,
} from '../marketplace/customer_request_link_core';
import { millisOf } from '../marketplace/customer_lead_follow_up';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { isSeparateBuyerUid } from './phone_identity_registry';
import { evaluateGuestCustomerPhoneAccount, isPrivilegedAccount } from './phone_otp';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

export const APP_HANDOFFS_COLLECTION = 'customer_app_handoffs';
export const APP_HANDOFF_TTL_MS = 60 * 60 * 1000;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza';
const INVALID_MESSAGE = 'Bu oturum bağlantısı artık geçerli değil. SMS koduyla giriş yapın.';

function handoffRef(token: string) {
  return db().collection(APP_HANDOFFS_COLLECTION).doc(createHash('sha256').update(token).digest('hex'));
}

function invalid(): HttpsError {
  return new HttpsError('failed-precondition', INVALID_MESSAGE, { reasonCode: 'app_handoff_invalid' });
}

/** The customer's profile, or null when this account must never be opened this way. */
async function handoffCustomer(uid: string): Promise<Json | null> {
  if (!uid || isSeparateBuyerUid(uid)) return null;
  const [snap, privileged, record] = await Promise.all([
    db().collection('users').doc(uid).get(),
    isPrivilegedAccount(uid),
    admin.auth().getUser(uid).catch(() => null),
  ]);
  const user = snap.data() as Json | undefined;
  if (!user || !record || record.disabled) return null;
  return evaluateGuestCustomerPhoneAccount(user, privileged).allowed ? user : null;
}

/** Play Store address whose install referrer opens this customer's session once. */
export function handoffPlayUrl(token: string): string {
  const referrer = `utm_source=cleanza_web&utm_medium=indir&utm_campaign=musteri_takip&cz=${token}`;
  return `${PLAY_URL}&referrer=${encodeURIComponent(referrer)}`;
}

export async function createCustomerAppHandoffHandler(request: CallableRequest) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  await assertUserRateLimit({ subjectId: uid, action: 'createCustomerAppHandoff', maxAttempts: 10, windowSeconds: 60 * 60 });
  const settings = await db().collection('system_settings').doc(REQUEST_LINK_SETTINGS_DOC).get();
  if (!readRequestLinkSettings(settings.data()).enabled || !(await handoffCustomer(uid))) {
    return { ok: true, playUrl: PLAY_URL, signedIn: false };
  }
  const token = randomBytes(12).toString('base64url');
  const nowMs = Date.now();
  await handoffRef(token).set({
    uid,
    createdAt: new Date(nowMs),
    expiresAt: new Date(nowMs + APP_HANDOFF_TTL_MS),
  });
  return { ok: true, playUrl: handoffPlayUrl(token), signedIn: true };
}

/**
 * Called by the Android app on its first launch.
 *  - `action: 'peek'`: whose account it is (last digits only), nothing is used up;
 *  - `action: 'redeem'`: after the person said "yes, that is me", once.
 */
export async function redeemCustomerAppHandoffHandler(request: CallableRequest) {
  const ip = String(request.rawRequest?.ip ?? 'unknown');
  await assertUserRateLimit({
    subjectId: createHash('sha256').update(ip).digest('hex').slice(0, 32),
    action: 'redeemCustomerAppHandoff',
    maxAttempts: 20,
    windowSeconds: 60 * 60,
  });
  const token = request.data?.token;
  if (!isRequestLinkToken(token)) throw invalid();
  const ref = handoffRef(token);
  const usable = (data: Json | undefined) =>
    !!data && !data.usedAt && (millisOf(data.expiresAt) ?? 0) > Date.now();

  const data = (await ref.get()).data() as Json | undefined;
  if (!usable(data)) throw invalid();
  const uid = String(data!.uid ?? '');
  const user = await handoffCustomer(uid);
  if (!user) throw invalid();
  if (request.data?.action !== 'redeem') {
    return { ok: true, phoneLast4: String(user.phoneNumberE164 ?? user.phoneNumber ?? '').slice(-4) };
  }
  await db().runTransaction(async (tx) => {
    if (!usable((await tx.get(ref)).data() as Json | undefined)) throw invalid();
    tx.set(ref, { usedAt: new Date() }, { merge: true });
  });
  return { ok: true, customToken: await admin.auth().createCustomToken(uid) };
}

// The download page is plain HTML without App Check; it needs a session instead.
export const createCustomerAppHandoff = onCall(createCustomerAppHandoffHandler);
// Only the app itself has a reason to call this one.
export const redeemCustomerAppHandoff = onCall({ enforceAppCheck: true }, redeemCustomerAppHandoffHandler);
