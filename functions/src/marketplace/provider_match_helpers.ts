import { canonicalProvince } from '../admin/tr_provinces';
import { canonicalCategoryKey, matchCategoryKeys } from './category_id_registry';
import { hasText, normalizeTr } from './text_normalize';

export type ProviderUserDoc = Record<string, unknown> & { uid: string };

export type LocationParts = {
  city?: string;
  district?: string;
  neighborhood?: string;
};

export type ServiceArea = LocationParts & { label?: string };

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? '').trim())
    .filter((item) => item.length > 0);
}

function parseTruthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

export function getProviderCategoryKeys(provider: ProviderUserDoc): string[] {
  const keys = new Set<string>();
  const add = (value: unknown) => {
    for (const key of matchCategoryKeys(value)) keys.add(key);
  };

  for (const id of stringList(provider.serviceIds)) add(id);
  for (const id of stringList(provider.categoryIds)) add(id);
  for (const id of stringList(provider.categoryNames)) add(id);
  for (const name of stringList(provider.serviceNames)) add(name);
  for (const name of stringList(provider.services)) add(name);
  for (const name of stringList(provider.serviceCategories)) add(name);
  for (const name of stringList(provider.categories)) add(name);
  for (const name of stringList(provider.serviceTypes)) add(name);
  add(provider.primaryCategory);
  add(provider.profession);

  return [...keys];
}

export function getJobCategoryKeys(input: {
  categoryId?: unknown;
  categoryName?: unknown;
  serviceId?: unknown;
  serviceName?: unknown;
  category?: unknown;
  serviceType?: unknown;
}): string[] {
  const keys = new Set<string>();
  const add = (value: unknown) => {
    for (const key of matchCategoryKeys(value)) keys.add(key);
  };
  add(input.categoryId);
  add(input.serviceId);
  add(input.categoryName);
  add(input.serviceName);
  add(input.category);
  add(input.serviceType);
  return [...keys];
}

export function providerServesCategory(
  provider: ProviderUserDoc,
  job: {
    categoryId?: unknown;
    categoryName?: unknown;
    serviceId?: unknown;
    serviceName?: unknown;
    category?: unknown;
    serviceType?: unknown;
  },
): boolean {
  const jobKeys = getJobCategoryKeys(job);
  const providerKeys = getProviderCategoryKeys(provider);
  if (jobKeys.length === 0 || providerKeys.length === 0) return false;

  for (const jobKey of jobKeys) {
    for (const providerKey of providerKeys) {
      if (jobKey === providerKey) return true;
      if (jobKey.includes(providerKey) || providerKey.includes(jobKey)) return true;
    }
  }
  return false;
}

/**
 * Exact category membership for staff audience filters (CRM Toplu Mesaj
 * "kategoriye göre usta"): true when any of the provider's declared
 * categories canonicalises to one of [categoryIds]. Unlike
 * [providerServesCategory] there is no substring fallback, so picking
 * "tadilat" does not also pull in "banyo_tadilati" ustas.
 */
export function providerHasAnyCategory(provider: ProviderUserDoc, categoryIds: string[]): boolean {
  const wanted = new Set(categoryIds.map((id) => canonicalCategoryKey(id)).filter(hasText));
  if (wanted.size === 0) return false;
  return getProviderCategoryKeys(provider).some((key) => wanted.has(canonicalCategoryKey(key)));
}

function parseLocationString(raw: string): LocationParts {
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter(hasText);
  // The usta screens save "İzmir/Konak".
  const slash = parts.length === 1 ? parts[0].split('/') : [];
  if (slash.length === 2 && canonicalProvince(slash[0])) {
    return { city: slash[0].trim(), district: slash[1].trim() };
  }
  if (parts.length >= 3) {
    return { neighborhood: parts[0], district: parts[1], city: parts[2] };
  }
  if (parts.length === 2) {
    return { district: parts[0], city: parts[1] };
  }
  if (parts.length === 1) {
    return { city: parts[0] };
  }
  return {};
}

/** The province an usta works in. */
export function servedProvince(provider: Record<string, unknown>): string | null {
  return canonicalProvince(provider.serviceCity ?? provider.city);
}

