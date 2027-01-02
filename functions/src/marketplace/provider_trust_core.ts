/**
 * Phase 15 — deterministic provider trust score model (pure, testable).
 */

export type TrustLevel = 'restricted' | 'probation' | 'standard' | 'trusted' | 'elite';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ProviderOperationalLevel = 'kademe_1' | 'kademe_2' | 'kademe_3';

export type TrustEventType =
  | 'job_completed_clean'
  | 'otp_closure_verified'
  | 'evidence_accepted'
  | 'evidence_rejected'
  | 'on_time_arrival'
  | 'late_arrival'
  | 'no_show'
  | 'provider_cancellation'
  | 'customer_cancellation'
  | 'system_cancellation'
  | 'correction_required'
  | 'correction_resolved_clean'
  | 'complaint_opened'
  | 'complaint_upheld'
  | 'complaint_rejected'
  | 'complaint_resolved_neutral'
  | 'dispute_provider_fault'
  | 'dispute_resolved_neutral'
  | 'customer_rating_verified'
  | 'suspicious_rating_flagged'
  | 'repeat_customer'
  | 'schedule_compliance'
  | 'schedule_violation'
  | 'academy_course_completed'
  | 'document_expired'
  | 'document_renewed'
  | 'certification_expired'
  | 'certification_revoked'
  | 'safety_incident'
  | 'fraud_signal'
  | 'manual_quality_action';

export type TrustEventInput = {
  eventType: TrustEventType;
  eventKey: string;
  occurredAt: Date;
  weight?: number;
  metadata?: Record<string, unknown>;
  excludeFromScore?: boolean;
  riskOverride?: RiskLevel;
};

export type TrustProfileMetrics = {
  completedJobCount: number;
  cleanCompletedJobCount: number;
  cancellationRate: number;
  providerCancellationRate: number;
  lateArrivalRate: number;
  complaintRate: number;
  disputeRate: number;
  correctionRate: number;
  evidenceAcceptanceRate: number;
  customerRatingAverage: number;
  customerRatingCount: number;
  repeatCustomerRate: number;
  responseReliability: number;
  scheduleReliability: number;
  academyCompletionRate: number;
};

export type TrustFactorGroup = {
  key: string;
  label: string;
  impact: number;
  direction: 'positive' | 'negative' | 'neutral';
};

const EVENT_SCORE_DELTA: Partial<Record<TrustEventType, number>> = {
  job_completed_clean: 2.5,
  otp_closure_verified: 1.5,
  evidence_accepted: 1.2,
  evidence_rejected: -4,
  on_time_arrival: 1,
  late_arrival: -3,
  no_show: -12,
  provider_cancellation: -5,
  customer_cancellation: 0,
  system_cancellation: 0,
  correction_required: -2.5,
  correction_resolved_clean: 0.5,
  complaint_opened: -1,
  complaint_upheld: -7,
  complaint_rejected: 0.5,
  complaint_resolved_neutral: 0,
  dispute_provider_fault: -8,
  dispute_resolved_neutral: 0,
  customer_rating_verified: 0,
  suspicious_rating_flagged: 0,
  repeat_customer: 1.5,
  schedule_compliance: 1,
  schedule_violation: -3,
  academy_course_completed: 2,
  document_expired: -4,
  document_renewed: 1,
  certification_expired: -3,
  certification_revoked: -6,
  safety_incident: -20,
  fraud_signal: -25,
  manual_quality_action: 0,
};

const MIN_SAMPLE_JOBS = 5;
const BASE_NEW_PROVIDER_SCORE = 48;

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score * 10) / 10));
}

function recencyWeight(occurredAt: Date, now: Date): number {
  const ageDays = Math.max(0, (now.getTime() - occurredAt.getTime()) / 86_400_000);
  if (ageDays <= 30) return 1;
  if (ageDays <= 90) return 0.75;
  if (ageDays <= 180) return 0.5;
  return 0.35;
}

