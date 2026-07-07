import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { requiresDiscoveryForJob } from './discovery_rules';
import { checkCustomerServiceAvailabilityServer } from './resolve_service_availability';

export async function handleCheckCustomerServiceAvailability(request: CallableRequest) {
  const input = (request.data ?? {}) as Record<string, unknown>;

  const city = String(input.city ?? '').trim();
  const district = String(input.district ?? '').trim();
  const neighborhood = String(input.neighborhood ?? '').trim() || undefined;
  const categoryId = String(input.categoryId ?? '').trim();
  const categoryName = String(input.categoryName ?? '').trim();
  const serviceId = String(input.serviceId ?? '').trim() || undefined;
  const serviceName = String(input.serviceName ?? '').trim() || undefined;
  const categoryMetadata =
    input.categoryMetadata && typeof input.categoryMetadata === 'object'
      ? (input.categoryMetadata as Record<string, unknown>)
      : null;

  const requiresDiscovery =
    input.requiresDiscovery === true ||
    requiresDiscoveryForJob({
      categoryId,
      categoryName,
      serviceId,
      serviceName,
      categoryMetadata,
    });

  const result = await checkCustomerServiceAvailabilityServer({
    city,
    district,
    neighborhood,
    categoryId: categoryId || categoryName,
    categoryName: categoryName || categoryId,
    serviceId,
    serviceName,
    categoryMetadata,
  });

  return {
    available: result.available,
    requiresDiscovery: result.requiresDiscovery || requiresDiscovery,
    matchedProviderCount: result.matchedProviderCount,
    matchedDiscoveryProviderCount: result.matchedDiscoveryProviderCount,
    matchedProviderIds: result.matchedProviderIds,
    reasonCode: result.reasonCode,
    message: result.message,
  };
}

export const checkCustomerServiceAvailability = onCall(
  { region: 'us-central1' },
  async (request: CallableRequest) => {
    try {
      return await handleCheckCustomerServiceAvailability(request);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      console.error('checkCustomerServiceAvailability failed', error);
      throw new HttpsError(
        'internal',
        'Hizmet uygunluğu kontrol edilemedi. Lütfen tekrar deneyin.',
      );
    }
  },
);
