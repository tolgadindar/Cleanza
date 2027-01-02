/**
 * What an account owner may write on their own users/{uid} document.
 * Run: npm ci && npm test (in this folder, needs Java 21+).
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayUnion,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

const UID = 'usta1';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cleanza-rules',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const own = () => doc(env.authenticatedContext(UID).firestore(), 'users', UID);
const seed = (data, path = ['users', UID]) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ...path), data));

/** What UserModel.toMap() always sends, also from old Android versions. */
function fullProfile(overrides = {}) {
  return {
    uid: UID,
    email: 'usta@example.com',
    phoneNumber: null,
    displayName: 'Usta',
    photoUrl: null,
    userType: 'provider',
    roles: ['provider'],
    isCustomer: false,
    isProvider: true,
    createdAt: new Date(1700000000000),
    updatedAt: new Date(),
    profession: null,
    bio: null,
    rating: null,
    totalJobs: null,
    serviceCategories: null,
    equipmentCapabilities: null,
    approvedCapabilityCategories: null,
    subSkills: null,
    serviceAreas: null,
    tier: null,
    minJobPrice: null,
    performanceScore: null,
    avgResponseMinutes: null,
    workHours: null,
    address: null,
    location: null,
    city: null,
    district: null,
    favoriteProviders: null,
    savedAddresses: null,
    ...overrides,
  };
}

const PENDING = {
  uid: UID,
  userType: 'provider',
  roles: ['provider'],
  isProvider: true,
  isCustomer: false,
  providerStatus: 'pending_review',
  isProviderApproved: false,
  providerTier: 'applicant',
};

/** The fields applyProviderAccountStatus writes on approval, plus earned ones. */
const APPROVED = {
  ...PENDING,
  providerStatus: 'approved',
  isProviderApproved: true,
  providerTier: 'verified',
  canBid: true,
  canSubmitOffers: true,
  canReceiveJobs: true,
  canReceiveScheduledJobs: true,
  canDoDiscovery: true,
  canReceiveEmergencyJobs: true,
  isActive: true,
  documentsApproved: true,
  availableNow: true,
  isBadged: true,
  badgeLevel: 'verified',
  rating: 4,
  totalJobs: 12,
  reviewCount: 3,
  approvedCapabilityCategories: ['elektrik'],
  serviceCategories: ['elektrik'],
  serviceCity: 'İzmir',
  serviceDistricts: ['Konak'],
  serviceNeighborhoods: [],
  serviceAreas: ['İzmir/Konak'],
  primaryCategory: 'elektrik',
};

/** Second write of provider_interview_screen.dart, word for word. */
const interviewMerge = () => ({
  selectedCategories: ['elektrik'],
  serviceCity: 'İzmir',
  serviceDistricts: ['Konak'],
  serviceNeighborhoods: [],
  serviceAreas: ['İzmir/Konak'],
  acceptsEmergencyJobs: true,
  acceptsDiscoveryJobs: false,
  acceptsScheduledJobs: true,
  roles: arrayUnion('provider'),
  isProvider: true,
  isProviderApproved: false,
  providerStatus: 'pending_review',
  providerTier: 'applicant',
  canBid: false,
  canDoDiscovery: false,
  canReceiveEmergencyJobs: false,
  canReceiveScheduledJobs: false,
  documentsRequired: true,
  interviewCompleted: true,
});

const interviewFull = (stored = {}) =>
  fullProfile({
    ...stored,
    serviceCategories: ['elektrik'],
    profession: 'elektrik',
    primaryCategory: 'elektrik',
    isProvider: true,
    isProviderApproved: false,
    providerStatus: 'pending_review',
    providerTier: 'applicant',
    canBid: false,
    canDoDiscovery: false,
    canReceiveEmergencyJobs: false,
    canReceiveScheduledJobs: false,
    documentsRequired: true,
    interviewCompleted: true,
    providerVerification: { officialInterviewRequired: true, submittedAt: serverTimestamp() },
  });

// ---------------------------------------------------------------- refused

