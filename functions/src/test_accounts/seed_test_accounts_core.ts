import * as admin from 'firebase-admin';
import { defaultPermissionsForRoleTemplate } from '../admin/staff_permissions';
import { SIMPLE_TEST_EMAILS } from './panel_admin_auth';
import {
  adminAuth,
  adminFieldValue,
  adminFirestore,
  adminTimestamp,
  ensureAdminApp,
} from './admin_sdk';
import {
  buildManualFlowAccountSpecs,
  MANUAL_FLOW_ORG_ID,
  MANUAL_FLOW_TEST_RUN_ID,
} from './manual_flow_account_specs';

const TEST_PASSWORD = 'CleanzaTest123!';
export const CREATED_FOR = 'cleanza_simple_test';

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

export type SeedDocStatus = 'ok' | 'missing' | 'error' | 'n/a';

export type SeedAccountVerification = {
  auth: SeedDocStatus;
  authError?: string;
  usersDoc: SeedDocStatus;
  usersDocError?: string;
  providerDoc: SeedDocStatus;
  providerDocError?: string;
  autoLogin: SeedDocStatus;
  autoLoginError?: string;
  finalStatus: 'Çalışır' | 'Eksik';
};

type AccountSpec = {
  key: string;
  email: string;
  phoneNumber: string;
  displayName: string;
  userType: string;
  roles: string[];
  isCustomer: boolean;
  isProvider: boolean;
  firstName: string;
  lastName: string;
  seedProvider: boolean;
  seedStaff?: boolean;
  corporateRole?: string;
  extra: Record<string, unknown>;
};

type StatusWithReason = { status: SeedDocStatus; reason?: string };

function isTruthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

function mapFirestoreError(error: any): string {
  const code = error?.code ?? error?.errorInfo?.code ?? '';
  const message = error?.message ?? String(error);
  if (String(code).includes('permission') || message.toLowerCase().includes('permission')) {
    return 'insufficient permission (Admin SDK yazımı başarısız — fonksiyonları yeniden deploy edin)';
  }
  return message;
}

function mapAuthCode(error: any): string {
  const code = error?.code ?? error?.errorInfo?.code;
  if (code) return String(code).replace('auth/', '');
  return error?.message ?? String(error);
}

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

const ACCOUNT_SPECS: AccountSpec[] = [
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
      primaryRole: 'customer',
      roles: ['customer'],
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
      providerRole: 'normal',
      primaryRole: 'provider_normal',
      roles: ['provider'],
      isDiscoveryProvider: false,
      acceptsScheduledJobs: true,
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
      acceptsDiscoveryJobs: true,
      profession: 'Tadilat',
      primaryCategory: 'Tadilat',
      serviceCategories: ['Tadilat'],
      serviceIds: ['tadilat', 'renovation'],
      serviceNames: ['Tadilat', 'Keşif'],
      categoryNames: ['Tadilat'],
      categoryIds: ['tadilat', 'renovation'],
      categories: ['Tadilat'],
      services: ['Tadilat'],
      providerRole: 'discovery',
      primaryRole: 'discovery_operator',
      isDiscoveryOperator: true,
      activeTestPersona: 'discovery_operator',
      activeWorkspace: 'discovery_operator',
      providerDocuments: APPROVED_PROVIDER_DOCS,
    },
  },
  ...buildManualFlowAccountSpecs(APPROVED_PROVIDER_FIELDS, APPROVED_PROVIDER_DOCS, serviceAreaPayload),
];

export const TEST_ACCOUNT_EMAILS = ACCOUNT_SPECS.map((spec) => spec.email);

export type SeedAccountResult = {
  key: string;
  email: string;
  uid: string;
  authAction: 'created' | 'updated' | 'error';
  userAction: 'created' | 'updated' | 'error';
  providerAction: 'created' | 'updated' | 'error' | null;
  authStatus: SeedDocStatus;
  userDocStatus: SeedDocStatus;
  providerDocStatus: SeedDocStatus;
  autoLoginStatus: SeedDocStatus;
  errorMessage?: string;
  verification: SeedAccountVerification;
};