export function getProviderServiceAreas(provider: ProviderUserDoc): ServiceArea[] {
  const areas: ServiceArea[] = [];
  const seen = new Set<string>();

  const addArea = (area: ServiceArea) => {
    const key = [
      normalizeTr(area.city),
      normalizeTr(area.district),
      normalizeTr(area.neighborhood),
      normalizeTr(area.label),
    ].join('|');
    if (key === '|||') return;
    if (seen.has(key)) return;
    seen.add(key);
    areas.push(area);
  };

  const baseCity = String(provider.serviceCity ?? provider.city ?? '').trim() || undefined;
  const districts = new Set<string>([
    ...stringList(provider.serviceDistricts),
    ...stringList(provider.approvedDistricts),
    ...stringList(provider.districts),
    ...(hasText(provider.district) ? [String(provider.district).trim()] : []),
  ]);
  const neighborhoods = new Set<string>(stringList(provider.serviceNeighborhoods));

  for (const district of districts) {
    addArea({ city: baseCity, district });
  }
  for (const neighborhood of neighborhoods) {
    for (const district of districts.size > 0 ? districts : new Set<string | undefined>([undefined])) {
      addArea({ city: baseCity, district, neighborhood });
    }
  }
  if (baseCity && districts.size === 0 && neighborhoods.size === 0) {
    addArea({ city: baseCity });
  }

  const rawAreas = provider.serviceAreas;
  if (Array.isArray(rawAreas)) {
    for (const raw of rawAreas) {
      if (typeof raw === 'string') {
        const parsed = parseLocationString(raw);
        addArea({ ...parsed, label: raw.trim() });
        continue;
      }
      if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        addArea({
          city: String(obj.city ?? baseCity ?? '').trim() || undefined,
          district: String(obj.district ?? '').trim() || undefined,
          neighborhood: String(obj.neighborhood ?? '').trim() || undefined,
          label: String(obj.label ?? '').trim() || undefined,
        });
      }
    }
  }

  return areas;
}

export function providerHasServiceAreaConfigured(provider: ProviderUserDoc): boolean {
  if (hasText(provider.serviceCity) || hasText(provider.city)) return true;
  if (stringList(provider.serviceDistricts).length > 0) return true;
  if (stringList(provider.serviceNeighborhoods).length > 0) return true;
  if (Array.isArray(provider.serviceAreas) && provider.serviceAreas.length > 0) return true;
  if (stringList(provider.approvedDistricts).length > 0) return true;
  if (hasText(provider.district)) return true;
  return false;
}

export function providerCoversLocation(
  provider: ProviderUserDoc,
  location: LocationParts,
): boolean {
  const jobCity = normalizeTr(location.city);
  const jobDistrict = normalizeTr(location.district);
  const jobNeighborhood = normalizeTr(location.neighborhood);
  if (!jobCity && !jobDistrict && !jobNeighborhood) return true;

  const areas = getProviderServiceAreas(provider);
  if (areas.length === 0) {
    const providerCity = normalizeTr(provider.serviceCity ?? provider.city);
    const providerDistrict = normalizeTr(provider.district);
    if (jobDistrict && providerDistrict && jobDistrict === providerDistrict) {
      return !jobCity || !providerCity || jobCity === providerCity;
    }
    return !jobCity || !providerCity || jobCity === providerCity;
  }

  for (const area of areas) {
    const areaCity = normalizeTr(area.city);
    const areaDistrict = normalizeTr(area.district);
    const areaNeighborhood = normalizeTr(area.neighborhood);
    const areaLabel = normalizeTr(area.label);

    if (
      jobNeighborhood &&
      areaNeighborhood &&
      (jobNeighborhood === areaNeighborhood ||
        areaLabel.includes(jobNeighborhood) ||
        jobNeighborhood.includes(areaNeighborhood))
    ) {
      if (!jobCity || !areaCity || jobCity === areaCity) {
        if (!jobDistrict || !areaDistrict || jobDistrict === areaDistrict) return true;
      }
    }

    if (jobDistrict && areaDistrict && jobDistrict === areaDistrict) {
      if (!jobCity || !areaCity || jobCity === areaCity) return true;
    }

    // Early-stage marketplace: usta coverage is too thin to gate visibility
    // by district/neighborhood — a provider approved for a city must see
    // every job in that city, regardless of which district(s) they picked
    // during onboarding. Revisit once usta density supports narrower routing.
    if (jobCity && areaCity && jobCity === areaCity) {
      return true;
    }

    // A label is free text: "İstanbul/Fatih" must not match the Fatih
    // neighborhood of İzmir.
    const otherProvince = jobCity && canonicalProvince(area.city) && areaCity !== jobCity;
    if (areaLabel && !otherProvince) {
      if (jobNeighborhood && areaLabel.includes(jobNeighborhood)) return true;
      if (jobDistrict && areaLabel.includes(jobDistrict)) return true;
      if (jobCity && areaLabel.includes(jobCity)) return true;
    }
  }

  return false;
}

