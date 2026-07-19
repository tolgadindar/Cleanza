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

function scopeMatches(
  acceptance: Record<string, unknown>,
  scope: Record<string, string | null | undefined> | undefined,
): boolean {
  if (!scope) return true;
  for (const [field, expectedRaw] of Object.entries(scope)) {
    const expected = (expectedRaw ?? '').toString().trim();
    if (!expected) continue;
    const key = field === 'jobId' ? 'projectId' : field;
    const actualRaw = acceptance[key] ?? acceptance[field];
    if (actualRaw == null) continue;
    const actual = String(actualRaw).trim();
    if (actual && actual !== expected) return false;
  }
  return true;
}

/**
 * Reads legalAcceptances for uid and throws if matrix requirements are unmet.
 */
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

  const snap = await db()
    .collection('legalAcceptances')
    .where('userId', '==', uid)
    .where('acceptanceStatus', '==', 'accepted')
    .limit(250)
    .get();

  const accepted = new Set<string>();
  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (!scopeMatches(data, input.scope)) continue;
    const type = String(data.documentType ?? '').trim();
    if (type) accepted.add(type);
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
  scopeMatches,
};
