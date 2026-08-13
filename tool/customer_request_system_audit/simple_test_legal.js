/**
 * Workspace-level legal acceptance for simple test accounts (customer.test, etc.).
 * Uses the same testRunId as Flutter LegalActionGate: legal_gate_{uid}.
 */
const https = require('https');
const fs = require('fs');
const path = require('path');

const PROJECT = 'cleanza-d4662';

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

async function signIn(email, password) {
  const apiKey = readApiKey();
  const r = await postJson(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    { email, password, returnSecureToken: true },
  );
  return { uid: r.localId, token: r.idToken, email };
}

async function call(session, name, data) {
  const r = await postJson(
    `https://us-central1-${PROJECT}.cloudfunctions.net/${name}`,
    { data },
    { Authorization: `Bearer ${session.token}` },
  );
  if (r.error) throw new Error(JSON.stringify(r.error).slice(0, 800));
  return r.result != null ? r.result : r;
}

function simpleTestLegalRunId(uid) {
  return `legal_gate_${uid.trim()}`;
}

async function ensureLegalTemplates(session) {
  try {
    await call(session, 'seedLegalTestTemplates', { isSuperTest: true });
  } catch (_) {
    // Templates may already exist.
  }
}

async function acceptWorkspaceLegal(session, options = {}) {
  const testRunId = options.testRunId || simpleTestLegalRunId(session.uid);
  const documentTypes =
    options.documentTypes || [
      'customer_framework_agreement',
      'service_request_summary',
    ];
  const accepted = [];
  for (const documentType of documentTypes) {
    const gen = await call(session, 'generateLegalDocumentInstance', {
      documentType,
      isTestData: true,
      testRunId,
      transactionType: 'customer_request_submit',
      protectedActionKey: 'customer_request_submit',
      workspace: 'customer',
      requiredPartyUserIds: [session.uid],
      partyRoleByUserId: { [session.uid]: 'customer' },
      placeholderData: {
        'customer.fullName': options.customerName || 'Test Müşteri',
        'user.fullName': options.customerName || 'Test Müşteri',
        'workPackage.title': options.workPackageTitle || 'Hizmet Talebi',
        contractDate: new Date().toISOString().slice(0, 10),
      },
    });
    if (gen.alreadyAccepted === true) {
      accepted.push({ documentType, status: 'already_accepted' });
      continue;
    }
    if (!gen.documentInstanceId || !gen.documentHash) {
      throw new Error(`generate_failed:${documentType}`);
    }
    await call(session, 'acceptLegalDocument', {
      documentInstanceId: gen.documentInstanceId,
      documentHash: gen.documentHash,
      action: 'accept',
    });
    accepted.push({ documentType, status: 'accepted' });
  }
  return { testRunId, accepted };
}

module.exports = {
  PROJECT,
  signIn,
  call,
  simpleTestLegalRunId,
  ensureLegalTemplates,
  acceptWorkspaceLegal,
};