export function trustLevelFromScore(score: number): TrustLevel {
  if (score < 30) return 'restricted';
  if (score < 50) return 'probation';
  if (score < 70) return 'standard';
  if (score < 85) return 'trusted';
  return 'elite';
}

export function riskLevelFromScore(
  score: number,
  flags: { criticalOverride?: boolean; highRiskSignals?: number },
): RiskLevel {
  if (flags.criticalOverride) return 'critical';
  if (score < 30 || (flags.highRiskSignals ?? 0) >= 3) return 'critical';
  if (score < 50 || (flags.highRiskSignals ?? 0) >= 2) return 'high';
  if (score < 70 || (flags.highRiskSignals ?? 0) >= 1) return 'medium';
  return 'low';
}

export function ratingEventDelta(metadata?: Record<string, unknown>): number {
  const rating = Number(metadata?.rating ?? 0);
  if (!Number.isFinite(rating) || rating < 1) return 0;
  if (rating >= 4.5) return 2;
  if (rating >= 4) return 1.2;
  if (rating >= 3) return 0;
  if (rating >= 2) return -1.5;
  return -3;
}

export function dedupeEvents(events: TrustEventInput[]): TrustEventInput[] {
  const seen = new Set<string>();
  const out: TrustEventInput[] = [];
  for (const event of [...events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())) {
    const key = String(event.eventKey || `${event.eventType}:${event.occurredAt.toISOString()}`);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...event, eventKey: key });
  }
  return out;
}

