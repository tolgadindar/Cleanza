/**
 * Names of ustas and customers, written as "Tolga Dindar":
 *  - `onUserNameWritten` tidies the name on every profile save, so an app
 *    version without the client-side formatting stores the same spelling;
 *  - `userNameCleanup` (CRM, staff) corrects the records already there: preview,
 *    apply exactly what the preview showed, undo. The old values stay in the
 *    server-only `userNameChanges`.
 * Spelling only. A name that cannot be a real one is listed for staff and never
 * changed or closed here: only the person knows the right one.
 */
import { createHash, randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  effectiveName,
  isGuessedSpelling,
  looksLikeBusinessName,
  NAME_FIELDS,
  nameFormatPatch,
  personNameProblem,
} from '../identity/person_name';
import { isProviderProfile } from '../identity/provider_form_account';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { isInternalOrTestEmail } from './incomplete_signups';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from './staff_permissions';

type Json = Record<string, unknown>;

export const USER_NAME_CHANGES_COLLECTION = 'userNameChanges';
/** Everywhere a person's name is stored as their own record. */
const COLLECTIONS = ['users', 'providers', 'provider_quick_leads', 'customer_quick_leads'] as const;
type NameCollection = (typeof COLLECTIONS)[number];

export interface NameRecord {
  collection: NameCollection;
  id: string;
  data: Json;
}

export interface NameChange {
  key: string;
  kind: 'provider' | 'customer';
  before: Record<string, string>;
  after: Record<string, string>;
  /** Typed in capitals without Turkish letters: look before applying. */
  guessed: boolean;
}

export interface DoubtfulName {
  uid: string;
  kind: 'provider' | 'customer';
  name: string;
  problem: string;
  phone: string;
}

const isTestRecord = (data: Json) =>
  data.isTestData === true || data.isTestAccount === true || isInternalOrTestEmail(String(data.email ?? ''));

function kindOf({ collection, data }: NameRecord): 'provider' | 'customer' {
  if (collection === 'users') return isProviderProfile(data) ? 'provider' : 'customer';
  return collection === 'customer_quick_leads' ? 'customer' : 'provider';
}

/** What would change and which profiles carry no believable name. Pure. */
export function buildNameCleanup(records: NameRecord[]) {
  const changes: NameChange[] = [];
  const doubtful: DoubtfulName[] = [];
  for (const record of records) {
    const { collection, id, data } = record;
    if (isTestRecord(data)) continue;
    const after = nameFormatPatch(data);
    const fields = Object.keys(after);
    if (fields.length > 0) {
      const before = Object.fromEntries(fields.map((f) => [f, String(data[f])]));
      changes.push({
        key: `${collection}/${id}`,
        kind: kindOf(record),
        before,
        after,
        guessed: Object.values(before).some(isGuessedSpelling),
      });
    }
    if (collection !== 'users') continue;
    const name = effectiveName(data);
    const problem = personNameProblem(name);
    // A buyer who only gave a phone number is asked for the name when paying.
    if (!problem || (problem === 'missing' && data.guestCreated === true)) continue;
    if (looksLikeBusinessName(name)) continue;
    doubtful.push({ uid: id, kind: kindOf(record), name, problem, phone: String(data.phoneNumber ?? '') });
  }
  const order = (a: { kind: string }, b: { kind: string }) => b.kind.localeCompare(a.kind);
  changes.sort((a, b) => order(a, b) || a.key.localeCompare(b.key));
  doubtful.sort((a, b) => order(a, b) || a.uid.localeCompare(b.uid));
  return { changes, doubtful };
}

/** Ties an "apply" to the list the staff member saw. */
export function cleanupToken(changes: NameChange[]): string {
  return createHash('sha256')
    .update(JSON.stringify(changes.map((c) => [c.key, c.before, c.after])))
    .digest('hex');
}

/** Old values to put back: only where nobody has changed the name since. */
export function undoPatch(current: Json | undefined, change: Pick<NameChange, 'before' | 'after'>): Record<string, string> {
  if (!current) return {};
  return Object.fromEntries(
    Object.entries(change.before).filter(([field]) => current[field] === change.after[field]),
  );
}

async function readRecords(): Promise<NameRecord[]> {
  const fields = [
    ...NAME_FIELDS, 'email', 'phoneNumber', 'userType', 'roles', 'isProvider', 'guestCreated',
    'isTestData', 'isTestAccount', 'nameFormatKeep',
  ];
  const snaps = await Promise.all(
    COLLECTIONS.map((collection) => adminFirestore().collection(collection).select(...fields).get()),
  );
  return snaps.flatMap((snap, i) =>
    snap.docs.map((doc) => ({ collection: COLLECTIONS[i], id: doc.id, data: doc.data() as Json })),
  );
}

