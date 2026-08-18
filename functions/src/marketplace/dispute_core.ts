/**
 * Phase 16 — warranty, damage, dispute pure logic (testable).
 */

export type Environment = 'sandbox' | 'live';

export type WarrantyState =
  | 'not_applicable'
  | 'active'
  | 'claim_open'
  | 'under_review'
  | 'correction_required'
  | 'resolved'
  | 'expired'
  | 'voided';

export type DisputeStatus =
  | 'opened'
  | 'triage'
  | 'waiting_for_customer'
  | 'waiting_for_provider'
  | 'evidence_review'
  | 'expert_review'
  | 'correction_offered'
  | 'correction_scheduled'
  | 'correction_in_progress'
  | 'awaiting_confirmation'
  | 'decision_pending'
  | 'resolved'
  | 'closed'
  | 'reopened';

export type DisputePriority = 'low' | 'normal' | 'high' | 'urgent' | 'critical';

export type FaultOutcome =
  | 'provider_fault'
  | 'customer_fault'
  | 'shared_fault'
  | 'no_fault'
  | 'insufficient_evidence'
  | 'service_scope_excluded'
  | 'goodwill_resolution';

export type ResolutionCode =
  | 'correction_approved'
  | 'correction_completed'
  | 'partial_refund_approved'
  | 'full_refund_approved'
  | 'compensation_approved'
  | 'claim_rejected'
  | 'no_action_required'
  | 'warning_issued'
  | 'provider_retraining_required'
  | 'provider_restriction_required'
  | 'customer_guidance_given';

export type IssueType =
  | 'incomplete_work'
  | 'poor_quality'
  | 'recurring_problem'
  | 'property_damage'
  | 'missing_item'
  | 'wrong_material'
  | 'missing_equipment'
  | 'overcharge_question'
  | 'provider_behavior'
  | 'safety_incident'
  | 'other';

export type RequestedResolution =
  | 'correction'
  | 'partial_refund'
  | 'full_refund'
  | 'damage_compensation'
  | 'provider_callback'
  | 'investigation_only';

export type DamageSeverity = 'minor' | 'moderate' | 'major' | 'critical';

export type CorrectionJobStatus =
  | 'proposed'
  | 'accepted'
  | 'scheduled'
  | 'in_progress'
  | 'quality_review'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ReleaseHoldReason =
  | 'open_damage_review'
  | 'critical_safety_incident'
  | 'unresolved_provider_fault_dispute'
  | 'correction_not_completed'
  | 'suspected_fraud'
  | 'finance_review';

export type WarrantyPolicy = {
  warrantyDays: number;
  maxClaimWindowDays: number;
  coveredIssues: string[];
  excludedIssues: string[];
  highValueReviewThresholdMinor: number;
  requiresDamageReview: boolean;
};

export const DEFAULT_WARRANTY_POLICY: WarrantyPolicy = {
  warrantyDays: 30,
  maxClaimWindowDays: 45,
  coveredIssues: [
    'incomplete_work',
    'poor_quality',
    'recurring_problem',
    'property_damage',
    'missing_item',
    'wrong_material',
    'missing_equipment',
  ],
  excludedIssues: ['overcharge_question', 'provider_behavior'],
  highValueReviewThresholdMinor: 500_000,
  requiresDamageReview: true,
};

