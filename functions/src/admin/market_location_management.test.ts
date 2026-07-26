import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpsError } from 'firebase-functions/v2/https';

type StaffLike = {
  isTestData: boolean;
  isProtectedSuperAdmin: boolean;
  testRunId: string;
};

function assertSandboxWriteIsolation(
  actor: StaffLike,
  environment: 'sandbox' | 'live',
  testRunId?: string,
): void {
  if (environment === 'sandbox') {
    if (actor.isProtectedSuperAdmin && testRunId) {
      return;
    }
    if (!actor.isTestData) {
      throw new HttpsError('permission-denied', 'Sandbox pazar ayarları yalnızca test personeli tarafından yönetilebilir.');
    }
    if (testRunId && actor.testRunId && testRunId !== actor.testRunId) {
      throw new HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
    }
    return;
  }
  if (actor.isTestData) {
    throw new HttpsError('permission-denied', 'Test personeli canlı pazar ayarlarını değiştiremez.');
  }
}

test('protected super admin may manage isolated sandbox fixtures with testRunId', () => {
  assert.doesNotThrow(() =>
    assertSandboxWriteIsolation(
      { isTestData: false, isProtectedSuperAdmin: true, testRunId: '' },
      'sandbox',
      'AeZFpUZSoFhXpJxG0pWG',
    ),
  );
});

test('live staff cannot manage sandbox fixtures without protected owner bypass', () => {
  assert.throws(
    () =>
      assertSandboxWriteIsolation(
        { isTestData: false, isProtectedSuperAdmin: false, testRunId: '' },
        'sandbox',
        'AeZFpUZSoFhXpJxG0pWG',
      ),
    HttpsError,
  );
});

test('sandbox test staff cannot mutate live market settings', () => {
  assert.throws(
    () =>
      assertSandboxWriteIsolation(
        { isTestData: true, isProtectedSuperAdmin: false, testRunId: 'AeZFpUZSoFhXpJxG0pWG' },
        'live',
      ),
    HttpsError,
  );
});

test('sandbox tests cannot modify production settings via mismatched testRunId', () => {
  assert.throws(
    () =>
      assertSandboxWriteIsolation(
        { isTestData: true, isProtectedSuperAdmin: false, testRunId: 'other-run' },
        'sandbox',
        'AeZFpUZSoFhXpJxG0pWG',
      ),
    HttpsError,
  );
});
