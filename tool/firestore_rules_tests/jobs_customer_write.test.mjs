/** A customer cannot mark a job paid or choose its usta from the client, and nobody writes another job's address record. */
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, deleteField, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env;
const accepted = {
  customerId: 'cust1', userId: 'cust1', status: 'payment_pending', paymentStatus: 'pending', addressLocked: true,
  acceptedProviderId: 'usta1', providerId: 'usta1', acceptedOfferId: 'o1', agreedPrice: 5000,
};
const open = { customerId: 'cust1', userId: 'cust1', status: 'open', offerStatus: 'waiting_offers', paymentStatus: 'not_paid' };

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules-job-write',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(() =>
  env.withSecurityRulesDisabled(async (ctx) => {
    const put = (path, data) => setDoc(doc(ctx.firestore(), path), data);
    await put('jobs/accepted', accepted);
    await put('jobs/open', open);
    await put('jobs/paid', { ...accepted, status: 'offer_accepted', paymentStatus: 'odemeAlindi' });
    await put('jobs/phone', { ...open, status: 'pending_phone_verification' });
    await put('jobs/test', { ...accepted, customerId: 'super', userId: 'super', isTestData: true });
    await put('jobs/fakeTest', { ...accepted, isTestData: true });
    for (const id of ['accepted', 'open']) await put(`jobs/${id}/private/customer`, { customerId: 'cust1', userId: 'cust1', customerPhone: '1' });
    await put('users/cust1', { userType: 'customer' });
    await put('users/super', { isTestAccount: true, isSuperTestAccount: true });
    await put('staff/staff1', { isActive: true, employmentStatus: 'active', role: 'admin' });
  }),
);
after(() => env.cleanup());

const at = (uid, path) => doc(env.authenticatedContext(uid).firestore(), path);

test('the customer cannot mark a job paid, accept an offer or change the price', async () => {
  for (const id of ['accepted', 'open', 'fakeTest']) {
    for (const change of [
      { status: 'offer_accepted', paymentStatus: 'odemeAlindi', addressLocked: false },
      { status: 'offer_accepted', addressLocked: false, acceptedProviderId: 'usta1', acceptedOfferId: 'o1' },
      { status: 'payment_pending', addressLocked: true, acceptedProviderId: 'usta1', acceptedOfferId: 'o1', agreedPrice: 1 },
      { paymentStatus: 'mock_paid' },
      { isPaid: true },
      { agreedPrice: 1 },
      { paymentStatus: 'not_started', isMockPayment: true, updatedAt: serverTimestamp() },
    ]) {
      await assertFails(updateDoc(at('cust1', `jobs/${id}`), change));
    }
  }
});

test('nobody deletes a job, paid or not', async () => {
  for (const id of ['paid', 'accepted', 'open']) {
    for (const uid of ['cust1', 'usta1', 'evil', 'staff1']) await assertFails(deleteDoc(at(uid, `jobs/${id}`)));
  }
});

test('the customer still cancels and publishes a job', async () => {
  const cancel = { status: 'cancelled', offerStatus: 'closed', cancelledBy: 'cust1', updatedAt: serverTimestamp() };
  await assertSucceeds(updateDoc(at('cust1', 'jobs/open'), cancel));
  await assertSucceeds(updateDoc(at('cust1', 'jobs/phone'), {
    status: 'open', phoneVerified: true, offerStatus: 'waiting_offers', publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
});

test('the Super Test payment reset works on test data only', async () => {
  // Same fields as super_test_stage_service.dart.
  const reset = { paymentStatus: 'not_started', isMockPayment: true, mockPaymentConfirmedAt: deleteField(), updatedAt: serverTimestamp() };
  await assertSucceeds(updateDoc(at('super', 'jobs/test'), reset));
  await assertFails(updateDoc(at('super', 'jobs/accepted'), reset));
});

// Fields that emergency_request_builder.dart and _jobCreatePayload write.
const emergency = {
  customerId: 'cust1', category: 'Elektrik', description: 'Sigorta atıyor', status: 'waiting_offers', urgency: 'emergency',
  isEmergency: true, addressLocked: true, city: 'İzmir', district: 'Konak', neighborhood: 'Alsancak',
  paymentStatus: 'odemeAlinmadi', createdAt: serverTimestamp(),
};
const normal = {
  ...open, category: 'Elektrik', city: 'İzmir', district: 'Konak', neighborhood: 'Alsancak',
  hasPrivateCustomerData: true, createdAt: serverTimestamp(),
};

test('a new job starts unpaid and without an usta', async () => {
  let n = 0;
  for (const job of [emergency, normal]) {
    for (const claim of [
      { paymentStatus: 'odemeAlindi' }, { paymentStatus: 'mock_paid' }, { isPaid: true },
      { acceptedProviderId: 'usta1' }, { providerId: 'usta1' }, { acceptedOfferId: 'o1' },
    ]) {
      await assertFails(setDoc(at('cust1', `jobs/new${n++}`), { ...job, ...claim }));
    }
    const id = `jobs/new${n++}`;
    await assertSucceeds(setDoc(at('cust1', id), job));
    await assertFails(setDoc(at('evil', `${id}/private/customer`), { customerId: 'evil', userId: 'evil' }));
    await assertSucceeds(setDoc(at('cust1', `${id}/private/customer`), { customerId: 'cust1', userId: 'cust1', customerPhone: '1' }));
  }
});

test("only the job's customer and staff change its address record", async () => {
  const path = 'jobs/accepted/private/customer';
  await assertFails(updateDoc(at('evil', path), { customerId: 'evil', customerPhone: '9' }));
  await assertFails(setDoc(at('evil', path), { customerId: 'evil', userId: 'evil' }));
  await assertFails(updateDoc(at('usta1', path), { customerId: 'usta1' }));
  await assertFails(updateDoc(at('cust1', path), { customerId: 'cust2' }));
  await assertSucceeds(updateDoc(at('cust1', path), { customerPhone: '2' }));
  await assertSucceeds(updateDoc(at('staff1', path), { customerPhone: '3' }));
});
