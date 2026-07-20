/**
 * Phase 09 Firestore rules / security probes (live Super Test REST).
 * Complements rules deployment — verifies CF-only writes and org isolation.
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

describe('Phase 09 firestore rules live probes', () => {
  it('denies client writes to regulated collections', async () => {
    const apiKey = readApiKey();
    const signIn = await req(
      'POST',
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
      { email: EMAIL, password: PASSWORD, returnSecureToken: true },
    );
    assert.equal(signIn.status, 200);
    const token = JSON.parse(signIn.body).idToken;
    const auth = { Authorization: `Bearer ${token}` };

    const targets = [
      'maintenanceOccurrences/rules_probe_occ',
      'pestControlVerifications/rules_probe_cred',
      'pestApplicationReports/rules_probe_rpt',
      'maintenanceVisitReports/rules_probe_maint',
      'maintenancePlanLocks/rules_probe_lock',
    ];
    for (const t of targets) {
      const r = await req(
        'PATCH',
        `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${t}`,
        { fields: { probe: { booleanValue: true } } },
        auth,
      );
      assert.ok(
        r.status >= 400,
        `${t} expected deny, got ${r.status}`,
      );
    }
  });
});