/** Auth only — phone numbers live in Firestore to avoid legacy Auth phone conflicts. */
async function ensureAuthUser(
  auth: admin.auth.Auth,
  email: string,
  displayName: string,
): Promise<{ uid: string; action: 'created' | 'updated' }> {
  const baseUpdate = {
    password: TEST_PASSWORD,
    displayName,
    emailVerified: true,
    disabled: false,
  };

  try {
    const existing = await auth.getUserByEmail(email);
    await auth.updateUser(existing.uid, baseUpdate);
    console.log('SIMPLE_TEST_SEED_AUTH_UPDATED email=%s uid=%s', email, existing.uid);
    return { uid: existing.uid, action: 'updated' };
  } catch (error: any) {
    if (error?.code !== 'auth/user-not-found') {
      throw new Error(`Auth güncellenemedi: ${mapAuthCode(error)}`);
    }
  }

  try {
    const created = await auth.createUser({
      email,
      password: TEST_PASSWORD,
      displayName,
      emailVerified: true,
      disabled: false,
    });
    console.log('SIMPLE_TEST_SEED_AUTH_CREATED email=%s uid=%s', email, created.uid);
    return { uid: created.uid, action: 'created' };
  } catch (createError: any) {
    if (createError?.code === 'auth/email-already-exists') {
      const existing = await auth.getUserByEmail(email);
      await auth.updateUser(existing.uid, baseUpdate);
      console.log('SIMPLE_TEST_SEED_AUTH_UPDATED email=%s uid=%s reason=email_exists', email, existing.uid);
      return { uid: existing.uid, action: 'updated' };
    }
    throw new Error(`Auth oluşturulamadı: ${mapAuthCode(createError)}`);
  }
}

function buildUserDoc(
  spec: AccountSpec,
  uid: string,
  FieldValue: typeof admin.firestore.FieldValue,
  Timestamp: typeof admin.firestore.Timestamp,
  existingCreatedAt?: FirebaseFirestore.Timestamp,
) {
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
    isTestData: true,
    testRunId: MANUAL_FLOW_TEST_RUN_ID,
    environment: 'sandbox',
    createdFor: CREATED_FOR,
    createdAt: existingCreatedAt ?? now,
    updatedAt: FieldValue.serverTimestamp(),
    status: 'active',
    ...spec.extra,
    ...(spec.seedProvider
      ? {
          isLockedByActiveJob: false,
          activeJobId: FieldValue.delete(),
        }
      : {}),
  };
}

function buildProviderDoc(
  spec: AccountSpec,
  uid: string,
  userDoc: Record<string, unknown>,
  FieldValue: typeof admin.firestore.FieldValue,
  existingCreatedAt?: FirebaseFirestore.Timestamp,
  Timestamp?: typeof admin.firestore.Timestamp,
) {
  const providerStatus = String(userDoc.providerStatus ?? userDoc.status ?? 'approved');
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
    phoneNumberE164: spec.phoneNumber,
    phoneVerified: true,
    phoneVerifiedAt: userDoc.phoneVerifiedAt,
    phoneVerificationRequired: false,
    profileCompleted: true,
    serviceIds: userDoc.serviceIds,
    serviceNames: userDoc.serviceNames,
    categoryNames: userDoc.categoryNames,
    serviceCategories: userDoc.serviceCategories,
    categoryIds: userDoc.categoryIds,
    serviceAreas: userDoc.serviceAreas,
    serviceCity: userDoc.serviceCity,
    serviceDistricts: userDoc.serviceDistricts,
    serviceNeighborhoods: userDoc.serviceNeighborhoods,
    city: userDoc.city,
    district: userDoc.district,
    neighborhood: userDoc.neighborhood,
    providerRole: userDoc.providerRole ?? 'normal',
    primaryRole: userDoc.primaryRole,
    status: 'approved',
    providerStatus,
    isActive: true,
    documentsUploaded: true,
    documentsApproved: true,
    interviewApproved: true,
    isDiscoveryProvider: userDoc.isDiscoveryProvider === true,
    roles: userDoc.roles,
    isProviderApproved: true,
    isLockedByActiveJob: false,
    activeJobId: FieldValue.delete(),
    createdAt: existingCreatedAt ?? Timestamp?.now(),
  };
}

