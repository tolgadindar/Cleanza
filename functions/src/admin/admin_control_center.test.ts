import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { HttpsError } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation, assertTransition, sanitizeAdminProjection } from './admin_control_center';

test('allowlisted projection removes private and unknown fields', () => {
  const result = sanitizeAdminProjection({ providerId: 'p', iban: 'secret', taxNumber: 'secret', subMerchantKey: 'secret', unknownFutureSecret: 'secret', status: 'ok' });
  assert.deepEqual(result, { providerId: 'p', status: 'ok' });
});

test('strict sandbox isolation accepts only matching non-production run', () => {
  assert.doesNotThrow(() => assertEnvironmentIsolation({ isTestData: true, environment: 'sandbox', testRunId: 'run' }, 'sandbox', 'run'));
  assert.throws(() => assertEnvironmentIsolation({ isTestData: true, environment: 'sandbox', testRunId: 'other' }, 'sandbox', 'run'), HttpsError);
  assert.throws(() => assertEnvironmentIsolation({ isTestData: false, environment: 'live' }, 'sandbox', 'run'), HttpsError);
});

test('provider transitions permit review and deny arbitrary state', () => {
  assert.doesNotThrow(() => assertTransition('provider', 'pending', 'approved', {}));
  assert.throws(() => assertTransition('provider', 'pending', 'suspended', {}), HttpsError);
});

test('finance transitions preserve explicit accounting review states', () => {
  assert.doesNotThrow(() => assertTransition('finance', 'pending_accounting_review', 'approved_for_invoice', {}));
  assert.doesNotThrow(() => assertTransition('finance', 'pending_accounting_review', 'approved_for_expense_voucher', {}));
  assert.throws(() => assertTransition('finance', 'rejected', 'approved_for_invoice', {}), HttpsError);
});

test('payment release is denied before canonical closure', () => {
  assert.throws(() => assertTransition('payment', 'paid_held', 'provider_release_approved', { closureStatus: 'in_progress' }), HttpsError);
  assert.doesNotThrow(() => assertTransition('payment', 'paid_held', 'provider_release_approved', { closureStatus: 'closed' }));
});

test('expense voucher issuance is ordered and duplicate-safe', () => {
  assert.doesNotThrow(() => assertTransition('expense_voucher', 'approved', 'issued', {}));
  assert.throws(() => assertTransition('expense_voucher', 'issued', 'issued', {}), HttpsError);
});

test('panel admin authorization cannot be forged with a client claim', () => {
  const source = readFileSync('src/test_accounts/panel_admin_auth.ts', 'utf8');
  assert.doesNotMatch(source, /token\?\.admin\s*===\s*true/);
  assert.match(source, /collection\('admins'\)/);
  assert.match(source, /collection\('staff'\)/);
});
