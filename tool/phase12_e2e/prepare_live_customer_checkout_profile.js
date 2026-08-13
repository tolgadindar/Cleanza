/** One-account production repair: map approved finance identity into checkout fields. */
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.app@gmail.com';
const ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

async function token() {
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'firebase.cmd login:list --json'], {encoding: 'utf8', windowsHide: true});
  const refresh = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refresh) throw new Error('firebase_cli_session_missing');
  const auth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'));
  return (await auth.getAccessToken(refresh, [])).access_token;
}

async function request(accessToken, url, method = 'GET', body) {
  const response = await fetch(url, {method, headers: {Authorization: `Bearer ${accessToken}`, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
  const data = await response.json();
  if (!response.ok) throw new Error(`google_api_${response.status}:${data.error?.status || 'unknown'}`);
  return data;
}

function string(doc, key) { return String(doc.fields?.[key]?.stringValue || '').trim(); }

async function main() {
  const accessToken = await token();
  const lookup = await request(accessToken, 'https://identitytoolkit.googleapis.com/v1/accounts:lookup', 'POST', {email: [EMAIL], targetProjectId: PROJECT});
  const uid = lookup.users?.[0]?.localId;
  if (!uid) throw new Error('customer_missing');
  const [user, finance] = await Promise.all([
    request(accessToken, `${ROOT}/users/${uid}`),
    request(accessToken, `${ROOT}/providerFinancePrivate/${uid}`),
  ]);
  if (string(finance, 'reviewStatus') !== 'approved_for_expense_voucher' || finance.fields?.paymentEligible?.booleanValue !== true) {
    throw new Error('approved_finance_profile_required');
  }
  const firstName = string(user, 'firstName') || string(finance, 'contactName');
  const lastName = string(user, 'lastName') || string(finance, 'contactSurname');
  const identityNumber = string(finance, 'identityNumber');
  const verifiedAddress = string(finance, 'verifiedAddress') || string(user, 'address');
  if (!firstName || !lastName || !identityNumber || !verifiedAddress) throw new Error('verified_checkout_fields_missing');
  const fields = {
    fullName: {stringValue: `${firstName} ${lastName}`.trim()},
    identityNumber: {stringValue: identityNumber},
    verifiedAddress: {stringValue: verifiedAddress},
    updatedAt: {timestampValue: new Date().toISOString()},
  };
  const mask = Object.keys(fields).map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&');
  await request(accessToken, `${ROOT}/users/${uid}?${mask}`, 'PATCH', {fields});
  const after = await request(accessToken, `${ROOT}/users/${uid}`);
  if (!string(after, 'fullName') || !string(after, 'identityNumber') || !string(after, 'verifiedAddress')) throw new Error('checkout_profile_repair_failed');
  console.log(JSON.stringify({ok: true, uid, email: EMAIL, fullNameMapped: true, identityMappedFromApprovedFinance: true, verifiedAddressMapped: true}, null, 2));
}

main().catch((error) => { console.error(error.message || String(error)); process.exitCode = 1; });
