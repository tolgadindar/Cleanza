/**
 * Personal sign-up link for an usta who left the ad form (owner, 2026-12-10):
 * open link -> "e-mail" or "Google" -> set a password -> signed in on the usta
 * home. Page: web/u.html. The SMS that carries it: provider_signup_sms.ts.
 *
 * The token is 96 random bits (short enough for one SMS), only its SHA-256 is
 * stored, it works for 7 days and is used up when the password is saved, not
 * before. It is sent to the lead's own phone, so holding it counts as proof of
 * that number. Who gets what:
 *  - no account on the number: one is opened (or the caller's new Google user
 *    is completed, same uid);
 *  - the never-used account the application form opened: it gets the password;
 *  - any other account on the number or e-mail: nothing is written, the page
 *    says "sign in". So staff, customer, approved or suspended accounts are
 *    never given an usta role here.
 */
import { createHash, randomBytes } from 'crypto';
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { isInternalOrTestEmail } from '../admin/incomplete_signups';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { PROVIDER_QUICK_LEADS_COLLECTION } from '../marketplace/provider_quick_lead';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { matchAndBackfillProviderFromLead, sanitizeDisplayName } from './phone_otp';
import { claimVerifiedPhoneIdentity, releasePhoneIdentityClaim } from './phone_identity_registry';
import { normalizePhoneE164 } from './phone_verification_core';
import {
  authUserOrNull,
  findAccount,
  normalizeEmail,
  PROVIDER_FORM_SIGNUP_SOURCE,
  releaseUnprovenFormPhone,
} from './provider_form_account';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

export const SIGNUP_LINKS_COLLECTION = 'provider_signup_links';
export const SIGNUP_LINK_SOURCE = 'provider_signup_link';
export const SIGNUP_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The usta web app: the page signs in here and the app finds the session. */
export const SIGNUP_LINK_PAGE = 'https://cleanza-app-35ca2.web.app/u';
export const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const TOKEN_BYTES = 12;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16}$/;
/** A save that died half way may be retried after this. */
const CLAIM_MS = 2 * 60 * 1000;

const INVALID_LINK_MESSAGE = 'Bu link çalışmıyor. Süresi dolmuş olabilir.';
const EMAIL_MESSAGE = 'Geçerli bir e-posta adresi girin.';
const PASSWORD_MESSAGE = `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
const GOOGLE_AGAIN_MESSAGE = 'Google girişi doğrulanamadı. Lütfen tekrar deneyin.';
const SAVE_FAILED_MESSAGE = 'Hesap açılamadı. Lütfen tekrar deneyin.';
/** Product-ad chip on the form; not a service category. */
const NOT_A_CATEGORY = 'Ürün satışı ve montajı';

/** The token rides in the fragment, so it never reaches a server log or referrer. */
export function signupLinkUrl(token: string): string {
  return `${SIGNUP_LINK_PAGE}#${token}`;
}

