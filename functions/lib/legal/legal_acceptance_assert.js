"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__assertLegalTestHelpers = exports.LegalProtectedAction = void 0;
exports.assertLegalRequirements = assertLegalRequirements;
/**
 * Server-side legal acceptance assert — mirrors Flutter LegalAcceptanceMatrix
 * for acceptOfferForJob / markMockPaymentReceived (and related write authorities).
 *
 * Never invents acceptances. Missing acceptance → failed-precondition.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Stable action keys (keep in sync with lib/core/legal/legal_acceptance_matrix.dart). */
exports.LegalProtectedAction = {
    customerRequestSubmit: 'customer_request_submit',
    customerOfferAccept: 'customer_offer_accept',
    customerPaymentInitiate: 'customer_payment_initiate',
    customerDiscoveryPayment: 'customer_discovery_payment',
    providerOfferSubmit: 'provider_offer_submit',
    /** Operator travel / start / forms — Phase 04 discovery lifecycle. */
    discoveryAccept: 'discovery_accept',
    discoveryReportSubmit: 'discovery_report_submit',
    /** Customer OTP / final delivery — Phase 05 direct-service closure. */
    customerFinalDelivery: 'customer_final_delivery',
    /** Phase 07 — team leader / member flow. */
    teamOfferSubmit: 'team_offer_submit',
    customerTeamOfferAccept: 'customer_team_offer_accept',
    customerTeamPaymentInitiate: 'customer_team_payment_initiate',
    teamAssignmentAccept: 'team_assignment_accept',
    teamLeaderReview: 'team_leader_review',
    teamCreate: 'team_create',
    teamMembershipJoin: 'team_membership_join',
    teamLeadershipTransfer: 'team_leadership_transfer',
    /** Phase 08 — corporate workspace. */
    corporateOnboard: 'corporate_onboard',
    corporateRequestCreate: 'corporate_request_create',
    corporateApprove: 'corporate_approve',
    corporateOfferAccept: 'corporate_offer_accept',
    corporatePayment: 'corporate_payment',
    corporateRecurringPlan: 'corporate_recurring_plan',
    corporateFinalDelivery: 'corporate_final_delivery',
    /** Phase 09 — pest / periodic regulated services. */
    pestProviderActivate: 'pest_provider_activate',
    pestRequestAccept: 'pest_request_accept',
    pestApplicationReport: 'pest_application_report',
    periodicPlanCreate: 'periodic_plan_create',
    periodicVisitReport: 'periodic_visit_report',
};
const MATRIX = {
    [exports.LegalProtectedAction.customerRequestSubmit]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'service_request_summary',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerOfferAccept]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'accepted_offer_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerPaymentInitiate]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'payment_terms',
            'direct_service_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerDiscoveryPayment]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'payment_terms',
            'discovery_service_agreement',
            'service_request_summary',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.providerOfferSubmit]: {
        requiredDocumentTypes: ['provider_framework_agreement', 'offer_record'],
        blocking: true,
    },
    [exports.LegalProtectedAction.discoveryAccept]: {
        requiredDocumentTypes: [
            'discovery_operator_framework_agreement',
            'discovery_service_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.discoveryReportSubmit]: {
        requiredDocumentTypes: [
            'discovery_operator_framework_agreement',
            'discovery_service_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerFinalDelivery]: {
        requiredDocumentTypes: [
            'otp_acceptance_record',
            'final_delivery_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamOfferSubmit]: {
        requiredDocumentTypes: [
            'team_owner_framework_agreement',
            'team_project_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerTeamOfferAccept]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'team_offer_record',
            'team_project_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.customerTeamPaymentInitiate]: {
        requiredDocumentTypes: [
            'customer_framework_agreement',
            'payment_terms',
            'team_project_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamAssignmentAccept]: {
        requiredDocumentTypes: [
            'team_member_framework_agreement',
            'confirmed_roster_acceptance',
            'work_order',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamLeaderReview]: {
        requiredDocumentTypes: [
            'team_owner_framework_agreement',
            'final_delivery_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamCreate]: {
        requiredDocumentTypes: ['team_owner_framework_agreement'],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamMembershipJoin]: {
        requiredDocumentTypes: [
            'team_member_framework_agreement',
            'multi_team_membership_agreement',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.teamLeadershipTransfer]: {
        requiredDocumentTypes: ['team_owner_framework_agreement'],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateOnboard]: {
        requiredDocumentTypes: [
            'platform_membership_agreement',
            'corporate_customer_agreement',
            'corporate_authorized_user_agreement',
            'trust_and_safety_policy',
            'complaint_and_appeal_policy',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateRequestCreate]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'service_request_summary',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateApprove]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'corporate_approval_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateOfferAccept]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'accepted_offer_record',
            'corporate_approval_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporatePayment]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'payment_terms',
            'corporate_approval_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateRecurringPlan]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'corporate_recurring_plan',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.corporateFinalDelivery]: {
        requiredDocumentTypes: [
            'corporate_customer_agreement',
            'final_delivery_record',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.pestProviderActivate]: {
        requiredDocumentTypes: [
            'provider_framework_agreement',
            'pest_provider_agreement',
            'trust_and_safety_policy',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.pestRequestAccept]: {
        requiredDocumentTypes: [
            'pest_customer_safety_notice',
            'service_request_summary',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.pestApplicationReport]: {
        requiredDocumentTypes: [
            'pest_provider_agreement',
            'pest_application_report',
        ],
        blocking: true,
    },
    [exports.LegalProtectedAction.periodicPlanCreate]: {
        requiredDocumentTypes: ['periodic_maintenance_plan'],
        blocking: true,
    },
    [exports.LegalProtectedAction.periodicVisitReport]: {
        requiredDocumentTypes: ['periodic_visit_report'],
        blocking: true,
    },
};
function scopeFieldValue(acceptance, field) {
    if (field === 'jobId' || field === 'parentJobId') {
        return acceptance.projectId ?? acceptance.jobId ?? acceptance.parentJobId;
    }
    if (field === 'teamOfferId') {
        return acceptance.teamOfferId ?? acceptance.offerId;
    }
    return acceptance[field];
}
function scopeMatches(acceptance, scope) {
    if (!scope)
        return true;
    const transactionRootKeys = [
        'jobId',
        'projectId',
        'parentJobId',
        'paymentId',
        'discoveryRequestId',
        'discoveryId',
    ];
    const scopeRoots = new Set();
    const acceptanceRoots = new Set();
    for (const key of transactionRootKeys) {
        const expected = (scope[key] ?? '').toString().trim();
        if (expected)
            scopeRoots.add(expected);
        const actualRaw = scopeFieldValue(acceptance, key);
        if (actualRaw == null)
            continue;
        const actual = String(actualRaw).trim();
        if (actual)
            acceptanceRoots.add(actual);
    }
    if (scopeRoots.size > 0 && acceptanceRoots.size > 0) {
        let intersects = false;
        for (const root of scopeRoots) {
            if (acceptanceRoots.has(root)) {
                intersects = true;
                break;
            }
        }
        if (!intersects)
            return false;
    }
    for (const [field, expectedRaw] of Object.entries(scope)) {
        if (transactionRootKeys.includes(field))
            continue;
        const expected = (expectedRaw ?? '').toString().trim();
        if (!expected)
            continue;
        const actualRaw = scopeFieldValue(acceptance, field);
        if (actualRaw == null)
            continue;
        const actual = String(actualRaw).trim();
        if (actual && actual !== expected)
            return false;
    }
    return true;
}
function testRunMatches(acceptance, input) {
    if (input.isTestData !== true)
        return true;
    const expected = String(input.testRunId ?? '').trim();
    if (!expected)
        return true;
    const actual = String(acceptance.testRunId ?? '').trim();
    if (!actual)
        return true;
    return actual === expected;
}
function acceptanceMatches(acceptance, input) {
    return testRunMatches(acceptance, input) && scopeMatches(acceptance, input.scope);
}
function scopedAcceptanceQueries(uid, _type, scope, testRunId, isTestData) {
    const queries = [];
    const jobId = (scope?.jobId ?? '').toString().trim();
    const teamOfferId = (scope?.teamOfferId ?? '').toString().trim();
    const teamId = (scope?.teamId ?? '').toString().trim();
    const runId = (testRunId ?? '').toString().trim();
    if (isTestData === true && runId) {
        queries.push({ field: 'testRunId', value: runId });
    }
    if (jobId)
        queries.push({ field: 'projectId', value: jobId });
    if (teamOfferId) {
        queries.push({ field: 'offerId', value: teamOfferId });
        queries.push({ field: 'teamOfferId', value: teamOfferId });
    }
    if (teamId)
        queries.push({ field: 'teamId', value: teamId });
    return queries;
}
/**
 * Reads legalAcceptances for uid and throws if matrix requirements are unmet.
 */
async function collectAcceptedDocumentTypes(input, row) {
    const uid = input.uid.trim();
    const accepted = new Set();
    const snap = await db()
        .collection('legalAcceptances')
        .where('userId', '==', uid)
        .where('acceptanceStatus', '==', 'accepted')
        .limit(250)
        .get();
    for (const doc of snap.docs) {
        const data = doc.data();
        if (!acceptanceMatches(data, input))
            continue;
        const type = String(data.documentType ?? '').trim();
        if (type)
            accepted.add(type);
    }
    const initiallyMissing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
    for (const type of initiallyMissing) {
        let found = false;
        for (const scoped of scopedAcceptanceQueries(uid, type, input.scope, input.testRunId, input.isTestData === true)) {
            const scopedSnap = await db()
                .collection('legalAcceptances')
                .where('userId', '==', uid)
                .where('documentType', '==', type)
                .where('acceptanceStatus', '==', 'accepted')
                .where(scoped.field, '==', scoped.value)
                .limit(20)
                .get();
            for (const doc of scopedSnap.docs) {
                const data = doc.data();
                if (!acceptanceMatches(data, input))
                    continue;
                accepted.add(type);
                found = true;
                break;
            }
            if (found)
                break;
        }
        if (found)
            continue;
        const typed = await db()
            .collection('legalAcceptances')
            .where('userId', '==', uid)
            .where('documentType', '==', type)
            .where('acceptanceStatus', '==', 'accepted')
            .limit(80)
            .get();
        for (const doc of typed.docs) {
            const data = doc.data();
            if (!acceptanceMatches(data, input))
                continue;
            accepted.add(type);
            break;
        }
    }
    return accepted;
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function assertLegalRequirements(input) {
    const uid = (input.uid ?? '').trim();
    const actionKey = (input.actionKey ?? '').trim();
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Oturum gerekli.');
    }
    const row = MATRIX[actionKey];
    if (!row) {
        // Unknown action keys are not enforced here (client matrix may be wider).
        return { ok: true, actionKey, acceptedDocumentTypes: [] };
    }
    if (!row.blocking) {
        return { ok: true, actionKey, acceptedDocumentTypes: [] };
    }
    const attempts = input.isTestData === true ? 3 : 1;
    let accepted = new Set();
    for (let attempt = 0; attempt < attempts; attempt++) {
        accepted = await collectAcceptedDocumentTypes(input, row);
        const missing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
        if (missing.length === 0)
            break;
        if (attempt < attempts - 1) {
            await sleep(1200);
        }
    }
    const missing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
    if (missing.length > 0) {
        throw new https_1.HttpsError('failed-precondition', `LEGAL_ACCEPTANCE_REQUIRED: Eksik belgeler: ${missing.join(', ')}. ` +
            'İşleme devam etmek için sözleşmeleri inceleyip kabul edin.', {
            code: 'LEGAL_ACCEPTANCE_REQUIRED',
            actionKey,
            missingDocumentTypes: missing,
            isTestData: input.isTestData === true,
        });
    }
    return {
        ok: true,
        actionKey,
        acceptedDocumentTypes: [...accepted],
    };
}
/** Pure helpers for unit tests. */
exports.__assertLegalTestHelpers = {
    MATRIX,
    LegalProtectedAction: exports.LegalProtectedAction,
    scopeFieldValue,
    scopeMatches,
    testRunMatches,
    acceptanceMatches,
    scopedAcceptanceQueries,
};