export const DISPUTE_STATUS_TRANSITIONS: Record<DisputeStatus, DisputeStatus[]> = {
  opened: ['triage', 'waiting_for_customer', 'waiting_for_provider', 'evidence_review'],
  triage: ['waiting_for_customer', 'waiting_for_provider', 'evidence_review', 'decision_pending'],
  waiting_for_customer: ['waiting_for_provider', 'evidence_review', 'decision_pending'],
  waiting_for_provider: ['waiting_for_customer', 'evidence_review', 'decision_pending'],
  evidence_review: ['expert_review', 'correction_offered', 'decision_pending'],
  expert_review: ['correction_offered', 'decision_pending'],
  correction_offered: ['correction_scheduled', 'decision_pending'],
  correction_scheduled: ['correction_in_progress', 'decision_pending'],
  correction_in_progress: ['awaiting_confirmation', 'decision_pending'],
  awaiting_confirmation: ['resolved', 'decision_pending', 'reopened'],
  decision_pending: ['resolved', 'correction_offered'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['triage', 'evidence_review', 'decision_pending'],
};

export const PRIVATE_DENY = new Set([
  'iban',
  'taxNumber',
  'identityNumber',
  'homeAddress',
  'subMerchantKey',
  'fullAddress',
  'addressLine',
  'exactAddress',
  'internalNotes',
  'fraudFlags',
  'trustScore',
  'riskLevel',
]);

export function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function isJobValidlyClosed(job: Record<string, unknown>): boolean {
  const status = text(job.status);
  return job.completedAt != null || status === 'completed';
}

export function computeWarrantyStartAt(job: Record<string, unknown>): Date | null {
  const raw = job.completedAt ?? job.closedAt ?? job.otpConfirmedAt;
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  const parsed = new Date(String(raw));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function computeWarrantyState(params: {
  job: Record<string, unknown>;
  policy?: WarrantyPolicy;
  hasOpenClaim?: boolean;
  underReview?: boolean;
  resolved?: boolean;
  voided?: boolean;
  now?: Date;
}): { state: WarrantyState; expiresAt: Date | null; withinClaimWindow: boolean } {
  const policy = params.policy ?? DEFAULT_WARRANTY_POLICY;
  const now = params.now ?? new Date();
  if (params.voided) return { state: 'voided', expiresAt: null, withinClaimWindow: false };
  if (!isJobValidlyClosed(params.job)) {
    return { state: 'not_applicable', expiresAt: null, withinClaimWindow: false };
  }
  const start = computeWarrantyStartAt(params.job);
  if (!start) return { state: 'not_applicable', expiresAt: null, withinClaimWindow: false };
  const expiresAt = new Date(start.getTime() + policy.warrantyDays * 86_400_000);
  const claimWindowEnd = new Date(start.getTime() + policy.maxClaimWindowDays * 86_400_000);
  const withinClaimWindow = now <= claimWindowEnd;
  if (params.resolved) return { state: 'resolved', expiresAt, withinClaimWindow };
  if (params.underReview) return { state: 'under_review', expiresAt, withinClaimWindow };
  if (params.hasOpenClaim) return { state: 'claim_open', expiresAt, withinClaimWindow };
  if (now > expiresAt) return { state: 'expired', expiresAt, withinClaimWindow };
  return { state: 'active', expiresAt, withinClaimWindow };
}

export function isIssueCovered(issueType: string, policy: WarrantyPolicy = DEFAULT_WARRANTY_POLICY): boolean {
  return policy.coveredIssues.includes(issueType);
}

export function canTransitionDisputeStatus(from: DisputeStatus, to: DisputeStatus): boolean {
  if (from === to) return true;
  return (DISPUTE_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function duplicateClaimKey(jobId: string, customerId: string, issueType: string): string {
  return `${jobId}:${customerId}:${issueType}`;
}

export function trustEventForDecision(outcome: FaultOutcome, resolution: ResolutionCode): string | null {
  if (resolution === 'claim_rejected') return 'complaint_rejected';
  if (resolution === 'correction_completed') return 'correction_resolved_clean';
  if (resolution === 'correction_approved') return null;
  if (outcome === 'provider_fault') return 'complaint_upheld';
  if (outcome === 'customer_fault') return 'complaint_rejected';
  if (outcome === 'no_fault' || outcome === 'insufficient_evidence') return 'complaint_rejected';
  if (outcome === 'shared_fault') return 'dispute_resolved_neutral';
  if (outcome === 'goodwill_resolution') return 'dispute_resolved_neutral';
  return null;
}

export function shouldRecordTrustOnOpenAllegation(): boolean {
  return false;
}

export function requiresManualDecisionForSeverity(severity: DamageSeverity): boolean {
  return severity === 'major' || severity === 'critical';
}

export function requiresSupervisorForRefund(amountMinor: number, thresholdMinor: number): boolean {
  return amountMinor >= thresholdMinor;
}

export function sanitizeDisputeProjection(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (PRIVATE_DENY.has(key)) continue;
    out[key] = value;
  }
  return out;
}

export function customerDisputeBadges(status: DisputeStatus): string[] {
  return switchStatusBadge(status);
}

function switchStatusBadge(status: DisputeStatus): string[] {
  switch (status) {
    case 'opened':
    case 'triage':
      return ['Talebiniz alındı'];
    case 'waiting_for_customer':
      return ['Sizden bilgi bekleniyor'];
    case 'waiting_for_provider':
      return ['Usta yanıtı bekleniyor'];
    case 'evidence_review':
    case 'expert_review':
      return ['İnceleme devam ediyor'];
    case 'correction_offered':
    case 'correction_scheduled':
      return ['Ücretsiz düzeltme planlanıyor'];
    case 'correction_in_progress':
      return ['Düzeltme devam ediyor'];
    case 'awaiting_confirmation':
      return ['Onayınız bekleniyor'];
    case 'decision_pending':
      return ['Karar aşamasında'];
    case 'resolved':
      return ['Çözüldü'];
    case 'closed':
      return ['Kapatıldı'];
    case 'reopened':
      return ['Yeniden inceleniyor'];
    default:
      return ['İşlemde'];
  }
}

export function providerSafeMessage(status: DisputeStatus): string {
  switch (status) {
    case 'waiting_for_provider':
      return 'Bir müşteri talebi için yanıtınız bekleniyor.';
    case 'correction_scheduled':
      return 'Ücretsiz düzeltme randevusu planlandı.';
    case 'correction_in_progress':
      return 'Düzeltme işi devam ediyor.';
    default:
      return 'Açık bir talep üzerinde çalışılıyor.';
  }
}
