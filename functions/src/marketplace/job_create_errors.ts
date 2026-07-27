import { HttpsError } from 'firebase-functions/v2/https';

export type JobCreateReasonCode =
  | 'unauthenticated'
  | 'missing_customer_profile'
  | 'missing_location'
  | 'missing_category'
  | 'no_provider'
  | 'no_discovery_provider'
  | 'invalid_payload'
  | 'job_create_failed'
  | 'internal'
  | 'super_test_boundary'
  | 'super_test_run_mismatch'
  | 'super_test_run_missing'
  | 'super_test_actor_mismatch'
  | 'legal_acceptance_required'
  | 'market_location_denied'
  | 'market_emergency_denied'
  | 'phone_verification_required'
  | 'phone_identity_conflict';

export type JobCreateErrorDetails = {
  reasonCode: JobCreateReasonCode;
  message: string;
  debug?: Record<string, unknown>;
  city?: string;
  district?: string;
  neighborhood?: string;
  categoryId?: string;
  categoryName?: string;
  serviceId?: string;
  serviceName?: string;
  matchedProviderCount?: number;
  matchedProviderIds?: string[];
};

/** Client-visible details: reasonCode + message only (no PII / location / payload). */
export type JobCreateClientErrorDetails = {
  reasonCode: JobCreateReasonCode;
  message: string;
};

export function throwJobCreateError(
  httpCode: 'unauthenticated' | 'invalid-argument' | 'failed-precondition' | 'internal' | 'already-exists',
  details: JobCreateErrorDetails,
): never {
  const clientDetails: JobCreateClientErrorDetails = {
    reasonCode: details.reasonCode,
    message: details.message,
  };
  // Keep full diagnostics in server logs only (redact obvious secrets).
  console.log('JOB_CREATE_ERROR', {
    httpCode,
    reasonCode: details.reasonCode,
    message: details.message,
    debug: details.debug ?? null,
    cityLen: details.city?.length ?? 0,
    districtLen: details.district?.length ?? 0,
    categoryId: details.categoryId ?? null,
    serviceId: details.serviceId ?? null,
    matchedProviderCount: details.matchedProviderCount ?? null,
  });
  throw new HttpsError(httpCode, details.message, clientDetails);
}

export function jobCreateContext(input: Record<string, unknown>) {
  return {
    city: String(input.city ?? '').trim(),
    district: String(input.district ?? '').trim(),
    neighborhood: String(input.neighborhood ?? '').trim(),
    categoryId: String(input.categoryId ?? '').trim(),
    categoryName: String(input.categoryName ?? input.category ?? '').trim(),
    serviceId: String(input.serviceId ?? '').trim(),
    serviceName: String(input.serviceName ?? input.serviceType ?? '').trim(),
  };
}
