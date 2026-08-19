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

function countsBy(items, key) {
  return items.reduce((counts, item) => {
    const value = String(item[key] ?? 'missing');
    counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
}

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
  const liveJobSummary = jobs.filter((doc) => doc.fields?.isTestData?.booleanValue !== true).map((doc) => ({
    status: value(doc.fields?.status),
    paymentStatus: value(doc.fields?.paymentStatus),
    hasAcceptedOffer: Boolean(stringValue(doc, 'acceptedOfferId') || stringValue(doc, 'selectedOfferId')),
    hasProvider: Boolean(stringValue(doc, 'providerId')),
    category: value(doc.fields?.category) || value(doc.fields?.serviceId),
  }));
  const liveOffersForCustomerJobs = offers.filter((offer) => {
    const jobId = stringValue(offer, 'jobId');
    return jobs.some((job) => job.name.endsWith(`/jobs/${jobId}`) && job.fields?.isTestData?.booleanValue !== true);
  }).map((offer) => ({ status: value(offer.fields?.status), isTestData: value(offer.fields?.isTestData) }));
  console.log(JSON.stringify({
    customer: {
      hasFullName: Boolean(stringValue(user, 'fullName')),
      hasPhone: Boolean(stringValue(user, 'phoneNumberE164') || stringValue(user, 'phoneNumber')),
      phoneVerified: value(user.fields?.phoneVerified),
      hasIdentityNumber: Boolean(user.fields?.identityNumber),
      hasVerifiedAddress: Boolean(user.fields?.verifiedAddress),
      hasCity: Boolean(stringValue(user, 'city')),
      hasDistrict: Boolean(stringValue(user, 'district')),
    },
    customerIdentityShape: user.fields?.identityNumber?.mapValue
      ? {type: 'map', keys: Object.keys(user.fields.identityNumber.mapValue.fields || {}).sort()}
      : {type: Object.keys(user.fields?.identityNumber || {})[0] || 'missing'},
    liveJobs: {
      total: liveJobSummary.length,
      byStatus: countsBy(liveJobSummary, 'status'),
      byPaymentStatus: countsBy(liveJobSummary, 'paymentStatus'),
      withAcceptedOffer: liveJobSummary.filter((job) => job.hasAcceptedOffer).length,
      withProvider: liveJobSummary.filter((job) => job.hasProvider).length,
      byCategory: countsBy(liveJobSummary, 'category'),
    },
    liveOffersForCustomerJobs: {
      total: liveOffersForCustomerJobs.length,
      byStatus: countsBy(liveOffersForCustomerJobs, 'status'),
    },
    approvedLiveFinance: finance.filter((doc) => {
      const f = doc.fields || {};
      return f.isTestData?.booleanValue !== true && Boolean(f.subMerchantKey?.stringValue) &&
        ['approved', 'active', 'verified'].includes(String(f.status?.stringValue || f.verificationStatus?.stringValue || '').toLowerCase());
    }).map((doc) => ({
      ...pick(doc, ['status', 'verificationStatus', 'environment', 'isTestData']),
    })),
    financeProfiles: finance.map((doc) => ({
      hasAccountEmail: Boolean(value(usersById.get(doc.name.split('/').pop())?.fields?.email)),
      hasSubMerchantKey: Boolean(doc.fields?.subMerchantKey?.stringValue),
      ...pick(doc, ['reviewStatus', 'paymentEligible', 'legalStatus', 'status', 'verificationStatus', 'environment', 'isTestData', 'onboardingState']),
    })),
    submerchantFailures: (submerchantFailures.documents || []).map((doc) => ({
      ...pick(doc, ['requestStage', 'errorCode', 'iyzicoStatus', 'httpStatus', 'environment', 'createdAt']),
    })),
  }, null, 2));
}

main().catch((error) => { console.error(error.message || String(error)); process.exitCode = 1; });