function linkId(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function callerKey(request: CallableRequest): string {
  const ip = String(request.rawRequest?.ip ?? 'unknown');
  return createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

function millis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

function errorCode(error: unknown): string {
  return String((error as { code?: unknown })?.code ?? '');
}

function invalidLink(): HttpsError {
  return new HttpsError('failed-precondition', INVALID_LINK_MESSAGE, { reasonCode: 'signup_link_invalid' });
}

async function isStaff(uid: string): Promise<boolean> {
  return (await db().collection('staff').doc(uid).get()).exists;
}

export type LeadAccount =
  | { kind: 'none' }
  /** The application form's own pending account that nobody has signed in to. */
  | { kind: 'form_account'; uid: string }
  | { kind: 'taken' };

/**
 * What already exists for this lead's number. `ownUid` is an account the caller
 * is entitled to finish: the one they just signed in to with Google, or the one
 * an earlier, interrupted save of this same link was writing.
 */
export async function leadAccount(lead: Json, phone: string, ownUids: string[] = []): Promise<LeadAccount> {
  const registered = String(lead.registeredUid ?? '');
  const byPhone = (await findAccount(phone)) ?? '';
  const uid = byPhone || registered;
  if (!uid) return { kind: 'none' };
  if (registered && byPhone && registered !== byPhone) return { kind: 'taken' };
  if (await isStaff(uid)) return { kind: 'taken' };
  const user = (await db().collection('users').doc(uid).get()).data() as Json | undefined;
  const record = await authUserOrNull(() => admin.auth().getUser(uid));
  if (!user || !record || record.disabled) return { kind: 'taken' };
  if (user.signupSource !== PROVIDER_FORM_SIGNUP_SOURCE || user.providerStatus !== 'pending_review') {
    return { kind: 'taken' };
  }
  if (user.phoneNumber !== phone) return { kind: 'taken' };
  if (ownUids.includes(uid)) return { kind: 'form_account', uid };
  const used =
    user.phoneVerified === true ||
    !!record.metadata?.lastSignInTime ||
    (record.providerData ?? []).some((p) => p.providerId === 'password' || p.providerId === 'google.com');
  return used ? { kind: 'taken' } : { kind: 'form_account', uid };
}

export type SignupLinkCreation =
  | { created: true; url: string; expiresAtMs: number }
  | { created: false; reason: 'no_lead' | 'no_phone' | 'has_account' };

/** Issues a link for a lead whose number has no account anyone can sign in to. */
export async function createSignupLinkForLead(
  leadId: string,
  createdBy: string,
  nowMs = Date.now(),
): Promise<SignupLinkCreation> {
  const snap = await db().collection(PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId).get();
  const lead = snap.data() as Json | undefined;
  if (!lead) return { created: false, reason: 'no_lead' };
  const phone = normalizePhoneE164(lead.phone);
  if (!phone) return { created: false, reason: 'no_phone' };
  if ((await leadAccount(lead, phone)).kind === 'taken') return { created: false, reason: 'has_account' };

  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  const expiresAtMs = nowMs + SIGNUP_LINK_TTL_MS;
  await db()
    .collection(SIGNUP_LINKS_COLLECTION)
    .doc(linkId(token))
    .set({
      leadId,
      phone,
      createdBy,
      createdAt: new Date(nowMs),
      expiresAt: new Date(expiresAtMs),
    });
  return { created: true, url: signupLinkUrl(token), expiresAtMs };
}

export async function createProviderSignupLinkHandler(request: CallableRequest) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertStaffPermission(await loadStaffContext(request), 'providers.approve');
  const leadId = String(request.data?.leadId ?? '').trim();
  if (!leadId || leadId.includes('/')) throw new HttpsError('invalid-argument', 'Başvuru seçilmedi.');
  return { ok: true, ...(await createSignupLinkForLead(leadId, request.auth.uid)) };
}

/** Takes the link for one save; two taps cannot open two accounts. */
async function claimLink(ref: admin.firestore.DocumentReference, nowMs: number): Promise<void> {
  await db().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data || data.usedAt || nowMs - millis(data.claimedAt) < CLAIM_MS) throw invalidLink();
    tx.set(ref, { claimedAt: new Date(nowMs) }, { merge: true });
  });
}

/** The caller's own Google session (the page sends its ID token), if any. */
function googleCaller(request: CallableRequest): { uid: string; email: string } | null {
  const uid = request.auth?.uid;
  const token = request.auth?.token as
    | { email?: string; email_verified?: boolean; firebase?: { sign_in_provider?: string } }
    | undefined;
  if (!uid || token?.firebase?.sign_in_provider !== 'google.com' || token.email_verified !== true) return null;
  const email = normalizeEmail(token.email);
  return email ? { uid, email } : null;
}

/** A Google user may take the link if it is brand new or is the lead's own form account. */
async function googleUserFits(uid: string, account: LeadAccount): Promise<boolean> {
  if (account.kind === 'form_account' && account.uid === uid) return true;
  if (await isStaff(uid)) return false;
  return !(await db().collection('users').doc(uid).get()).exists;
}

