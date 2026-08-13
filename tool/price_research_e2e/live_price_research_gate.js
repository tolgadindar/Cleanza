/**
 * Sandbox acceptance for canonical price-research flow (all eligible categories).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const OUT = path.resolve(__dirname, '../../.tool-results/price-research-system');
const EMAIL = process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD = process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

const CATEGORIES = [
  { id: 'temizlik', name: 'Temizlik', serviceType: 'Genel Temizlik' },
  { id: 'su_tesisati', name: 'Su Tesisatı', serviceType: 'Su Kaçağı' },
  { id: 'elektrik', name: 'Elektrik', serviceType: 'Arıza' },
  { id: 'boya_badana', name: 'Boya / Badana', serviceType: 'İç Boya' },
  { id: 'montaj', name: 'Montaj', serviceType: 'TV Montajı' },
  { id: 'tadilat', name: 'Tadilat', serviceType: 'Banyo Tadilat' },
  { id: 'beyaz_esya', name: 'Beyaz Eşya', serviceType: 'Çamaşır Makinesi' },
  { id: 'klima', name: 'Kombi ve Klima', serviceType: 'Klima Montajı' },
  { id: 'peyzaj', name: 'Peyzaj', serviceType: 'Bahçe Bakımı' },
  { id: 'kapi_pencere', name: 'Kapı / Pencere', serviceType: 'Kapı Tamiri' },
  { id: 'pest_control', name: 'İlaçlama / Haşere', serviceType: 'Güve' },
  { id: 'periodic_maintenance', name: 'Periyodik Bakım', serviceType: 'Genel Bakım' },
];

function readApiKey() {
  return fs.readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)[1];
}

function post(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed = raw;
          try { parsed = JSON.parse(raw); } catch (_) {}
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function unwrap(body) {
  return body?.result ?? body;
}

async function auth() {
  const r = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${readApiKey()}`, {
    email: EMAIL,
    password: PASSWORD,
    returnSecureToken: true,
  });
  if (r.status !== 200) throw new Error('auth_failed');
  return { uid: r.body.localId, token: r.body.idToken };
}

async function call(session, name, data) {
  const r = await post(`https://us-central1-${PROJECT}.cloudfunctions.net/${name}`, { data }, {
    Authorization: `Bearer ${session.token}`,
  });
  if (r.body?.error) throw new Error(`${name}:${r.body.error.message}`);
  return unwrap(r.body);
}

function pestPayload(testRunId) {
  return {
    categoryId: 'pest_control',
    categoryName: 'İlaçlama / Haşere',
    serviceType: 'Güve',
    description:
      'Salon ve yatak odasında güve görüyorum, sadece fiyat araştırması yapıyorum.',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Akıncı',
    fullAddress: 'Test adres gizli kalmalı, Akıncı, Konak, İzmir',
    urgency: 'price_research_only',
    environment: 'sandbox',
    testRunId,
    categoryAnswers: {
      pest_type: 'Güve',
      property_type: 'home_apartment',
      affected_areas: ['living', 'bedroom', 'balcony'],
      area_size_m2: 90,
      room_count: 3,
      infestation_level: 'new_low',
      infestation_duration: 'days',
      previous_treatment: 'no',
      special_conditions: ['pets', 'children'],
      service_goal: 'price_research',
      requestIntent: 'price_research_only',
    },
    media: [{ type: 'image', url: 'https://example.com/test.jpg', fileName: 'test.jpg' }],
  };
}

async function runCategory(session, cat, testRunId) {
  const row = { category: cat.name, submit: 'FAIL', list: 'FAIL', provider: 'FAIL', cancel: 'SKIP', notes: [] };
  try {
    const created = await call(session, 'submitCustomerPriceResearch', {
      categoryId: cat.id,
      categoryName: cat.name,
      serviceType: cat.serviceType,
      description: `${cat.name} için fiyat araştırması yapıyorum, kapsam test kaydı.`,
      city: 'İzmir',
      district: 'Konak',
      neighborhood: 'Alsancak',
      urgency: 'price_research_only',
      environment: 'sandbox',
      testRunId,
      categoryAnswers: { service_goal: 'price_research' },
    });
    row.submit = created?.requestId ? 'PASS' : 'FAIL';
    row.requestId = created?.requestId;
    const listed = await call(session, 'listCustomerPriceResearch', { limit: 5 });
    row.list = Array.isArray(listed?.items) && listed.items.length > 0 ? 'PASS' : 'FAIL';
    const feed = await call(session, 'listProviderPriceResearchFeed', { city: 'İzmir', limit: 5 });
    row.provider = Array.isArray(feed?.items) ? 'PASS' : 'FAIL';
    if (row.requestId) {
      await call(session, 'cancelCustomerPriceResearch', { requestId: row.requestId });
      row.cancel = 'PASS';
    }
  } catch (e) {
    row.notes.push(String(e.message || e).slice(0, 200));
  }
  return row;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const session = await auth();
  const testRunId = `pr_gate_${Date.now()}`;
  const pest = await call(session, 'submitCustomerPriceResearch', pestPayload(testRunId));
  const pestGet = await call(session, 'getCustomerPriceResearch', { requestId: pest.requestId });
  const pestRow = {
    submit: pest?.requestId ? 'PASS' : 'FAIL',
    requestId: pest.requestId,
    status: pestGet?.research?.status,
    publicLocation: pestGet?.research?.publicLocation,
    fullAddressHidden: !pestGet?.research?.publicLocation?.includes('Test adres'),
    categoryAnswers: !!pestGet?.research?.categoryAnswers?.pest_type,
  };
  const rows = [];
  for (const cat of CATEGORIES) {
    rows.push(await runCategory(session, cat, testRunId));
  }
  const summary = {
    testRunId,
    pestControl: pestRow,
    categories: rows,
    passed: rows.filter((r) => r.submit === 'PASS').length,
    failed: rows.filter((r) => r.submit !== 'PASS').length,
    writtenAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(OUT, 'sandbox-gate.json'), JSON.stringify(summary, null, 2));
  const md = [
    '# Price Research All-Category Matrix',
    '',
    `Run: ${summary.writtenAt}`,
    '',
    '| Category | Submit | List | Provider Feed | Cancel |',
    '|----------|--------|------|---------------|--------|',
    ...rows.map((r) => `| ${r.category} | ${r.submit} | ${r.list} | ${r.provider} | ${r.cancel} |`),
    '',
    '## Pest Control Regression',
    '',
    `- Submit: ${pestRow.submit}`,
    `- Status: ${pestRow.status}`,
    `- Address privacy: ${pestRow.fullAddressHidden ? 'PASS' : 'FAIL'}`,
    `- Category answers: ${pestRow.categoryAnswers ? 'PASS' : 'FAIL'}`,
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'ALL_CATEGORY_MATRIX.md'), md);
  fs.writeFileSync(path.join(OUT, 'P0_P1_REMAINING.md'), '# P0/P1 Remaining\n\n- Conversion to job still stages payload; wire to createCustomerJobRequest publish path in follow-up.\n- Provider UI card screen polish pending.\n- Expiry cron not scheduled yet.\n');
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.failed > 0 || pestRow.submit !== 'PASS' ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
