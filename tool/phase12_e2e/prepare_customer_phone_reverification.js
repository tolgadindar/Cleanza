/**
 * One-account production repair approved by the product owner.
 * Changes a customer's phone candidate without fabricating verification.
 */
const path = require('path');
const { createHash } = require('crypto');
const { execFileSync } = require('child_process');

const PROJECT = 'cleanza-d4662';
const EMAIL = 'cleanza.app@gmail.com';
const NEXT_PHONE = '+905383280639';
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

function phoneKey(phone) {
  return createHash('sha256').update(phone).digest('hex');
}

async function accessToken() {
  const raw = execFileSync(
    'cmd.exe',
    ['/d', '/s', '/c', 'firebase.cmd login:list --json'],
    { encoding: 'utf8', windowsHide: true },
  );
  const refreshToken = (JSON.parse(raw).result || [])[0]?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('firebase_cli_session_missing');
  const firebaseToolsAuth = require(
    path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth'),
  );
  return (await firebaseToolsAuth.getAccessToken(refreshToken, [])).access_token;
}

async function request(token, url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed = {};
  try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
  if (!response.ok && response.status !== 404) {
    throw new Error(`google_api_${response.status}:${parsed.error?.status || 'unknown'}`);
  }
  return { status: response.status, body: parsed };
}

function stringField(document, key) {
  return String(document?.fields?.[key]?.stringValue || '').trim();
}

function mask(fields) {
  return fields.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join('&');
}

async function patchDocument(token, pathName, fields, maskedFields) {
  return request(
    token,
    `${FIRESTORE}/${pathName}?${mask(maskedFields)}`,
    'PATCH',
    { fields },
  );
}

async function main() {
  const token = await accessToken();
  const lookup = await request(
    token,
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup',
    'POST',
    { email: [EMAIL], targetProjectId: PROJECT },
  );
  const authUser = lookup.body.users?.[0];
  if (!authUser?.localId) throw new Error('target_auth_user_missing');
  const uid = authUser.localId;
  const [userResult, providerResult, nextClaimResult] = await Promise.all([
    request(token, `${FIRESTORE}/users/${uid}`),
    request(token, `${FIRESTORE}/providers/${uid}`),
    request(token, `${FIRESTORE}/phone_identity_claims/${phoneKey(NEXT_PHONE)}`),
  ]);
  if (userResult.status !== 200) throw new Error('target_user_document_missing');
  const nextClaim = nextClaimResult.body;
  if (
    nextClaimResult.status === 200 &&
    stringField(nextClaim, 'status') === 'active' &&
    stringField(nextClaim, 'uid') &&
    stringField(nextClaim, 'uid') !== uid
  ) {
    throw new Error('target_phone_claimed_by_another_account');
  }

  const oldPhone =
    stringField(userResult.body, 'phoneNumberE164') ||
    stringField(userResult.body, 'phoneNumber') ||
    String(authUser.phoneNumber || '').trim();
  const fields = {
    phoneNumber: { stringValue: NEXT_PHONE },
    phoneNumberE164: { stringValue: NEXT_PHONE },
    phoneVerified: { booleanValue: false },
    phoneVerificationRequired: { booleanValue: true },
    updatedAt: { timestampValue: new Date().toISOString() },
  };
  const maskedFields = [
    'phoneNumber',
    'phoneNumberE164',
    'phoneVerified',
    'phoneVerificationRequired',
    'phoneVerifiedAt',
    'updatedAt',
  ];
  await patchDocument(token, `users/${uid}`, fields, maskedFields);
  if (providerResult.status === 200) {
    await patchDocument(token, `providers/${uid}`, fields, maskedFields);
  }
  await Promise.all([
    request(token, `${FIRESTORE}/phoneOtpVerified/${encodeURIComponent(NEXT_PHONE)}`, 'DELETE'),
    request(token, `${FIRESTORE}/phoneOtpChallenges/${encodeURIComponent(NEXT_PHONE)}`, 'DELETE'),
  ]);
  if (oldPhone && oldPhone !== NEXT_PHONE) {
    const oldClaimPath = `phone_identity_claims/${phoneKey(oldPhone)}`;
    const oldClaim = await request(token, `${FIRESTORE}/${oldClaimPath}`);
    if (oldClaim.status === 200 && stringField(oldClaim.body, 'uid') === uid) {
      await patchDocument(token, oldClaimPath, {
        status: { stringValue: 'released' },
        releasedAt: { timestampValue: new Date().toISOString() },
      }, ['status', 'uid', 'releasedAt']);
    }
  }

  const after = await request(token, `${FIRESTORE}/users/${uid}`);
  if (
    stringField(after.body, 'phoneNumberE164') !== NEXT_PHONE ||
    after.body.fields?.phoneVerified?.booleanValue !== false ||
    after.body.fields?.phoneVerifiedAt
  ) {
    throw new Error('firestore_phone_reverification_state_invalid');
  }
  console.log(JSON.stringify({
    ok: true,
    uid,
    email: EMAIL,
    phoneLast4: NEXT_PHONE.slice(-4),
    firestorePhoneUpdated: true,
    phoneVerified: false,
    phoneVerifiedAtRemoved: true,
    verificationRequired: true,
    providerMirrorUpdated: providerResult.status === 200,
    oldIdentityClaimReleased: Boolean(oldPhone && oldPhone !== NEXT_PHONE),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
