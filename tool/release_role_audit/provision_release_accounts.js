/**
 * Provision isolated release-audit sandbox accounts (Admin SDK).
 * Passwords written only to TEST_ACCOUNT_CREDENTIALS.local.txt — never logged.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');

const REPO = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(REPO, '.tool-results/release-role-audit');
const CREDS_FILE = path.join(OUT_DIR, 'TEST_ACCOUNT_CREDENTIALS.local.txt');
const INDEX_FILE = path.join(OUT_DIR, 'TEST_ACCOUNT_INDEX.md');
const CREATED_FOR = 'cleanza_release_role_audit';
const ENVIRONMENT = 'sandbox';

function readApiKey() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  return src.match(/apiKey:\s*'([^']+)'/)?.[1];
}

function readProjectId() {
  const src = fs.readFileSync(path.join(REPO, 'lib/firebase_options.dart'), 'utf8');
  return src.match(/projectId:\s*'([^']+)'/)?.[1];
}

function genPassword() {
  return `Rls${crypto.randomBytes(10).toString('base64url')}!7`;
}

function maskEmail(email) {
  const [local, domain] = email.split('@');
  if (local.length <= 3) return `***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

const LOCATION = {
  city: 'İzmir',
  district: 'Konak',
  neighborhood: 'Akıncı',
  serviceCity: 'İzmir',
  serviceDistricts: ['Konak'],
  serviceNeighborhoods: ['Akıncı'],
  serviceAreas: [
    { city: 'İzmir', district: 'Konak', neighborhood: 'Akıncı' },
    { city: 'İzmir', district: 'Konak' },
  ],
};

const APPROVED_PROVIDER = {
  providerStatus: 'approved',
  status: 'approved',
  reviewStatus: 'approved',
  providerTier: 'approved',
  isProviderApproved: true,
  isActive: true,
  isProvider: true,
  canBid: true,
  canSubmitOffers: true,
  canReceiveJobs: true,
  interviewCompleted: true,
  interviewApproved: true,
  documentsUploaded: true,
  documentsApproved: true,
  profileCompleted: true,
  phoneVerified: true,
  phoneVerificationRequired: false,
};

const SPECS = [
  {
    role: 'Customer',
    email: 'release.customer@cleanza.com.tr',
    persona: 'customer',
    homeRoute: '/#/customer-home',
    notes: 'Isolated release audit customer',
    user: {
      userType: 'customer',
      isCustomer: true,
      isProvider: false,
      primaryRole: 'customer',
      activeTestPersona: 'customer',
      activeWorkspace: 'customer',
      roles: ['customer'],
      ...LOCATION,
    },
    provider: false,
  },
  {
    role: 'Standard Provider',
    email: 'release.provider.standard@cleanza.com.tr',
    persona: 'provider_normal',
    homeRoute: '/#/provider-home',
    notes: 'Approved standard provider',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      primaryRole: 'provider_normal',
      providerRole: 'normal',
      activeTestPersona: 'provider_normal',
      activeWorkspace: 'provider',
      roles: ['provider', 'provider_normal'],
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      categoryIds: ['elektrik'],
      serviceCategories: ['Elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Active Badged Provider',
    email: 'release.provider.badged@cleanza.com.tr',
    persona: 'provider_badged',
    homeRoute: '/#/provider-home',
    notes: 'Cleanza Rozetli Usta — active badge',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      primaryRole: 'provider_badged',
      providerRole: 'badged',
      providerTier: 'verified',
      isBadged: true,
      badgeLevel: 'verified',
      activeTestPersona: 'provider_badged',
      activeWorkspace: 'provider',
      roles: ['provider', 'provider_badged'],
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Suspended Badged Provider',
    email: 'release.provider.badged.suspended@cleanza.com.tr',
    persona: 'provider_badged',
    homeRoute: '/#/provider-home',
    notes: 'Badge suspended sandbox state',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      primaryRole: 'provider_badged',
      providerRole: 'badged',
      providerTier: 'verified',
      isBadged: true,
      badgeLevel: 'verified',
      badgeSuspended: true,
      badgeSuspensionReason: 'Release audit — sandbox suspended badge state',
      activeTestPersona: 'provider_badged',
      activeWorkspace: 'provider',
      roles: ['provider', 'provider_badged'],
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Removed-Badge Provider',
    email: 'release.provider.badged.removed@cleanza.com.tr',
    persona: 'provider_normal',
    homeRoute: '/#/provider-home',
    notes: 'Badge removed — standard provider tier',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      primaryRole: 'provider_normal',
      providerRole: 'normal',
      isBadged: false,
      badgeLevel: null,
      badgeRemovedAt: new Date().toISOString(),
      badgeRemovalReason: 'Release audit — sandbox removed badge state',
      activeTestPersona: 'provider_normal',
      activeWorkspace: 'provider',
      roles: ['provider', 'provider_normal'],
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Badge Requalification Provider',
    email: 'release.provider.badged.requal@cleanza.com.tr',
    persona: 'provider_normal',
    homeRoute: '/#/provider-home',
    notes: 'Requalification path — badge not active',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      primaryRole: 'provider_normal',
      providerRole: 'normal',
      isBadged: false,
      badgeRequalificationRequired: true,
      badgeRequalificationNotes: 'Release audit — academy requalification sandbox',
      activeTestPersona: 'provider_normal',
      activeWorkspace: 'provider',
      roles: ['provider', 'provider_normal'],
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Discovery Operator',
    email: 'release.discovery@cleanza.com.tr',
    persona: 'discovery_operator',
    homeRoute: '/#/discovery-home',
    notes: 'Discovery operator workspace',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      isDiscoveryOperator: true,
      isDiscoveryProvider: true,
      canDoDiscovery: true,
      canHandleDiscovery: true,
      canPerformDiscovery: true,
      primaryRole: 'discovery_operator',
      providerRole: 'discovery',
      activeTestPersona: 'discovery_operator',
      activeWorkspace: 'provider',
      roles: ['provider', 'discovery_operator'],
      primaryCategory: 'tadilat',
      serviceIds: ['tadilat'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Team Leader',
    email: 'release.team.leader@cleanza.com.tr',
    persona: 'team_leader',
    homeRoute: '/#/team-workspace',
    notes: 'Team leader workspace',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      isTeamLeader: true,
      isTeamOwner: true,
      primaryRole: 'team_leader',
      providerRole: 'team_leader',
      activeTestPersona: 'team_leader',
      activeWorkspace: 'team',
      roles: ['provider', 'team_leader', 'team_owner'],
      teamRole: 'leader',
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Team Member',
    email: 'release.team.member@cleanza.com.tr',
    persona: 'team_member',
    homeRoute: '/#/team-workspace',
    notes: 'Team member workspace',
    user: {
      ...APPROVED_PROVIDER,
      userType: 'provider',
      isCustomer: false,
      isTeamMember: true,
      primaryRole: 'team_member',
      providerRole: 'team_member',
      activeTestPersona: 'team_member',
      activeWorkspace: 'team',
      roles: ['provider', 'team_member'],
      teamRole: 'member',
      primaryCategory: 'elektrik',
      serviceIds: ['elektrik'],
      ...LOCATION,
    },
    provider: true,
  },
  {
    role: 'Corporate Company Owner/Admin',
    email: 'release.corp.owner@cleanza.com.tr',
    persona: 'corporate_requester',
    homeRoute: '/#/corporate-home',
    notes: 'Corporate org owner/admin',
    user: {
      userType: 'corporate',
      isCustomer: true,
      isProvider: false,
      isCorporateUser: true,
      corporateRole: 'owner',
      organizationRole: 'owner',
      primaryRole: 'corporate_requester',
      activeTestPersona: 'corporate_requester',
      activeWorkspace: 'corporate',
      roles: ['customer', 'corporate_requester', 'corporate_admin'],
      activeSuperTestOrganizationId: 'release_audit_org',
      ...LOCATION,
    },
    provider: false,
  },
  {
    role: 'Corporate Request Creator',
    email: 'release.corp.creator@cleanza.com.tr',
    persona: 'corporate_requester',
    homeRoute: '/#/corporate-home',
    notes: 'Corporate request creator role',
    user: {
      userType: 'corporate',
      isCustomer: true,
      isProvider: false,
      isCorporateUser: true,
      corporateRole: 'request_creator',
      organizationRole: 'request_creator',
      primaryRole: 'corporate_requester',
      activeTestPersona: 'corporate_requester',
      activeWorkspace: 'corporate',
      roles: ['customer', 'corporate_requester'],
      activeSuperTestOrganizationId: 'release_audit_org',
      ...LOCATION,
    },
    provider: false,
  },
  {
    role: 'Corporate Approver',
    email: 'release.corp.approver@cleanza.com.tr',
    persona: 'corporate_requester',
    homeRoute: '/#/corporate-home',
    notes: 'Corporate internal approver',
    user: {
      userType: 'corporate',
      isCustomer: true,
      isProvider: false,
      isCorporateUser: true,
      corporateRole: 'approver',
      organizationRole: 'approver',
      primaryRole: 'corporate_requester',
      activeTestPersona: 'corporate_requester',
      activeWorkspace: 'corporate',
      roles: ['customer', 'corporate_requester', 'corporate_approver'],
      activeSuperTestOrganizationId: 'release_audit_org',
      ...LOCATION,
    },
    provider: false,
  },
  {
    role: 'Corporate Viewer/Finance',
    email: 'release.corp.finance@cleanza.com.tr',
    persona: 'corporate_requester',
    homeRoute: '/#/corporate-home',
    notes: 'Corporate finance/viewer read-only',
    user: {
      userType: 'corporate',
      isCustomer: true,
      isProvider: false,
      isCorporateUser: true,
      corporateRole: 'finance_viewer',
      organizationRole: 'finance_viewer',
      primaryRole: 'corporate_requester',
      activeTestPersona: 'corporate_requester',
      activeWorkspace: 'corporate',
      roles: ['customer', 'corporate_requester', 'corporate_finance'],
      activeSuperTestOrganizationId: 'release_audit_org',
      ...LOCATION,
    },
    provider: false,
  },
];

async function getAdmin() {
  const admin = require(path.join(REPO, 'functions/node_modules/firebase-admin'));
  const projectId = readProjectId();
  if (!admin.apps.length) {
    admin.initializeApp({ projectId, credential: admin.credential.applicationDefault() });
  }
  return admin;
}

async function ensureAuthUser(auth, email, displayName, password) {
  const base = { email, password, displayName, emailVerified: true, disabled: false };
  try {
    const existing = await auth.getUserByEmail(email);
    await auth.updateUser(existing.uid, base);
    return existing.uid;
  } catch (e) {
    if (e.code !== 'auth/user-not-found') throw e;
  }
  const created = await auth.createUser(base);
  return created.uid;
}

async function signInVerify(apiKey, email, password) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ email, password, returnSecureToken: true });
    const req = https.request(
      {
        hostname: 'identitytoolkit.googleapis.com',
        path: `/v1/accounts:signInWithPassword?key=${apiKey}`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) return reject(new Error(`sign_in_failed:${res.statusCode}`));
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            reject(new Error('sign_in_parse_failed'));
          }
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function readUserDoc(projectId, uid, idToken) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'firestore.googleapis.com',
        path: `/v1/projects/${projectId}/databases/(default)/documents/users/${uid}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          if (res.statusCode >= 400) return reject(new Error(`firestore_read:${res.statusCode}`));
          resolve(JSON.parse(raw));
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function fieldString(doc, key) {
  return doc?.fields?.[key]?.stringValue ?? null;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const admin = await getAdmin();
  const auth = admin.auth();
  const db = admin.firestore();
  const apiKey = readApiKey();
  const projectId = readProjectId();
  const credLines = [];
  const indexLines = [
    '# Release Role Audit — Test Account Index',
    '',
    `Updated: ${new Date().toISOString()}`,
    '',
    '| Role | Masked email | Persona | Expected route | Readiness | Notes |',
    '|------|--------------|---------|----------------|-----------|-------|',
  ];

  const results = {};

  for (const spec of SPECS) {
    const password = genPassword();
    const displayName = spec.role;
    let readiness = 'FAIL';
    let verifyNote = '';

    try {
      const uid = await ensureAuthUser(auth, spec.email, displayName, password);
      const now = admin.firestore.FieldValue.serverTimestamp();
      const userDoc = {
        uid,
        email: spec.email,
        displayName,
        publicDisplayName: displayName,
        isTestAccount: true,
        isTestData: true,
        createdFor: CREATED_FOR,
        testRunId: 'release_role_audit',
        updatedAt: now,
        phoneNumber: `+90555${String(SPECS.indexOf(spec) + 1).padStart(7, '0')}`,
        phoneNumberE164: `+90555${String(SPECS.indexOf(spec) + 1).padStart(7, '0')}`,
        ...spec.user,
      };
      await db.collection('users').doc(uid).set(userDoc, { merge: true });

      if (spec.provider) {
        await db.collection('providers').doc(uid).set(
          {
            providerId: uid,
            uid,
            email: spec.email,
            displayName,
            isTestAccount: true,
            createdFor: CREATED_FOR,
            status: 'approved',
            providerStatus: 'approved',
            isProviderApproved: true,
            isActive: true,
            updatedAt: now,
            ...spec.user,
          },
          { merge: true },
        );
      }

      const snap = await db.collection('users').doc(uid).get();
      const data = snap.data() || {};
      const persona = String(data.activeTestPersona || '').trim();
      const workspace = String(data.activeWorkspace || '').trim();
      let docReady = persona === spec.persona;
      verifyNote = docReady
        ? `persona=${persona} workspace=${workspace || 'n/a'}`
        : `persona mismatch expected=${spec.persona} got=${persona || 'empty'}`;

      let authReady = false;
      try {
        const signIn = await signInVerify(apiKey, spec.email, password);
        authReady = Boolean(signIn.localId);
        if (!authReady) verifyNote += '; auth_sign_in_empty';
      } catch (authErr) {
        verifyNote += `; auth_sign_in_failed`;
      }

      readiness = docReady && authReady ? 'PASS' : 'FAIL';
    } catch (e) {
      verifyNote = String(e.message || e).slice(0, 120);
    }

    credLines.push(
      `ROLE: ${spec.role}`,
      `EMAIL: ${spec.email}`,
      `PASSWORD: ${password}`,
      `PERSONA: ${spec.persona}`,
      `ENVIRONMENT: ${ENVIRONMENT}`,
      `EXPECTED_HOME_ROUTE: ${spec.homeRoute}`,
      `NOTES: ${spec.notes}`,
      '',
    );

    indexLines.push(
      `| ${spec.role} | ${maskEmail(spec.email)} | ${spec.persona} | ${spec.homeRoute} | ${readiness} | ${spec.notes} |`,
    );

    results[spec.role] = readiness;
  }

  fs.writeFileSync(CREDS_FILE, credLines.join('\n'), { mode: 0o600 });
  fs.writeFileSync(INDEX_FILE, indexLines.join('\n'));
  console.log(JSON.stringify({ ok: true, results, credsFile: CREDS_FILE, indexFile: INDEX_FILE }, null, 2));
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
