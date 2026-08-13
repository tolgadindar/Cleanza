import assert from 'node:assert/strict';
import test from 'node:test';
import {assertLiveFinanceOwnership, assertPrivateFinanceIsolation, clientSafeFinanceResult, PRIVATE_FINANCE_FIELDS} from './provider_finance_private';

const valid = {providerId: 'p1', isTestData: true, testRunId: 'r1', environment: 'sandbox'};
test('trusted server access requires exact Sandbox isolation', () => {
  assert.doesNotThrow(() => assertPrivateFinanceIsolation(valid, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, testRunId: 'wrong'}, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, production: true}, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, environment: 'production'}, 'p1', 'r1'));
});

const liveProfile = {providerId: 'p1', isTestData: false, environment: 'live'};
test('P0: live finance ownership — a real payment/payout must own its finance profile and must never touch a sandbox-tagged one', () => {
  assert.doesNotThrow(() => assertLiveFinanceOwnership(liveProfile, 'p1'));
  assert.doesNotThrow(() => assertLiveFinanceOwnership({providerId: 'p1'}, 'p1'));
  assert.throws(() => assertLiveFinanceOwnership(liveProfile, 'someone-else'), /Ödeme hesabı sahipliği/);
  assert.throws(() => assertLiveFinanceOwnership({...liveProfile, isTestData: true}, 'p1'), /Ödeme hesabı sahipliği/);
  assert.throws(() => assertLiveFinanceOwnership({...liveProfile, environment: 'sandbox'}, 'p1'), /Ödeme hesabı sahipliği/);
  assert.throws(() => assertLiveFinanceOwnership(valid, 'p1'), /Ödeme hesabı sahipliği/);
});
test('client response contains no private field', () => {
  const result = clientSafeFinanceResult();
  for (const field of PRIVATE_FINANCE_FIELDS) assert.equal(field in result, false);
});