/** Same rule in the app: UserModel.travelCityDays / activeTravelCity. */
export const TRAVEL_CITY_DAYS = 7;

/**
 * The province an usta has opened for bids while away from home
 * (`travelCity`, `travelCityAt`: written only by provider_travel_city.ts, which
 * takes the province from the position of the device), or null. It widens the place alone: approval, category, documents and every
 * other gate stay. Not part of providerCoversLocation, because that also
 * decides whether customers of a place can order there at all.
 */
export function activeTravelCity(provider: ProviderUserDoc, now = Date.now()): string | null {
  const city = canonicalProvince(provider.travelCity);
  const at = (provider.travelCityAt as { toMillis?: () => number } | undefined)?.toMillis?.();
  if (!city || typeof at !== 'number') return null;
  // A time ahead of the server clock (beyond a small drift) would never end.
  if (at > now + 5 * 60_000 || now >= at + TRAVEL_CITY_DAYS * 86_400_000) return null;
  return city;
}

/** Service area or travel province: where this usta may bid now. */
export function providerMayWorkAt(
  provider: ProviderUserDoc,
  location: LocationParts,
  now = Date.now(),
): boolean {
  if (providerCoversLocation(provider, location)) return true;
  const travelCity = activeTravelCity(provider, now);
  return travelCity !== null && normalizeTr(travelCity) === normalizeTr(location.city);
}

export function isApprovedProviderDoc(data: ProviderUserDoc): boolean {
  const status = String(data.providerStatus ?? data.status ?? '').trim().toLowerCase();
  if (status === 'rejected' || status === 'suspended') return false;
  if (parseTruthy(data.isProviderApproved)) return true;
  if (status === 'approved') return true;
  if (parseTruthy(data.canReceiveJobs) && parseTruthy(data.canSubmitOffers)) return true;
  return false;
}

export function documentsApproved(provider: ProviderUserDoc): boolean {
  if (parseTruthy(provider.documentsApproved)) return true;
  const docs = provider.providerDocuments as Record<string, unknown> | undefined;
  if (docs && parseTruthy(docs.documentsApproved)) return true;
  if (isApprovedProviderDoc(provider) && String(provider.providerStatus ?? provider.status) === 'approved') {
    return true;
  }
  if (!docs) return false;
  return (
    parseTruthy(docs.identityDocumentConfirmed) &&
    parseTruthy(docs.qualificationDocumentConfirmed) &&
    parseTruthy(docs.portfolioPhotosConfirmed)
  );
}

export function interviewApproved(provider: ProviderUserDoc): boolean {
  if (parseTruthy(provider.interviewApproved)) return true;
  if (parseTruthy(provider.interviewCompleted)) return true;
  if (String(provider.providerStatus ?? '').trim() === 'pending_review') return false;
  return isApprovedProviderDoc(provider);
}

export function isActiveProvider(provider: ProviderUserDoc): boolean {
  const status = String(provider.status ?? '').trim().toLowerCase();
  if (status === 'inactive' || status === 'suspended') return false;
  // Only an explicit `isActive: false` deactivates — `parseTruthy(undefined)
  // === false` was true for any account that never set this field at all,
  // silently rejecting every otherwise-approved provider from submitting
  // offers (see live diagnostic: isActive=undefined, isActiveProvider=false).
  if (provider.isActive !== undefined && !parseTruthy(provider.isActive)) {
    return false;
  }
  return isApprovedProviderDoc(provider);
}

export function isEligibleNormalProvider(provider: ProviderUserDoc): boolean {
  if (parseTruthy(provider.isDiscoveryProvider)) return false;
  if (!isApprovedProviderDoc(provider)) return false;
  if (!isActiveProvider(provider)) return false;
  if (!documentsApproved(provider)) return false;
  if (!interviewApproved(provider)) return false;
  return true;
}

export function isEligibleDiscoveryProvider(provider: ProviderUserDoc): boolean {
  if (!isApprovedProviderDoc(provider)) return false;
  if (!isActiveProvider(provider)) return false;
  if (!documentsApproved(provider)) return false;
  if (!interviewApproved(provider)) return false;
  if (parseTruthy(provider.isDiscoveryProvider)) return true;
  const roles = stringList(provider.roles).map((role) => normalizeTr(role));
  return roles.includes('discovery');
}
