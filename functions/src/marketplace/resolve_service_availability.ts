import {
  documentsApproved,
  getProviderServiceAreas,
  interviewApproved,
  isEligibleDiscoveryProvider,
  isEligibleNormalProvider,
  providerCoversLocation,
  providerHasServiceAreaConfigured,
  providerServesCategory,
  ProviderUserDoc,
} from './provider_match_helpers';
import { requiresDiscoveryForJob } from './discovery_rules';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { resolveMarketEligibilityForAddress } from '../admin/market_location_management';
import { openedByUsta } from './usta_opening';

export type AvailabilityReasonCode =
  | 'available'
  | 'no_provider'
  | 'no_discovery_provider'
  | 'missing_location'
  | 'missing_category'
  | 'market_closed';

export type ServiceAvailabilityResult = {
  available: boolean;
  requiresDiscovery: boolean;
  matchedProviderCount: number;
  matchedDiscoveryProviderCount: number;
  matchedProviderIds: string[];
  reasonCode: AvailabilityReasonCode;
  message?: string;
};

export const UNAVAILABLE_MESSAGE =
  'Bu bölgede bu hizmet için henüz aktif ustamız bulunmamaktadır.';

export const DISCOVERY_UNAVAILABLE_MESSAGE =
  'Bu bölgede keşif hizmeti verebilecek aktif ustamız bulunmamaktadır.';

export const MISSING_LOCATION_MESSAGE = 'Önce hizmet konumunuzu seçin.';

export const MISSING_CATEGORY_MESSAGE = 'Hizmet kategorisi seçilemedi.';

export type ResolveServiceAvailabilityInput = {
  city: string;
  district: string;
  neighborhood?: string | null;
  categoryId: string;
  categoryName?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  categoryMetadata?: Record<string, unknown> | null;
  /** Authoritative client/server flow decision when true. */
  requiresDiscoveryHint?: boolean;
  trace?: boolean;
  environment?: 'sandbox' | 'live';
  testRunId?: string;
  skipMarketCheck?: boolean;
  /**
   * When skipMarketCheck is true, the caller already resolved market
   * eligibility (e.g. via assertMarketLocationAllowed) and can pass its
   * categoryOverrides through here so the admin manual override still
   * applies. Ignored when skipMarketCheck is false (this function re-fetches
   * the market context itself in that case).
   */
  categoryOverrides?: Record<string, boolean>;
  /** Sandbox simple-test: allow availability without live provider roster. */
  sandboxAvailabilityBypass?: boolean;
  /** Test injection only. */
  loadApprovedProviders?: () => Promise<ProviderUserDoc[]>;
};

export async function loadApprovedProviders(): Promise<ProviderUserDoc[]> {
  const snap = await adminFirestore()
    .collection('users')
    .where('providerStatus', '==', 'approved')
    .where('isProviderApproved', '==', true)
    .limit(500)
    .get();

  return snap.docs.map((doc) => ({ uid: doc.id, ...doc.data() } as ProviderUserDoc));
}

function categoryProbe(input: ResolveServiceAvailabilityInput) {
  return {
    categoryId: input.categoryId,
    categoryName: input.categoryName ?? input.categoryId,
    serviceId: input.serviceId,
    serviceName: input.serviceName,
    category: input.categoryName ?? input.categoryId,
    serviceType: input.serviceName ?? input.categoryName,
  };
}

