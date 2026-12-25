/**
 * Usta application form = usta account (owner, 2026-12-10).
 *
 * The public form gives name, phone and e-mail. The server opens the Firebase
 * Auth user and a pending usta profile at once, with no password and no
 * session: the only ways in are an SMS code to that phone or Google sign-in
 * with that e-mail, and both reach the same uid.
 *
 * Neither the phone nor the e-mail is proven at that moment, so:
 *  - an account that already exists is never written to; the lead is linked;
 *  - Google sign-in on an unverified e-mail makes Firebase drop the phone from
 *    the account, so a stranger's number does not stay attached;
 *  - an SMS sign-in must not keep an e-mail the SMS holder did not type
 *    (settleEmailOnPhoneProof), or whoever owns that address could get in later;
 *  - a number proven by SMS elsewhere leaves the unused form account
 *    (releaseUnprovenFormPhone).
 */
import * as admin from 'firebase-admin';
import { isInternalOrTestEmail } from '../admin/incomplete_signups';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { isSeparateBuyerUid, phoneIdentityKey, releasePhoneIdentityClaim } from './phone_identity_registry';

const db = () => admin.firestore();

export const PROVIDER_FORM_SIGNUP_SOURCE = 'provider_lead_form';

/** Ceiling on accounts the public form may open per day, whoever is calling. */
export const FORM_ACCOUNTS_PER_DAY = 60;

const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** Lower-cased address, or '' when it is not a usable e-mail. */
export function normalizeEmail(raw: unknown): string {
  const email = String(raw ?? '').trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : '';
}

export function isProviderProfile(userData: Record<string, unknown> | undefined): boolean {
  if (!userData) return false;
  const roles = Array.isArray(userData.roles) ? (userData.roles as unknown[]) : [];
  return userData.userType === 'provider' || userData.isProvider === true || roles.includes('provider');
}

/** A form account whose phone nobody has proven by SMS yet. */
function isUnprovenFormAccount(userData: Record<string, unknown> | undefined): boolean {
  return userData?.signupSource === PROVIDER_FORM_SIGNUP_SOURCE && userData.phoneVerified !== true;
}

function errorCode(error: unknown): string {
  return String((error as { code?: unknown })?.code ?? '');
}

export async function authUserOrNull(
  read: () => Promise<admin.auth.UserRecord>,
): Promise<admin.auth.UserRecord | null> {
  try {
    return await read();
  } catch (error) {
    if (errorCode(error) === 'auth/user-not-found') return null;
    throw error;
  }
}

/** The account that already has this phone or (when given) this e-mail. */
export async function findAccount(phone: string, email = ''): Promise<string | null> {
  const claim = await db().collection('phone_identity_claims').doc(phoneIdentityKey(phone)).get();
  const claimed = claim.data()?.status === 'active' ? String(claim.data()?.uid ?? '') : '';
  if (claimed) return claimed;
  const byPhone = await authUserOrNull(() => admin.auth().getUserByPhoneNumber(phone));
  if (byPhone) return byPhone.uid;
  if (email) {
    const byEmail = await authUserOrNull(() => admin.auth().getUserByEmail(email));
    if (byEmail) return byEmail.uid;
  }
  const byProfile = await db().collection('users').where('phoneNumber', '==', phone).limit(5).get();
  // Never somebody's separate buyer account: it has the owner's phone on its profile too.
  return byProfile.docs.find((doc) => !isSeparateBuyerUid(doc.id))?.id ?? null;
}

export type FormAccountOutcome = 'created' | 'linked' | 'needs_staff' | 'not_opened';

export interface FormAccountResult {
  outcome: FormAccountOutcome;
  /** What to write onto the lead; never anything onto an existing account. */
  leadPatch: Record<string, unknown>;
}

async function linkLeadTo(uid: string): Promise<FormAccountResult> {
  const [userSnap, staffSnap] = await Promise.all([
    db().collection('users').doc(uid).get(),
    db().collection('staff').doc(uid).get(),
  ]);
  const user = userSnap.exists ? (userSnap.data() as Record<string, unknown>) : undefined;
  if (!staffSnap.exists && isProviderProfile(user)) {
    return {
      outcome: 'linked',
      leadPatch: { status: 'registered', registeredUid: uid, registeredAt: new Date() },
    };
  }
  // Staff, customer or half-finished account: it gets no usta role from a
  // public form. The lead stays "new" so a person handles it.
  return {
    outcome: 'needs_staff',
    leadPatch: {
      accountUid: uid,
      accountConflict: staffSnap.exists ? 'staff' : user ? 'customer' : 'no_profile',
    },
  };
}

/**
 * Opens the usta account for a form application, or links the lead to the
 * account that already has this phone or e-mail. Safe to call again.
 * `fullName` must already be sanitised, `phone` E.164, `email` normalised.
 */
