/**
 * Phase 13 isolated sandbox fixtures via Firebase CLI + Firestore REST.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';

const IDS = {
  customerTurkish: 'p13cust_ilknr',
  customerIncomplete: 'p13cust_incmp',
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  provSuspended: 'p13prov_susp',
  provUnavailable: 'p13prov_unav',
  provExpired: 'p13prov_exp',
  provFullCap: 'p13prov_full',
  jobEmergency: 'p13job_emrg',
  jobLocation: 'p13job_loc',
};

const FIXTURE = {
  phase13Fixture: true,
  fixtureSet: 'phase13_admin_map',
  isTestData: true,
  testRunId: TEST_RUN,
  environment: 'sandbox',
  isProduction: false,
};

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  if (!refreshed?.access_token) throw new Error('Firebase CLI access token unavailable.');
  return refreshed.access_token;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
  }
  if (value.latitude != null && value.longitude != null) {
    return { geoPointValue: { latitude: value.latitude, longitude: value.longitude } };
  }
  if (typeof value === 'object') {
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeValue(v)])),
      },
    };
  }
  return { stringValue: String(value) };
}

function patchJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) reject(new Error(raw.slice(0, 800)));
          else resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function upsert(collection, id, payload, token) {
  const mask = Object.keys(payload)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join('&');
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}?${mask}`,
    { fields: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, encodeValue(v)])) },
    { Authorization: `Bearer ${token}` },
  );
}

function provider(id, overrides = {}) {
  return {
    ...FIXTURE,
    isProvider: true,
    isCustomer: false,
    providerStatus: 'approved',
    documentsApproved: true,
    documentsExpired: false,
    serviceCity: 'İzmir',
    serviceDistricts: ['Konak'],
    serviceNeighborhoods: ['Akıncı'],
    primaryCategory: 'Elektrik',
    serviceCategories: ['Elektrik'],
    availableNow: true,
    canReceiveEmergencyJobs: true,
    acceptsEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 0,
    providerTier: 'standard',
    ratingAverage: 4.5,
    avgResponseMinutes: 12,
    paymentEligible: true,
    address: 'PHASE13_PRIVATE_HOME_SHOULD_NOT_LEAK',
    location: { lat: 39.111, lng: 27.222 },
    publicDisplayName: overrides.publicDisplayName || id,
    email: `${id}@test.cleanza.local`,
    phoneNumber: '+905550000000',
    serviceAreaCentroid: overrides.serviceAreaCentroid || { latitude: 38.42, longitude: 27.14 },
    ...overrides,
  };
}

async function seed() {
  const token = await firebaseCliAccessToken();
  const now = new Date().toISOString();

  await upsert(
    'users',
    IDS.customerTurkish,
    {
      ...FIXTURE,
      isCustomer: true,
      isProvider: false,
      firstName: 'İlknur',
      lastName: 'Işık',
      normalizedFullName: 'ilknur isik',
      displayName: 'İlknur Işık',
      email: 'p13.ilknr@test.cleanza.local',
      phoneNumber: '+905551111111',
      profileCompleted: true,
      accountStatus: 'active',
      updatedAt: now,
    },
    token,
  );

  await upsert(
    'users',
    IDS.customerIncomplete,
    {
      ...FIXTURE,
      isCustomer: true,
      isProvider: false,
      firstName: 'Ayşe',
      lastName: '',
      displayName: 'Ayşe',
      email: 'p13.incomplete@test.cleanza.local',
      phoneNumber: '+905552222222',
      profileCompleted: false,
      accountStatus: 'active',
      updatedAt: now,
    },
    token,
  );

  const providers = [
    [IDS.provPrimary, provider(IDS.provPrimary, { publicDisplayName: 'P13 Primary Elektrik', serviceAreaCentroid: { latitude: 38.419, longitude: 27.139 }, ratingAverage: 4.9, avgResponseMinutes: 10 })],
    [IDS.provBackup1, provider(IDS.provBackup1, { publicDisplayName: 'P13 Backup One', serviceAreaCentroid: { latitude: 38.425, longitude: 27.145 }, ratingAverage: 4.6, avgResponseMinutes: 14 })],
    [IDS.provBackup2, provider(IDS.provBackup2, { publicDisplayName: 'P13 Backup Two', serviceAreaCentroid: { latitude: 38.43, longitude: 27.15 }, ratingAverage: 4.4, avgResponseMinutes: 16 })],
    [IDS.provSuspended, provider(IDS.provSuspended, { providerStatus: 'suspended', publicDisplayName: 'P13 Suspended' })],
    [IDS.provUnavailable, provider(IDS.provUnavailable, { availableNow: false, availabilityStatus: 'busy', publicDisplayName: 'P13 Unavailable' })],
    [IDS.provExpired, provider(IDS.provExpired, { documentsExpired: true, publicDisplayName: 'P13 Expired Docs' })],
    [IDS.provFullCap, provider(IDS.provFullCap, { activeJobCount: 2, publicDisplayName: 'P13 Full Capacity' })],
  ];

  for (const [id, data] of providers) {
    await upsert('users', id, { ...data, updatedAt: now }, token);
  }

  await upsert(
    'jobs',
    IDS.jobEmergency,
    {
      ...FIXTURE,
      category: 'Elektrik',
      categoryId: 'Elektrik',
      status: 'open',
      district: 'Konak',
      neighborhood: 'Akıncı',
      serviceAreaCentroid: { latitude: 38.419, longitude: 27.139 },
      addressAccessEnabled: false,
      updatedAt: now,
    },
    token,
  );

  await upsert(
    'jobs',
    IDS.jobLocation,
    {
      ...FIXTURE,
      category: 'Elektrik',
      categoryId: 'Elektrik',
      status: 'in_progress',
      district: 'Konak',
      neighborhood: 'Akıncı',
      addressAccessEnabled: true,
      operationalLocation: { label: 'Konak operasyon alanı', lat: 38.418, lng: 27.138 },
      address: { summary: 'Phase13 test ops address', city: 'İzmir', district: 'Konak' },
      serviceAreaCentroid: { latitude: 38.419, longitude: 27.139 },
      updatedAt: now,
    },
    token,
  );

  console.log(JSON.stringify({ ok: true, testRunId: TEST_RUN, ids: IDS }, null, 2));
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