const GRANTS = {
  providerStatus: 'approved',
  isProviderApproved: true,
  canBid: true,
  canReceiveJobs: true,
  canSubmitOffers: true,
  canDoDiscovery: true,
  canReceiveEmergencyJobs: true,
  canReceiveScheduledJobs: true,
  canProposeDiscovery: true,
  canHandleDiscovery: true,
  isDiscoveryProvider: true,
  isDiscoveryOperator: true,
  canSubmitDiscoveryOffers: true,
  canSubmitNormalOffers: true,
  canPerformImplementationJobs: true,
  isEmergencyProvider: true,
  canHandleEmergency: true,
  isBadged: true,
  isVerifiedDiscoveryOperator: true,
  trainingCompleted: true,
  providerTier: 'approved',
  tier: 'Rozetli',
  badgeLevel: 'verified',
  rating: 5,
  totalJobs: 500,
  performanceScore: 100,
  averageDiscoveryRating: 5,
  completedDiscoveryCount: 40,
  approvedCapabilityCategories: ['elektrik'],
  roles: ['provider', 'discovery'],
  role: 'admin',
  isAdmin: true,
  primaryRole: 'provider_discovery',
  providerRole: 'provider_discovery',
  staffRole: 'admin',
  status: 'approved',
  isActive: true,
  documentsApproved: true,
  interviewApproved: true,
  isApprovedProvider: true,
  providerApproved: true,
  reviewCount: 99,
  ratingAverage: 5,
  availableNow: true,
  assistedBookingEnabled: true,
  isCleanzaInternalTeam: true,
};

for (const [field, value] of Object.entries(GRANTS)) {
  test(`pending usta cannot give themselves ${field}`, async () => {
    await seed(PENDING);
    await assertFails(updateDoc(own(), { [field]: value }));
  });
  test(`nobody can create their own document with ${field}`, async () => {
    await assertFails(setDoc(own(), { ...PENDING, [field]: value }));
  });
}

test('truthy strings and numbers do not pass as flags', async () => {
  await seed(PENDING);
  for (const value of ['true', '1', 1]) {
    await assertFails(updateDoc(own(), { isProviderApproved: value }));
  }
});

test('a customer cannot become staff', async () => {
  await seed({ uid: UID, userType: 'customer', roles: ['customer'] });
  for (const role of ['admin', 'staff', 'super_admin', 'accounting']) {
    await assertFails(updateDoc(own(), { role }));
    await assertFails(updateDoc(own(), { roles: arrayUnion(role) }));
  }
});

test('an approved usta cannot raise or wipe a score', async () => {
  await seed(APPROVED);
  await assertFails(updateDoc(own(), { rating: 5 }));
  await assertFails(updateDoc(own(), { rating: null }));
  await assertFails(updateDoc(own(), { rating: deleteField() }));
  await assertFails(updateDoc(own(), { reviewCount: deleteField() }));
});

for (const status of ['suspended', 'closed', 'duplicate']) {
  test(`${status} account cannot send itself back to review`, async () => {
    await seed({ ...PENDING, providerStatus: status });
    await assertFails(setDoc(own(), interviewMerge(), { merge: true }));
    await assertFails(updateDoc(own(), { providerStatus: deleteField() }));
    await assertFails(setDoc(own(), fullProfile()));
  });
}

test('8-day pause (isActive: false) cannot be lifted by the usta', async () => {
  await seed({ ...PENDING, isActive: false });
  await assertFails(updateDoc(own(), { isActive: true }));
  await assertFails(updateDoc(own(), { isActive: deleteField() }));
});

test('rejected after an approval: old rights must not come back through review', async () => {
  await seed({ ...APPROVED, providerStatus: 'rejected', isProviderApproved: false });
  await assertFails(updateDoc(own(), { providerStatus: 'pending_review' }));
  await seed({ ...PENDING, providerStatus: 'rejected', isProviderApproved: true });
  await assertFails(updateDoc(own(), { providerStatus: 'pending_review' }));
});

test('test markers stay protected', async () => {
  await seed(PENDING);
  await assertFails(updateDoc(own(), { isTestAccount: true }));
});

test('another user cannot write the document', async () => {
  await seed(PENDING);
  const other = doc(env.authenticatedContext('baskasi').firestore(), 'users', UID);
  await assertFails(updateDoc(other, { bio: 'x' }));
});

// ---------------------------------------------------------------- allowed

