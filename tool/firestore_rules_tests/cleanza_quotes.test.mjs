/** Collected prices: each usta sees only their own, staff see all, nobody writes. */
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const uid of ['usta1', 'usta2']) {
      await setDoc(doc(db, 'cleanzaQuotes', `job1_${uid}`), {
        jobId: 'job1', providerId: uid, status: 'quoted', price: 1000,
      });
    }
    await setDoc(doc(db, 'staff', 'staff1'), { role: 'admin', employmentStatus: 'active', isActive: true });
  });
});
after(() => env.cleanup());

const as = (uid) => env.authenticatedContext(uid).firestore();
const byProvider = (uid, providerId) =>
  getDocs(query(collection(as(uid), 'cleanzaQuotes'), where('providerId', '==', providerId)));
const byJob = (uid) => getDocs(query(collection(as(uid), 'cleanzaQuotes'), where('jobId', '==', 'job1')));

test('an usta reads only their own request', async () => {
  await assertSucceeds(byProvider('usta1', 'usta1'));
  await assertFails(byProvider('usta1', 'usta2'));
  await assertFails(byJob('usta1'));
  await assertFails(getDoc(doc(as('usta1'), 'cleanzaQuotes', 'job1_usta2')));
});

test('the customer and visitors read nothing, staff read all prices of the job', async () => {
  await assertFails(byJob('customer1'));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'cleanzaQuotes')));
  await assertSucceeds(byJob('staff1'));
});

test('nobody writes from the app', async () => {
  for (const uid of ['usta1', 'staff1']) {
    await assertFails(updateDoc(doc(as(uid), 'cleanzaQuotes', 'job1_usta1'), { price: 1 }));
    await assertFails(setDoc(doc(as(uid), 'cleanzaQuotes', `job2_${uid}`), { providerId: uid }));
  }
});