function verifyUserDoc(
  data: Record<string, unknown> | undefined,
  spec: AccountSpec,
): StatusWithReason {
  if (!data) return { status: 'missing', reason: 'users dokümanı eksik' };
  if (String(data.email ?? '').toLowerCase() !== spec.email) {
    return { status: 'error', reason: `users email uyuşmuyor (${data.email ?? 'boş'})` };
  }
  if (!isTruthy(data.isTestAccount)) {
    return { status: 'error', reason: 'isTestAccount eksik veya false' };
  }
  if (!isTruthy(data.phoneVerified)) {
    return { status: 'error', reason: 'phoneVerified eksik veya false' };
  }
  if (!isTruthy(data.profileCompleted)) {
    return { status: 'error', reason: 'profileCompleted eksik veya false' };
  }
  if (data.userType !== spec.userType) {
    return { status: 'error', reason: `userType=${data.userType ?? 'boş'}` };
  }
  if (!isTruthy(data.isActive)) {
    return { status: 'error', reason: 'isActive eksik veya false' };
  }
  if (String(data.createdFor ?? '') !== CREATED_FOR) {
    return { status: 'error', reason: `createdFor=${data.createdFor ?? 'boş'}` };
  }
  const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
  for (const role of spec.roles) {
    if (!roles.includes(role)) {
      return { status: 'error', reason: `roles eksik: ${role}` };
    }
  }
  if (spec.isProvider && !isTruthy(data.isProvider)) {
    return { status: 'error', reason: 'isProvider eksik veya false' };
  }
  return { status: 'ok' };
}

function verifyProviderDoc(
  data: Record<string, unknown> | undefined,
  spec: AccountSpec,
): StatusWithReason {
  if (!spec.seedProvider) return { status: 'n/a' };
  if (!data) return { status: 'missing', reason: 'providers dokümanı eksik' };
  if (!isTruthy(data.isTestAccount)) {
    return { status: 'error', reason: 'isTestAccount eksik veya false' };
  }
  if (!isTruthy(data.isActive)) {
    return { status: 'error', reason: 'isActive eksik veya false' };
  }
  if (data.status !== 'approved' && data.providerStatus !== 'approved') {
    return { status: 'error', reason: `status=${data.status ?? data.providerStatus ?? 'boş'}` };
  }
  if (String(data.createdFor ?? '') !== CREATED_FOR) {
    return { status: 'error', reason: `createdFor=${data.createdFor ?? 'boş'}` };
  }
  return { status: 'ok' };
}

async function checkAutoLogin(
  auth: admin.auth.Auth,
  spec: AccountSpec,
  uid: string,
  authStatus: StatusWithReason,
  usersStatus: StatusWithReason,
  providerStatus: StatusWithReason,
): Promise<StatusWithReason> {
  if (authStatus.status !== 'ok') {
    return { status: 'missing', reason: authStatus.reason ?? 'Auth hesabı hazır değil' };
  }
  if (usersStatus.status !== 'ok') {
    return { status: 'missing', reason: usersStatus.reason ?? 'users dokümanı hazır değil' };
  }
  if (spec.seedProvider && providerStatus.status !== 'ok') {
    return { status: 'missing', reason: providerStatus.reason ?? 'providers dokümanı hazır değil' };
  }
  if (!uid) {
    return { status: 'missing', reason: 'Auth uid eksik' };
  }

  try {
    const user = await auth.getUser(uid);
    if (user.disabled) {
      return { status: 'error', reason: 'Auth kullanıcısı devre dışı' };
    }
    if (!user.emailVerified) {
      return { status: 'error', reason: 'E-posta doğrulanmamış' };
    }
    const hasPasswordProvider = user.providerData.some((provider) => provider.providerId === 'password');
    if (!hasPasswordProvider) {
      return { status: 'error', reason: 'E-posta/şifre girişi yapılandırılmamış' };
    }
    return { status: 'ok' };
  } catch (error: any) {
    return { status: 'error', reason: `Otomatik giriş kontrol edilemedi: ${mapAuthCode(error)}` };
  }
}

function buildVerification(
  spec: AccountSpec,
  auth: StatusWithReason,
  users: StatusWithReason,
  provider: StatusWithReason,
  autoLogin: StatusWithReason,
): SeedAccountVerification {
  const required: SeedDocStatus[] = [auth.status, users.status, autoLogin.status];
  if (spec.seedProvider) required.push(provider.status);

  const finalStatus = required.every((status) => status === 'ok' || status === 'n/a')
    ? 'Çalışır'
    : 'Eksik';

  return {
    auth: auth.status,
    authError: auth.reason,
    usersDoc: users.status,
    usersDocError: users.reason,
    providerDoc: provider.status,
    providerDocError: provider.reason,
    autoLogin: autoLogin.status,
    autoLoginError: autoLogin.reason,
    finalStatus,
  };
}

