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
  | 'internal';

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

export function throwJobCreateError(
  httpCode: 'unauthenticated' | 'invalid-argument' | 'failed-precondition' | 'internal' | 'already-exists',
  details: JobCreateErrorDetails,
): never {
  throw new HttpsError(httpCode, details.message, details);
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
