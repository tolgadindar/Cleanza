/**
 * Cleanza simple test account seeding (dev/test only).
 *
 * Usage:
 *   export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccount.json"
 *   node scripts/seed_test_accounts.js
 */

const path = require('path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const TEST_PASSWORD = 'CleanzaTest123!';
const CREATED_FOR = 'cleanza_simple_test';

const TEST_LOCATION = {
  city: 'İzmir',
  district: 'Konak',
  neighborhood: 'Akıncı',
};

const APPROVED_PROVIDER_DOCS = {
  documentsUploaded: true,
  documentsApproved: true,
  identityDocumentConfirmed: true,
  qualificationDocumentConfirmed: true,
  portfolioPhotosConfirmed: true,
};

const APPROVED_PROVIDER_FIELDS = {
  providerStatus: 'approved',
  status: 'approved',
  reviewStatus: 'approved',
  providerTier: 'approved',
  isProviderApproved: true,
  isActive: true,
  isProvider: true,
  canBid: true,
  canSubmitOffers: true,
  canReceiveJobs: true,
  canReceiveScheduledJobs: true,
  canDoDiscovery: false,
  canReceiveEmergencyJobs: false,
  interviewCompleted: true,
  interviewApproved: true,
  documentsUploaded: true,
  documentsApproved: true,
};

function serviceAreaPayload() {
  const { city, district, neighborhood } = TEST_LOCATION;
  return {
    serviceCity: city,
    serviceDistricts: [district],
    serviceNeighborhoods: [neighborhood],
    city,
    district,
    neighborhood,
    serviceAreas: [
      { city, district, neighborhood },
      { city, district },
    ],
  };
}

const ACCOUNT_SPECS = [
  {
    key: 'customer',
    email: 'customer.test@cleanza.com.tr',
    phoneNumber: '+905550000101',
    displayName: 'Test Müşteri',
    userType: 'customer',
    roles: ['customer'],
    isCustomer: true,
    isProvider: false,
    firstName: 'Test',
    lastName: 'Müşteri',
    seedProvider: false,
    extra: {
      ...serviceAreaPayload(),
    },
  },
  {
    key: 'provider',
    email: 'provider.test@cleanza.com.tr',
    phoneNumber: '+905550000102',
    displayName: 'Test Elektrik Ustası',
    userType: 'provider',
    roles: ['provider'],
    isCustomer: false,
    isProvider: true,
    firstName: 'Test',
    lastName: 'Elektrik Usta',
    seedProvider: true,
    extra: {
      ...APPROVED_PROVIDER_FIELDS,
      ...serviceAreaPayload(),
      profession: 'Elektrik',
      primaryCategory: 'Elektrik',
      serviceCategories: ['Elektrik'],
      serviceIds: ['elektrik', 'electric'],
      serviceNames: ['Elektrik'],
      categoryNames: ['Elektrik'],
      categoryIds: ['elektrik', 'electric'],
      categories: ['Elektrik'],
      services: ['Elektrik'],
      isDiscoveryProvider: false,
      providerDocuments: APPROVED_PROVIDER_DOCS,
    },
  },
  {
    key: 'discovery',
    email: 'discovery.test@cleanza.com.tr',
    phoneNumber: '+905550000103',
    displayName: 'Test Keşif Ustası',
    userType: 'provider',
    roles: ['provider', 'discovery'],
    isCustomer: false,
    isProvider: true,
    firstName: 'Test',
    lastName: 'Keşif Usta',
    seedProvider: true,
    extra: {
      ...APPROVED_PROVIDER_FIELDS,
      ...serviceAreaPayload(),
      providerTier: 'discovery',
      canDoDiscovery: true,
      canProposeDiscovery: true,
      canHandleDiscovery: true,
      isDiscoveryProvider: true,
      profession: 'Tadilat',
      primaryCategory: 'Tadilat',
      serviceCategories: ['Tadilat'],
      serviceIds: ['tadilat', 'renovation'],
      serviceNames: ['Tadilat', 'Keşif'],
      categoryNames: ['Tadilat'],
      categoryIds: ['tadilat', 'renovation'],
      categories: ['Tadilat'],
      services: ['Tadilat'],
      providerDocuments: APPROVED_PROVIDER_DOCS,
    },
  },
];

function initAdmin() {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return {
    auth: admin.auth(),
    db: admin.firestore(),
    FieldValue: admin.firestore.FieldValue,
    Timestamp: admin.firestore.Timestamp,
  };
}

async function ensureAuthUser(auth, email, displayName) {
  const baseUpdate = { password: TEST_PASSWORD, displayName, emailVerified: true, disabled: false };
  try {
    const existing = await auth.getUserByEmail(email);
    await auth.updateUser(existing.uid, baseUpdate);
    return { uid: existing.uid, action: 'updated' };
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
  const created = await auth.createUser({
    email,
    password: TEST_PASSWORD,
    displayName,
    emailVerified: true,
    disabled: false,
  });
  return { uid: created.uid, action: 'created' };
}

function buildUserDoc(spec, uid, FieldValue, Timestamp, existingCreatedAt) {
  const now = Timestamp.now();
  return {
    uid,
    email: spec.email,
    displayName: spec.displayName,
    firstName: spec.firstName,
    lastName: spec.lastName,
    publicDisplayName: spec.displayName,
    profileCompleted: true,
    userType: spec.userType,
    roles: spec.roles,
    isCustomer: spec.isCustomer,
    isProvider: spec.isProvider,
    phoneVerified: true,
    phoneVerificationRequired: false,
    phoneNumber: spec.phoneNumber,
    phoneNumberE164: spec.phoneNumber,
    phoneVerifiedAt: now,
    isActive: true,
    isTestAccount: true,
    createdFor: CREATED_FOR,
    createdAt: existingCreatedAt ?? now,
    updatedAt: FieldValue.serverTimestamp(),
    status: 'active',
    ...spec.extra,
  };
}

function buildProviderDoc(spec, uid, userDoc, FieldValue, existingCreatedAt, Timestamp) {
  return {
    providerId: uid,
    uid,
    email: spec.email,
    displayName: spec.displayName,
    userType: 'provider',
    isTestAccount: true,
    createdFor: CREATED_FOR,
    updatedAt: FieldValue.serverTimestamp(),
    phoneNumber: spec.phoneNumber,
    phoneVerified: true,
    profileCompleted: true,
    serviceIds: userDoc.serviceIds,
    serviceNames: userDoc.serviceNames,
    serviceCategories: userDoc.serviceCategories,
    categoryIds: userDoc.categoryIds,
    serviceAreas: userDoc.serviceAreas,
    serviceCity: userDoc.serviceCity,
    serviceDistricts: userDoc.serviceDistricts,
    serviceNeighborhoods: userDoc.serviceNeighborhoods,
    city: userDoc.city,
    district: userDoc.district,
    neighborhood: userDoc.neighborhood,
    status: 'approved',
    providerStatus: 'approved',
    isActive: true,
    documentsUploaded: true,
    documentsApproved: true,
    interviewApproved: true,
    isDiscoveryProvider: userDoc.isDiscoveryProvider === true,
    roles: userDoc.roles,
    isProviderApproved: true,
    createdAt: existingCreatedAt ?? Timestamp.now(),
  };
}

async function seedServiceCoverage(db, FieldValue, Timestamp) {
  const now = Timestamp.now();
  const { city, district, neighborhood } = TEST_LOCATION;
  const specs = [
    { id: 'izmir_konak_akinci_elektrik', category: 'Elektrik', categoryId: 'elektrik', serviceId: 'elektrik' },
    { id: 'izmir_konak_akinci_tadilat', category: 'Tadilat', categoryId: 'tadilat', serviceId: 'tadilat' },
  ];
  for (const spec of specs) {
    const ref = db.collection('service_coverage').doc(spec.id);
    const existing = await ref.get();
    await ref.set(
      {
        city,
        district,
        neighborhood,
        category: spec.category,
        categoryId: spec.categoryId,
        serviceId: spec.serviceId,
        serviceName: spec.category,
        approvedProviderCount: 1,
        available: true,
        isTestAccount: true,
        createdFor: CREATED_FOR,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists && existing.data()?.createdAt ? existing.data().createdAt : now,
      },
      { merge: true },
    );
  }
}

async function seedAccount(spec, services) {
  const { auth, db, FieldValue, Timestamp } = services;
  const authResult = await ensureAuthUser(auth, spec.email, spec.displayName);
  const uid = authResult.uid;
  console.log('SIMPLE_TEST_SEED_ACCOUNT_FIXED email=%s uid=%s auth=%s', spec.email, uid, authResult.action);

  const userRef = db.collection('users').doc(uid);
  const existingUser = await userRef.get();
  const userDoc = buildUserDoc(
    spec,
    uid,
    FieldValue,
    Timestamp,
    existingUser.exists ? existingUser.data()?.createdAt : undefined,
  );
  await userRef.set(userDoc, { merge: true });

  if (spec.seedProvider) {
    const providerRef = db.collection('providers').doc(uid);
    const existingProvider = await providerRef.get();
    const providerDoc = buildProviderDoc(
      spec,
      uid,
      userDoc,
      FieldValue,
      existingProvider.exists ? existingProvider.data()?.createdAt : undefined,
      Timestamp,
    );
    await providerRef.set(providerDoc, { merge: true });
  }

  return { email: spec.email, uid, key: spec.key };
}

async function main() {
  const services = initAdmin();
  console.log('SIMPLE_TEST_SEED_STARTED createdFor=%s accounts=%d', CREATED_FOR, ACCOUNT_SPECS.length);
  await seedServiceCoverage(services.db, services.FieldValue, services.Timestamp);
  for (const spec of ACCOUNT_SPECS) {
    await seedAccount(spec, services);
  }
  console.log('SIMPLE_TEST_SEED_COMPLETE count=%d', ACCOUNT_SPECS.length);
}

main().catch((error) => {
  console.error('SIMPLE_TEST_SEED_ERROR', error);
  process.exit(1);
});