type SeedAccountBase = {
  key: string;
  email: string;
  uid: string;
  authAction: 'created' | 'updated' | 'error';
  userAction: 'created' | 'updated' | 'error';
  providerAction: 'created' | 'updated' | 'error' | null;
  verification: SeedAccountVerification;
};

function toPublicResult(partial: SeedAccountBase): SeedAccountResult {
  const { verification } = partial;
  const errorMessage = [
    verification.authError,
    verification.usersDocError,
    verification.providerDocError,
    verification.autoLoginError,
  ]
    .filter(Boolean)
    .join(' | ') || undefined;

  return {
    ...partial,
    authStatus: verification.auth,
    userDocStatus: verification.usersDoc,
    providerDocStatus: verification.providerDoc,
    autoLoginStatus: verification.autoLogin,
    errorMessage,
    verification,
  };
}

async function seedServiceCoverage(
  db: admin.firestore.Firestore,
  FieldValue: typeof admin.firestore.FieldValue,
  Timestamp: typeof admin.firestore.Timestamp,
): Promise<void> {
  const now = Timestamp.now();
  const { city, district, neighborhood } = TEST_LOCATION;
  const coverageSpecs = [
    {
      id: 'izmir_konak_akinci_elektrik',
      category: 'Elektrik',
      categoryId: 'elektrik',
      serviceId: 'elektrik',
      serviceName: 'Elektrik',
      approvedProviderCount: 1,
    },
    {
      id: 'izmir_konak_akinci_tadilat',
      category: 'Tadilat',
      categoryId: 'tadilat',
      serviceId: 'tadilat',
      serviceName: 'Tadilat',
      approvedProviderCount: 1,
    },
  ];

  for (const spec of coverageSpecs) {
    const coverageRef = db.collection('service_coverage').doc(spec.id);
    const existing = await coverageRef.get();
    await coverageRef.set(
      {
        city,
        district,
        neighborhood,
        category: spec.category,
        categoryId: spec.categoryId,
        serviceId: spec.serviceId,
        serviceName: spec.serviceName,
        approvedProviderCount: spec.approvedProviderCount,
        available: true,
        isTestAccount: true,
        createdFor: CREATED_FOR,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists && existing.data()?.createdAt ? existing.data()!.createdAt : now,
      },
      { merge: true },
    );
  }
}

