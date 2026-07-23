/**
 * Phase 13 backend live verification — fixtures + ranking logic via Firestore REST.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const TEST_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const OUT = path.resolve(__dirname, '../../.tool-results/phase13-live');

const IDS = {
  customerTurkish: 'p13cust_ilknr',
  customerIncomplete: 'p13cust_incmp',
  provPrimary: 'p13prov_pri',
  provBackup1: 'p13prov_b1',
  provBackup2: 'p13prov_b2',
  provSuspended: 'p13prov_susp',
  provUnavailable: 'p13prov_unav',
  provExpired: 'p13prov_exp',
  provFullCap: 'p13prov_full',
  jobEmergency: 'p13job_emrg',
  jobLocation: 'p13job_loc',
};

async function firebaseCliAccessToken() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI refresh token unavailable.');
  const firebaseAuth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  const refreshed = await firebaseAuth.getAccessToken(refreshToken, []);
  return refreshed.access_token;
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    https.get({ hostname: u.hostname, path: u.pathname + u.search, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (_) {
          resolve(raw);
        }
      });
    }).on('error', reject);
  });
}

function field(fields, key) {
  const f = fields?.[key];
  if (!f) return null;
  if (f.stringValue != null) return f.stringValue;
  if (f.booleanValue != null) return f.booleanValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.geoPointValue != null) return f.geoPointValue;
  return null;
}

async function readDoc(collection, id, token) {
  const doc = await getJson(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}/${id}`,
    { Authorization: `Bearer ${token}` },
  );
  return doc.fields || null;
}

async function main() {
  const token = await firebaseCliAccessToken();
  const report = { testRunId: TEST_RUN, ids: IDS, checks: {} };

  const turkish = await readDoc('users', IDS.customerTurkish, token);
  report.checks.customerNameRendering =
    field(turkish, 'firstName') === 'İlknur' && field(turkish, 'lastName') === 'Işık';

  const incomplete = await readDoc('users', IDS.customerIncomplete, token);
  report.checks.incompleteIdentityWarning =
    field(incomplete, 'firstName') === 'Ayşe' && (field(incomplete, 'lastName') ?? '') === '';

  const pri = await readDoc('users', IDS.provPrimary, token);
  report.checks.providerFixture =
    field(pri, 'providerStatus') === 'approved' && field(pri, 'testRunId') === TEST_RUN;

  const job = await readDoc('jobs', IDS.jobEmergency, token);
  report.checks.emergencyJob = field(job, 'category') === 'Elektrik';

  const locJob = await readDoc('jobs', IDS.jobLocation, token);
  report.checks.locationJob =
    field(locJob, 'addressAccessEnabled') === true && field(locJob, 'status') === 'in_progress';

  const { rankEmergencyCandidates, providerMapProjection, normalizeTurkishSearch } = require('../../functions/lib/admin/admin_operations');

  const providerIds = [
    IDS.provPrimary,
    IDS.provBackup1,
    IDS.provBackup2,
    IDS.provSuspended,
    IDS.provUnavailable,
    IDS.provExpired,
    IDS.provFullCap,
  ];
  const projected = [];
  for (const id of providerIds) {
    const fields = await readDoc('users', id, token);
    const data = {};
    for (const [k, v] of Object.entries(fields || {})) data[k] = field(fields, k);
    projected.push({
      ...providerMapProjection(id, data),
      approximateDistanceKm: id === IDS.provPrimary ? 0.5 : id === IDS.provBackup1 ? 2 : 3,
    });
  }
  const ranked = rankEmergencyCandidates(projected, 'Elektrik');
  report.checks.emergencyPrimary = ranked[0]?.id === IDS.provPrimary;
  report.checks.emergencyBackup1 = ranked[1]?.id === IDS.provBackup1;
  report.checks.emergencyBackup2 = ranked[2]?.id === IDS.provBackup2;
  report.checks.ineligibleExclusions = !ranked.some((p) =>
    [IDS.provSuspended, IDS.provUnavailable, IDS.provExpired, IDS.provFullCap].includes(p.id),
  );
  const { emergencyCapacityExclusionReason } = require('../../functions/lib/admin/admin_operations');
  const fullFields = await readDoc('users', IDS.provFullCap, token);
  const fullData = {};
  for (const [k] of Object.entries(fullFields || {})) fullData[k] = field(fullFields, k);
  const fullProjected = providerMapProjection(IDS.provFullCap, fullData);
  report.checks.fullCapacityExclusionReason =
    emergencyCapacityExclusionReason(fullProjected, 'Elektrik') === 'FULL_CAPACITY';
  report.checks.turkishSearch = normalizeTurkishSearch('  İLKNUR   IŞIK  ') === 'ilknur isik';

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'backend-live-gate.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