export function calculateTrustScore(
  events: TrustEventInput[],
  now = new Date(),
): {
  trustScore: number;
  trustLevel: TrustLevel;
  riskLevel: RiskLevel;
  factorGroups: TrustFactorGroup[];
  metrics: TrustProfileMetrics;
  minimumSampleApplied: boolean;
} {
  const unique = dedupeEvents(events);
  let score = BASE_NEW_PROVIDER_SCORE;
  const groups: Record<string, number> = {
    completions: 0,
    quality: 0,
    punctuality: 0,
    complaints: 0,
    evidence: 0,
    academy: 0,
    compliance: 0,
    safety: 0,
  };

  let completedJobs = 0;
  let cleanJobs = 0;
  let providerCancels = 0;
  let customerCancels = 0;
  let systemCancels = 0;
  let lateArrivals = 0;
  let onTimeArrivals = 0;
  let complaints = 0;
  let upheldComplaints = 0;
  let disputes = 0;
  let corrections = 0;
  let evidenceAccepted = 0;
  let evidenceRejected = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let repeatCustomers = 0;
  let scheduleOk = 0;
  let scheduleBad = 0;
  let academyDone = 0;
  let academyTotal = 0;
  let criticalOverride = false;
  let highRiskSignals = 0;

  for (const event of unique) {
    if (event.excludeFromScore) continue;
    const w = recencyWeight(event.occurredAt, now) * (Number(event.weight ?? 1) || 1);
    let delta = EVENT_SCORE_DELTA[event.eventType] ?? 0;
    if (event.eventType === 'customer_rating_verified') {
      delta = ratingEventDelta(event.metadata);
      const rating = Number(event.metadata?.rating ?? 0);
      if (rating > 0) {
        ratingSum += rating;
        ratingCount += 1;
      }
    }
    if (event.eventType === 'job_completed_clean') {
      completedJobs += 1;
      cleanJobs += 1;
      groups.completions += delta * w;
    } else if (event.eventType === 'provider_cancellation') {
      providerCancels += 1;
      completedJobs += 1;
      groups.quality += delta * w;
    } else if (event.eventType === 'customer_cancellation') {
      customerCancels += 1;
      completedJobs += 1;
    } else if (event.eventType === 'system_cancellation') {
      systemCancels += 1;
      completedJobs += 1;
    } else if (event.eventType === 'late_arrival') {
      lateArrivals += 1;
      groups.punctuality += delta * w;
    } else if (event.eventType === 'on_time_arrival') {
      onTimeArrivals += 1;
      groups.punctuality += delta * w;
    } else if (event.eventType === 'complaint_upheld' || event.eventType === 'complaint_opened') {
      complaints += 1;
      if (event.eventType === 'complaint_upheld') upheldComplaints += 1;
      groups.complaints += delta * w;
    } else if (event.eventType === 'dispute_provider_fault') {
      disputes += 1;
      groups.complaints += delta * w;
    } else if (event.eventType === 'correction_required') {
      corrections += 1;
      groups.quality += delta * w;
    } else if (event.eventType === 'evidence_accepted' || event.eventType === 'evidence_rejected') {
      if (event.eventType === 'evidence_accepted') evidenceAccepted += 1;
      else evidenceRejected += 1;
      groups.evidence += delta * w;
    } else if (event.eventType === 'academy_course_completed') {
      academyDone += 1;
      academyTotal += 1;
      groups.academy += delta * w;
    } else if (event.eventType === 'schedule_compliance' || event.eventType === 'schedule_violation') {
      if (event.eventType === 'schedule_compliance') scheduleOk += 1;
      else scheduleBad += 1;
      groups.compliance += delta * w;
    } else if (event.eventType === 'safety_incident' || event.eventType === 'fraud_signal') {
      groups.safety += delta * w;
      highRiskSignals += 1;
      if (event.eventType === 'safety_incident' || event.eventType === 'fraud_signal') {
        criticalOverride = criticalOverride || event.eventType === 'fraud_signal';
      }
    } else if (event.eventType === 'repeat_customer') {
      repeatCustomers += 1;
      groups.completions += delta * w;
    } else {
      const bucket = ['document_expired', 'document_renewed', 'certification_expired', 'certification_revoked']
        .includes(event.eventType) ? 'compliance' : 'quality';
      groups[bucket] += delta * w;
    }
    score += delta * w;
    if (event.riskOverride === 'critical') criticalOverride = true;
  }

  const minimumSampleApplied = completedJobs < MIN_SAMPLE_JOBS;
  if (minimumSampleApplied) {
    score = Math.min(score, 62);
  }

  score = clampScore(score);
  const trustLevel = trustLevelFromScore(score);
  const riskLevel = riskLevelFromScore(score, { criticalOverride, highRiskSignals });

  const totalCancels = providerCancels + customerCancels + systemCancels;
  const metrics: TrustProfileMetrics = {
    completedJobCount: completedJobs,
    cleanCompletedJobCount: cleanJobs,
    cancellationRate: completedJobs > 0 ? totalCancels / completedJobs : 0,
    providerCancellationRate: completedJobs > 0 ? providerCancels / completedJobs : 0,
    lateArrivalRate: (lateArrivals + onTimeArrivals) > 0 ? lateArrivals / (lateArrivals + onTimeArrivals) : 0,
    complaintRate: completedJobs > 0 ? complaints / completedJobs : 0,
    disputeRate: completedJobs > 0 ? disputes / completedJobs : 0,
    correctionRate: completedJobs > 0 ? corrections / completedJobs : 0,
    evidenceAcceptanceRate: (evidenceAccepted + evidenceRejected) > 0
      ? evidenceAccepted / (evidenceAccepted + evidenceRejected)
      : 1,
    customerRatingAverage: ratingCount > 0 ? ratingSum / ratingCount : 0,
    customerRatingCount: ratingCount,
    repeatCustomerRate: completedJobs > 0 ? repeatCustomers / completedJobs : 0,
    responseReliability: 1,
    scheduleReliability: (scheduleOk + scheduleBad) > 0 ? scheduleOk / (scheduleOk + scheduleBad) : 1,
    academyCompletionRate: academyTotal > 0 ? academyDone / academyTotal : 0,
  };

  const factorGroups: TrustFactorGroup[] = Object.entries(groups)
    .filter(([, impact]) => Math.abs(impact) >= 0.1)
    .map(([key, impact]) => ({
      key,
      label: factorLabel(key),
      impact: Math.round(impact * 10) / 10,
      direction: impact > 0 ? 'positive' : impact < 0 ? 'negative' : 'neutral',
    }));

  return {
    trustScore: score,
    trustLevel,
    riskLevel,
    factorGroups,
    metrics,
    minimumSampleApplied,
  };
}

