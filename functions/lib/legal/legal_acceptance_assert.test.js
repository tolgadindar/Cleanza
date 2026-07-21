"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * assertLegalRequirements pure helper tests (no Firestore).
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const legal_acceptance_assert_1 = require("./legal_acceptance_assert");
(0, node_test_1.describe)('legal_acceptance_assert helpers', () => {
    (0, node_test_1.it)('matrix includes customer request submit', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.ok(MATRIX[LegalProtectedAction.customerRequestSubmit]);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.customerRequestSubmit].requiredDocumentTypes, ['customer_framework_agreement', 'service_request_summary']);
    });
    (0, node_test_1.it)('matrix includes offer accept and payment initiate', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.ok(MATRIX[LegalProtectedAction.customerOfferAccept]);
        strict_1.default.ok(MATRIX[LegalProtectedAction.customerPaymentInitiate]);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.customerOfferAccept].requiredDocumentTypes, ['customer_framework_agreement', 'accepted_offer_record']);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.customerPaymentInitiate].requiredDocumentTypes, [
            'customer_framework_agreement',
            'payment_terms',
            'direct_service_agreement',
        ]);
    });
    (0, node_test_1.it)('matrix includes discovery payment without direct_service_agreement', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.ok(MATRIX[LegalProtectedAction.customerDiscoveryPayment]);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.customerDiscoveryPayment].requiredDocumentTypes, [
            'customer_framework_agreement',
            'payment_terms',
            'discovery_service_agreement',
            'service_request_summary',
        ]);
        strict_1.default.equal(MATRIX[LegalProtectedAction.customerDiscoveryPayment].requiredDocumentTypes.includes('direct_service_agreement'), false);
    });
    (0, node_test_1.it)('matrix includes customer final delivery OTP docs', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.ok(MATRIX[LegalProtectedAction.customerFinalDelivery]);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.customerFinalDelivery].requiredDocumentTypes, ['otp_acceptance_record', 'final_delivery_record']);
    });
    (0, node_test_1.it)('matrix includes Phase 09 pest and periodic report actions', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.ok(MATRIX[LegalProtectedAction.pestApplicationReport]);
        strict_1.default.ok(MATRIX[LegalProtectedAction.periodicVisitReport]);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.pestApplicationReport].requiredDocumentTypes, ['pest_provider_agreement', 'pest_application_report']);
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.periodicVisitReport].requiredDocumentTypes, ['periodic_visit_report']);
    });
    (0, node_test_1.it)('scopeMatches allows unset acceptance fields', () => {
        const ok = legal_acceptance_assert_1.__assertLegalTestHelpers.scopeMatches({ documentType: 'payment_terms' }, { jobId: 'job_1' });
        strict_1.default.equal(ok, true);
    });
    (0, node_test_1.it)('scopeMatches rejects mismatched job/project', () => {
        const ok = legal_acceptance_assert_1.__assertLegalTestHelpers.scopeMatches({ documentType: 'payment_terms', projectId: 'job_other' }, { jobId: 'job_1' });
        strict_1.default.equal(ok, false);
    });
    (0, node_test_1.it)('scopeMatches maps teamOfferId to offerId on acceptance', () => {
        const { scopeMatches } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.equal(scopeMatches({ documentType: 'team_project_agreement', offerId: 'tpo_abc' }, { teamOfferId: 'tpo_abc', jobId: 'job_1' }), true);
        strict_1.default.equal(scopeMatches({ documentType: 'team_project_agreement', offerId: 'tpo_old' }, { teamOfferId: 'tpo_new', jobId: 'job_1' }), false);
    });
    (0, node_test_1.it)('matrix requires team_project_agreement for team offer submit', () => {
        const { MATRIX, LegalProtectedAction } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        strict_1.default.deepEqual(MATRIX[LegalProtectedAction.teamOfferSubmit].requiredDocumentTypes, ['team_owner_framework_agreement', 'team_project_agreement']);
    });
    (0, node_test_1.it)('scopedAcceptanceQueries includes project and offer scope', () => {
        const { scopedAcceptanceQueries } = legal_acceptance_assert_1.__assertLegalTestHelpers;
        const q = scopedAcceptanceQueries('uid', 'team_project_agreement', {
            jobId: 'job_1',
            teamOfferId: 'tpo_1',
            teamId: 'team_1',
        });
        strict_1.default.ok(q.some((r) => r.field === 'projectId' && r.value === 'job_1'));
        strict_1.default.ok(q.some((r) => r.field === 'offerId' && r.value === 'tpo_1'));
        strict_1.default.ok(q.some((r) => r.field === 'teamId' && r.value === 'team_1'));
    });
});