async function seedAccount(
  spec: AccountSpec,
  auth: admin.auth.Auth,
  db: admin.firestore.Firestore,
  FieldValue: typeof admin.firestore.FieldValue,
  Timestamp: typeof admin.firestore.Timestamp,
): Promise<SeedAccountResult> {
  let uid = '';
  let authAction: 'created' | 'updated' | 'error' = 'error';

  try {
    const authResult = await ensureAuthUser(auth, spec.email, spec.displayName);
    uid = authResult.uid;
    authAction = authResult.action;
  } catch (error: any) {
    const reason = error?.message ?? String(error);
    console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=auth error=%s', spec.email, reason);
    const verification = buildVerification(
      spec,
      { status: 'error', reason },
      { status: 'missing', reason: 'users dokümanı eksik' },
      spec.seedProvider
        ? { status: 'missing', reason: 'providers dokümanı eksik' }
        : { status: 'n/a' },
      { status: 'missing', reason: 'Otomatik giriş henüz hazır değil' },
    );
    return toPublicResult({
      key: spec.key,
      email: spec.email,
      uid: '',
      authAction: 'error',
      userAction: 'error',
      providerAction: spec.seedProvider ? 'error' : null,
      verification,
    });
  }

  const userRef = db.collection('users').doc(uid);
  let existingUser;
  try {
    existingUser = await userRef.get();
  } catch (error: any) {
    const reason = `users dokümanı okunamadı: ${mapFirestoreError(error)}`;
    console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=users_read error=%s', spec.email, reason);
    const verification = buildVerification(
      spec,
      { status: 'ok' },
      { status: 'error', reason },
      spec.seedProvider ? { status: 'missing', reason: 'providers dokümanı eksik' } : { status: 'n/a' },
      { status: 'missing', reason: 'Otomatik giriş henüz hazır değil' },
    );
    return toPublicResult({
      key: spec.key,
      email: spec.email,
      uid,
      authAction,
      userAction: 'error',
      providerAction: spec.seedProvider ? 'error' : null,
      verification,
    });
  }

  const userDoc = buildUserDoc(
    spec,
    uid,
    FieldValue,
    Timestamp,
    existingUser.exists ? (existingUser.data()?.createdAt as FirebaseFirestore.Timestamp | undefined) : undefined,
  );

  let userAction: 'created' | 'updated' | 'error' = 'error';
  try {
    await userRef.set(userDoc, { merge: true });
    userAction = existingUser.exists ? 'updated' : 'created';
    console.log('SIMPLE_TEST_SEED_ACCOUNT_FIXED email=%s uid=%s user=%s', spec.email, uid, userAction);
  } catch (error: any) {
    const reason = `users dokümanı oluşturulamadı: ${mapFirestoreError(error)}`;
    console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=users_write error=%s', spec.email, reason);
    const verification = buildVerification(
      spec,
      { status: 'ok' },
      { status: 'error', reason },
      spec.seedProvider ? { status: 'missing', reason: 'providers dokümanı eksik' } : { status: 'n/a' },
      { status: 'missing', reason: 'Otomatik giriş henüz hazır değil' },
    );
    return toPublicResult({
      key: spec.key,
      email: spec.email,
      uid,
      authAction,
      userAction: 'error',
      providerAction: spec.seedProvider ? 'error' : null,
      verification,
    });
  }

  let providerAction: 'created' | 'updated' | 'error' | null = null;
  if (spec.seedProvider) {
    const providerRef = db.collection('providers').doc(uid);
    let existingProvider;
    try {
      existingProvider = await providerRef.get();
    } catch (error: any) {
      const reason = `providers dokümanı okunamadı: ${mapFirestoreError(error)}`;
      console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=providers_read error=%s', spec.email, reason);
      const verification = buildVerification(
        spec,
        { status: 'ok' },
        { status: 'ok' },
        { status: 'error', reason },
        { status: 'missing', reason: 'Otomatik giriş henüz hazır değil' },
      );
      return toPublicResult({
        key: spec.key,
        email: spec.email,
        uid,
        authAction,
        userAction,
        providerAction: 'error',
        verification,
      });
    }

    const providerDoc = buildProviderDoc(
      spec,
      uid,
      userDoc,
      FieldValue,
      existingProvider.exists
        ? (existingProvider.data()?.createdAt as FirebaseFirestore.Timestamp | undefined)
        : undefined,
      Timestamp,
    );

    try {
      await providerRef.set(providerDoc, { merge: true });
      providerAction = existingProvider.exists ? 'updated' : 'created';
      console.log('SIMPLE_TEST_SEED_PROVIDER_FIXED email=%s uid=%s provider=%s', spec.email, uid, providerAction);
    } catch (error: any) {
      const reason = `providers dokümanı oluşturulamadı: ${mapFirestoreError(error)}`;
      console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=providers_write error=%s', spec.email, reason);
      const verification = buildVerification(
        spec,
        { status: 'ok' },
        { status: 'ok' },
        { status: 'error', reason },
        { status: 'missing', reason: 'Otomatik giriş henüz hazır değil' },
      );
      return toPublicResult({
        key: spec.key,
        email: spec.email,
        uid,
        authAction,
        userAction,
        providerAction: 'error',
        verification,
      });
    }
  }

  if (spec.seedStaff) {
    try {
      await seedStaffSandboxDoc(uid, spec, FieldValue);
      console.log('SIMPLE_TEST_SEED_STAFF_FIXED email=%s uid=%s', spec.email, uid);
    } catch (error: any) {
      const reason = `staff dokümanı oluşturulamadı: ${mapFirestoreError(error)}`;
      console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=staff_write error=%s', spec.email, reason);
      const verification = buildVerification(
        spec,
        { status: 'ok' },
        { status: 'error', reason },
        spec.seedProvider ? { status: 'ok' } : { status: 'n/a' },
        { status: 'missing', reason: 'CRM staff dokümanı eksik' },
      );
      return toPublicResult({
        key: spec.key,
        email: spec.email,
        uid,
        authAction,
        userAction,
        providerAction,
        verification,
      });
    }
  }

  const userSnap = await userRef.get();
  const providerSnap = spec.seedProvider ? await db.collection('providers').doc(uid).get() : null;
  const authStatus: StatusWithReason = { status: 'ok' };
  const usersStatus = verifyUserDoc(userSnap.data() as Record<string, unknown> | undefined, spec);
  const providerStatus = verifyProviderDoc(providerSnap?.data() as Record<string, unknown> | undefined, spec);
  const autoLoginStatus = await checkAutoLogin(
    auth,
    spec,
    uid,
    authStatus,
    usersStatus,
    providerStatus,
  );

  const verification = buildVerification(spec, authStatus, usersStatus, providerStatus, autoLoginStatus);

  return toPublicResult({
    key: spec.key,
    email: spec.email,
    uid,
    authAction,
    userAction,
    providerAction,
    verification,
  });
}