function factorLabel(key: string): string {
  const map: Record<string, string> = {
    completions: 'Tamamlanan işler',
    quality: 'İş kalitesi',
    punctuality: 'Zamanında varış',
    complaints: 'Şikâyet ve uyuşmazlık',
    evidence: 'Kanıt kalitesi',
    academy: 'Akademi',
    compliance: 'Belge ve uyum',
    safety: 'Güvenlik',
  };
  return map[key] ?? key;
}

export function operationalLevelFromProfile(
  trustScore: number,
  cleanRatio: number,
  completedJobs: number,
  academyRate: number,
): ProviderOperationalLevel {
  if (trustScore >= 80 && completedJobs >= 30 && cleanRatio >= 0.9 && academyRate >= 0.8) {
    return 'kademe_3';
  }
  if (trustScore >= 65 && completedJobs >= 10 && cleanRatio >= 0.8) {
    return 'kademe_2';
  }
  return 'kademe_1';
}

export function validateCustomerRatingAttempt(params: {
  jobStatus: string;
  jobCustomerId: string;
  raterId: string;
  providerIdOnJob: string;
  existingRatingKeys: string[];
  ratingKey: string;
}): { ok: true } | { ok: false; reason: string; suspicious?: boolean } {
  if (params.raterId === params.providerIdOnJob) {
    return { ok: false, reason: 'Usta kendi işini puanlayamaz.', suspicious: true };
  }
  if (params.raterId !== params.jobCustomerId) {
    return { ok: false, reason: 'Bu iş için puan veremezsiniz.' };
  }
  if (!['completed', 'closed'].includes(params.jobStatus)) {
    return { ok: false, reason: 'İş tamamlanmadan puan verilemez.' };
  }
  if (params.existingRatingKeys.includes(params.ratingKey)) {
    return { ok: false, reason: 'Bu iş için zaten puan verildi.' };
  }
  return { ok: true };
}

export function customerTrustBadges(profile: {
  trustLevel?: string;
  trustScore?: number;
  customerRatingAverage?: number;
  customerRatingCount?: number;
  documentsValid?: boolean;
  identityVerified?: boolean;
  academyCompletionRate?: number;
  completedJobCount?: number;
  ustaTier?: string;
}): string[] {
  const badges: string[] = [];
  if (profile.identityVerified === true) badges.push('Kimliği doğrulandı');
  if (profile.documentsValid === true) badges.push('Belgeleri kontrol edildi');
  if ((profile.academyCompletionRate ?? 0) >= 0.99) badges.push('Cleanza eğitimini tamamladı');
  // The badge itself is earned by finished jobs: usta_tier_core.ts.
  if (profile.ustaTier === 'rozetli') badges.push('Rozetli Usta');
  if (profile.ustaTier === 'cleanza_ustasi') badges.push('Cleanza Ustası');
  const count = Number(profile.customerRatingCount ?? 0);
  const avg = Number(profile.customerRatingAverage ?? 0);
  if (count >= 5 && avg >= 4.5) badges.push('Yüksek müşteri memnuniyeti');
  const jobs = Number(profile.completedJobCount ?? 0);
  if (jobs >= 10) badges.push(`${jobs}+ tamamlanan iş`);
  if (count >= 5 && avg > 0) badges.push(`${avg.toFixed(1)} ortalama puan`);
  return badges;
}
