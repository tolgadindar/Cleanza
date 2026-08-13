import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const src = readFileSync(
  join(__dirname, '..', '..', 'src', 'payments', 'iyzico_reversal.ts'),
  'utf8',
);

describe('P0: a real (non-test) refund/cancellation must not be rejected by the sandbox-only finance isolation check', () => {
  it('branches on payment.isTestData between the strict sandbox check and the live ownership check', () => {
    assert.match(src, /if \(payment\.isTestData === true\) \{\s*assertPrivateFinanceIsolation/);
    assert.match(src, /\} else \{\s*assertLiveFinanceOwnership\(finance\.data\(\) \?\? \{\}, providerId\)/);
  });
});
