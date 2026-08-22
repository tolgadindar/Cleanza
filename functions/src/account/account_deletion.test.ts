import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';
import { PROTECTED_SUPER_ADMIN_UID } from '../admin/staff_permissions';
import {
  ACCOUNT_DELETION_PROCESSING_DAYS,
  validateAccountDeletionRequest,
} from './account_deletion';

test('account deletion requires an authenticated user', () => {
  assert.throws(
    () =>
      validateAccountDeletionRequest({
        uid: '',
        authTime: 1000,
        nowSeconds: 1001,
      }),
    (error: unknown) =>
      error instanceof HttpsError && error.code === 'unauthenticated',
  );
});

test('account deletion rejects stale authentication', () => {
  assert.throws(
    () =>
      validateAccountDeletionRequest({
        uid: 'customer-1',
        authTime: 1000,
        nowSeconds: 1601,
      }),
    (error: unknown) =>
      error instanceof HttpsError && error.code === 'failed-precondition',
  );
});

test('protected super admin cannot be deleted through the public flow', () => {
  assert.throws(
    () =>
      validateAccountDeletionRequest({
        uid: PROTECTED_SUPER_ADMIN_UID,
        authTime: 1000,
        nowSeconds: 1001,
      }),
    (error: unknown) =>
      error instanceof HttpsError && error.code === 'failed-precondition',
  );
});

test('recently authenticated normal account is eligible', () => {
  assert.doesNotThrow(() =>
    validateAccountDeletionRequest({
      uid: 'customer-1',
      authTime: 1000,
      nowSeconds: 1599,
    }),
  );
  assert.equal(ACCOUNT_DELETION_PROCESSING_DAYS, 30);
});