test('sign-up creates a customer, usta or corporate profile', async () => {
  for (const userType of ['customer', 'provider', 'corporate']) {
    await env.clearFirestore();
    await assertSucceeds(
      setDoc(own(), fullProfile({
        userType,
        roles: [userType],
        isCustomer: userType === 'customer',
        isProvider: userType === 'provider',
      })),
    );
  }
});

test('application: both writes of the interview screen, new usta', async () => {
  const stored = fullProfile();
  await seed(stored);
  await assertSucceeds(updateDoc(own(), interviewFull()));
  await assertSucceeds(setDoc(own(), interviewMerge(), { merge: true }));
});

test('application: usta the server already put in pending_review', async () => {
  await seed({ uid: UID, isProvider: true, roles: ['provider'], providerStatus: 'pending_review' });
  await assertSucceeds(updateDoc(own(), interviewFull()));
  await assertSucceeds(setDoc(own(), interviewMerge(), { merge: true }));
});

test('application: customer who becomes an usta', async () => {
  await seed({ uid: UID, userType: 'customer', roles: ['customer'], isCustomer: true });
  await assertSucceeds(
    updateDoc(own(), {
      roles: ['customer', 'provider'],
      isCustomer: true,
      isProvider: true,
      userType: 'provider',
      updatedAt: new Date(),
    }),
  );
  await assertSucceeds(setDoc(own(), interviewMerge(), { merge: true }));
});

test('application: rejected usta who never had job rights can apply again', async () => {
  await seed({ ...PENDING, providerStatus: 'rejected' });
  await assertSucceeds(setDoc(own(), interviewMerge(), { merge: true }));
});

test('approved usta: whole-document save with stored values (old Android)', async () => {
  await seed(APPROVED);
  const { isActive, documentsApproved, availableNow, reviewCount, ...known } = APPROVED;
  await assertSucceeds(updateDoc(own(), fullProfile({ ...known, bio: 'Yeni yazı', rating: 4.0 })));
});

// Dart sends rating as a double and totalJobs as an int; the stored number may
// have been written as the other type. JS cannot send 4.0, so use REST.
test('a resent score counts as unchanged when only its number type differs', async () => {
  await seed(APPROVED);
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    sub: UID, user_id: UID, aud: 'demo-cleanza-rules', iat: now, exp: now + 3600,
    iss: 'https://securetoken.google.com/demo-cleanza-rules',
  })}.`;
  const patch = (value) =>
    fetch(
      `http://${host}/v1/projects/demo-cleanza-rules/databases/(default)/documents/users/${UID}?updateMask.fieldPaths=rating`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { rating: { doubleValue: value } } }),
      },
    ).then((r) => r.status);
  assert.equal(await patch(4.0), 200);
  assert.equal(await patch(4.5), 403);
});

test('whole-document save when scores were never stored, or stored empty', async () => {
  await seed({ ...PENDING, rating: 0, totalJobs: 0, approvedCapabilityCategories: [] });
  await assertSucceeds(updateDoc(own(), fullProfile({ ...PENDING, rating: 0, totalJobs: 0 })));
});

test('whole-document save with every protected field stored (largest rule cost)', async () => {
  const { role, isAdmin, staffRole, ...everything } = GRANTS;
  const stored = { ...APPROVED, ...everything, providerStatus: 'approved', roles: ['provider', 'customer'] };
  await seed(stored);
  await assertSucceeds(updateDoc(own(), fullProfile({ ...stored, bio: 'x' })));
  await assertSucceeds(updateDoc(own(), interviewFull(stored)));
});

test('suspended usta can still save an ordinary profile change', async () => {
  await seed({ ...PENDING, providerStatus: 'suspended', isActive: false });
  await assertSucceeds(updateDoc(own(), fullProfile({ ...PENDING, providerStatus: 'suspended', bio: 'x' })));
});

test('account with a legacy extra role can still save', async () => {
  await seed({ ...APPROVED, roles: ['provider', 'discovery'] });
  await assertSucceeds(updateDoc(own(), { roles: ['provider', 'discovery', 'customer'] }));
});

