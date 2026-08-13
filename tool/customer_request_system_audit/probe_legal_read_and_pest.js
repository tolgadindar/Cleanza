/**
 * Live probe: legalAcceptances owner query + İlaçlama/Haşere create (customer.test).
 */
const https = require('https');
const {
  signIn,
  call,
  PROJECT,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
  simpleTestLegalRunId,
} = require('./simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const EMAIL = 'customer.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https
      .get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      })
      .on('error', reject);
  });
}

async function queryLegalAcceptances(session) {
  const encoded = encodeURIComponent(
    JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'legalAcceptances' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'userId' },
                  op: 'EQUAL',
                  value: { stringValue: session.uid },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'acceptanceStatus' },
                  op: 'EQUAL',
                  value: { stringValue: 'accepted' },
                },
              },
            ],
          },
        },
        limit: 5,
      },
    }),
  );
  return getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
  ).catch(() => null);
}

async function postQuery(session) {
  const body = JSON.stringify({
    structuredQuery: {
      from: [{ collectionId: 'legalAcceptances' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: session.uid },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'acceptanceStatus' },
                op: 'EQUAL',
                value: { stringValue: 'accepted' },
              },
            },
          ],
        },
      },
      limit: 5,
    },
  });
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'firestore.googleapis.com',
        path: `/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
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
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  const session = await signIn(EMAIL, PASSWORD);
  const legalRunId = simpleTestLegalRunId(session.uid);

  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, { testRunId: legalRunId, customerName: 'Test Müşteri' });

  const legalQuery = await postQuery(session);
  const legalOk = legalQuery.status === 200;

  const userDoc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
    { Authorization: `Bearer ${session.token}` },
  );
  const testRunId =
    userDoc.body?.fields?.testRunId?.stringValue || `pest_probe_${Date.now()}`;
  await ensureSandboxMarketLocation(testRunId);
  await resetCreateJobRateLimit(session.uid);

  const media = [
    {
      url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
      type: 'image',
      storagePath: 'supertest/wizard.jpg',
      fileName: 'wizard.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 2048,
    },
  ];

  const payload = {
    categoryId: 'pest_control',
    categoryName: 'İlaçlama / Haşere',
    serviceName: 'Hamam Böceği',
    title: 'Hamam Böceği — permission probe',
    description: 'Cleanza ilaçlama talebi izin denetimi — en az otuz karakter açıklama.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Akınsimav',
    addressLine: 'Atatürk Cad. No:12',
    fullAddress: 'Atatürk Cad. No:12, Akınsimav, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap',
    preferredTimeRange: 'any',
    urgency: 'planli',
    answers: {
      pest_type: 'cockroach',
      premise_type: 'apartment',
      affected_areas: ['kitchen'],
      area_size_m2: 90,
      room_count: 3,
      intensity: 'low',
      duration: 'days',
      previous_treatment: false,
      sensitive_situations: ['pets'],
      service_goal: 'pest_control',
      urgency: 'planli',
      serviceType: 'Hamam Böceği',
    },
    media,
  };

  let createResult = { ok: false };
  try {
    const created = await call(session, 'createCustomerJobRequest', payload);
    createResult = { ok: true, jobId: created.jobId, status: created.status };
  } catch (e) {
    createResult = { ok: false, error: String(e.message || e).slice(0, 600) };
  }

  const out = {
    uid: session.uid,
    legalRunId,
    legalAcceptancesQuery: {
      status: legalQuery.status,
      ok: legalOk,
      count: Array.isArray(legalQuery.body)
        ? legalQuery.body.filter((r) => r.document).length
        : 0,
      error: legalOk ? null : JSON.stringify(legalQuery.body).slice(0, 300),
    },
    pestCreate: createResult,
    probedAt: new Date().toISOString(),
  };

  console.log(JSON.stringify(out, null, 2));
  process.exit(legalOk && createResult.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