export async function verifyCleanzaTestAccounts(): Promise<SeedAccountResult[]> {
  ensureAdminApp();
  const auth = adminAuth();
  const db = adminFirestore();
  const results: SeedAccountResult[] = [];

  for (const spec of ACCOUNT_SPECS) {
    let uid = '';
    let authStatus: StatusWithReason = { status: 'missing', reason: 'Auth kullanıcısı eksik' };

    try {
      const authUser = await auth.getUserByEmail(spec.email);
      uid = authUser.uid;
      if (authUser.disabled) {
        authStatus = { status: 'error', reason: 'Auth kullanıcısı devre dışı' };
      } else {
        authStatus = { status: 'ok' };
      }
    } catch (error: any) {
      if (error?.code === 'auth/user-not-found') {
        authStatus = { status: 'missing', reason: 'Auth kullanıcısı eksik' };
      } else {
        authStatus = { status: 'error', reason: `Auth okunamadı: ${mapAuthCode(error)}` };
      }
    }

    const userSnap = uid ? await db.collection('users').doc(uid).get() : null;
    const providerSnap =
      uid && spec.seedProvider ? await db.collection('providers').doc(uid).get() : null;
    const usersStatus = verifyUserDoc(userSnap?.data() as Record<string, unknown> | undefined, spec);
    const providerStatus = verifyProviderDoc(providerSnap?.data() as Record<string, unknown> | undefined, spec);
    const autoLoginStatus = uid
      ? await checkAutoLogin(auth, spec, uid, authStatus, usersStatus, providerStatus)
      : { status: 'missing' as SeedDocStatus, reason: 'Auth uid eksik' };

    const verification = buildVerification(spec, authStatus, usersStatus, providerStatus, autoLoginStatus);

    results.push(
      toPublicResult({
        key: spec.key,
        email: spec.email,
        uid,
        authAction: authStatus.status === 'ok' ? 'updated' : 'error',
        userAction: usersStatus.status === 'ok' ? 'updated' : 'error',
        providerAction: spec.seedProvider
          ? providerStatus.status === 'ok'
            ? 'updated'
            : 'error'
          : null,
        verification,
      }),
    );
  }

  return results;
}

