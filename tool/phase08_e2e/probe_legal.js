const fs = require('fs');
const https = require('https');
const path = require('path');

const PROJECT = 'cleanza-d4662';
const text = fs.readFileSync(
  path.join(__dirname, '../../lib/firebase_options.dart'),
  'utf8',
);
const apiKey = text.match(/apiKey:\s*'([^']+)'/)[1];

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
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch (_) {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const signIn = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      email: 'cleanza.supertest@cleanza.com.tr',
      password: 'CleanzaTest123!',
      returnSecureToken: true,
    },
  );
  const token = signIn.body.idToken;
  const uid = signIn.body.localId;
  const call = async (name, data) => {
    const r = await postJson(
      `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
      { data },
      { Authorization: `Bearer ${token}` },
    );
    return r.body.result != null ? r.body.result : r.body;
  };

  let runId = null;
  try {
    const run = await call('startSuperTestRun', {});
    runId = run.testRunId || run.activeSuperTestRunId;
    console.log('run', run);
  } catch (e) {
    console.log('run err', e.message || e);
  }
  if (!runId) {
    const repair = await call('createOrRepairSuperTestAccount', {});
    console.log('repair', repair);
    runId = repair.testRunId || repair.activeSuperTestRunId;
  }

  try {
    const seeded = await call('seedLegalTestTemplates', {});
    console.log('seedLegal', JSON.stringify(seeded).slice(0, 300));
  } catch (e) {
    console.log('seed err', String(e.message || e).slice(0, 300));
  }

  const gen = await call('generateLegalDocumentInstance', {
    documentType: 'corporate_customer_agreement',
    isTestData: true,
    testRunId: runId || 'phase08probe',
    placeholderData: {
      'customer.fullName': 'Cleanza Super Test',
      contractDate: '2026-07-19',
    },
    requiredPartyUserIds: [uid],
  });
  console.log('gen', JSON.stringify(gen).slice(0, 900));

  if (gen.documentInstanceId && gen.documentHash) {
    const acc = await call('acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
    console.log('accept', JSON.stringify(acc).slice(0, 500));
  }

  const create = await call('createCorporateRequest', {
    organizationId: 'cleanza_super_test_org',
    serviceLocationId: 'cleanza_super_test_org_loc1',
    categoryId: 'elektrik',
    requestType: 'direct_service',
    title: 'Probe req',
    estimatedAmount: 1500,
    actorKey: 'supertest:corporate_requester',
    actingRole: 'requester',
  }).catch((e) => ({ error: String(e.message || e).slice(0, 500) }));
  console.log('create', JSON.stringify(create).slice(0, 800));
})().catch((e) => console.error(e));