test('small profile writes of the app', async () => {
  await seed(APPROVED);
  const writes = [
    { fcmToken: 't', fcmTokenUpdatedAt: serverTimestamp() },
    { photoUrl: 'https://example.com/a.jpg', updatedAt: serverTimestamp() },
    { customerType: 'individual' },
    { favoriteProviders: ['a'] },
    { phoneVerified: true, phoneVerificationRequired: false, phoneVerifiedAt: serverTimestamp() },
    { activeWorkspace: 'provider', activeTestPersona: 'x' },
    { activeJobId: deleteField(), isLockedByActiveJob: false, lockReason: deleteField() },
    { verificationDocuments: { identity_document: { url: 'u', status: 'pending' } } },
  ];
  for (const data of writes) await assertSucceeds(setDoc(own(), data, { merge: true }));
});

test('an approved usta can correct the name; the old names stay on the server', async () => {
  await seed(APPROVED);
  const name = { firstName: 'Tolga', lastName: 'Dindar', displayName: 'Tolga Dindar', fullName: 'Tolga Dindar' };
  await assertSucceeds(
    setDoc(own(), { ...name, publicDisplayName: 'Tolga D.', profileCompleted: true, updatedAt: serverTimestamp() }, { merge: true }),
  );
  await assertFails(setDoc(doc(env.authenticatedContext(UID).firestore(), 'userNameChanges', 'a'), { runId: 'x' }));
});

test('an usta cannot write, keep or clear their own tier', async () => {
  await assertFails(setDoc(own(), { ...PENDING, ustaTier: 'rozetli' }));
  await seed(APPROVED);
  await assertFails(updateDoc(own(), { ustaTier: 'cleanza_ustasi' }));
  await seed({ ...APPROVED, ustaTier: 'rozetli', ustaTierAt: new Date(0) });
  await assertFails(updateDoc(own(), { ustaTier: 'cleanza_ustasi' }));
  await assertFails(updateDoc(own(), { ustaTier: deleteField() }));
  await assertSucceeds(updateDoc(own(), { bio: 'Merhaba' }));
});

test('an approved usta cannot open, extend or move a travel province, nor change the service area', async () => {
  await seed({ ...APPROVED, serviceCity: 'İzmir' });
  await assertFails(updateDoc(own(), { travelCity: 'Ankara', travelCityAt: serverTimestamp() }));
  await seed({ ...APPROVED, serviceCity: 'İzmir', travelCity: 'Ankara', travelCityAt: new Date(0) });
  await assertFails(updateDoc(own(), { travelCityAt: serverTimestamp() }));
  await assertFails(updateDoc(own(), { travelCity: 'İstanbul' }));
  await assertSucceeds(updateDoc(own(), { bio: 'Merhaba' }));
  await assertFails(updateDoc(own(), { serviceCity: 'Ankara' }));
});

test('sending an approved account back to review does not open the service area', async () => {
  const area = { ...APPROVED, serviceCity: 'İzmir', serviceDistricts: ['Konak'], serviceAreas: ['İzmir/Konak'] };
  await seed(area);
  await assertSucceeds(updateDoc(own(), { providerStatus: 'pending_review' }));
  await assertFails(updateDoc(own(), { serviceCity: 'Ankara' }));
  await seed({ ...area, providerStatus: 'pending_review', isProviderApproved: false, canReceiveJobs: true, canSubmitOffers: true });
  await assertFails(updateDoc(own(), { serviceAreas: ['Ankara/Mamak'] }));
  await assertSucceeds(updateDoc(own(), { bio: 'Merhaba' }));
  await seed({ ...area, providerStatus: 'pending_review', isProviderApproved: false, canReceiveJobs: false, canSubmitOffers: false });
  await assertSucceeds(updateDoc(own(), { serviceCity: 'Ankara', serviceDistricts: ['Mamak'] }));
});

test('requests for another province are closed to everyone but the server', async () => {
  const request = doc(env.authenticatedContext(UID).firestore(), 'providerAreaRequests', UID);
  await assertFails(setDoc(request, { status: 'approved', city: 'Ankara' }));
  await assertFails(getDoc(request));
});

test('staff reviewer can still approve', async () => {
  await seed(PENDING);
  await seed({ isActive: true, employmentStatus: 'active', role: 'admin' }, ['staff', 'staff1']);
  const ref = doc(env.authenticatedContext('staff1').firestore(), 'users', UID);
  await assertSucceeds(
    updateDoc(ref, { providerStatus: 'approved', isProviderApproved: true, reviewedBy: 'staff1' }),
  );
});
