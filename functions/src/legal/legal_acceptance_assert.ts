/**
 * Server-side legal acceptance assert — mirrors Flutter LegalAcceptanceMatrix
 * for acceptOfferForJob / markMockPaymentReceived (and related write authorities).
 *
 * Never invents acceptances. Missing acceptance → failed-precondition.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

/** Stable action keys (keep in sync with lib/core/legal/legal_acceptance_matrix.dart). */
export const LegalProtectedAction = {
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
} as const;

type ActionKey = (typeof LegalProtectedAction)[keyof typeof LegalProtectedAction];

const MATRIX: Record<
  ActionKey,
  { requiredDocumentTypes: string[]; blocking: boolean }
> = {
  [LegalProtectedAction.customerRequestSubmit]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'service_request_summary',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerOfferAccept]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'accepted_offer_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerPaymentInitiate]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'payment_terms',
      'direct_service_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerDiscoveryPayment]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'payment_terms',
      'discovery_service_agreement',
      'service_request_summary',
    ],
    blocking: true,
  },
  [LegalProtectedAction.providerOfferSubmit]: {
    requiredDocumentTypes: ['provider_framework_agreement', 'offer_record'],
    blocking: true,
  },
  [LegalProtectedAction.discoveryAccept]: {
    requiredDocumentTypes: [
      'discovery_operator_framework_agreement',
      'discovery_service_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.discoveryReportSubmit]: {
    requiredDocumentTypes: [
      'discovery_operator_framework_agreement',
      'discovery_service_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerFinalDelivery]: {
    requiredDocumentTypes: [
      'otp_acceptance_record',
      'final_delivery_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.teamOfferSubmit]: {
    requiredDocumentTypes: [
      'team_owner_framework_agreement',
      'team_project_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerTeamOfferAccept]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'team_offer_record',
      'team_project_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.customerTeamPaymentInitiate]: {
    requiredDocumentTypes: [
      'customer_framework_agreement',
      'payment_terms',
      'team_project_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.teamAssignmentAccept]: {
    requiredDocumentTypes: [
      'team_member_framework_agreement',
      'confirmed_roster_acceptance',
      'work_order',
    ],
    blocking: true,
  },
  [LegalProtectedAction.teamLeaderReview]: {
    requiredDocumentTypes: [
      'team_owner_framework_agreement',
      'final_delivery_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.teamCreate]: {
    requiredDocumentTypes: ['team_owner_framework_agreement'],
    blocking: true,
  },
  [LegalProtectedAction.teamMembershipJoin]: {
    requiredDocumentTypes: [
      'team_member_framework_agreement',
      'multi_team_membership_agreement',
    ],
    blocking: true,
  },
  [LegalProtectedAction.teamLeadershipTransfer]: {
    requiredDocumentTypes: ['team_owner_framework_agreement'],
    blocking: true,
  },
  [LegalProtectedAction.corporateOnboard]: {
    requiredDocumentTypes: [
      'platform_membership_agreement',
      'corporate_customer_agreement',
      'corporate_authorized_user_agreement',
      'trust_and_safety_policy',
      'complaint_and_appeal_policy',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporateRequestCreate]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'service_request_summary',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporateApprove]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'corporate_approval_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporateOfferAccept]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'accepted_offer_record',
      'corporate_approval_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporatePayment]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'payment_terms',
      'corporate_approval_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporateRecurringPlan]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'corporate_recurring_plan',
    ],
    blocking: true,
  },
  [LegalProtectedAction.corporateFinalDelivery]: {
    requiredDocumentTypes: [
      'corporate_customer_agreement',
      'final_delivery_record',
    ],
    blocking: true,
  },
  [LegalProtectedAction.pestProviderActivate]: {
    requiredDocumentTypes: [
      'provider_framework_agreement',
      'pest_provider_agreement',
      'trust_and_safety_policy',
    ],
    blocking: true,
  },
  [LegalProtectedAction.pestRequestAccept]: {
    requiredDocumentTypes: [
      'pest_customer_safety_notice',
      'service_request_summary',
    ],
    blocking: true,
  },
  [LegalProtectedAction.pestApplicationReport]: {
    requiredDocumentTypes: [
      'pest_provider_agreement',
      'pest_application_report',
    ],
    blocking: true,
  },
  [LegalProtectedAction.periodicPlanCreate]: {
    requiredDocumentTypes: ['periodic_maintenance_plan'],
    blocking: true,
  },
  [LegalProtectedAction.periodicVisitReport]: {
    requiredDocumentTypes: ['periodic_visit_report'],
    blocking: true,
  },
};

export interface AssertLegalRequirementsInput {
  uid: string;
  actionKey: string;
  isTestData?: boolean;
  /** Optional Super Test run id (accepted for call-site compatibility). */
  testRunId?: string;
  scope?: Record<string, string | null | undefined>;
}

export interface AssertLegalRequirementsResult {
  ok: true;
  actionKey: string;
  acceptedDocumentTypes: string[];
}

function scopeFieldValue(
  acceptance: Record<string, unknown>,
  field: string,
): unknown {
  if (field === 'jobId' || field === 'parentJobId') {
    return acceptance.projectId ?? acceptance.jobId ?? acceptance.parentJobId;
  }
  if (field === 'teamOfferId') {
    return acceptance.teamOfferId ?? acceptance.offerId;
  }
  return acceptance[field];
}

function scopeMatches(
  acceptance: Record<string, unknown>,
  scope: Record<string, string | null | undefined> | undefined,
): boolean {
  if (!scope) return true;

  const transactionRootKeys = [
    'jobId',
    'projectId',
    'parentJobId',
    'paymentId',
    'discoveryRequestId',
    'discoveryId',
  ];
  const scopeRoots = new Set<string>();
  const acceptanceRoots = new Set<string>();
  for (const key of transactionRootKeys) {
    const expected = (scope[key] ?? '').toString().trim();
    if (expected) scopeRoots.add(expected);
    const actualRaw = scopeFieldValue(acceptance, key);
    if (actualRaw == null) continue;
    const actual = String(actualRaw).trim();
    if (actual) acceptanceRoots.add(actual);
  }
  if (scopeRoots.size > 0 && acceptanceRoots.size > 0) {
    let intersects = false;
    for (const root of scopeRoots) {
      if (acceptanceRoots.has(root)) {
        intersects = true;
        break;
      }
    }
    if (!intersects) return false;
  }

  for (const [field, expectedRaw] of Object.entries(scope)) {
    if (transactionRootKeys.includes(field)) continue;
    const expected = (expectedRaw ?? '').toString().trim();
    if (!expected) continue;
    const actualRaw = scopeFieldValue(acceptance, field);
    if (actualRaw == null) continue;
    const actual = String(actualRaw).trim();
    if (actual && actual !== expected) return false;
  }
  return true;
}

function testRunMatches(
  acceptance: Record<string, unknown>,
  input: AssertLegalRequirementsInput,
): boolean {
  if (input.isTestData !== true) return true;
  const expected = String(input.testRunId ?? '').trim();
  if (!expected) return true;
  const actual = String(acceptance.testRunId ?? '').trim();
  if (!actual) return true;
  return actual === expected;
}

function acceptanceMatches(
  acceptance: Record<string, unknown>,
  input: AssertLegalRequirementsInput,
): boolean {
  return testRunMatches(acceptance, input) && scopeMatches(acceptance, input.scope);
}

function scopedAcceptanceQueries(
  uid: string,
  _type: string,
  scope: Record<string, string | null | undefined> | undefined,
  testRunId?: string,
  isTestData?: boolean,
): Array<{
  field: string;
  value: string;
}> {
  const queries: Array<{ field: string; value: string }> = [];
  const jobId = (scope?.jobId ?? '').toString().trim();
  const teamOfferId = (scope?.teamOfferId ?? '').toString().trim();
  const teamId = (scope?.teamId ?? '').toString().trim();
  const runId = (testRunId ?? '').toString().trim();
  if (isTestData === true && runId) {
    queries.push({ field: 'testRunId', value: runId });
  }
  if (jobId) queries.push({ field: 'projectId', value: jobId });
  if (teamOfferId) {
    queries.push({ field: 'offerId', value: teamOfferId });
    queries.push({ field: 'teamOfferId', value: teamOfferId });
  }
  if (teamId) queries.push({ field: 'teamId', value: teamId });
  return queries;
}

/**
 * Reads legalAcceptances for uid and throws if matrix requirements are unmet.
 */
async function collectAcceptedDocumentTypes(
  input: AssertLegalRequirementsInput,
  row: { requiredDocumentTypes: string[] },
): Promise<Set<string>> {
  const uid = input.uid.trim();
  const accepted = new Set<string>();

  const snap = await db()
    .collection('legalAcceptances')
    .where('userId', '==', uid)
    .where('acceptanceStatus', '==', 'accepted')
    .limit(250)
    .get();

  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (!acceptanceMatches(data, input)) continue;
    const type = String(data.documentType ?? '').trim();
    if (type) accepted.add(type);
  }

  const initiallyMissing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
  for (const type of initiallyMissing) {
    let found = false;
    for (const scoped of scopedAcceptanceQueries(
      uid,
      type,
      input.scope,
      input.testRunId,
      input.isTestData === true,
    )) {
      const scopedSnap = await db()
        .collection('legalAcceptances')
        .where('userId', '==', uid)
        .where('documentType', '==', type)
        .where('acceptanceStatus', '==', 'accepted')
        .where(scoped.field, '==', scoped.value)
        .limit(20)
        .get();
      for (const doc of scopedSnap.docs) {
        const data = doc.data() as Record<string, unknown>;
        if (!acceptanceMatches(data, input)) continue;
        accepted.add(type);
        found = true;
        break;
      }
      if (found) break;
    }
    if (found) continue;

    const typed = await db()
      .collection('legalAcceptances')
      .where('userId', '==', uid)
      .where('documentType', '==', type)
      .where('acceptanceStatus', '==', 'accepted')
      .limit(80)
      .get();
    for (const doc of typed.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (!acceptanceMatches(data, input)) continue;
      accepted.add(type);
      break;
    }
  }

  return accepted;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function assertLegalRequirements(
  input: AssertLegalRequirementsInput,
): Promise<AssertLegalRequirementsResult> {
  const uid = (input.uid ?? '').trim();
  const actionKey = (input.actionKey ?? '').trim();
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Oturum gerekli.');
  }
  const row = MATRIX[actionKey as ActionKey];
  if (!row) {
    // Unknown action keys are not enforced here (client matrix may be wider).
    return { ok: true, actionKey, acceptedDocumentTypes: [] };
  }
  if (!row.blocking) {
    return { ok: true, actionKey, acceptedDocumentTypes: [] };
  }

  const attempts = input.isTestData === true ? 3 : 1;
  let accepted = new Set<string>();
  for (let attempt = 0; attempt < attempts; attempt++) {
    accepted = await collectAcceptedDocumentTypes(input, row);
    const missing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
    if (missing.length === 0) break;
    if (attempt < attempts - 1) {
      await sleep(1200);
    }
  }

  const missing = row.requiredDocumentTypes.filter((t) => !accepted.has(t));
  if (missing.length > 0) {
    throw new HttpsError(
      'failed-precondition',
      `LEGAL_ACCEPTANCE_REQUIRED: Eksik belgeler: ${missing.join(', ')}. ` +
        'İşleme devam etmek için sözleşmeleri inceleyip kabul edin.',
      {
        code: 'LEGAL_ACCEPTANCE_REQUIRED',
        actionKey,
        missingDocumentTypes: missing,
        isTestData: input.isTestData === true,
      },
    );
  }

  return {
    ok: true,
    actionKey,
    acceptedDocumentTypes: [...accepted],
  };
}

/** Pure helpers for unit tests. */
export const __assertLegalTestHelpers = {
  MATRIX,
  LegalProtectedAction,
  scopeFieldValue,
  scopeMatches,
  testRunMatches,
  acceptanceMatches,
  scopedAcceptanceQueries,
};
