import assert from 'node:assert/strict';
import test from 'node:test';
import {assertPrivateFinanceIsolation, clientSafeFinanceResult, PRIVATE_FINANCE_FIELDS} from './provider_finance_private';

const valid = {providerId: 'p1', isTestData: true, testRunId: 'r1', environment: 'sandbox'};
test('trusted server access requires exact Sandbox isolation', () => {
  assert.doesNotThrow(() => assertPrivateFinanceIsolation(valid, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, testRunId: 'wrong'}, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, production: true}, 'p1', 'r1'));
  assert.throws(() => assertPrivateFinanceIsolation({...valid, environment: 'production'}, 'p1', 'r1'));
});
test('client response contains no private field', () => {
  const result = clientSafeFinanceResult();
  for (const field of PRIVATE_FINANCE_FIELDS) assert.equal(field in result, false);
});
