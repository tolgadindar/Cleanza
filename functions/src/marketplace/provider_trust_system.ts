/**
 * Phase 15 — provider trust profiles, events, quality control callables.
 */
import { createHash, randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import { assertStaffPermission, loadStaffContext, staffHasPermission, writeStaffAudit } from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  calculateTrustScore,
  customerTrustBadges,
  operationalLevelFromProfile,
  type TrustLevel,
} from './provider_trust_core';
import { rebuildTrustFromEvents } from './provider_eligibility';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

const db = () => adminFirestore();
const MAX_QUERY = 50;
const PRIVATE_DENY = new Set([
  'iban', 'taxNumber', 'identityNumber', 'homeAddress', 'subMerchantKey',
  'fullAddress', 'addressLine', 'exactAddress',
]);

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_QUERY, Math.floor(n));
}

function correlationId(): string {
  return `tr_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest, ctxEnvironment?: Environment): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  const testRunId = text(request.data?.testRunId);
  if (testRunId) return 'sandbox';
  return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function sanitizeProjection(data: Json): Json {
  const out: Json = {};
  for (const [key, value] of Object.entries(data)) {
    if (PRIVATE_DENY.has(key)) continue;
    if (value instanceof Timestamp) {
      out[key] = value.toDate().toISOString();
      continue;
    }
    if (value && typeof value === 'object' && '_methodName' in (value as Json)) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

function filterEventsByTestRun(events: Json[], testRunId?: string): Json[] {
  if (!testRunId) return events;
  return events.filter((e) => text(e.testRunId) === testRunId);
}

async function loadProviderUser(providerId: string): Promise<Json> {
  const snap = await db().collection('users').doc(providerId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Usta bulunamadı.');
  return { id: providerId, ...(snap.data() as Json) };
}

async function writeTrustAudit(entry: Json): Promise<string> {
  const ref = db().collection('provider_trust_audit_events').doc();
  await ref.set({
    ...entry,
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

export async function recordProviderTrustEventInternal(params: {
  providerId: string;
  eventType: string;
  eventKey: string;
  sourceId?: string;
  metadata?: Json;
  environment: Environment;
  testRunId?: string;
  actorId?: string;
  excludeFromScore?: boolean;
  riskOverride?: string;
  occurredAt?: Date;
}): Promise<{ recorded: boolean; eventId?: string }> {
  const eventKey = params.eventKey || createHash('sha256')
    .update(`${params.providerId}:${params.eventType}:${params.sourceId ?? ''}`)
    .digest('hex')
    .slice(0, 40);
  const existing = await db().collection('provider_trust_events')
    .where('eventKey', '==', eventKey)
    .limit(1)
    .get();
  if (!existing.empty) return { recorded: false };

  const ref = db().collection('provider_trust_events').doc();
  await ref.set({
    eventId: ref.id,
    providerId: params.providerId,
    eventType: params.eventType,
    eventKey,
    sourceId: text(params.sourceId) || null,
    metadata: params.metadata ?? {},
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: text(params.testRunId) || null,
    actorId: text(params.actorId) || null,
    excludeFromScore: params.excludeFromScore === true,
    riskOverride: text(params.riskOverride) || null,
    occurredAt: params.occurredAt ?? FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
  });
  return { recorded: true, eventId: ref.id };
}

export async function recalculateProviderTrustInternal(
  providerId: string,
  environment: Environment,
  testRunId?: string,
  actorId?: string,
): Promise<Json> {
  const provider = await loadProviderUser(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  const snap = await db().collection('provider_trust_events')
    .where('providerId', '==', providerId)
    .orderBy('occurredAt', 'desc')
    .limit(200)
    .get();
  const events = filterEventsByTestRun(
    snap.docs.map((d) => d.data() as Json),
    testRunId,
  );
  const calc = rebuildTrustFromEvents(events);

  const cleanRatio = calc.metrics.completedJobCount > 0
    ? calc.metrics.cleanCompletedJobCount / calc.metrics.completedJobCount
    : 0;
  const operationalLevel = operationalLevelFromProfile(
    calc.trustScore,
    cleanRatio,
    calc.metrics.completedJobCount,
    calc.metrics.academyCompletionRate,
  );

  const profileRef = db().collection('provider_trust_profiles').doc(providerId);
  const existing = await profileRef.get();
  const restrictions = existing.exists
    ? ((existing.data() as Json).operationalRestrictions as Json) ?? {}
    : {};

  const payload: Json = {
    providerId,
    trustScore: calc.trustScore,
    trustLevel: calc.trustLevel,
    riskLevel: calc.riskLevel,
    operationalLevel,
    ...calc.metrics,
    mandatoryTrainingStatus: text(existing.data()?.mandatoryTrainingStatus) || 'pending',
    documentComplianceStatus: provider.documentsValid === false ? 'invalid' : 'valid',
    factorGroups: calc.factorGroups,
    minimumSampleApplied: calc.minimumSampleApplied,
    operationalRestrictions: restrictions,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    lastCalculatedAt: FieldValue.serverTimestamp(),
    nextReviewAt: Timestamp.fromDate(new Date(Date.now() + 30 * 86_400_000)),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await profileRef.set(payload, { merge: true });
  await writeTrustAudit({
    action: 'trust_recalculated',
    providerId,
    actorId: actorId ?? null,
    environment,
    testRunId: text(testRunId) || null,
    correlationId: correlationId(),
    metadata: { trustScore: calc.trustScore, trustLevel: calc.trustLevel },
  });
  return sanitizeProjection(payload);
}

const QUALITY_QUEUE_VIEWS: Record<string, (p: Json) => boolean> = {
  pending_review: (p) => text(p.reviewStatus) === 'pending' || !p.lastCalculatedAt,
  high_risk: (p) => text(p.riskLevel) === 'high' || text(p.riskLevel) === 'critical',
  high_correction: (p) => Number(p.correctionRate ?? 0) >= 0.2,
  open_complaints: (p) => Number(p.complaintRate ?? 0) > 0 && text(p.riskLevel) !== 'low',
  expiring_documents: (p) => text(p.documentComplianceStatus) === 'expiring',
  missing_training: (p) => ['incomplete', 'overdue', 'pending'].includes(text(p.mandatoryTrainingStatus)),
  probation: (p) => text(p.trustLevel) === 'probation' || text(p.trustLevel) === 'restricted',
  trusted: (p) => text(p.trustLevel) === 'trusted',
  elite_candidates: (p) => text(p.trustLevel) === 'trusted' && Number(p.trustScore ?? 0) >= 82,
};

export async function getProviderTrustProfileHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId) || uid;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const provider = await loadProviderUser(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  if (providerId !== uid) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'provider_quality.read');
  }

  const snap = await db().collection('provider_trust_profiles').doc(providerId).get();
  if (!snap.exists) {
    const created = await recalculateProviderTrustInternal(providerId, environment, testRunId, uid);
    return { profile: created };
  }
  return { profile: sanitizeProjection({ providerId, ...(snap.data() as Json) }) };
}

export async function recalculateProviderTrustHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'provider_quality.review');
  let providerId = text(request.data?.providerId);
  const email = text(request.data?.email).toLowerCase();
  if (!providerId && email) {
    const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
    if (byEmail.empty) throw new HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
    providerId = byEmail.docs[0].id;
  }
  if (!providerId) throw new HttpsError('invalid-argument', 'Usta kimliği gerekli.');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const profile = await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);
  return { ok: true, profile };
}

export async function recordProviderTrustEventHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'provider_quality.review');
  const providerId = text(request.data?.providerId);
  const eventType = text(request.data?.eventType);
  const sourceId = text(request.data?.sourceId);
  if (!providerId || !eventType) {
    throw new HttpsError('invalid-argument', 'Usta ve olay türü gerekli.');
  }
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const provider = await loadProviderUser(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  const eventKey = text(request.data?.eventKey) || createHash('sha256')
    .update(`${providerId}:${eventType}:${sourceId}`)
    .digest('hex')
    .slice(0, 40);
  const result = await recordProviderTrustEventInternal({
    providerId,
    eventType,
    eventKey,
    sourceId,
    metadata: (request.data?.metadata as Json) ?? {},
    environment,
    testRunId,
    actorId: ctx.staffId,
    excludeFromScore: request.data?.excludeFromScore === true,
    riskOverride: text(request.data?.riskOverride) || undefined,
    occurredAt: toDate(request.data?.occurredAt) ?? undefined,
  });
  if (result.recorded) {
    await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);
  }
  return { ok: true, ...result };
}

export async function getAdminProviderQualityQueueHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'provider_quality.read');
  const view = text(request.data?.view) || 'pending_review';
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const limit = boundedLimit(request.data?.limit);

  let query = db().collection('provider_trust_profiles').limit(limit);
  if (environment === 'sandbox' && testRunId) {
    query = query.where('testRunId', '==', testRunId);
  }
  const snap = await query.get();
  const predicate = QUALITY_QUEUE_VIEWS[view] ?? QUALITY_QUEUE_VIEWS.pending_review;
  const items = snap.docs
    .map((d) => sanitizeProjection({ providerId: d.id, ...(d.data() as Json) }))
    .filter(predicate)
    .slice(0, limit);

  const viewLabels: Record<string, string> = {
    pending_review: 'İnceleme Bekleyenler',
    high_risk: 'Yüksek Riskli Ustalar',
    high_correction: 'Düzeltme Oranı Yüksek',
    open_complaints: 'Şikâyeti Açık Olanlar',
    expiring_documents: 'Belgesi Yakında Bitecekler',
    missing_training: 'Eğitimi Eksik Olanlar',
    probation: 'Deneme Sürecindeki Ustalar',
    trusted: 'Güvenilir Ustalar',
    elite_candidates: 'Elite Adayları',
  };

  return {
    view,
    viewLabel: viewLabels[view] ?? view,
    items,
    bounded: true,
    environment,
    testRunId: testRunId || null,
  };
}

export async function getAdminProviderQualityDetailHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'provider_quality.read');
  const providerId = text(request.data?.providerId);
  if (!providerId) throw new HttpsError('invalid-argument', 'Usta kimliği gerekli.');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const provider = await loadProviderUser(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  const profileSnap = await db().collection('provider_trust_profiles').doc(providerId).get();
  const profile = profileSnap.exists
    ? sanitizeProjection({ providerId, ...(profileSnap.data() as Json) })
    : await recalculateProviderTrustInternal(providerId, environment, testRunId, ctx.staffId);

  const eventsSnap = await db().collection('provider_trust_events')
    .where('providerId', '==', providerId)
    .orderBy('occurredAt', 'desc')
    .limit(30)
    .get();

  const reviewsSnap = await db().collection('provider_quality_reviews')
    .where('providerId', '==', providerId)
    .limit(20)
    .get();
  const reviews = reviewsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Json) } as Json))
    .sort((a, b) => {
      const aMs = toDate(a.createdAt)?.getTime() ?? 0;
      const bMs = toDate(b.createdAt)?.getTime() ?? 0;
      return bMs - aMs;
    });

  const certsSnap = await db().collection('provider_certifications')
    .where('providerId', '==', providerId)
    .limit(20)
    .get();

  return {
    provider: sanitizeProjection({
      id: providerId,
      displayName: provider.publicDisplayName ?? provider.displayName,
      primaryCategory: provider.primaryCategory,
      providerStatus: provider.providerStatus,
      documentsValid: provider.documentsValid,
    }),
    profile,
    events: filterEventsByTestRun(
      eventsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Json) })),
      testRunId,
    ).map((row) => sanitizeProjection(row)),
    reviews: reviews.map((d) => sanitizeProjection(d)),
    certifications: certsSnap.docs.map((d) => sanitizeProjection({ id: d.id, ...(d.data() as Json) })),
    customerBadges: customerTrustBadges({
      trustLevel: text(profile.trustLevel),
      trustScore: Number(profile.trustScore ?? 0),
      customerRatingAverage: Number(profile.customerRatingAverage ?? 0),
      customerRatingCount: Number(profile.customerRatingCount ?? 0),
      documentsValid: provider.documentsValid === true,
      identityVerified: provider.identityVerified === true,
      academyCompletionRate: Number(profile.academyCompletionRate ?? 0),
      completedJobCount: Number(profile.completedJobCount ?? 0),
      operationalLevel: text(profile.operationalLevel),
    }),
  };
}

const QUALITY_ACTIONS: Record<string, { permission: 'provider_quality.restrict' | 'provider_quality.promote' | 'provider_quality.review'; apply: (r: Json, data: Json) => Json }> = {
  probation: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, trustLevelOverride: 'probation' }),
  },
  restrict_category: {
    permission: 'provider_quality.restrict',
    apply: (r, data) => {
      const category = text(data.category);
      const blocked = new Set(Array.isArray(r.blockedCategories) ? (r.blockedCategories as string[]) : []);
      if (category) blocked.add(category);
      return { ...r, blockedCategories: [...blocked] };
    },
  },
  restrict_emergency: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, restrictEmergency: true }),
  },
  restrict_high_value: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, restrictHighValue: true }),
  },
  require_retraining: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, requireRetraining: true }),
  },
  require_document_renewal: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, requireDocumentRenewal: true }),
  },
  suspend_job_acceptance: {
    permission: 'provider_quality.restrict',
    apply: (r) => ({ ...r, suspendJobAcceptance: true }),
  },
  restore_eligibility: {
    permission: 'provider_quality.promote',
    apply: () => ({}),
  },
  promote_trusted: {
    permission: 'provider_quality.promote',
    apply: (r) => ({ ...r, trustLevelOverride: 'trusted' }),
  },
  promote_elite: {
    permission: 'provider_quality.promote',
    apply: (r) => ({ ...r, trustLevelOverride: 'elite' }),
  },
  schedule_manual_review: {
    permission: 'provider_quality.review' as const,
    apply: (r, data) => ({
      ...r,
      manualReviewScheduledAt: data.reviewAt ?? FieldValue.serverTimestamp(),
    }),
  },
};

export async function applyProviderQualityActionHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  const providerId = text(request.data?.providerId);
  const action = text(request.data?.action);
  const reason = text(request.data?.reason);
  if (!providerId || !action || !reason) {
    throw new HttpsError('invalid-argument', 'Usta, işlem ve neden gerekli.');
  }
  const spec = QUALITY_ACTIONS[action];
  if (!spec) throw new HttpsError('invalid-argument', 'Geçersiz kalite işlemi.');
  assertStaffPermission(ctx, spec.permission);

  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const provider = await loadProviderUser(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  const profileRef = db().collection('provider_trust_profiles').doc(providerId);
  const beforeSnap = await profileRef.get();
  const before = beforeSnap.exists ? (beforeSnap.data() as Json) : {};
  const beforeRestrictions = (before.operationalRestrictions as Json) ?? {};
  const afterRestrictions = spec.apply({ ...beforeRestrictions }, request.data as Json);

  const corr = correlationId();
  const reviewRef = db().collection('provider_quality_reviews').doc();
  await reviewRef.set({
    reviewId: reviewRef.id,
    providerId,
    action,
    reason,
    beforeState: {
      trustLevel: before.trustLevel ?? null,
      riskLevel: before.riskLevel ?? null,
      operationalRestrictions: beforeRestrictions,
    },
    afterState: {
      operationalRestrictions: afterRestrictions,
      trustLevelOverride: afterRestrictions.trustLevelOverride ?? null,
    },
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    correlationId: corr,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  const updates: Json = {
    operationalRestrictions: afterRestrictions,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (action === 'require_retraining') updates.mandatoryTrainingStatus = 'incomplete';
  if (action === 'restore_eligibility') {
    updates.mandatoryTrainingStatus = 'complete';
    updates.operationalRestrictions = {};
  }
  const override = text(afterRestrictions.trustLevelOverride);
  if (override) updates.trustLevel = override as TrustLevel;

  await profileRef.set(updates, { merge: true });

  await writeTrustAudit({
    action: 'quality_action_applied',
    providerId,
    actorId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    reason,
    correlationId: corr,
    environment,
    testRunId: text(testRunId) || null,
    metadata: { qualityAction: action },
  });
  await writeStaffAudit({
    action: 'provider_quality_action',
    actorId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'provider',
    targetId: providerId,
    reason,
    correlationId: corr,
    metadata: { qualityAction: action },
  });

  return { ok: true, reviewId: reviewRef.id, correlationId: corr };
}

export async function getCustomerProviderTrustBadgesHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId);
  if (!providerId) throw new HttpsError('invalid-argument', 'Usta kimliği gerekli.');
  const provider = await loadProviderUser(providerId);
  const snap = await db().collection('provider_trust_profiles').doc(providerId).get();
  const profile = snap.exists ? (snap.data() as Json) : {};
  const badges = customerTrustBadges({
    trustLevel: text(profile.trustLevel),
    customerRatingAverage: Number(profile.customerRatingAverage ?? 0),
    customerRatingCount: Number(profile.customerRatingCount ?? 0),
    documentsValid: provider.documentsValid === true,
    identityVerified: provider.identityVerified === true,
    academyCompletionRate: Number(profile.academyCompletionRate ?? 0),
    completedJobCount: Number(profile.completedJobCount ?? 0),
    operationalLevel: text(profile.operationalLevel),
  });
  return { badges, bounded: true };
}

export const getProviderTrustProfile = onCall(getProviderTrustProfileHandler);
export const recalculateProviderTrust = onCall(recalculateProviderTrustHandler);
export const recordProviderTrustEvent = onCall(recordProviderTrustEventHandler);
export const getAdminProviderQualityQueue = onCall(getAdminProviderQualityQueueHandler);
export const getAdminProviderQualityDetail = onCall(getAdminProviderQualityDetailHandler);
export const applyProviderQualityAction = onCall(applyProviderQualityActionHandler);
export const getCustomerProviderTrustBadges = onCall(getCustomerProviderTrustBadgesHandler);
