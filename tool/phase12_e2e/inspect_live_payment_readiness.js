/** Read-only production readiness probe for the approved controlled-live payment. */
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.app@gmail.com';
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

function value(field) {
  if (!field) return null;
  if ('stringValue' in field) return field.stringValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return field.doubleValue;
  if ('timestampValue' in field) return field.timestampValue;
  return '[complex]';
}

function pick(doc, keys) {
  return Object.fromEntries(keys.map((key) => [key, value(doc.fields?.[key])]));
}

function stringValue(doc, key) { return String(value(doc.fields?.[key]) || '').trim(); }

async function query(accessToken, collectionId, filters = []) {
  const where = filters.length === 0 ? undefined : filters.length === 1 ? filters[0] : {
    compositeFilter: { op: 'AND', filters },
  };
  const rows = await request(accessToken, `${ROOT}:runQuery`, 'POST', {
    structuredQuery: { from: [{collectionId}], ...(where ? {where} : {}), limit: 100 },
  });
  return rows.map((row) => row.document).filter(Boolean);
}

function eq(fieldPath, stringValue) {
  return { fieldFilter: { field: {fieldPath}, op: 'EQUAL', value: {stringValue} } };
}

async function main() {
  const accessToken = await token();
  const lookup = await request(accessToken, 'https://identitytoolkit.googleapis.com/v1/accounts:lookup', 'POST', {
    email: [EMAIL], targetProjectId: PROJECT,
  });
  const uid = lookup.users?.[0]?.localId;
  if (!uid) throw new Error('customer_missing');
  const user = await request(accessToken, `${ROOT}/users/${uid}`);
  const [jobs, finance, users, offers, submerchantFailures] = await Promise.all([
    query(accessToken, 'jobs', [eq('customerId', uid)]),
    query(accessToken, 'providerFinancePrivate'),
    query(accessToken, 'users'),
    query(accessToken, 'offers'),
    request(accessToken, `${ROOT}/providerFinancePrivate/${uid}/iyzicoSubmerchantFailures?pageSize=20`),
  ]);
  const usersById = new Map(users.map((doc) => [doc.name.split('/').pop(), doc]));
  console.log(JSON.stringify({
    customer: { uid, ...pick(user, ['fullName', 'phoneNumber', 'phoneNumberE164', 'phoneVerified', 'identityNumber', 'verifiedAddress', 'city', 'district']) },
    customerFieldNames: Object.keys(user.fields || {}).sort(),
    customerIdentityShape: user.fields?.identityNumber?.mapValue
      ? {type: 'map', keys: Object.keys(user.fields.identityNumber.mapValue.fields || {}).sort()}
      : {type: Object.keys(user.fields?.identityNumber || {})[0] || 'missing'},
    liveJobs: jobs.filter((doc) => doc.fields?.isTestData?.booleanValue !== true).map((doc) => ({
      id: doc.name.split('/').pop(),
      ...pick(doc, ['status', 'paymentStatus', 'acceptedOfferId', 'selectedOfferId', 'providerId', 'title', 'category', 'subcategory', 'serviceId', 'description', 'city', 'district']),
    })),
    liveOffersForCustomerJobs: offers.filter((offer) => {
      const jobId = stringValue(offer, 'jobId');
      return jobs.some((job) => job.name.endsWith(`/jobs/${jobId}`) && job.fields?.isTestData?.booleanValue !== true);
    }).map((offer) => ({
      id: offer.name.split('/').pop(),
      ...pick(offer, ['jobId', 'providerId', 'status', 'amount', 'price', 'offerAmount', 'isTestData']),
    })),
    approvedLiveFinance: finance.filter((doc) => {
      const f = doc.fields || {};
      return f.isTestData?.booleanValue !== true && Boolean(f.subMerchantKey?.stringValue) &&
        ['approved', 'active', 'verified'].includes(String(f.status?.stringValue || f.verificationStatus?.stringValue || '').toLowerCase());
    }).map((doc) => ({
      providerId: doc.name.split('/').pop(),
      ...pick(doc, ['status', 'verificationStatus', 'environment', 'isTestData']),
    })),
    financeProfiles: finance.map((doc) => ({
      providerId: doc.name.split('/').pop(),
      accountEmail: value(usersById.get(doc.name.split('/').pop())?.fields?.email),
      hasSubMerchantKey: Boolean(doc.fields?.subMerchantKey?.stringValue),
      ...pick(doc, ['reviewStatus', 'paymentEligible', 'legalStatus', 'status', 'verificationStatus', 'environment', 'isTestData', 'onboardingState']),
    })),
    submerchantFailures: (submerchantFailures.documents || []).map((doc) => ({
      id: doc.name.split('/').pop(),
      ...pick(doc, ['requestStage', 'errorCode', 'errorMessage', 'iyzicoStatus', 'httpStatus', 'environment', 'createdAt']),
    })),
  }, null, 2));
}

main().catch((error) => { console.error(error.message || String(error)); process.exitCode = 1; });
