/**
 * assertLegalRequirements pure helper tests (no Firestore).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { __assertLegalTestHelpers } from './legal_acceptance_assert';

describe('legal_acceptance_assert helpers', () => {
  it('matrix includes customer request submit', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.ok(MATRIX[LegalProtectedAction.customerRequestSubmit]);
    assert.deepEqual(
      MATRIX[LegalProtectedAction.customerRequestSubmit].requiredDocumentTypes,
      ['customer_framework_agreement', 'service_request_summary'],
    );
  });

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

  it('matrix includes discovery payment without direct_service_agreement', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.ok(MATRIX[LegalProtectedAction.customerDiscoveryPayment]);
    assert.deepEqual(
      MATRIX[LegalProtectedAction.customerDiscoveryPayment].requiredDocumentTypes,
      [
        'customer_framework_agreement',
        'payment_terms',
        'discovery_service_agreement',
        'service_request_summary',
      ],
    );
    assert.equal(
      MATRIX[
        LegalProtectedAction.customerDiscoveryPayment
      ].requiredDocumentTypes.includes('direct_service_agreement'),
      false,
    );
  });

  it('matrix includes customer final delivery OTP docs', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.ok(MATRIX[LegalProtectedAction.customerFinalDelivery]);
    assert.deepEqual(
      MATRIX[LegalProtectedAction.customerFinalDelivery].requiredDocumentTypes,
      ['otp_acceptance_record', 'final_delivery_record'],
    );
  });

  it('matrix includes Phase 09 pest and periodic report actions', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.ok(MATRIX[LegalProtectedAction.pestApplicationReport]);
    assert.ok(MATRIX[LegalProtectedAction.periodicVisitReport]);
    assert.deepEqual(
      MATRIX[LegalProtectedAction.pestApplicationReport].requiredDocumentTypes,
      ['pest_provider_agreement', 'pest_application_report'],
    );
    assert.deepEqual(
      MATRIX[LegalProtectedAction.periodicVisitReport].requiredDocumentTypes,
      ['periodic_visit_report'],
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

  it('scopeMatches maps teamOfferId to offerId on acceptance', () => {
    const { scopeMatches } = __assertLegalTestHelpers;
    assert.equal(
      scopeMatches(
        { documentType: 'team_project_agreement', offerId: 'tpo_abc' },
        { teamOfferId: 'tpo_abc', jobId: 'job_1' },
      ),
      true,
    );
    assert.equal(
      scopeMatches(
        { documentType: 'team_project_agreement', offerId: 'tpo_old' },
        { teamOfferId: 'tpo_new', jobId: 'job_1' },
      ),
      false,
    );
  });

  it('matrix requires team_project_agreement for team offer submit', () => {
    const { MATRIX, LegalProtectedAction } = __assertLegalTestHelpers;
    assert.deepEqual(
      MATRIX[LegalProtectedAction.teamOfferSubmit].requiredDocumentTypes,
      ['team_owner_framework_agreement', 'team_project_agreement'],
    );
  });

  it('scopedAcceptanceQueries includes project and offer scope', () => {
    const { scopedAcceptanceQueries } = __assertLegalTestHelpers;
    const q = scopedAcceptanceQueries('uid', 'team_project_agreement', {
      jobId: 'job_1',
      teamOfferId: 'tpo_1',
      teamId: 'team_1',
    });
    assert.ok(q.some((r) => r.field === 'projectId' && r.value === 'job_1'));
    assert.ok(q.some((r) => r.field === 'offerId' && r.value === 'tpo_1'));
    assert.ok(q.some((r) => r.field === 'teamId' && r.value === 'team_1'));
  });
});
