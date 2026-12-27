"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onUserNameWritten = exports.userNameCleanup = exports.USER_NAME_CHANGES_COLLECTION = void 0;
exports.buildNameCleanup = buildNameCleanup;
exports.cleanupToken = cleanupToken;
exports.undoPatch = undoPatch;
exports.userNameCleanupHandler = userNameCleanupHandler;
exports.savedNamePatch = savedNamePatch;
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
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const firestore_2 = require("firebase-functions/v2/firestore");
const https_1 = require("firebase-functions/v2/https");
const person_name_1 = require("../identity/person_name");
const provider_form_account_1 = require("../identity/provider_form_account");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const incomplete_signups_1 = require("./incomplete_signups");
const staff_permissions_1 = require("./staff_permissions");
exports.USER_NAME_CHANGES_COLLECTION = 'userNameChanges';
/** Everywhere a person's name is stored as their own record. */
const COLLECTIONS = ['users', 'providers', 'provider_quick_leads', 'customer_quick_leads'];
const isTestRecord = (data) => data.isTestData === true || data.isTestAccount === true || (0, incomplete_signups_1.isInternalOrTestEmail)(String(data.email ?? ''));
function kindOf({ collection, data }) {
    if (collection === 'users')
        return (0, provider_form_account_1.isProviderProfile)(data) ? 'provider' : 'customer';
    return collection === 'customer_quick_leads' ? 'customer' : 'provider';
}
/** What would change and which profiles carry no believable name. Pure. */
function buildNameCleanup(records) {
    const changes = [];
    const doubtful = [];
    for (const record of records) {
        const { collection, id, data } = record;
        if (isTestRecord(data))
            continue;
        const after = (0, person_name_1.nameFormatPatch)(data);
        const fields = Object.keys(after);
        if (fields.length > 0) {
            const before = Object.fromEntries(fields.map((f) => [f, String(data[f])]));
            changes.push({
                key: `${collection}/${id}`,
                kind: kindOf(record),
                before,
                after,
                guessed: Object.values(before).some(person_name_1.isGuessedSpelling),
            });
        }
        if (collection !== 'users')
            continue;
        const name = (0, person_name_1.effectiveName)(data);
        const problem = (0, person_name_1.personNameProblem)(name);
        // A buyer who only gave a phone number is asked for the name when paying.
        if (!problem || (problem === 'missing' && data.guestCreated === true))
            continue;
        if ((0, person_name_1.looksLikeBusinessName)(name))
            continue;
        doubtful.push({ uid: id, kind: kindOf(record), name, problem, phone: String(data.phoneNumber ?? '') });
    }
    const order = (a, b) => b.kind.localeCompare(a.kind);
    changes.sort((a, b) => order(a, b) || a.key.localeCompare(b.key));
    doubtful.sort((a, b) => order(a, b) || a.uid.localeCompare(b.uid));
    return { changes, doubtful };
}
/** Ties an "apply" to the list the staff member saw. */
function cleanupToken(changes) {
    return (0, crypto_1.createHash)('sha256')
        .update(JSON.stringify(changes.map((c) => [c.key, c.before, c.after])))
        .digest('hex');
}
/** Old values to put back: only where nobody has changed the name since. */
function undoPatch(current, change) {
    if (!current)
        return {};
    return Object.fromEntries(Object.entries(change.before).filter(([field]) => current[field] === change.after[field]));
}
async function readRecords() {
    const fields = [
        ...person_name_1.NAME_FIELDS, 'email', 'phoneNumber', 'userType', 'roles', 'isProvider', 'guestCreated',
        'isTestData', 'isTestAccount', 'nameFormatKeep',
    ];
    const snaps = await Promise.all(COLLECTIONS.map((collection) => (0, admin_sdk_1.adminFirestore)().collection(collection).select(...fields).get()));
    return snaps.flatMap((snap, i) => snap.docs.map((doc) => ({ collection: COLLECTIONS[i], id: doc.id, data: doc.data() })));
}
/** Runs `step` for every item, a few at a time. Returns how many said yes. */
async function countEach(items, step) {
    let done = 0;
    for (let i = 0; i < items.length; i += 20) {
        done += (await Promise.all(items.slice(i, i + 20).map(step))).filter(Boolean).length;
    }
    return done;
}
async function applyChanges(changes, runId, actorUid) {
    const db = (0, admin_sdk_1.adminFirestore)();
    return countEach(changes, (change) => db.runTransaction(async (tx) => {
        const ref = db.doc(change.key);
        const current = (await tx.get(ref)).data();
        // Changed since the preview: leave it, the next preview shows it again.
        if (!current || Object.entries(change.before).some(([f, v]) => current[f] !== v))
            return false;
        tx.update(ref, change.after);
        tx.create(db.collection(exports.USER_NAME_CHANGES_COLLECTION).doc(), {
            runId,
            path: change.key,
            before: change.before,
            after: change.after,
            actorUid,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return true;
    }));
}
async function undoRun(runId) {
    const db = (0, admin_sdk_1.adminFirestore)();
    const saved = await db.collection(exports.USER_NAME_CHANGES_COLLECTION).where('runId', '==', runId).get();
    return countEach(saved.docs, (doc) => db.runTransaction(async (tx) => {
        const change = doc.data();
        const ref = db.doc(change.path);
        const patch = undoPatch((await tx.get(ref)).data(), change);
        tx.update(doc.ref, { undoneAt: firestore_1.FieldValue.serverTimestamp() });
        if (Object.keys(patch).length === 0)
            return false;
        // The mark stops onUserNameWritten from tidying the old spelling again.
        tx.update(ref, { ...patch, nameFormatKeep: true });
        return true;
    }));
}
/** The newest run that can still be undone, or null. */
async function lastRunId() {
    const newest = await (0, admin_sdk_1.adminFirestore)()
        .collection(exports.USER_NAME_CHANGES_COLLECTION)
        .orderBy('createdAt', 'desc')
        .limit(1)
        .get();
    const data = newest.docs[0]?.data();
    return data && !data.undoneAt ? String(data.runId) : null;
}
async function userNameCleanupHandler(request) {
    const staff = await (0, staff_permissions_1.loadStaffContext)(request);
    // Both sides are touched, so both rights are needed.
    (0, staff_permissions_1.assertStaffPermission)(staff, 'customers.update_identity');
    (0, staff_permissions_1.assertStaffPermission)(staff, 'providers.approve');
    const action = String(request.data?.action ?? 'preview');
    if (action === 'undo') {
        const runId = String(request.data?.runId ?? '').trim();
        if (!runId)
            throw new https_1.HttpsError('invalid-argument', 'Geri alınacak işlem seçilmedi.');
        const undone = await undoRun(runId);
        await (0, staff_permissions_1.writeStaffAudit)({ actorUid: staff.uid, action: 'user_names_undo', targetType: 'users', runId, count: undone });
        return { ok: true, undone };
    }
    if (action !== 'preview' && action !== 'apply')
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz işlem.');
    const { changes, doubtful } = buildNameCleanup(await readRecords());
    const token = cleanupToken(changes);
    if (action === 'preview')
        return { ok: true, token, changes, doubtful, undoRunId: await lastRunId() };
    if (request.data?.token !== token) {
        throw new https_1.HttpsError('failed-precondition', 'Liste bu arada değişti. Yenileyip tekrar bakın.');
    }
    const skip = new Set(Array.isArray(request.data?.skip) ? request.data.skip.map(String) : []);
    const runId = (0, crypto_1.randomUUID)();
    const changed = await applyChanges(changes.filter((c) => !skip.has(c.key)), runId, staff.uid);
    await (0, staff_permissions_1.writeStaffAudit)({ actorUid: staff.uid, action: 'user_names_format', targetType: 'users', runId, count: changed });
    return { ok: true, runId, changed };
}
exports.userNameCleanup = (0, https_1.onCall)({ enforceAppCheck: true, timeoutSeconds: 300, memory: '512MiB' }, userNameCleanupHandler);
/** Only when a save touched a name: most profile writes do not. */
function savedNamePatch(before, after) {
    if (!after || !person_name_1.NAME_FIELDS.some((f) => after[f] !== before?.[f]))
        return {};
    return (0, person_name_1.nameFormatPatch)(after);
}
exports.onUserNameWritten = (0, firestore_2.onDocumentWritten)('users/{userId}', async (event) => {
    const after = event.data?.after;
    const patch = savedNamePatch(event.data?.before.data(), after?.data());
    if (!after?.exists || Object.keys(patch).length === 0)
        return;
    await (0, admin_sdk_1.adminFirestore)().runTransaction(async (tx) => {
        // Read again: a later save may already have changed the name.
        const now = (0, person_name_1.nameFormatPatch)((await tx.get(after.ref)).data());
        if (Object.keys(now).length > 0)
            tx.update(after.ref, now);
    });
});
