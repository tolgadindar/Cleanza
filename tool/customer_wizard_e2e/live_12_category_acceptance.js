/**
 * Customer wizard — 12-category live sandbox acceptance (Super Test).
 * Verifies createCustomerJobRequest, active flow pointer, provider projection, cancellation.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { auth, call, PROJECT } = require('../phase11_e2e/shared_bootstrap');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('./sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-wizard-live-acceptance');
const RUN_STAMP = new Date().toISOString().replace(/[:.]/g, '-');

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
  {
    label: 'Temizlik',
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    serviceName: 'Ev Temizliği',
    answers: { rooms_to_clean: ['living', 'kitchen'], urgency: 'planli' },
  },
  {
    label: 'Su Tesisatı',
    categoryId: 'su_tesisati',
    categoryName: 'Su Tesisatı',
    serviceName: 'Su Kaçağı',
    answers: {
      issue_location: ['kitchen', 'bathroom'],
      issue_type: ['leak'],
      urgency: 'bugun_acil',
    },
  },
  {
    label: 'Elektrik',
    categoryId: 'elektrik',
    categoryName: 'Elektrik',
    serviceName: 'Arıza',
    answers: { issue_location: ['panel'], symptoms: ['breaker'], urgency: 'planli' },
  },
  {
    label: 'Boya / Badana',
    categoryId: 'boya_badana',
    categoryName: 'Boya/Badana',
    serviceName: 'İç Cephe Boya',
    answers: { surfaces_to_paint: ['walls', 'ceiling'], urgency: 'planli' },
  },
  {
    label: 'Montaj',
    categoryId: 'montaj',
    categoryName: 'Montaj',
    serviceName: 'TV Ünitesi / Televizyon Montajı',
    answers: { mount_locations: ['living'], urgency: 'planli' },
  },
  {
    label: 'Tadilat',
    categoryId: 'tadilat',
    categoryName: 'Tadilat',
    serviceName: 'Banyo Tadilatı',
    answers: {
      work_scopes: ['tile', 'plumbing'],
      site_visit_needed: 'yes',
      physicalDiscoveryRequested: true,
      urgency: 'discovery_only',
    },
    discovery: true,
  },
  {
    label: 'Beyaz Eşya',
    categoryId: 'beyaz_esya',
    categoryName: 'Beyaz Eşya',
    serviceName: 'Çamaşır Makinesi',
    answers: { device_types: ['washer'], issue_type: ['not_working'], urgency: 'planli' },
  },
  {
    label: 'Kombi ve Klima',
    categoryId: 'klima',
    categoryName: 'Kombi ve Klima',
    serviceName: 'Klima Bakımı',
    answers: { issue_type: ['maintenance'], urgency: 'planli' },
  },
  {
    label: 'Peyzaj',
    categoryId: 'peyzaj',
    categoryName: 'Peyzaj',
    serviceName: 'Bahçe Bakımı',
    answers: { services_needed: ['mowing', 'cleanup'], urgency: 'planli' },
  },
  {
    label: 'Kapı / Pencere',
    categoryId: 'kapi_pencere',
    categoryName: 'Kapı/Pencere',
    serviceName: 'Kapı Tamiri',
    answers: { issue_type: ['wont_close'], urgency: 'planli' },
  },
  {
    label: 'İlaçlama / Haşere',
    categoryId: 'pest_control',
    categoryName: 'İlaçlama / Haşere',
    serviceName: 'Hamam Böceği',
    answers: { affected_areas: ['kitchen'], urgency: 'planli' },
  },
  {
    label: 'Periyodik Bakım',
    categoryId: 'periodic_maintenance',
    categoryName: 'Periyodik Bakım',
    serviceName: 'Klima Bakımı',
    answers: {
      systems_to_maintain: ['hvac'],
      desired_frequency: 'annual',
      urgency: 'planli',
    },
    recurring: true,
  },
];

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try {
            parsed = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode >= 400) {
            reject(new Error(JSON.stringify(parsed).slice(0, 1200)));
            return;
          }
          resolve(parsed);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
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
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) {
            reject(new Error(raw.slice(0, 1200)));
            return;
          }
          resolve(raw);
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get(
        { hostname: u.hostname, path: u.pathname + u.search, headers },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => {
            try {
              resolve(JSON.parse(raw));
            } catch (_) {
              resolve(raw);
            }
          });
        },
      )
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.mapValue != null) return f.mapValue.fields || {};
  return null;
}

async function readUser(session) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    testRunId: field(f, 'activeSuperTestRunId') || field(f, 'activeTestRunId'),
    hasActiveCustomerFlow: field(f, 'hasActiveCustomerFlow'),
    activeCustomerJobId: field(f, 'activeCustomerJobId'),
    activeCustomerFlowType: field(f, 'activeCustomerFlowType'),
  };
}

async function readJobFull(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    categoryId: field(f, 'categoryId'),
    categoryName: field(f, 'categoryName'),
    serviceName: field(f, 'serviceName'),
    requiresDiscovery: field(f, 'requiresDiscovery'),
    projectDeskReview: field(f, 'projectDeskReview'),
    location: field(f, 'location'),
    publicLocationText: field(f, 'publicLocationText'),
    fullAddress: field(f, 'fullAddress'),
    addressLine: field(f, 'addressLine'),
    offerStatus: field(f, 'offerStatus'),
    isTestData: field(f, 'isTestData'),
    testRunId: field(f, 'testRunId'),
  };
}

function providerProjectionOk(job) {
  const leaked =
    (job.fullAddress && String(job.fullAddress).length > 0) ||
    (job.addressLine && String(job.addressLine).includes('No:'));
  const hasCategory =
    job.categoryId && job.categoryName && job.serviceName;
  const loc = String(job.location || job.publicLocationText || '');
  const locOk = loc.length > 0 && !loc.toLowerCase().includes('no:');
  return { ok: !leaked && hasCategory && locOk, leaked, hasCategory, locOk };
}

async function cancelJob(session, jobId, customerId) {
  await patchJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}?updateMask.fieldPaths=status&updateMask.fieldPaths=offerStatus&updateMask.fieldPaths=cancelledAt&updateMask.fieldPaths=cancelledBy&updateMask.fieldPaths=cancelReason&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=lastStatusAt`,
    {
      fields: {
        status: { stringValue: 'cancelled' },
        offerStatus: { stringValue: 'closed' },
        cancelledAt: { timestampValue: new Date().toISOString() },
        cancelledBy: { stringValue: customerId },
        cancelReason: { stringValue: 'wizard_live_acceptance_cancel' },
        updatedAt: { timestampValue: new Date().toISOString() },
        lastStatusAt: { timestampValue: new Date().toISOString() },
      },
    },
    { Authorization: `Bearer ${session.token}` },
  );
}

function basePayload(cat, testRunId) {
  return {
    categoryId: cat.categoryId,
    categoryName: cat.categoryName,
    serviceName: cat.serviceName,
    title: `${cat.label} — wizard live ${RUN_STAMP}`,
    description:
      'Cleanza müşteri sihirbazı canlı kabul testi — en az otuz karakter açıklama.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Atatürk Cad. No:12',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    isTestData: true,
    testRunId,
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: cat.answers.urgency || 'planli',
    answers: {
      ...cat.answers,
      serviceType: cat.serviceName,
      requestIntent: cat.answers.urgency || 'planli',
    },
    media: MEDIA,
  };
}

async function runCategory(session, cat, testRunId) {
  const row = {
    category: cat.label,
    canonicalId: cat.categoryId,
    jobCreate: 'FAIL',
    activeFlow: 'FAIL',
    providerProjection: 'FAIL',
    cancellation: 'SKIP',
    jobId: null,
    notes: [],
  };
  try {
    const payload = basePayload(cat, testRunId);
    if (cat.discovery) {
      payload.requiresDiscovery = true;
      payload.discoveryRequired = true;
    }
    const created = await call(session, 'createCustomerJobRequest', payload);
    const jobId = created.jobId;
    row.jobId = jobId;
    if (!jobId) {
      row.notes.push('missing jobId');
      return row;
    }
    row.jobCreate = 'PASS';

    await new Promise((r) => setTimeout(r, 1500));
    const user = await readUser(session);
    if (
      user.hasActiveCustomerFlow === true &&
      user.activeCustomerJobId === jobId
    ) {
      row.activeFlow = 'PASS';
    } else {
      row.notes.push(
        `flow=${user.hasActiveCustomerFlow} activeJob=${user.activeCustomerJobId}`,
      );
    }

    const job = await readJobFull(session, jobId);
    const proj = providerProjectionOk(job);
    if (proj.ok && job.categoryId === cat.categoryId) {
      row.providerProjection = 'PASS';
    } else {
      row.notes.push(`projection=${JSON.stringify(proj)} cat=${job.categoryId}`);
    }

    const cancellable = [
      'open',
      'waiting_offers',
      'ready_for_offers',
      'pending',
      'discovery_required',
      'discovery_request_open',
      'kesif_bekliyor',
    ].includes(String(job.status));
    if (cancellable) {
      try {
        await cancelJob(session, jobId, session.uid);
        const after = await readJobFull(session, jobId);
        row.cancellation =
          after.status === 'cancelled' && after.offerStatus === 'closed'
            ? 'PASS'
            : 'FAIL';
      } catch (e) {
        row.cancellation = 'FAIL';
        row.notes.push(`cancel:${String(e.message || e).slice(0, 200)}`);
      }
    } else {
      row.cancellation = 'SKIP';
      row.notes.push(`status=${job.status}`);
    }
  } catch (e) {
    row.notes.push(String(e.message || e).slice(0, 400));
  }
  row.pass =
    row.jobCreate === 'PASS' &&
    row.activeFlow === 'PASS' &&
    row.providerProjection === 'PASS' &&
    (row.cancellation === 'PASS' || row.cancellation === 'SKIP');
  return row;
}

async function runPriceResearch(session, testRunId) {
  const rows = [];
  for (const cat of CATEGORIES.slice(0, 3)) {
    const row = { category: cat.label, result: 'FAIL', notes: [] };
    try {
      const est = await call(session, 'getCustomerPriceEstimate', {
        category: cat.categoryName,
        city: 'İzmir',
        district: 'Konak',
        subcategory: cat.serviceName,
        isTestData: true,
        testRunId,
      });
      if (
        est &&
        (est.estimateId ||
          est.id ||
          est.success ||
          est.confidenceLevel ||
          est.estimatedRangeText)
      ) {
        row.result = 'PASS';
      } else {
        row.notes.push(JSON.stringify(est).slice(0, 200));
      }
    } catch (e) {
      row.notes.push(String(e.message || e).slice(0, 300));
    }
    rows.push(row);
  }
  return rows;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await auth();
  const user = await readUser(session);
  const testRunId = user.testRunId || `wizard_live_${Date.now()}`;
  const marketAudit = await ensureSandboxMarketLocation(testRunId);
  console.log('MARKET_FIXTURE', JSON.stringify(marketAudit));
  const initialRate = await resetCreateJobRateLimit(session.uid);
  console.log('RATE_LIMIT_RESET_INITIAL', JSON.stringify(initialRate));
  const results = [];
  for (let i = 0; i < CATEGORIES.length; i++) {
    if (i > 0 && i % 8 === 0) {
      const rateAudit = await resetCreateJobRateLimit(session.uid);
      console.log(`RATE_LIMIT_RESET_BEFORE_CAT_${i + 1}`, JSON.stringify(rateAudit));
    }
    const cat = CATEGORIES[i];
    const row = await runCategory(session, cat, testRunId);
    results.push(row);
    console.log(JSON.stringify(row));
    if (i < CATEGORIES.length - 1) {
      await new Promise((r) => setTimeout(r, 12000));
    }
  }
  const priceRows = await runPriceResearch(session, testRunId);
  const summary = {
    runStamp: RUN_STAMP,
    testRunId,
    categoryCount: CATEGORIES.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    results,
    priceResearch: priceRows,
    writtenAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(OUT, 'live-12-category-results.json'),
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.failed > 0 ? 1 : 0);
}

module.exports = { CATEGORIES, readUser, runCategory, runPriceResearch };

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
