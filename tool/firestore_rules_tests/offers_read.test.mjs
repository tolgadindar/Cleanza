/** Who can read offers: never another usta (owner decision 30 Dec 2026). Same queries as firestore_service.dart. */
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const put = (path, id, data) => setDoc(doc(ctx.firestore(), path, id), data);
    await put('jobs', 'j1', { customerId: 'cust1', status: 'open', providerId: null });
    await put('jobs', 'j2', { customerId: 'cust2', status: 'open', providerId: null });
    await put('jobs', 'jOrg', { customerId: 'cust3', organizationId: 'org1', status: 'open', providerId: null });
    await put('organizations', 'org1', { ownerUserId: 'boss' });
    for (const [id, jobId, providerId] of [['a', 'j1', 'usta1'], ['b', 'j1', 'usta2'], ['c', 'j2', 'usta2'], ['d', 'jOrg', 'usta2']]) {
      await put('offers', id, { jobId, providerId, price: 500, status: 'pending', createdAt: new Date() });
    }
    for (const uid of ['usta1', 'usta2']) {
      await put('users', uid, { userType: 'provider', providerStatus: 'approved', isProviderApproved: true });
    }
    await put('staff', 'staff1', { isActive: true, employmentStatus: 'active', role: 'admin' });
  });
});
after(() => env.cleanup());

const db = (uid) => env.authenticatedContext(uid).firestore();
const ofJob = (uid, jobId) =>
  getDocs(query(collection(db(uid), 'offers'), where('jobId', '==', jobId), orderBy('createdAt', 'desc')));

test('an usta reads their own offers', async () => {
  const mine = await assertSucceeds(
    getDocs(query(collection(db('usta1'), 'offers'), where('providerId', '==', 'usta1'), orderBy('createdAt', 'desc'))),
  );
  if (mine.size !== 1) throw new Error('own offer missing');
  await assertSucceeds(
    getDocs(query(
      collection(db('usta1'), 'offers'),
      where('jobId', '==', 'j1'), where('providerId', '==', 'usta1'), where('status', '==', 'pending'), limit(1),
    )),
  );
  await assertSucceeds(updateDoc(doc(db('usta1'), 'offers', 'a'), { status: 'withdrawn', updatedAt: new Date() }));
});

test("an usta reads nobody else's", async () => {
  await assertFails(getDoc(doc(db('usta1'), 'offers', 'b')));
  await assertFails(ofJob('usta1', 'j1'));
  await assertFails(getDocs(collection(db('usta1'), 'offers')));
  await assertFails(getDocs(query(collection(db('usta1'), 'offers'), where('providerId', '==', 'usta2'))));
});

test('the customer of the job, its organisation and staff read all offers of it', async () => {
  const offers = await assertSucceeds(ofJob('cust1', 'j1'));
  if (offers.size !== 2) throw new Error('customer misses an offer');
  await assertSucceeds(ofJob('boss', 'jOrg'));
  await assertSucceeds(getDocs(query(collection(db('staff1'), 'offers'), orderBy('createdAt', 'desc'), limit(500))));
  await assertFails(ofJob('cust2', 'j1'));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'offers', 'a')));
});
