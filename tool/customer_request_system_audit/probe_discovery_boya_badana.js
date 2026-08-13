/**
 * Live probe: Boya/Badana → Dekoratif Boya discovery request (customer.test).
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
} = require('./simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const OUT = path.resolve(__dirname, '../../.tool-results/customer-request-system-audit');
const EMAIL = 'customer.test@cleanza.com.tr';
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

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(raw);
          }
        });
      })
      .on('error', reject);
  });
}

function field(fields, key) {
  const f = fields && fields[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  return null;
}

async function readJob(session, jobId) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/${jobId}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const f = doc.fields || {};
  return {
    id: jobId,
    status: field(f, 'status'),
    discoveryStatus: field(f, 'discoveryStatus'),
    requiresDiscovery: field(f, 'requiresDiscovery'),
    categoryId: field(f, 'categoryId'),
    categoryName: field(f, 'categoryName'),
    serviceName: field(f, 'serviceName'),
    visibleToNormalProviders: field(f, 'visibleToNormalProviders'),
    visibleToDiscoveryOperators: field(f, 'visibleToDiscoveryOperators'),
    fullAddress: field(f, 'fullAddress'),
    publicLocationText: field(f, 'publicLocationText'),
    offerStatus: field(f, 'offerStatus'),
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await signIn(EMAIL, PASSWORD);
  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, { customerName: 'Test Müşteri' });

  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId = field(userDoc.fields, 'testRunId') || 'manual_flow_role_testing';
  await ensureSandboxMarketLocation(testRunId);
  await resetCreateJobRateLimit(session.uid);

  const availability = await call(session, 'checkCustomerServiceAvailability', {
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    categoryId: 'boya_badana',
    categoryName: 'Boya / Badana',
    serviceName: 'Dekoratif Boya',
    requiresDiscovery: true,
  });

  const payload = {
    categoryId: 'boya_badana',
    categoryName: 'Boya / Badana',
    serviceName: 'Dekoratif Boya',
    serviceType: 'Dekoratif Boya',
    title: 'Dekoratif Boya — discovery probe',
    description:
      'Cleanza keşif talebi sistem testi — dekoratif boya için en az otuz karakter açıklama.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    addressLine: 'Atatürk Cad. No:12',
    fullAddress: 'Atatürk Cad. No:12, Alsancak, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'morning',
    urgency: 'discovery_only',
    requiresDiscovery: true,
    discoveryRequired: true,
    answers: {
      surfaces_to_paint: ['walls', 'ceiling'],
      paint_scope: 'decorative',
      area_sqm: 120,
      urgency: 'discovery_only',
      serviceType: 'Dekoratif Boya',
      physicalDiscoveryRequested: true,
    },
    media: MEDIA,
  };

  let created = null;
  let createError = null;
  try {
    created = await call(session, 'createCustomerJobRequest', payload);
  } catch (e) {
    createError = String(e.message || e);
  }

  let job = null;
  if (created?.jobId) {
    await new Promise((r) => setTimeout(r, 2000));
    job = await readJob(session, created.jobId);
  }

  const result = {
    timestamp: new Date().toISOString(),
    availability,
    create: created,
    createError,
    job,
    checks: {
      availabilityTrue: availability?.available === true,
      requiresDiscovery: availability?.requiresDiscovery === true,
      reasonNotContradictory:
        !(availability?.reasonCode === 'available' && availability?.available === false),
      jobCreated: Boolean(created?.jobId),
      discoveryStatusOpen:
        job?.status === 'discovery_request_open' || job?.requiresDiscovery === true,
      normalProvidersHidden: job?.visibleToNormalProviders === false,
      addressProtected: !job?.fullAddress || job.fullAddress.length === 0,
    },
  };

  const outPath = path.join(OUT, 'probe_discovery_boya_badana.json');
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  console.log('WROTE', outPath);

  const pass =
    result.checks.availabilityTrue &&
    result.checks.requiresDiscovery &&
    result.checks.jobCreated &&
    result.checks.discoveryStatusOpen;
  process.exit(pass ? 0 : 2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
