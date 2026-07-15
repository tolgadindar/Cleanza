/**
 * assertLegalRequirements pure helper tests (no Firestore).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { __assertLegalTestHelpers } from './legal_acceptance_assert';

describe('legal_acceptance_assert helpers', () => {
  it('matrix includes offer accept and payment initiate', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.ok(MATRIX[LegalProtectedAction.customerOfferAccept]);
    assert.ok(MATRIX[LegalProtectedAction.customerPaymentInitiate]);
    assert.deepEqual(
      MATRIX[LegalProtectedAction.customerOfferAccept].requiredDocumentTypes,
      ['customer_framework_agreement', 'accepted_offer_record'],
    );
    assert.deepEqual(
      MATRIX[LegalProtectedAction.customerPaymentInitiate].requiredDocumentTypes,
      [
        'customer_framework_agreement',
        'payment_terms',
        'direct_service_agreement',
      ],
    );
  });

  it('scopeMatches allows unset acceptance fields', () => {
    const ok = __assertLegalTestHelpers.scopeMatches(
      { documentType: 'payment_terms' },
      { jobId: 'job_1' },
    );
    assert.equal(ok, true);
  });

  it('scopeMatches rejects mismatched job/project', () => {
    const ok = __assertLegalTestHelpers.scopeMatches(
      { documentType: 'payment_terms', projectId: 'job_other' },
      { jobId: 'job_1' },
    );
    assert.equal(ok, false);
  });
});
