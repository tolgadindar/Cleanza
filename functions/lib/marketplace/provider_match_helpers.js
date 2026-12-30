"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRAVEL_CITY_DAYS = void 0;
exports.getProviderCategoryKeys = getProviderCategoryKeys;
exports.getJobCategoryKeys = getJobCategoryKeys;
exports.providerServesCategory = providerServesCategory;
exports.providerHasAnyCategory = providerHasAnyCategory;
exports.servedProvince = servedProvince;
exports.getProviderServiceAreas = getProviderServiceAreas;
exports.providerHasServiceAreaConfigured = providerHasServiceAreaConfigured;
exports.providerCoversLocation = providerCoversLocation;
exports.activeTravelCity = activeTravelCity;
exports.providerMayWorkAt = providerMayWorkAt;
exports.isApprovedProviderDoc = isApprovedProviderDoc;
exports.documentsApproved = documentsApproved;
exports.interviewApproved = interviewApproved;
exports.isActiveProvider = isActiveProvider;
exports.isEligibleNormalProvider = isEligibleNormalProvider;
exports.isEligibleDiscoveryProvider = isEligibleDiscoveryProvider;
const tr_provinces_1 = require("../admin/tr_provinces");
const category_id_registry_1 = require("./category_id_registry");
const text_normalize_1 = require("./text_normalize");
function stringList(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw
        .map((item) => String(item ?? '').trim())
        .filter((item) => item.length > 0);
}
function parseTruthy(value) {
    if (value === true || value === 1)
        return true;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        return normalized === 'true' || normalized === '1';
    }
    return false;
}
function getProviderCategoryKeys(provider) {
    const keys = new Set();
    const add = (value) => {
        for (const key of (0, category_id_registry_1.matchCategoryKeys)(value))
            keys.add(key);
    };
    for (const id of stringList(provider.serviceIds))
        add(id);
    for (const id of stringList(provider.categoryIds))
        add(id);
    for (const id of stringList(provider.categoryNames))
        add(id);
    for (const name of stringList(provider.serviceNames))
        add(name);
    for (const name of stringList(provider.services))
        add(name);
    for (const name of stringList(provider.serviceCategories))
        add(name);
    for (const name of stringList(provider.categories))
        add(name);
    for (const name of stringList(provider.serviceTypes))
        add(name);
    add(provider.primaryCategory);
    add(provider.profession);
    return [...keys];
}
function getJobCategoryKeys(input) {
    const keys = new Set();
    const add = (value) => {
        for (const key of (0, category_id_registry_1.matchCategoryKeys)(value))
            keys.add(key);
    };
    add(input.categoryId);
    add(input.serviceId);
    add(input.categoryName);
    add(input.serviceName);
    add(input.category);
    add(input.serviceType);
    return [...keys];
}
function providerServesCategory(provider, job) {
    const jobKeys = getJobCategoryKeys(job);
    const providerKeys = getProviderCategoryKeys(provider);
    if (jobKeys.length === 0 || providerKeys.length === 0)
        return false;
    for (const jobKey of jobKeys) {
        for (const providerKey of providerKeys) {
            if (jobKey === providerKey)
                return true;
            if (jobKey.includes(providerKey) || providerKey.includes(jobKey))
                return true;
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
function providerHasAnyCategory(provider, categoryIds) {
    const wanted = new Set(categoryIds.map((id) => (0, category_id_registry_1.canonicalCategoryKey)(id)).filter(text_normalize_1.hasText));
    if (wanted.size === 0)
        return false;
    return getProviderCategoryKeys(provider).some((key) => wanted.has((0, category_id_registry_1.canonicalCategoryKey)(key)));
}
function parseLocationString(raw) {
    const parts = raw
        .split(',')
        .map((part) => part.trim())
        .filter(text_normalize_1.hasText);
    // The usta screens save "İzmir/Konak".
    const slash = parts.length === 1 ? parts[0].split('/') : [];
    if (slash.length === 2 && (0, tr_provinces_1.canonicalProvince)(slash[0])) {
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
function servedProvince(provider) {
    return (0, tr_provinces_1.canonicalProvince)(provider.serviceCity ?? provider.city);
}
function getProviderServiceAreas(provider) {
    const areas = [];
    const seen = new Set();
    const addArea = (area) => {
        const key = [
            (0, text_normalize_1.normalizeTr)(area.city),
            (0, text_normalize_1.normalizeTr)(area.district),
            (0, text_normalize_1.normalizeTr)(area.neighborhood),
            (0, text_normalize_1.normalizeTr)(area.label),
        ].join('|');
        if (key === '|||')
            return;
        if (seen.has(key))
            return;
        seen.add(key);
        areas.push(area);
    };
    const baseCity = String(provider.serviceCity ?? provider.city ?? '').trim() || undefined;
    const districts = new Set([
        ...stringList(provider.serviceDistricts),
        ...stringList(provider.approvedDistricts),
        ...stringList(provider.districts),
        ...((0, text_normalize_1.hasText)(provider.district) ? [String(provider.district).trim()] : []),
    ]);
    const neighborhoods = new Set(stringList(provider.serviceNeighborhoods));
    for (const district of districts) {
        addArea({ city: baseCity, district });
    }
    for (const neighborhood of neighborhoods) {
        for (const district of districts.size > 0 ? districts : new Set([undefined])) {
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
                const obj = raw;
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
function providerHasServiceAreaConfigured(provider) {
    if ((0, text_normalize_1.hasText)(provider.serviceCity) || (0, text_normalize_1.hasText)(provider.city))
        return true;
    if (stringList(provider.serviceDistricts).length > 0)
        return true;
    if (stringList(provider.serviceNeighborhoods).length > 0)
        return true;
    if (Array.isArray(provider.serviceAreas) && provider.serviceAreas.length > 0)
        return true;
    if (stringList(provider.approvedDistricts).length > 0)
        return true;
    if ((0, text_normalize_1.hasText)(provider.district))
        return true;
    return false;
}
function providerCoversLocation(provider, location) {
    const jobCity = (0, text_normalize_1.normalizeTr)(location.city);
    const jobDistrict = (0, text_normalize_1.normalizeTr)(location.district);
    const jobNeighborhood = (0, text_normalize_1.normalizeTr)(location.neighborhood);
    if (!jobCity && !jobDistrict && !jobNeighborhood)
        return true;
    const areas = getProviderServiceAreas(provider);
    if (areas.length === 0) {
        const providerCity = (0, text_normalize_1.normalizeTr)(provider.serviceCity ?? provider.city);
        const providerDistrict = (0, text_normalize_1.normalizeTr)(provider.district);
        if (jobDistrict && providerDistrict && jobDistrict === providerDistrict) {
            return !jobCity || !providerCity || jobCity === providerCity;
        }
        return !jobCity || !providerCity || jobCity === providerCity;
    }
    for (const area of areas) {
        const areaCity = (0, text_normalize_1.normalizeTr)(area.city);
        const areaDistrict = (0, text_normalize_1.normalizeTr)(area.district);
        const areaNeighborhood = (0, text_normalize_1.normalizeTr)(area.neighborhood);
        const areaLabel = (0, text_normalize_1.normalizeTr)(area.label);
        if (jobNeighborhood &&
            areaNeighborhood &&
            (jobNeighborhood === areaNeighborhood ||
                areaLabel.includes(jobNeighborhood) ||
                jobNeighborhood.includes(areaNeighborhood))) {
            if (!jobCity || !areaCity || jobCity === areaCity) {
                if (!jobDistrict || !areaDistrict || jobDistrict === areaDistrict)
                    return true;
            }
        }
        if (jobDistrict && areaDistrict && jobDistrict === areaDistrict) {
            if (!jobCity || !areaCity || jobCity === areaCity)
                return true;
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
        const otherProvince = jobCity && (0, tr_provinces_1.canonicalProvince)(area.city) && areaCity !== jobCity;
        if (areaLabel && !otherProvince) {
            if (jobNeighborhood && areaLabel.includes(jobNeighborhood))
                return true;
            if (jobDistrict && areaLabel.includes(jobDistrict))
                return true;
            if (jobCity && areaLabel.includes(jobCity))
                return true;
        }
    }
    return false;
}
/** Same rule in the app: UserModel.travelCityDays / activeTravelCity. */
exports.TRAVEL_CITY_DAYS = 7;
/**
 * The province an usta has opened for bids while away from home
 * (`travelCity`, `travelCityAt`: written only by provider_travel_city.ts, which
 * takes the province from the position of the device), or null. It widens the place alone: approval, category, documents and every
 * other gate stay. Not part of providerCoversLocation, because that also
 * decides whether customers of a place can order there at all.
 */
function activeTravelCity(provider, now = Date.now()) {
    const city = (0, tr_provinces_1.canonicalProvince)(provider.travelCity);
    const at = provider.travelCityAt?.toMillis?.();
    if (!city || typeof at !== 'number')
        return null;
    // A time ahead of the server clock (beyond a small drift) would never end.
    if (at > now + 5 * 60000 || now >= at + exports.TRAVEL_CITY_DAYS * 86400000)
        return null;
    return city;
}
/** Service area or travel province: where this usta may bid now. */
function providerMayWorkAt(provider, location, now = Date.now()) {
    if (providerCoversLocation(provider, location))
        return true;
    const travelCity = activeTravelCity(provider, now);
    return travelCity !== null && (0, text_normalize_1.normalizeTr)(travelCity) === (0, text_normalize_1.normalizeTr)(location.city);
}
function isApprovedProviderDoc(data) {
    const status = String(data.providerStatus ?? data.status ?? '').trim().toLowerCase();
    if (status === 'rejected' || status === 'suspended')
        return false;
    if (parseTruthy(data.isProviderApproved))
        return true;
    if (status === 'approved')
        return true;
    if (parseTruthy(data.canReceiveJobs) && parseTruthy(data.canSubmitOffers))
        return true;
    return false;
}
function documentsApproved(provider) {
    if (parseTruthy(provider.documentsApproved))
        return true;
    const docs = provider.providerDocuments;
    if (docs && parseTruthy(docs.documentsApproved))
        return true;
    if (isApprovedProviderDoc(provider) && String(provider.providerStatus ?? provider.status) === 'approved') {
        return true;
    }
    if (!docs)
        return false;
    return (parseTruthy(docs.identityDocumentConfirmed) &&
        parseTruthy(docs.qualificationDocumentConfirmed) &&
        parseTruthy(docs.portfolioPhotosConfirmed));
}
function interviewApproved(provider) {
    if (parseTruthy(provider.interviewApproved))
        return true;
    if (parseTruthy(provider.interviewCompleted))
        return true;
    if (String(provider.providerStatus ?? '').trim() === 'pending_review')
        return false;
    return isApprovedProviderDoc(provider);
}
function isActiveProvider(provider) {
    const status = String(provider.status ?? '').trim().toLowerCase();
    if (status === 'inactive' || status === 'suspended')
        return false;
    // Only an explicit `isActive: false` deactivates — `parseTruthy(undefined)
    // === false` was true for any account that never set this field at all,
    // silently rejecting every otherwise-approved provider from submitting
    // offers (see live diagnostic: isActive=undefined, isActiveProvider=false).
    if (provider.isActive !== undefined && !parseTruthy(provider.isActive)) {
        return false;
    }
    return isApprovedProviderDoc(provider);
}
function isEligibleNormalProvider(provider) {
    if (parseTruthy(provider.isDiscoveryProvider))
        return false;
    if (!isApprovedProviderDoc(provider))
        return false;
    if (!isActiveProvider(provider))
        return false;
    if (!documentsApproved(provider))
        return false;
    if (!interviewApproved(provider))
        return false;
    return true;
}
function isEligibleDiscoveryProvider(provider) {
    if (!isApprovedProviderDoc(provider))
        return false;
    if (!isActiveProvider(provider))
        return false;
    if (!documentsApproved(provider))
        return false;
    if (!interviewApproved(provider))
        return false;
    if (parseTruthy(provider.isDiscoveryProvider))
        return true;
    const roles = stringList(provider.roles).map((role) => (0, text_normalize_1.normalizeTr)(role));
    return roles.includes('discovery');
}
