/**
 * Unit tests for pre-launch reset classifier and confirmation gate.
 * No live Firebase writes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertConfirmationForExecution,
  classifyTransactionalDoc,
  PRELAUNCH_RESET_CONFIRMATION,
  PRELAUNCH_TRANSACTIONAL_COLLECTIONS,
} from './reset_prelaunch_transactional';

describe('prelaunch reset allowlist', () => {
  it('exports a non-empty server allowlist', () => {
    assert.ok(PRELAUNCH_TRANSACTIONAL_COLLECTIONS.length > 10);
    const cols = PRELAUNCH_TRANSACTIONAL_COLLECTIONS as readonly string[];
    assert.ok(cols.includes('jobs'));
    assert.ok(cols.includes('payments'));
    assert.ok(!cols.includes('users'));
    assert.ok(!cols.includes('legalDocumentTemplates'));
  });
});

describe('classifyTransactionalDoc', () => {
  const testUids = new Set(['super-uid']);

  it('marks isTestData as safe', () => {
    const r = classifyTransactionalDoc(
      { isTestData: true, testRunId: 'r1' },
      { collection: 'jobs', testUids },
    );
    assert.equal(r.classification, 'safe_to_delete');
  });

  it('marks production as blocked', () => {
    const r = classifyTransactionalDoc(
      { isTestData: true, isProduction: true },
      { collection: 'jobs', testUids },
    );
    assert.equal(r.classification, 'blocked');
    assert.equal(r.reason, 'production_marker');
  });

  it('blocks real iyzico payments', () => {
    const r = classifyTransactionalDoc(
      { paymentProvider: 'iyzico', paymentStatus: 'succeeded' },
      { collection: 'payments', testUids },
    );
    assert.equal(r.classification, 'blocked');
    assert.equal(r.reason, 'real_payment_provider');
  });

  it('allows mock payments with isTestData', () => {
    const r = classifyTransactionalDoc(
      { isTestData: true, paymentProvider: 'mock', isMockPayment: true },
      { collection: 'payments', testUids },
    );
    assert.equal(r.classification, 'safe_to_delete');
  });

  it('treats ownership by super-test uid as safe', () => {
    const r = classifyTransactionalDoc(
      { customerId: 'super-uid', status: 'in_progress' },
      { collection: 'jobs', testUids },
    );
    assert.equal(r.classification, 'safe_to_delete');
    assert.equal(r.reason, 'owned_by_test_uid');
  });

  it('blocks unclassified records', () => {
    const r = classifyTransactionalDoc(
      { customerId: 'real-customer', status: 'open' },
      { collection: 'jobs', testUids },
    );
    assert.equal(r.classification, 'blocked');
    assert.equal(r.reason, 'unclassified');
  });

  it('marks supertest actor keys as safe', () => {
    const r = classifyTransactionalDoc(
      { customerActorKey: 'supertest:customer' },
      { collection: 'jobs', testUids },
    );
    assert.equal(r.classification, 'safe_to_delete');
  });
});

describe('confirmation gate', () => {
  it('allows dry-run without token', () => {
    assert.equal(assertConfirmationForExecution(true, ''), true);
  });

  it('denies execution without exact token', () => {
    assert.equal(assertConfirmationForExecution(false, 'yes'), false);
    assert.equal(
      assertConfirmationForExecution(false, PRELAUNCH_RESET_CONFIRMATION),
      true,
    );
  });
});
