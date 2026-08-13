/**
 * Customer pipeline repair — 12-category isolated sandbox create matrix.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const {
  signIn,
  call,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
  PROJECT,
} = require('../customer_request_system_audit/simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-pipeline-repair');
const RUN_STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

const MEDIA = [
  {
    url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
    type: 'image',
    storagePath: 'supertest/wizard.jpg',
    fileName: 'wizard.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 2048,
  },
];

const CATEGORIES = [
  { key: 'TEMIZLIK', label: 'Temizlik', categoryId: 'temizlik', serviceName: 'Ev Temizliği', answers: { rooms_to_clean: ['living'], urgency: 'planli' } },
  { key: 'SU_TESISATI', label: 'Su Tesisatı', categoryId: 'su_tesisati', serviceName: 'Su Kaçağı', answers: { issue_location: ['kitchen'], issue_type: ['leak'], urgency: 'planli' } },
  { key: 'ELEKTRIK', label: 'Elektrik', categoryId: 'elektrik', serviceName: 'Arıza', answers: { issue_location: ['panel'], symptoms: ['breaker'], urgency: 'planli' } },
  { key: 'BOYA_BADANA', label: 'Boya / Badana', categoryId: 'boya_badana', categoryName: 'Boya / Badana', serviceName: 'Dekoratif Boya', answers: { surfaces_to_paint: ['walls'], area_sqm: 80, urgency: 'discovery_only', physicalDiscoveryRequested: true }, discovery: true },
  { key: 'MONTAJ', label: 'Montaj', categoryId: 'montaj', serviceName: 'TV Ünitesi / Televizyon Montajı', answers: { mount_locations: ['living'], urgency: 'planli' } },
  { key: 'TADILAT', label: 'Tadilat', categoryId: 'tadilat', serviceName: 'Banyo Tadilatı', answers: { work_scopes: ['tile'], site_visit_needed: 'yes', urgency: 'discovery_only', physicalDiscoveryRequested: true }, discovery: true },
  { key: 'BEYAZ_ESYA', label: 'Beyaz Eşya', categoryId: 'beyaz_esya', serviceName: 'Çamaşır Makinesi', answers: { device_types: ['washer'], issue_type: ['not_working'], urgency: 'planli' } },
  { key: 'KOMBI_KLIMA', label: 'Kombi ve Klima', categoryId: 'klima', categoryName: 'Kombi ve Klima', serviceName: 'Klima Bakımı', answers: { issue_type: ['maintenance'], urgency: 'planli' } },
  { key: 'PEYZAJ', label: 'Peyzaj', categoryId: 'peyzaj', serviceName: 'Bahçe Bakımı', answers: { services_needed: ['mowing'], urgency: 'planli' } },
  { key: 'KAPI_PENCERE', label: 'Kapı / Pencere', categoryId: 'kapi_pencere', categoryName: 'Kapı/Pencere', serviceName: 'Kapı Tamiri', answers: { issue_type: ['wont_close'], urgency: 'planli' } },
  { key: 'ILACLAMA_HASERE', label: 'İlaçlama / Haşere', categoryId: 'pest_control', serviceName: 'Hamam Böceği', answers: { affected_areas: ['kitchen'], urgency: 'planli' } },
  { key: 'PERIYODIK_BAKIM', label: 'Periyodik Bakım', categoryId: 'periodic_maintenance', serviceName: 'Klima Bakımı', answers: { device_type: 'ac', urgency: 'planli' } },
];

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (_) { resolve(raw); }
      });
    }).on('error', reject);
  });
}

function field(f, k) {
  const v = f && f[k];
  if (!v) return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.booleanValue != null) return v.booleanValue;
  return null;
}

async function checkAvailability(session, cat) {
  return call(session, 'checkCustomerServiceAvailability', {
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    categoryId: cat.categoryId,
    categoryName: cat.categoryName || cat.label,
    serviceName: cat.serviceName,
    requiresDiscovery: cat.discovery === true,
  });
}

async function runCategory(session, cat, userTestRunId) {
  const row = {
    CATEGORY: cat.label,
    SERVICE: cat.serviceName,
    MODE: cat.discovery ? 'Discovery request' : 'Planned job',
    SELECTIONS_STABLE: 'N/A',
    SUMMARY_CORRECT: 'N/A',
    SUBMIT_RESULT: 'FAIL',
    JOB_ID: '',
    CUSTOMER_VISIBLE: 'SKIP',
    PROVIDER_VISIBLE: 'SKIP',
    ADDRESS_PRIVATE: 'SKIP',
    REFRESH_PASS: 'SKIP',
    CONSOLE_CLEAN: 'N/A',
    RESULT: 'FAIL',
    NOTES: [],
  };

  try {
    await resetCreateJobRateLimit(session.uid);
    await ensureSandboxMarketLocation(userTestRunId);

    const avail = await checkAvailability(session, cat);
    row.NOTES.push(`avail=${avail.available} reason=${avail.reasonCode} matched=${avail.matchedProviderCount}`);
    if (avail.available !== true && avail.reasonCode === 'available') {
      row.NOTES.push('INVARIANT_VIOLATION');
      return row;
    }
    if (avail.reasonCode === 'market_closed') {
      row.NOTES.push(avail.message || 'market_closed');
      return row;
    }
    if (!avail.available && avail.reasonCode !== 'available') {
      row.NOTES.push('availability_blocked');
      return row;
    }

    const payload = {
      categoryId: cat.categoryId,
      categoryName: cat.categoryName || cat.label,
      serviceName: cat.serviceName,
      serviceType: cat.serviceName,
      title: `${cat.label} pipeline repair ${RUN_STAMP}`,
      description: 'Cleanza müşteri pipeline onarım testi — en az otuz karakter açıklama metni.',
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      addressLine: 'Atatürk Cad. No:12',
      fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
      phoneVerified: true,
      preferredDateType: 'asap',
      preferredTimeRange: 'morning',
      urgency: cat.answers.urgency || 'planli',
      answers: { ...cat.answers, serviceType: cat.serviceName },
      media: MEDIA,
    };
    if (cat.discovery) {
      payload.requiresDiscovery = true;
      payload.discoveryRequired = true;
    }

    const created = await call(session, 'createCustomerJobRequest', payload);
    row.JOB_ID = created.jobId || '';
    if (!row.JOB_ID) {
      row.NOTES.push('missing_jobId');
      return row;
    }
    row.SUBMIT_RESULT = 'PASS';

    await new Promise((r) => setTimeout(r, 1500));
    const jobDoc = await getJson(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${row.JOB_ID}`,
      { Authorization: `Bearer ${session.token}` },
    );
    const f = jobDoc.fields || {};
    const status = field(f, 'status');
    const fullAddress = field(f, 'fullAddress');
    row.ADDRESS_PRIVATE = !fullAddress || fullAddress.length === 0 ? 'PASS' : 'FAIL';
    row.NOTES.push(`status=${status}`);
    row.RESULT = row.SUBMIT_RESULT === 'PASS' ? 'PASS' : 'FAIL';
    return row;
  } catch (e) {
    row.NOTES.push(String(e.message || e).slice(0, 200));
    return row;
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await signIn('customer.test@cleanza.com.tr', PASSWORD);
  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, { customerName: 'Test Müşteri' });

  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const userTestRunId = field(userDoc.fields, 'testRunId') || 'manual_flow_role_testing';
  await ensureSandboxMarketLocation(userTestRunId);

  const rows = [];
  for (let i = 0; i < CATEGORIES.length; i++) {
    rows.push(await runCategory(session, CATEGORIES[i], userTestRunId));
  }

  const md = [
    '# CATEGORY_MATRIX',
    '',
    '| CATEGORY | SERVICE | MODE | SELECTIONS_STABLE | SUMMARY_CORRECT | SUBMIT_RESULT | JOB_ID | CUSTOMER_VISIBLE | PROVIDER_VISIBLE | ADDRESS_PRIVATE | REFRESH_PASS | CONSOLE_CLEAN | RESULT | NOTES |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) =>
      `| ${r.CATEGORY} | ${r.SERVICE} | ${r.MODE} | ${r.SELECTIONS_STABLE} | ${r.SUMMARY_CORRECT} | ${r.SUBMIT_RESULT} | ${r.JOB_ID} | ${r.CUSTOMER_VISIBLE} | ${r.PROVIDER_VISIBLE} | ${r.ADDRESS_PRIVATE} | ${r.REFRESH_PASS} | ${r.CONSOLE_CLEAN} | ${r.RESULT} | ${r.NOTES.join('; ')} |`,
    ),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(OUT, 'CATEGORY_MATRIX.md'), md);
  fs.writeFileSync(path.join(OUT, 'test-results.json'), JSON.stringify({ runStamp: RUN_STAMP, rows }, null, 2));
  console.log(md);
  const pass = rows.filter((r) => r.RESULT === 'PASS').length;
  process.exit(pass === rows.length ? 0 : 2);
}

main().catch((e) => { console.error(e); process.exit(1); });