/** Runs `step` for every item, a few at a time. Returns how many said yes. */
async function countEach<T>(items: T[], step: (item: T) => Promise<boolean>): Promise<number> {
  let done = 0;
  for (let i = 0; i < items.length; i += 20) {
    done += (await Promise.all(items.slice(i, i + 20).map(step))).filter(Boolean).length;
  }
  return done;
}

async function applyChanges(changes: NameChange[], runId: string, actorUid: string): Promise<number> {
  const db = adminFirestore();
  return countEach(changes, (change) =>
    db.runTransaction(async (tx) => {
      const ref = db.doc(change.key);
      const current = (await tx.get(ref)).data() as Json | undefined;
      // Changed since the preview: leave it, the next preview shows it again.
      if (!current || Object.entries(change.before).some(([f, v]) => current[f] !== v)) return false;
      tx.update(ref, change.after);
      tx.create(db.collection(USER_NAME_CHANGES_COLLECTION).doc(), {
        runId,
        path: change.key,
        before: change.before,
        after: change.after,
        actorUid,
        createdAt: FieldValue.serverTimestamp(),
      });
      return true;
    }),
  );
}

async function undoRun(runId: string): Promise<number> {
  const db = adminFirestore();
  const saved = await db.collection(USER_NAME_CHANGES_COLLECTION).where('runId', '==', runId).get();
  return countEach(saved.docs, (doc) =>
    db.runTransaction(async (tx) => {
      const change = doc.data() as { path: string; before: Record<string, string>; after: Record<string, string> };
      const ref = db.doc(change.path);
      const patch = undoPatch((await tx.get(ref)).data() as Json | undefined, change);
      tx.update(doc.ref, { undoneAt: FieldValue.serverTimestamp() });
      if (Object.keys(patch).length === 0) return false;
      // The mark stops onUserNameWritten from tidying the old spelling again.
      tx.update(ref, { ...patch, nameFormatKeep: true });
      return true;
    }),
  );
}

/** The newest run that can still be undone, or null. */
async function lastRunId(): Promise<string | null> {
  const newest = await adminFirestore()
    .collection(USER_NAME_CHANGES_COLLECTION)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .get();
  const data = newest.docs[0]?.data();
  return data && !data.undoneAt ? String(data.runId) : null;
}

export async function userNameCleanupHandler(request: CallableRequest) {
  const staff = await loadStaffContext(request);
  // Both sides are touched, so both rights are needed.
  assertStaffPermission(staff, 'customers.update_identity');
  assertStaffPermission(staff, 'providers.approve');

  const action = String(request.data?.action ?? 'preview');
  if (action === 'undo') {
    const runId = String(request.data?.runId ?? '').trim();
    if (!runId) throw new HttpsError('invalid-argument', 'Geri alınacak işlem seçilmedi.');
    const undone = await undoRun(runId);
    await writeStaffAudit({ actorUid: staff.uid, action: 'user_names_undo', targetType: 'users', runId, count: undone });
    return { ok: true, undone };
  }
  if (action !== 'preview' && action !== 'apply') throw new HttpsError('invalid-argument', 'Geçersiz işlem.');

  const { changes, doubtful } = buildNameCleanup(await readRecords());
  const token = cleanupToken(changes);
  if (action === 'preview') return { ok: true, token, changes, doubtful, undoRunId: await lastRunId() };

  if (request.data?.token !== token) {
    throw new HttpsError('failed-precondition', 'Liste bu arada değişti. Yenileyip tekrar bakın.');
  }
  const skip = new Set(Array.isArray(request.data?.skip) ? request.data.skip.map(String) : []);
  const runId = randomUUID();
  const changed = await applyChanges(changes.filter((c) => !skip.has(c.key)), runId, staff.uid);
  await writeStaffAudit({ actorUid: staff.uid, action: 'user_names_format', targetType: 'users', runId, count: changed });
  return { ok: true, runId, changed };
}

export const userNameCleanup = onCall(
  { enforceAppCheck: true, timeoutSeconds: 300, memory: '512MiB' },
  userNameCleanupHandler,
);

/** Only when a save touched a name: most profile writes do not. */
export function savedNamePatch(before: Json | undefined, after: Json | undefined): Record<string, string> {
  if (!after || !NAME_FIELDS.some((f) => after[f] !== before?.[f])) return {};
  return nameFormatPatch(after);
}

export const onUserNameWritten = onDocumentWritten('users/{userId}', async (event) => {
  const after = event.data?.after;
  const patch = savedNamePatch(event.data?.before.data(), after?.data());
  if (!after?.exists || Object.keys(patch).length === 0) return;
  await adminFirestore().runTransaction(async (tx) => {
    // Read again: a later save may already have changed the name.
    const now = nameFormatPatch((await tx.get(after.ref)).data());
    if (Object.keys(now).length > 0) tx.update(after.ref, now);
  });
});
