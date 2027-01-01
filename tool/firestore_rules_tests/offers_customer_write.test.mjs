/** What a customer may write on an offer for their job: seen and closed, never the amount checkout reads. */
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules-offer-write',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(() =>
  env.withSecurityRulesDisabled(async (ctx) => {
    const put = (path, id, data) => setDoc(doc(ctx.firestore(), path, id), data);
    await put('jobs', 'j1', { customerId: 'cust1', status: 'payment_pending', acceptedOfferId: 'won', acceptedProviderId: 'usta1' });
    const offer = { jobId: 'j1', providerAmount: 5000, price: 5000, customerTotal: 6000 };
    await put('offers', 'won', { ...offer, providerId: 'usta1', status: 'accepted' });
    await put('offers', 'other', { ...offer, providerId: 'usta2', status: 'pending' });
  }),
);
after(() => env.cleanup());

const offer = (uid, id) => doc(env.authenticatedContext(uid).firestore(), 'offers', id);

test('the customer cannot change the amount or anything else on an offer', async () => {
  for (const id of ['won', 'other']) {
    for (const change of [
      { providerAmount: 1 },
      { price: 1 },
      { customerTotal: 1 },
      { providerId: 'cust1' },
      { jobId: 'j2' },
      { status: 'accepted', updatedAt: serverTimestamp(), price: 1 },
      { viewedByCustomerAt: serverTimestamp(), providerAmount: 1 },
      { status: 'cancelled', updatedAt: serverTimestamp(), providerAmount: 1 },
      { viewedByCustomerAt: 'any text' },
    ]) {
      await assertFails(updateDoc(offer('cust1', id), change));
    }
    await assertFails(deleteDoc(offer('cust1', id)));
  }
  await assertFails(updateDoc(offer('cust1', 'won'), { status: 'cancelled', updatedAt: serverTimestamp() }));
});

test('the customer still marks offers as seen and closes a waiting one', async () => {
  // Same batch as markCustomerViewedOffers in firestore_service.dart.
  const db = env.authenticatedContext('cust1').firestore();
  const batch = writeBatch(db);
  for (const id of ['won', 'other']) batch.update(doc(db, 'offers', id), { viewedByCustomerAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  await assertSucceeds(updateDoc(offer('cust1', 'other'), { status: 'cancelled', updatedAt: serverTimestamp() }));
});

test('nobody else writes on the offer', async () => {
  await assertFails(updateDoc(offer('cust2', 'won'), { viewedByCustomerAt: serverTimestamp() }));
  await assertFails(updateDoc(offer('cust2', 'won'), { price: 1 }));
  await assertFails(updateDoc(offer('usta1', 'won'), { price: 9000 }));
});