export async function openProviderAccountForLead(input: {
  leadId: string;
  fullName: string;
  phone: string;
  email: string;
  trades: string[];
}): Promise<FormAccountResult> {
  const { leadId, fullName, phone, email, trades } = input;
  const existing = await findAccount(phone, email);
  if (existing) return linkLeadTo(existing);
  if (isInternalOrTestEmail(email)) return { outcome: 'not_opened', leadPatch: {} };
  await assertUserRateLimit({
    subjectId: 'all',
    action: 'providerFormAccount',
    maxAttempts: FORM_ACCOUNTS_PER_DAY,
    windowSeconds: 24 * 60 * 60,
  });

  let uid: string;
  try {
    const created = await admin.auth().createUser({
      email,
      emailVerified: false,
      phoneNumber: phone,
      ...(fullName ? { displayName: fullName } : {}),
    });
    uid = created.uid;
  } catch (error) {
    // Two submissions at once: the other one created it.
    const winner = await findAccount(phone, email);
    if (winner) return linkLeadTo(winner);
    throw error;
  }

  try {
    await db()
      .collection('users')
      .doc(uid)
      .set({
        uid,
        email,
        ...(fullName ? { fullName, displayName: fullName } : {}),
        phoneNumber: phone,
        phoneNumberE164: phone,
        phoneVerified: false,
        userType: 'provider',
        roles: ['provider'],
        isProvider: true,
        isCustomer: false,
        providerStatus: 'pending_review',
        ...(trades[0] ? { primaryCategory: trades[0] } : {}),
        signupSource: PROVIDER_FORM_SIGNUP_SOURCE,
        formLeadId: leadId,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
  } catch (error) {
    // No account without a profile; the next submission starts clean.
    await admin.auth().deleteUser(uid).catch(() => undefined);
    throw error;
  }

  return {
    outcome: 'created',
    leadPatch: { status: 'registered', registeredUid: uid, registeredAt: new Date() },
  };
}

/**
 * Call when an SMS code has just opened an usta account, before the profile is
 * marked phone-verified. `typedEmail` is what the SMS holder typed ('' from
 * app versions without the field). Returns fields to merge into the profile.
 *
 * - A form account never proven by SMS keeps its e-mail only when the SMS
 *   holder typed that same address (or Google already proved it).
 * - An account with no e-mail gets the typed one, so Google reaches it later.
 * - Any other account's e-mail is left alone.
 */
export async function settleEmailOnPhoneProof(input: {
  uid: string;
  phone: string;
  user: Record<string, unknown> | undefined;
  typedEmail: string;
}): Promise<Record<string, unknown>> {
  const { uid, phone, user, typedEmail } = input;
  // A claim can outlive its Auth user; signing in re-creates it, nothing to settle.
  const record = await authUserOrNull(() => admin.auth().getUser(uid));
  if (!record) return {};
  const doubtful =
    !!record.email &&
    isUnprovenFormAccount(user) &&
    record.emailVerified !== true &&
    record.email !== typedEmail;
  if (record.email && !doubtful) {
    return {
      ...(user?.email ? {} : { email: record.email }),
      ...(record.emailVerified === true ? {} : { phoneProvenBeforeEmail: true }),
    };
  }

  if (typedEmail) {
    try {
      await admin.auth().updateUser(uid, { email: typedEmail, emailVerified: false });
      return { email: typedEmail, phoneProvenBeforeEmail: true };
    } catch (error) {
      if (errorCode(error) !== 'auth/email-already-exists') throw error;
    }
  }
  if (!doubtful) return {};

  // Auth cannot clear an e-mail, so the never-used account is re-created under
  // the same uid with the phone only.
  await admin.auth().deleteUser(uid);
  await admin.auth().createUser({
    uid,
    phoneNumber: phone,
    ...(record.displayName ? { displayName: record.displayName } : {}),
  });
  return { email: admin.firestore.FieldValue.delete() };
}

/**
 * The other direction: someone opens an account with another person's e-mail
 * and their own phone. When the address owner later signs in with Google,
 * Firebase hands them that account and drops the phone, but the phone claim
 * would still open it. So a number proven while the e-mail was unproven stops
 * working by SMS once Google proves the e-mail, until it is verified again from
 * inside the account (onPhoneVerifiedInSession).
 */
export async function numberPredatesEmailOwner(
  uid: string,
  phone: string,
  user: Record<string, unknown> | undefined,
): Promise<boolean> {
  if (user?.phoneProvenBeforeEmail !== true) return false;
  const record = await authUserOrNull(() => admin.auth().getUser(uid));
  return (
    record?.emailVerified === true &&
    record.phoneNumber !== phone &&
    (record.providerData ?? []).some((p) => p.providerId === 'google.com')
  );
}

/**
 * A signed-in person (not an SMS-only session) just verified `phone`. Returns
 * the profile fields that settle the guard above, and drops the claim of an
 * earlier number so that it can no longer open this account.
 */
export async function onPhoneVerifiedInSession(input: {
  uid: string;
  phone: string;
  signInProvider: string;
  user: Record<string, unknown> | undefined;
}): Promise<Record<string, unknown>> {
  const { uid, phone, signInProvider, user } = input;
  if (user?.phoneProvenBeforeEmail !== true || signInProvider === 'custom') return {};
  const earlier = String(user.phoneNumber ?? '');
  if (earlier && earlier !== phone) await releasePhoneIdentityClaim(uid, earlier);
  return { phoneProvenBeforeEmail: false };
}

/**
 * Someone proved this number by SMS outside the form account that carries it.
 * The unused form account lets the number go; with `markDuplicate` (the person
 * is an usta in the other account) it also leaves the approval queue and the
 * reminder automation. Nothing is deleted.
 */
export async function releaseUnprovenFormPhone(
  phone: string,
  winnerUid: string,
  markDuplicate: boolean,
): Promise<boolean> {
  const holder = await authUserOrNull(() => admin.auth().getUserByPhoneNumber(phone));
  if (!holder || holder.uid === winnerUid) return false;
  const ref = db().collection('users').doc(holder.uid);
  const user = (await ref.get()).data() as Record<string, unknown> | undefined;
  if (!isUnprovenFormAccount(user)) return false;
  await admin.auth().updateUser(holder.uid, { phoneNumber: null });
  if (markDuplicate) {
    await ref.set(
      {
        duplicateOfUid: winnerUid,
        duplicateDetectedAt: admin.firestore.FieldValue.serverTimestamp(),
        providerStatus: 'duplicate',
      },
      { merge: true },
    );
  }
  return true;
}
