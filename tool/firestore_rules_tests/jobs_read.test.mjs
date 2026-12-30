/** After an usta is accepted, only the people of the job read it and the agreed price. Same queries as the app. */
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, where } from 'firebase/firestore';

let env;
const OPEN = readFileSync(new URL('../../lib/services/firestore_service.dart', import.meta.url), 'utf8')
  .match(/providerOpenFirestoreStatuses = \[([^\]]+)\]/)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1));

const JOBS = {
  open: { status: 'open', customerId: 'cust1' },
  taken: { status: 'payment_pending', customerId: 'cust1', providerId: 'usta1', acceptedProviderId: 'usta1', agreedPrice: 700 },
  done: { status: 'completed', customerId: 'cust1', providerId: 'usta1', acceptedProviderId: 'usta1', agreedPrice: 700, paymentStage: 'released' },
  product: { status: 'in_progress', jobKind: 'product_install', customerId: 'cust1', acceptedProviderId: 'usta1', agreedPrice: 900 },
  project: { status: 'implementation_workplan_active', customerId: 'cust1', assignedDiscoveryOperatorId: 'kesif1' },
  child: { status: 'payment_pending', customerId: 'cust1', providerId: 'usta1', agreedPrice: 300, parentDiscoveryJobId: 'project' },
  team: { status: 'work_started', customerId: 'cust1', providerId: 'usta1', agreedPrice: 300, addressViewerUids: ['uye1'], assignedTeamMemberId: 'uye1' },
  org: { status: 'payment_pending', customerId: 'cust3', organizationId: 'org1', providerId: 'usta1', agreedPrice: 800 },
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const put = (path, id, data) => setDoc(doc(ctx.firestore(), path, id), data);
    for (const [id, job] of Object.entries(JOBS)) {
      await put('jobs', id, { ...job, createdAt: new Date(), updatedAt: new Date(), visibleToNormalProviders: true });
    }
    await put('organizations', 'org1', { ownerUserId: 'boss' });
    for (const uid of ['usta1', 'usta2']) {
      await put('users', uid, { userType: 'provider', providerStatus: 'approved', isProviderApproved: true });
    }
    await put('staff', 'staff1', { isActive: true, employmentStatus: 'active', role: 'admin' });
  });
});
after(() => env.cleanup());

const jobs = (uid) => collection(env.authenticatedContext(uid).firestore(), 'jobs');
const job = (uid, id) => getDoc(doc(jobs(uid), id));
const list = (uid, ...parts) => getDocs(query(jobs(uid), ...parts));
const newest = orderBy('createdAt', 'desc');
const sees = async (promise, count) => {
  const snap = await assertSucceeds(promise);
  if (snap.size !== count) throw new Error(`expected ${count}, got ${snap.size}`);
};

test('another usta lists and opens open jobs only', async () => {
  await sees(list('usta2', where('status', 'in', OPEN), newest, limit(200)), 1);
  await sees(list('usta2', where('status', 'in', OPEN), limit(200)), 1);
  await sees(list('usta2', where('category', '==', 'x'), where('status', '==', 'pending'), newest), 0);
  await assertSucceeds(job('usta2', 'open'));
  for (const id of ['taken', 'done', 'product', 'child', 'team', 'org']) await assertFails(job('usta2', id));
  await assertFails(list('usta2', where('createdAt', '>=', new Date(0)), newest, limit(200)));
  await assertFails(list('usta2', where('visibleToNormalProviders', '==', true), limit(200)));
  await assertFails(list('usta2', where('providerId', '==', 'usta1')));
  await assertFails(list('usta2', where('paymentStage', '==', 'released')));
  await assertFails(list('usta2', where('status', '==', 'completed')));
});

test('the usta of the job, the site visitor and the team member keep it', async () => {
  for (const id of ['taken', 'done', 'product', 'child']) await assertSucceeds(job('usta1', id));
  await sees(list('usta1', where('providerId', '==', 'usta1'), newest), 5);
  await sees(list('usta1', where('providerId', '==', 'usta1'), where('paymentStage', '==', 'released')), 1);
  await sees(list('usta1', where('jobKind', '==', 'product_install'), where('acceptedProviderId', '==', 'usta1'), limit(100)), 1);
  await assertSucceeds(job('kesif1', 'project'));
  await assertSucceeds(job('uye1', 'team'));
});

test('the customer, the organisation and staff keep theirs', async () => {
  for (const id of ['open', 'taken', 'done', 'child']) await assertSucceeds(job('cust1', id));
  await sees(list('cust1', where('customerId', '==', 'cust1'), newest), 7);
  await sees(list('cust1', where('jobKind', '==', 'product_install'), where('customerId', '==', 'cust1'), limit(100)), 1);
  await sees(list('cust1', where('parentDiscoveryJobId', '==', 'project')), 1);
  await assertFails(job('cust2', 'taken'));
  await assertFails(list('cust2', where('parentDiscoveryJobId', '==', 'project')));
  await sees(list('boss', where('organizationId', '==', 'org1'), limit(50)), 1);
  await sees(list('staff1', where('createdAt', '>=', new Date(0)), newest, limit(200)), 8);
  await sees(list('staff1', where('jobKind', '==', 'product_install'), limit(200)), 1);
});
