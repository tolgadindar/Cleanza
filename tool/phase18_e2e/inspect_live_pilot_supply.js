/** Read-only, PII-free live pilot supply snapshot for the Phase 18 GO/NO-GO audit. */
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

async function token() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {
    encoding: 'utf8', windowsHide: true,
  });
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('firebase_cli_session_missing');
  const auth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await auth.getAccessToken(refreshToken, [])).access_token;
}

async function request(accessToken, url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, ...(body ? {'Content-Type': 'application/json'} : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`google_api_${response.status}:${data.error?.status || 'unknown'}`);
  return data;
}

function decode(field) {
  if (!field) return null;
  if ('stringValue' in field) return field.stringValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return field.doubleValue;
  if ('timestampValue' in field) return field.timestampValue;
  if ('arrayValue' in field) return (field.arrayValue.values || []).map(decode);
  return null;
}

function text(value) { return String(value ?? '').trim(); }
function normalized(value) { return text(value).toLocaleLowerCase('tr-TR'); }

async function query(accessToken, collectionId, limit = 500) {
  const rows = await request(accessToken, `${ROOT}:runQuery`, 'POST', {
    structuredQuery: { from: [{collectionId}], limit },
  });
  return rows.map((row) => row.document).filter(Boolean);
}

function fields(doc) {
  return Object.fromEntries(Object.entries(doc.fields || {}).map(([key, value]) => [key, decode(value)]));
}

function environmentMatches(row) {
  return row.isTestData !== true && normalized(row.environment || 'live') !== 'sandbox';
}

function approved(row) {
  return normalized(row.status) === 'approved' || normalized(row.providerStatus) === 'approved' || row.isActive === true;
}

async function main() {
  const accessToken = await token();
  const [providerDocs, certificationDocs] = await Promise.all([
    query(accessToken, 'providers', 500),
    query(accessToken, 'provider_certifications', 1000),
  ]);
  const liveProviders = providerDocs.map((doc) => ({
    id: doc.name.split('/').pop(),
    ...fields(doc),
  })).filter(environmentMatches);
  const approvedProviders = liveProviders.filter(approved);
  const activeAcademyIds = new Set(certificationDocs.map(fields).filter((row) =>
    environmentMatches(row) && normalized(row.courseId) === 'academy_cleanza_system' && normalized(row.status) === 'active'
  ).map((row) => text(row.providerId)).filter(Boolean));
  const categories = new Set();
  const districts = new Set();
  let areaReady = 0;
  for (const provider of approvedProviders) {
    const providerCategories = [provider.primaryCategory, provider.category, ...(provider.serviceCategories || []), ...(provider.categories || [])];
    providerCategories.map(normalized).filter(Boolean).forEach((value) => categories.add(value));
    const providerDistricts = [...(provider.serviceDistricts || []), ...(provider.serviceAreas || [])];
    providerDistricts.map(normalized).filter(Boolean).forEach((value) => districts.add(value));
    if (providerDistricts.some((value) => text(value))) areaReady += 1;
  }
  const academyCompliant = approvedProviders.filter((provider) => activeAcademyIds.has(provider.id)).length;
  console.log(JSON.stringify({
    source: 'live Firestore read-only aggregate',
    providers: {
      liveTotal: liveProviders.length,
      approved: approvedProviders.length,
      withServiceArea: areaReady,
      schedulingReady: approvedProviders.length > 0 && areaReady === approvedProviders.length,
    },
    coverage: {
      categoryCount: categories.size,
      categories: [...categories].sort(),
      districtCount: districts.size,
      districts: [...districts].sort(),
    },
    academy: {
      compliantApprovedProviders: academyCompliant,
      allApprovedProvidersCompliant: approvedProviders.length > 0 && academyCompliant === approvedProviders.length,
    },
  }, null, 2));
}

main().catch((error) => { console.error(error.message || String(error)); process.exitCode = 1; });