export async function resolveServiceAvailability(
  input: ResolveServiceAvailabilityInput,
): Promise<ServiceAvailabilityResult> {
  const city = String(input.city ?? '').trim();
  const district = String(input.district ?? '').trim();
  const neighborhood = String(input.neighborhood ?? '').trim() || undefined;
  const categoryId = String(input.categoryId ?? '').trim();
  const categoryName = String(input.categoryName ?? '').trim();

  console.log('CUSTOMER_CREATE_DEBUG_LOCATION', { city, district, neighborhood });
  console.log('CUSTOMER_CREATE_DEBUG_CATEGORY', { categoryId, categoryName });
  console.log('CUSTOMER_CREATE_DEBUG_SERVICE', {
    serviceId: input.serviceId,
    serviceName: input.serviceName,
  });

  if (!categoryId && !categoryName) {
    return {
      available: false,
      requiresDiscovery: false,
      matchedProviderCount: 0,
      matchedDiscoveryProviderCount: 0,
      matchedProviderIds: [],
      reasonCode: 'missing_category',
      message: MISSING_CATEGORY_MESSAGE,
    };
  }

  if (city.length < 2 || district.length < 2) {
    return {
      available: false,
      requiresDiscovery: false,
      matchedProviderCount: 0,
      matchedDiscoveryProviderCount: 0,
      matchedProviderIds: [],
      reasonCode: 'missing_location',
      message: MISSING_LOCATION_MESSAGE,
    };
  }

  let categoryOverrides = input.categoryOverrides;
  if (!input.skipMarketCheck) {
    const market = await resolveMarketEligibilityForAddress({
      city,
      district,
      action: 'normal_job',
      environment: input.environment ?? 'live',
      testRunId: input.testRunId,
      sandboxReadsLiveMarket: true,
    });
    if (
      !market.allowed &&
      !((input.environment ?? 'live') === 'live' &&
        (await openedByUsta({
          city,
          district,
          categoryId: categoryId || categoryName,
          needsSiteVisit: requiresDiscoveryForJob(input) || input.requiresDiscoveryHint === true,
          categoryOverrides: market.categoryOverrides,
        })))
    ) {
      return {
        available: false,
        requiresDiscovery: false,
        matchedProviderCount: 0,
        matchedDiscoveryProviderCount: 0,
        matchedProviderIds: [],
        reasonCode: 'market_closed',
        message: market.message,
      };
    }
    // Opened by an usta: the match below counts, not what staff set for a closed district.
    categoryOverrides = market.allowed ? market.categoryOverrides : undefined;
  }

  // Admin manuel kategori kontrolü: usta-varsa-otomatik-açılır sistemin yerini
  // alır. Override yoksa (undefined) eski otomatik davranış aynen sürer.
  const categoryOverride = categoryOverrides?.[categoryId];
  if (categoryOverride === true) {
    return {
      available: true,
      requiresDiscovery: false,
      matchedProviderCount: 0,
      matchedDiscoveryProviderCount: 0,
      matchedProviderIds: [],
      reasonCode: 'available',
    };
  }
  if (categoryOverride === false) {
    return {
      available: false,
      requiresDiscovery: false,
      matchedProviderCount: 0,
      matchedDiscoveryProviderCount: 0,
      matchedProviderIds: [],
      reasonCode: 'no_provider',
      message: UNAVAILABLE_MESSAGE,
    };
  }

  const requiresDiscovery =
    input.requiresDiscoveryHint === true ||
    requiresDiscoveryForJob({
      categoryId,
      categoryName,
      serviceId: input.serviceId,
      serviceName: input.serviceName,
      categoryMetadata: input.categoryMetadata,
    });

  const location = { city, district, neighborhood };
  const probe = categoryProbe(input);
  const providers = input.loadApprovedProviders
    ? await input.loadApprovedProviders()
    : await loadApprovedProviders();

  if (input.trace) {
    console.log('PROVIDER_AVAILABILITY_SCAN_STARTED', {
      totalProviders: providers.length,
      requiresDiscovery,
      location,
      probe,
    });
    for (const provider of providers) {
      const eligibleBase = requiresDiscovery
        ? isEligibleDiscoveryProvider(provider)
        : isEligibleNormalProvider(provider);
      const hasArea = providerHasServiceAreaConfigured(provider);
      const categoryMatch = providerServesCategory(provider, probe);
      const locationMatch = providerCoversLocation(provider, location);
      console.log('PROVIDER_AVAILABILITY_TRACE', {
        email: provider.email ?? null,
        uid: provider.uid,
        status: provider.providerStatus ?? provider.status ?? null,
        isActive: provider.isActive ?? null,
        documentsApproved: documentsApproved(provider),
        interviewApproved: interviewApproved(provider),
        isDiscoveryProvider: provider.isDiscoveryProvider ?? null,
        serviceNames: provider.serviceNames ?? null,
        categoryNames: provider.categoryNames ?? null,
        serviceAreas: provider.serviceAreas ?? getProviderServiceAreas(provider),
        eligibleBase,
        hasArea,
        categoryMatch,
        locationMatch,
        finalEligible: eligibleBase && hasArea && categoryMatch && locationMatch,
      });
    }
  }

  if (requiresDiscovery) {
    const discoveryProviders = providers.filter(isEligibleDiscoveryProvider);
    let matching = discoveryProviders.filter((provider) => {
      if (!providerHasServiceAreaConfigured(provider)) return false;
      if (!providerServesCategory(provider, probe)) return false;
      return providerCoversLocation(provider, location);
    });

    if (matching.length === 0) {
      matching = discoveryProviders.filter((provider) => {
        if (!providerHasServiceAreaConfigured(provider)) return false;
        return providerCoversLocation(provider, location);
      });
    }

    const ids = matching.map((provider) => provider.uid);
    console.log('CUSTOMER_CREATE_DEBUG_MATCHED_PROVIDERS', {
      count: ids.length,
      ids,
      requiresDiscovery: true,
    });

    if (matching.length === 0) {
      return {
        available: true,
        requiresDiscovery: true,
        matchedProviderCount: 0,
        matchedDiscoveryProviderCount: 0,
        matchedProviderIds: [],
        reasonCode: 'available',
      };
    }

    return {
      available: true,
      requiresDiscovery: true,
      matchedProviderCount: matching.length,
      matchedDiscoveryProviderCount: matching.length,
      matchedProviderIds: ids,
      reasonCode: 'available',
    };
  }

  const matching = providers.filter((provider) => {
    if (!isEligibleNormalProvider(provider)) return false;
    if (!providerHasServiceAreaConfigured(provider)) return false;
    if (!providerServesCategory(provider, probe)) return false;
    return providerCoversLocation(provider, location);
  });

  const ids = matching.map((provider) => provider.uid);
  console.log('CUSTOMER_CREATE_DEBUG_MATCHED_PROVIDERS', {
    count: ids.length,
    ids,
    requiresDiscovery: false,
  });

  if (matching.length === 0) {
    if (input.sandboxAvailabilityBypass && !requiresDiscovery) {
      return {
        available: true,
        requiresDiscovery: false,
        matchedProviderCount: 0,
        matchedDiscoveryProviderCount: 0,
        matchedProviderIds: [],
        reasonCode: 'available',
      };
    }
    return {
      available: false,
      requiresDiscovery: false,
      matchedProviderCount: 0,
      matchedDiscoveryProviderCount: 0,
      matchedProviderIds: [],
      reasonCode: 'no_provider',
      message: UNAVAILABLE_MESSAGE,
    };
  }

  return {
    available: true,
    requiresDiscovery: false,
    matchedProviderCount: matching.length,
    matchedDiscoveryProviderCount: 0,
    matchedProviderIds: ids,
    reasonCode: 'available',
  };
}

export async function checkCustomerServiceAvailabilityServer(
  input: ResolveServiceAvailabilityInput,
): Promise<ServiceAvailabilityResult> {
  console.log('CUSTOMER_AVAILABILITY_CHECK_STARTED', input);
  return resolveServiceAvailability(input);
}