async function seedStaffSandboxDoc(
  uid: string,
  spec: AccountSpec,
  FieldValue: typeof admin.firestore.FieldValue,
): Promise<void> {
  const permissions = defaultPermissionsForRoleTemplate('super_admin');
  await adminFirestore().collection('staff').doc(uid).set(
    {
      staffId: uid,
      email: spec.email,
      corporateEmail: spec.email,
      displayName: spec.displayName,
      firstName: spec.firstName,
      lastName: spec.lastName,
      role: 'super_admin',
      roleTemplate: 'super_admin',
      employmentStatus: 'active',
      status: 'active',
      isActive: true,
      active: true,
      canAccessCrm: true,
      isProtectedSuperAdmin: false,
      permissions,
      permissionsVersion: 1,
      sessionVersion: 1,
      environment: 'sandbox',
      isTestData: true,
      testRunId: MANUAL_FLOW_TEST_RUN_ID,
      createdFor: CREATED_FOR,
      createdBy: 'seedSimpleTestAccounts',
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

async function seedManualFlowCorporateOrg(
  members: Array<{ uid: string; email: string; corporateRole: string }>,
  FieldValue: typeof admin.firestore.FieldValue,
  Timestamp: typeof admin.firestore.Timestamp,
): Promise<void> {
  if (members.length === 0) return;
  const db = adminFirestore();
  const orgRef = db.collection('organizations').doc(MANUAL_FLOW_ORG_ID);
  const existing = await orgRef.get();
  const now = FieldValue.serverTimestamp();
  const owner = members.find((m) => m.corporateRole === 'owner') ?? members[0];
  const displayName = 'Manual Flow Test Kurumu';

  await orgRef.set(
    {
      organizationId: MANUAL_FLOW_ORG_ID,
      displayName,
      name: displayName,
      legalName: displayName,
      organizationType: 'company',
      ownerUserId: owner.uid,
      ownerId: owner.uid,
      status: 'active',
      memberIds: members.map((m) => m.uid),
      isTestData: true,
      testOnly: true,
      createdFor: CREATED_FOR,
      testRunId: MANUAL_FLOW_TEST_RUN_ID,
      updatedAt: now,
      ...(existing.exists ? {} : { createdAt: now }),
    },
    { merge: true },
  );

  const roleMap: Record<string, string> = {
    owner: 'organization_owner',
    request_creator: 'request_creator',
    approver: 'approver',
    finance_viewer: 'finance_viewer',
  };

  for (const member of members) {
    const memberRef = db.collection('organizationMembers').doc(`${member.uid}_${MANUAL_FLOW_ORG_ID}`);
    await memberRef.set(
      {
        membershipId: memberRef.id,
        organizationId: MANUAL_FLOW_ORG_ID,
        orgId: MANUAL_FLOW_ORG_ID,
        userId: member.uid,
        role: roleMap[member.corporateRole] ?? member.corporateRole,
        status: 'active',
        organizationName: displayName,
        isTestData: true,
        testRunId: MANUAL_FLOW_TEST_RUN_ID,
        createdFor: CREATED_FOR,
        updatedAt: now,
        createdAt: Timestamp.now(),
      },
      { merge: true },
    );
  }
}

export async function seedCleanzaTestAccounts(): Promise<SeedAccountResult[]> {
  ensureAdminApp();
  console.log('SIMPLE_TEST_SEED_USING_ADMIN_SDK project=%s', ensureAdminApp().options.projectId);
  const auth = adminAuth();
  const db = adminFirestore();
  const FieldValue = adminFieldValue();
  const Timestamp = adminTimestamp();

  console.log('SIMPLE_TEST_SEED_STARTED accounts=%d createdFor=%s', ACCOUNT_SPECS.length, CREATED_FOR);
  await seedServiceCoverage(db, FieldValue, Timestamp);

  const results: SeedAccountResult[] = [];
  for (const spec of ACCOUNT_SPECS) {
    try {
      results.push(await seedAccount(spec, auth, db, FieldValue, Timestamp));
    } catch (error: any) {
      const message = error?.message ?? String(error);
      console.error('SIMPLE_TEST_SEED_ERROR email=%s stage=seed_account error=%s', spec.email, message);
      const verification = buildVerification(
        spec,
        { status: 'error', reason: message },
        { status: 'error', reason: message },
        spec.seedProvider ? { status: 'error', reason: message } : { status: 'n/a' },
        { status: 'error', reason: message },
      );
      results.push(
        toPublicResult({
          key: spec.key,
          email: spec.email,
          uid: '',
          authAction: 'error',
          userAction: 'error',
          providerAction: spec.seedProvider ? 'error' : null,
          verification,
        }),
      );
    }
  }

  const corporateMembers = ACCOUNT_SPECS
    .filter((spec) => spec.corporateRole)
    .map((spec) => {
      const result = results.find((r) => r.email === spec.email);
      if (!result?.uid || !spec.corporateRole) return null;
      return { uid: result.uid, email: spec.email, corporateRole: spec.corporateRole };
    })
    .filter((entry): entry is { uid: string; email: string; corporateRole: string } => entry != null);

  try {
    await seedManualFlowCorporateOrg(corporateMembers, FieldValue, Timestamp);
  } catch (error: any) {
    console.error(
      'SIMPLE_TEST_SEED_ERROR stage=corporate_org error=%s',
      error?.message ?? String(error),
    );
  }

  console.log('SIMPLE_TEST_SEED_COMPLETE count=%d', results.length);
  return results;
}

export { SIMPLE_TEST_EMAILS };
