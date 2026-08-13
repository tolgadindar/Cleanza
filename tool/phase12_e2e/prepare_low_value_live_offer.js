/** Updates the owner's pending offer through the production-authoritative callable. */
const fs = require('fs');
const path = require('path');

const PROJECT = 'cleanza-d4662';
const REGION = 'us-central1';
const EMAIL = 'cleanza.app@gmail.com';
const OFFER_ID = 'SsGSvA9z5uNpzCYCpCVn';
const PRICE_TRY = 1;

function webApiKey() {
  return fs.readFileSync(path.resolve(__dirname, '../../lib/firebase_options.dart'), 'utf8').match(/apiKey:\s*'([^']+)'/)[1];
}

function adminSdk() {
  const admin = require(path.resolve(__dirname, '../../functions/node_modules/firebase-admin'));
  if (!admin.apps.length) admin.initializeApp({projectId: PROJECT});
  return admin;
}

async function post(url, body, headers = {}) {
  const response = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(`call_failed:${data.error?.status || response.status}`);
  return data.result ?? data;
}

async function main() {
  const admin = adminSdk();
  const authUser = await admin.auth().getUserByEmail(EMAIL);
  const customToken = await admin.auth().createCustomToken(authUser.uid);
  const signed = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${webApiKey()}`, {token: customToken, returnSecureToken: true});
  const result = await post(
    `https://${REGION}-${PROJECT}.cloudfunctions.net/updateProviderOffer`,
    {data: {offerId: OFFER_ID, newPrice: PRICE_TRY, note: 'Phase 12 kontrollü düşük tutarlı canlı çekim testi'}},
    {Authorization: `Bearer ${signed.idToken}`},
  );
  console.log(JSON.stringify({ok: result.ok === true, offerId: OFFER_ID, providerAmountTry: PRICE_TRY, customerTotalTry: 1.18, callable: 'updateProviderOffer'}, null, 2));
}

main().catch((error) => { console.error(error.message || String(error)); process.exitCode = 1; });
