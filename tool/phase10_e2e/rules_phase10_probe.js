/**
 * Phase 10 Firestore rules live probes (REST).
 * Run: node --test tool/phase10_e2e/rules_phase10_probe.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const https = require('https');

const PROJECT = 'cleanza-d4662';
const EMAIL =
  process.env.CLEANZA_SUPERTEST_EMAIL || 'cleanza.supertest@cleanza.com.tr';
const PASSWORD =
  process.env.CLEANZA_SUPERTEST_PASSWORD || 'CleanzaTest123!';

function readApiKey() {
  return fs
    .readFileSync(path.join(__dirname, '../../lib/firebase_options.dart'), 'utf8')
    .match(/apiKey:\s*'([^']+)'/)[1];
}

function req(method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = body ? JSON.stringify(body) : null;
    const r = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method,
        headers: {
          ...(data
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
              }
            : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      },
    );
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

describe('Phase 10 firestore rules live probes', () => {
  let token;
  let uid;

  it('signs in Super Test', async () => {
    const apiKey = readApiKey();
    const signIn = await req(
      'POST',
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
      { email: EMAIL, password: PASSWORD, returnSecureToken: true },
    );
    assert.equal(signIn.status, 200);
    const parsed = JSON.parse(signIn.body);
    token = parsed.idToken;
    uid = parsed.localId;
    assert.ok(token);
  });

  it('denies client create of finalDeliveries', async () => {
    const r = await req(
      'PATCH',
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/finalDeliveries/rules_probe_fd`,
      {
        fields: {
          jobId: { stringValue: 'probe' },
          customerId: { stringValue: uid },
        },
      },
      { Authorization: `Bearer ${token}` },
    );
    assert.ok(r.status >= 400, `expected deny got ${r.status}`);
  });

  it('denies client create of jobEvidence / jobCorrections / jobIncidents / jobQualityReviews', async () => {
    const targets = [
      'jobEvidence/rules_probe_ev',
      'jobCorrections/rules_probe_corr',
      'jobIncidents/rules_probe_inc',
      'jobQualityReviews/rules_probe_rev',
      'contractChangeOrders/rules_probe_cco',
    ];
    for (const t of targets) {
      const r = await req(
        'PATCH',
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${t}`,
        { fields: { probe: { booleanValue: true }, jobId: { stringValue: 'x' } } },
        { Authorization: `Bearer ${token}` },
      );
      assert.ok(r.status >= 400, `${t} expected deny, got ${r.status}`);
    }
  });

  it('denies client OTP complete forge on jobs (status→completed)', async () => {
    // Create a disposable probe job id that does not exist — update should fail.
    const r = await req(
      'PATCH',
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/jobs/phase10_rules_probe_job?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
      {
        fields: {
          status: { stringValue: 'completed' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      },
      { Authorization: `Bearer ${token}` },
    );
    assert.ok(r.status >= 400, `expected deny got ${r.status}`);
  });

  it('Phase 09 regulated collections remain client-write denied', async () => {
    const targets = [
      'pestApplicationReports/rules_probe_rpt',
      'maintenanceVisitReports/rules_probe_maint',
      'pestControlVerifications/rules_probe_cred',
    ];
    for (const t of targets) {
      const r = await req(
        'PATCH',
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${t}`,
        { fields: { probe: { booleanValue: true } } },
        { Authorization: `Bearer ${token}` },
      );
      assert.ok(r.status >= 400, `${t} expected deny, got ${r.status}`);
    }
  });
});
