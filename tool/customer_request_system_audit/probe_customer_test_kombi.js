const fs = require('fs');
const path = require('path');
const {
  signIn,
  call,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
} = require('./simple_test_legal');
const {
  ensureSandboxMarketLocation,
  resetCreateJobRateLimit,
} = require('../customer_wizard_e2e/sandbox_fixtures');

const EMAIL = 'customer.test@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_TEST_PASSWORD || 'CleanzaTest123!';

async function main() {
  const session = await signIn(EMAIL, PASSWORD);
  await ensureLegalTemplates(session);
  await acceptWorkspaceLegal(session, { customerName: 'Test Müşteri' });
  const { testRunId } = await (async () => {
    const https = require('https');
    const { PROJECT } = require('./simple_test_legal');
    const doc = await new Promise((resolve, reject) => {
      https.get(
        {
          hostname: 'firestore.googleapis.com',
          path: `/v1/projects/${PROJECT}/databases/(default)/documents/users/${session.uid}`,
          headers: { Authorization: `Bearer ${session.token}` },
        },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => resolve(JSON.parse(raw)));
        },
      ).on('error', reject);
    });
    const f = doc.fields?.testRunId;
    return { testRunId: f?.stringValue || 'manual_flow_role_testing' };
  })();
  await ensureSandboxMarketLocation(testRunId);
  await resetCreateJobRateLimit(session.uid);

  const media = [{
    url: 'https://firebasestorage.googleapis.com/v0/b/cleanza-d4662.appspot.com/o/supertest%2Fwizard.jpg?alt=media',
    type: 'image', storagePath: 'supertest/wizard.jpg', fileName: 'wizard.jpg', contentType: 'image/jpeg', sizeBytes: 2048,
  }];

  const payload = {
    categoryId: 'klima',
    categoryName: 'Kombi ve Klima',
    serviceName: 'Kombi Bakımı',
    serviceType: 'Kombi Bakımı',
    title: 'Kombi Bakımı — probe',
    description: 'Cleanza müşteri talebi sistem testi — en az otuz karakter açıklama metni.',
    city: 'İzmir', district: 'Konak', neighborhood: 'Akıncı',
    fullAddress: 'Atatürk Cad. No:12, Akıncı, Konak, İzmir',
    phoneVerified: true,
    preferredDateType: 'asap', preferredTimeRange: 'morning', urgency: 'planli',
    answers: { device_type: 'boiler', issue_type: ['maintenance'], urgency: 'planli', serviceType: 'Kombi Bakımı' },
    media,
  };

  try {
    const created = await call(session, 'createCustomerJobRequest', payload);
    console.log(JSON.stringify({ ok: true, jobId: created.jobId, status: created.status }, null, 2));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: String(e.message || e) }, null, 2));
    process.exit(2);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