/**
 * Public.
 *  - `action: 'open'`: can this link be used?
 *  - `action: 'google'`: (signed in with Google) can that Google user take it?
 *  - `action: 'register'`: save the password and finish the account; with
 *    `method: 'google'` on the Google user, otherwise with the typed `email`.
 * The page then signs in with that e-mail and password.
 */
export async function providerSignupLinkHandler(request: CallableRequest) {
  await assertUserRateLimit({
    subjectId: callerKey(request),
    action: 'providerSignupLink',
    maxAttempts: 40,
    windowSeconds: 60 * 60,
  });
  const token = String(request.data?.token ?? '').trim();
  if (!TOKEN_PATTERN.test(token)) throw invalidLink();
  const ref = db().collection(SIGNUP_LINKS_COLLECTION).doc(linkId(token));
  const link = (await ref.get()).data() as Json | undefined;
  if (!link) throw invalidLink();
  if (link.usedAt) return { ok: true, status: 'used' };
  const nowMs = Date.now();
  if (millis(link.expiresAt) <= nowMs) throw invalidLink();

  const phone = String(link.phone ?? '');
  const leadId = String(link.leadId ?? '');
  const leadRef = db().collection(PROVIDER_QUICK_LEADS_COLLECTION).doc(leadId);
  const lead = (await leadRef.get()).data() as Json | undefined;
  if (!lead) throw invalidLink();

  const action = String(request.data?.action ?? 'open');
  const google = googleCaller(request);
  const resumeUid = String(link.pendingUid ?? '');
  const account = await leadAccount(lead, phone, [google?.uid ?? '', resumeUid].filter(Boolean));
  if (account.kind === 'taken') return { ok: true, status: 'phone_has_account' };

  const fullName = sanitizeDisplayName(lead.fullName);
  if (action === 'google') {
    if (!google) throw new HttpsError('unauthenticated', GOOGLE_AGAIN_MESSAGE);
    return (await googleUserFits(google.uid, account))
      ? { ok: true, status: 'ready', email: google.email }
      : { ok: true, status: 'email_has_account' };
  }
  if (action !== 'register') {
    return { ok: true, status: 'ready', firstName: fullName.split(' ')[0] ?? '', phoneLast4: phone.slice(-4) };
  }

  await assertUserRateLimit({
    subjectId: ref.id,
    action: 'providerSignupLinkSave',
    maxAttempts: 10,
    windowSeconds: 24 * 60 * 60,
  });
  const password = typeof request.data?.password === 'string' ? request.data.password : '';
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpsError('invalid-argument', PASSWORD_MESSAGE);
  }

  const withGoogle = request.data?.method === 'google';
  let email: string;
  if (withGoogle) {
    if (!google) throw new HttpsError('unauthenticated', GOOGLE_AGAIN_MESSAGE);
    if (!(await googleUserFits(google.uid, account))) return { ok: true, status: 'email_has_account' };
    email = google.email;
  } else {
    email = normalizeEmail(request.data?.email);
    if (!email || isInternalOrTestEmail(email)) throw new HttpsError('invalid-argument', EMAIL_MESSAGE);
    const owner = await authUserOrNull(() => admin.auth().getUserByEmail(email));
    const ownForm = account.kind === 'form_account' && owner?.uid === account.uid;
    if (owner && !ownForm) return { ok: true, status: 'email_has_account' };
  }

  await claimLink(ref, nowMs);
  const release = () => ref.set({ claimedAt: admin.firestore.FieldValue.delete() }, { merge: true });

  // Which Auth user gets the password: the Google one, the form's, or a new one.
  const existingUid = withGoogle ? google!.uid : account.kind === 'form_account' ? account.uid : '';
  const hasFormProfile = account.kind === 'form_account' && account.uid === existingUid;
  let uid = existingUid;
  try {
    if (existingUid) {
      // Remembered first, so that a save that dies half way can be repeated.
      await ref.set({ pendingUid: existingUid }, { merge: true });
      // The form opened another account for this number with an address the
      // person did not pick: it lets the number go (never used, kept for staff).
      if (account.kind === 'form_account' && account.uid !== existingUid) {
        await releaseUnprovenFormPhone(phone, existingUid, true);
      }
      await admin.auth().updateUser(existingUid, {
        password,
        phoneNumber: phone,
        ...(withGoogle ? {} : { email, emailVerified: false }),
      });
    } else {
      uid = (
        await admin.auth().createUser({
          email,
          emailVerified: false,
          password,
          phoneNumber: phone,
          ...(fullName ? { displayName: fullName } : {}),
        })
      ).uid;
    }
  } catch (error) {
    await release();
    if (errorCode(error) === 'auth/email-already-exists') return { ok: true, status: 'email_has_account' };
    if (errorCode(error) === 'auth/phone-number-already-exists') return { ok: true, status: 'phone_has_account' };
    // Never log the request: it carries the password.
    console.error('provider signup link: account save failed', { code: errorCode(error) });
    throw new HttpsError('internal', SAVE_FAILED_MESSAGE);
  }

  const trades = (Array.isArray(lead.trades) ? lead.trades : []).filter(
    (t): t is string => typeof t === 'string' && !!t.trim() && t !== NOT_A_CATEGORY,
  );
  const profile: Json = {
    uid,
    email,
    ...(fullName && !hasFormProfile ? { fullName, displayName: fullName } : {}),
    phoneNumber: phone,
    phoneNumberE164: phone,
    phoneVerified: true,
    phoneVerificationRequired: false,
    phoneVerifiedAt: admin.firestore.FieldValue.serverTimestamp(),
    phoneVerifiedVia: SIGNUP_LINK_SOURCE,
    // A typed e-mail is not proven (see numberPredatesEmailOwner); Google's is.
    phoneProvenBeforeEmail: !withGoogle,
    userType: 'provider',
    roles: ['provider'],
    isProvider: true,
    isCustomer: false,
    providerStatus: 'pending_review',
    providerTier: 'applicant',
    isProviderApproved: false,
    canBid: false,
    documentsRequired: true,
    // With a category the app opens the usta home (documents, service areas)
    // instead of asking the application questions again.
    ...(trades.length ? { primaryCategory: trades[0], serviceCategories: trades } : {}),
    ...(hasFormProfile ? {} : { signupSource: SIGNUP_LINK_SOURCE, createdAt: admin.firestore.FieldValue.serverTimestamp() }),
    passwordSetVia: SIGNUP_LINK_SOURCE,
    formLeadId: leadId,
    ...(lead.isTestData === true ? { isTestData: true, testRunId: String(lead.testRunId ?? '') } : {}),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  try {
    await claimVerifiedPhoneIdentity({ uid, phoneE164: phone, roles: ['provider'] });
    await db().collection('users').doc(uid).set(profile, { merge: true });
  } catch (error) {
    // No half account: the usta can press save again.
    await releasePhoneIdentityClaim(uid, phone).catch(() => undefined);
    if (!existingUid) await admin.auth().deleteUser(uid).catch(() => undefined);
    await release();
    console.error('provider signup link: profile write failed', { code: errorCode(error) });
    throw new HttpsError('internal', SAVE_FAILED_MESSAGE);
  }

  // The account stands; the bookkeeping below must not turn success into an error.
  await Promise.all([
    ref.set({ usedAt: new Date(), usedByUid: uid }, { merge: true }),
    leadRef.set({ email, status: 'registered', registeredUid: uid, registeredAt: new Date() }, { merge: true }),
    matchAndBackfillProviderFromLead(uid, phone, profile),
  ]).catch((error) => console.error('provider signup link: lead link failed', { code: errorCode(error) }));

  return { ok: true, status: 'created', email };
}

export const createProviderSignupLink = onCall({ enforceAppCheck: true }, createProviderSignupLinkHandler);
// Public like the application form: the page has no App Check; the token is the key.
export const providerSignupLink = onCall(providerSignupLinkHandler);
