"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.repairAdminJobTestDataFlag = exports.getAdminOperationalLocation = exports.sendAdminEmergencyInvitation = exports.adminRevertAccidentalProviderRegistration = exports.correctAdminCustomerIdentity = exports.getAdminEmergencyCandidates = exports.getAdminProviderMap = exports.listAdminAllUsers = exports.listAdminCustomers = exports.listAdminApprovedProviders = exports.adminGlobalSearch = void 0;
exports.normalizeTurkishSearch = normalizeTurkishSearch;
exports.customerIdentityProjection = customerIdentityProjection;
exports.resolveProviderCapacity = resolveProviderCapacity;
exports.isProviderAtFullCapacity = isProviderAtFullCapacity;
exports.matchesEmergencyServiceContext = matchesEmergencyServiceContext;
exports.emergencyCapacityExclusionReason = emergencyCapacityExclusionReason;
exports.emergencyInvitationEligibilityFailure = emergencyInvitationEligibilityFailure;
exports.providerMapProjection = providerMapProjection;
exports.matchesProviderMapFilters = matchesProviderMapFilters;
exports.matchesRequestedTestRun = matchesRequestedTestRun;
exports.matchesEnvironmentScope = matchesEnvironmentScope;
exports.rankEmergencyCandidates = rankEmergencyCandidates;
exports.searchAdminRecords = searchAdminRecords;
exports.isCustomerUser = isCustomerUser;
exports.isApprovedProviderUser = isApprovedProviderUser;
exports.isAnyProviderUser = isAnyProviderUser;
exports.listApprovedProvidersHandler = listApprovedProvidersHandler;
exports.listAdminCustomersHandler = listAdminCustomersHandler;
exports.listAdminAllUsersHandler = listAdminAllUsersHandler;
exports.getProviderMapData = getProviderMapData;
exports.getEmergencyCandidates = getEmergencyCandidates;
exports.correctCustomerIdentity = correctCustomerIdentity;
exports.revertAccidentalProviderRegistration = revertAccidentalProviderRegistration;
exports.sendEmergencyInvitation = sendEmergencyInvitation;
exports.getAuthorizedOperationalLocation = getAuthorizedOperationalLocation;
exports.repairJobTestDataFlag = repairJobTestDataFlag;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const panel_admin_auth_1 = require("../test_accounts/panel_admin_auth");
const person_name_1 = require("../identity/person_name");
const admin_control_center_1 = require("./admin_control_center");
const staff_permissions_1 = require("./staff_permissions");
const izmir_district_centroids_1 = require("./izmir_district_centroids");
const customer_identity_private_1 = require("../payments/customer_identity_private");
const provider_match_helpers_1 = require("../marketplace/provider_match_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_QUERY_LIMIT = 100;
function normalizeTurkishSearch(value) {
    return String(value ?? '')
        .normalize('NFKD')
        .toLocaleLowerCase('tr-TR')
        .replace(/ı/g, 'i')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s@+._-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function customerIdentityProjection(id, data) {
    const firstName = String(data.firstName ?? '').trim();
    const lastName = String(data.lastName ?? '').trim();
    const structured = firstName.length > 0 && lastName.length > 0;
    const profileName = structured
        ? `${firstName} ${lastName}`
        : String(data.displayName ?? '').trim();
    const warnings = [];
    if (!firstName)
        warnings.push('first_name_missing');
    if (!lastName)
        warnings.push('last_name_missing');
    if (!structured && profileName)
        warnings.push('unstructured_display_name_only');
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
    const isCustomer = data.isCustomer === true || data.userType === 'customer' || roles.includes('customer');
    const isProvider = data.isProvider === true || data.userType === 'provider' || roles.includes('provider');
    if (isCustomer && isProvider && data.activeWorkspace == null)
        warnings.push('inconsistent_role_record');
    return {
        id,
        firstName,
        lastName,
        fullName: profileName,
        normalizedFullName: normalizeTurkishSearch(structured ? profileName : data.normalizedFullName ?? profileName),
        email: String(data.email ?? ''),
        phoneNumber: String(data.phoneNumber ?? ''),
        identityVerificationStatus: String(data.identityVerificationStatus ?? (data.phoneVerified === true ? 'phone_verified' : 'unverified')),
        profileComplete: data.profileCompleted === true && structured,
        accountStatus: String(data.accountStatus ?? (data.isActive === false ? 'inactive' : 'active')),
        createdAt: data.createdAt ?? null,
        warnings,
        isTestData: data.isTestData === true,
        testRunId: String(data.testRunId ?? data.activeSuperTestRunId ?? ''),
        environment: data.isTestData === true ? 'sandbox' : 'live',
    };
}
function stringList(value) {
    return Array.isArray(value) ? value.map(String).map((v) => v.trim()).filter(Boolean) : [];
}
function resolveProviderCapacity(data) {
    const raw = Number(data.maxConcurrentJobs);
    if (!Number.isFinite(raw) || raw < 0)
        return 1;
    return Math.max(0, raw);
}
function isProviderAtFullCapacity(provider) {
    const activeJobs = Number(provider.activeJobCount ?? 0);
    const capacity = Number.isFinite(Number(provider.capacity))
        ? Number(provider.capacity)
        : resolveProviderCapacity(provider);
    return activeJobs >= capacity;
}
function matchesEmergencyServiceContext(provider, requiredCategory) {
    const eq = (a, b) => normalizeTurkishSearch(a) === normalizeTurkishSearch(b);
    const categories = [String(provider.primaryCategory ?? ''), ...stringList(provider.serviceCategories)];
    return provider.providerStatus === 'approved'
        && provider.documentsValid === true
        && provider.availableNow === true
        && provider.emergencyCapable === true
        && categories.some((v) => eq(v, requiredCategory));
}
function emergencyCapacityExclusionReason(provider, requiredCategory) {
    if (!matchesEmergencyServiceContext(provider, requiredCategory))
        return null;
    return isProviderAtFullCapacity(provider) ? 'FULL_CAPACITY' : null;
}
function emergencyInvitationEligibilityFailure(projected, job, requiredCategory, approximateDistanceKm) {
    if (String(job.status ?? '') === 'closed')
        return 'job_closed';
    if (isProviderAtFullCapacity(projected))
        return 'FULL_CAPACITY';
    const ranked = rankEmergencyCandidates([{ ...projected, approximateDistanceKm }], requiredCategory);
    return ranked.length === 1 ? null : 'not_eligible';
}
function masked(value) {
    const text = String(value ?? '').trim();
    if (!text)
        return '';
    if (text.includes('@')) {
        const [name, domain] = text.split('@');
        return `${name.slice(0, 2)}***@${domain}`;
    }
    return text.length <= 4 ? '***' : `${text.slice(0, 2)}***${text.slice(-2)}`;
}
function providerMapProjection(id, data) {
    const centroid = data.serviceAreaCentroid;
    let lat = centroid instanceof firestore_1.GeoPoint ? centroid.latitude : Number(centroid?.lat);
    let lng = centroid instanceof firestore_1.GeoPoint ? centroid.longitude : Number(centroid?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        // No real geocoded centroid on file for this provider yet — fall back to an
        // approximate district-center pin (İzmir pilot only) so the CRM map isn't empty.
        const fallback = (0, izmir_district_centroids_1.resolveIzmirDistrictCentroid)(String(data.serviceCity ?? ''), stringList(data.serviceDistricts));
        if (fallback) {
            lat = fallback.lat;
            lng = fallback.lng;
        }
    }
    const activeJobs = Number(data.activeJobCount ?? (data.activeJobId ? 1 : 0));
    const capacity = resolveProviderCapacity(data);
    return {
        id,
        displayName: String(data.publicDisplayName ?? data.displayName ?? '').trim(),
        maskedEmail: masked(data.email),
        maskedPhone: masked(data.phoneNumber),
        serviceCountry: String(data.serviceCountry ?? 'Türkiye'),
        serviceCity: String(data.serviceCity ?? ''),
        serviceDistricts: stringList(data.serviceDistricts),
        serviceNeighborhoods: stringList(data.serviceNeighborhoods),
        serviceAreas: stringList(data.serviceAreas),
        primaryCategory: String(data.primaryCategory ?? ''),
        serviceCategories: stringList(data.serviceCategories),
        additionalSpecializations: stringList(data.subSkills),
        providerStatus: String(data.providerStatus ?? ''),
        financeEligible: data.paymentEligible === true || data.financeProfileEligible === true,
        availableNow: data.availableNow === true || data.availabilityStatus === 'available',
        emergencyCapable: data.canReceiveEmergencyJobs === true || data.acceptsEmergencyJobs === true,
        currentlyAssigned: activeJobs > 0,
        activeJobCount: activeJobs,
        capacity,
        capacityRemaining: Math.max(0, capacity - activeJobs),
        providerTier: String(data.providerTier ?? data.tier ?? ''),
        rating: Number(data.ratingAverage ?? data.rating ?? 0),
        // Was a bare `data.documentsApproved === true` check — real staff
        // approval sets `providerStatus: 'approved'` directly and never writes
        // that flat flag, so every genuinely-approved usta was silently missing
        // from the map. Reuse the same canonical check the real job-matching
        // path already relies on (resolve_service_availability.ts), 2026-10-28.
        documentsValid: (0, provider_match_helpers_1.documentsApproved)({ ...data, uid: id }) && data.documentsExpired !== true,
        teamId: String(data.activeTeamId ?? data.teamId ?? ''),
        vehicleCapability: data.hasVehicle === true,
        equipmentCapabilities: stringList(data.equipmentCapabilities),
        centroidLat: Number.isFinite(lat) ? lat : null,
        centroidLng: Number.isFinite(lng) ? lng : null,
        avgResponseMinutes: Number(data.avgResponseMinutes ?? 0),
        lastAvailabilityUpdate: data.lastAvailabilityUpdate ?? null,
        isTestData: data.isTestData === true,
        testRunId: String(data.testRunId ?? data.activeSuperTestRunId ?? ''),
        environment: data.isTestData === true ? 'sandbox' : 'live',
    };
}
function matchesProviderMapFilters(provider, filters) {
    const eq = (a, b) => normalizeTurkishSearch(a) === normalizeTurkishSearch(b);
    if (filters.city && !eq(provider.serviceCity, filters.city))
        return false;
    if (filters.district && !stringList(provider.serviceDistricts).some((v) => eq(v, filters.district)))
        return false;
    if (filters.neighborhood && !stringList(provider.serviceNeighborhoods).some((v) => eq(v, filters.neighborhood)))
        return false;
    if (filters.category) {
        const categories = [String(provider.primaryCategory ?? ''), ...stringList(provider.serviceCategories)];
        if (!categories.some((v) => eq(v, filters.category)))
            return false;
    }
    if (filters.availableOnly && provider.availableNow !== true)
        return false;
    if (filters.availableOnly && isProviderAtFullCapacity(provider))
        return false;
    if (filters.emergencyOnly && provider.emergencyCapable !== true)
        return false;
    return provider.providerStatus === 'approved' && provider.documentsValid === true;
}
function matchesRequestedTestRun(data, testRunId) {
    if (!testRunId)
        return true;
    return String(data.testRunId ?? data.activeSuperTestRunId ?? '').trim() === testRunId;
}
// Firestore's `.where('isTestData', '==', isTest)` excludes docs where the
// field was never set — real accounts created before isTestData existed (or
// via a path that never wrote it) silently vanish from the live CRM list
// even though they're genuinely live. Scope in-memory instead so "missing"
// counts as live, matching this field's fallback convention everywhere else
// (see listApprovedProvidersHandler, where this was first fixed).
function matchesEnvironmentScope(data, isTest) {
    return (data.isTestData === true) === isTest;
}
function rankEmergencyCandidates(providers, requiredCategory) {
    return providers
        .filter((p) => matchesProviderMapFilters(p, { category: requiredCategory, availableOnly: true, emergencyOnly: true }))
        .map((p) => {
        const distance = Number(p.approximateDistanceKm ?? 999);
        const response = Number(p.avgResponseMinutes ?? 999);
        const workload = Number(p.activeJobCount ?? 0);
        const tierBoost = p.providerTier === 'emergency' ? 20 : p.providerTier === 'discovery' ? 10 : 0;
        const score = tierBoost + Number(p.rating ?? 0) * 5 + Number(p.capacityRemaining ?? 0) * 4 - distance * 2 - response * 0.2 - workload * 8;
        return { ...p, eligibilityScore: score };
    })
        .sort((a, b) => Number(b.eligibilityScore) - Number(a.eligibilityScore) || String(a.id).localeCompare(String(b.id)));
}
function distanceKm(aLat, aLng, bLat, bLng) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const dLat = radians(bLat - aLat);
    const dLng = radians(bLng - aLng);
    const value = Math.sin(dLat / 2) ** 2
        + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}
function environmentFrom(body) {
    const environment = String(body.environment ?? '');
    if (environment !== 'sandbox' && environment !== 'live')
        throw new https_1.HttpsError('invalid-argument', 'Ortam geçersiz.');
    return environment;
}
async function assertAdminPermission(request, permission) {
    try {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, permission);
        return;
    }
    catch (error) {
        if (error instanceof https_1.HttpsError && error.code !== 'permission-denied')
            throw error;
    }
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
}
async function audit(request, fields) {
    await db().collection('adminAuditEvents').add({
        actorUid: request.auth.uid,
        correlationId: (0, crypto_1.randomUUID)(),
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
        ...fields,
    });
}
async function searchAdminRecords(request) {
    await assertAdminPermission(request, 'customers.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const needle = normalizeTurkishSearch(body.query);
    if (needle.length < 2)
        throw new https_1.HttpsError('invalid-argument', 'En az iki karakter girin.');
    const entityFilter = String(body.entityType ?? 'all').trim();
    const isTest = environment === 'sandbox';
    // Sandbox records always explicitly set isTestData:true (see seeding
    // scripts), so an equality filter works there. Real/live records never
    // write isTestData at all — Firestore equality (and !=) filters exclude
    // documents missing the field entirely, so `where('isTestData','==',false)`
    // silently returned zero live records. For 'live' we fetch unfiltered and
    // exclude isTestData===true in memory instead.
    const isTestDataFilter = (q) => isTest ? q.where('isTestData', '==', true) : q;
    const excludeTestData = (docs) => isTest ? docs : docs.filter((d) => d.data().isTestData !== true);
    const [usersSnap, jobsSnap, paymentsSnap, supportCasesSnap] = await Promise.all([
        isTestDataFilter(db().collection('users')).limit(MAX_QUERY_LIMIT).get(),
        isTestDataFilter(db().collection('jobs')).limit(MAX_QUERY_LIMIT).get(),
        isTestDataFilter(db().collection('payments')).limit(MAX_QUERY_LIMIT).get(),
        isTestDataFilter(db().collection('crm_cases')).limit(MAX_QUERY_LIMIT).get(),
    ]);
    const users = { docs: excludeTestData(usersSnap.docs) };
    const jobs = { docs: excludeTestData(jobsSnap.docs) };
    const payments = { docs: excludeTestData(paymentsSnap.docs) };
    const supportCases = { docs: excludeTestData(supportCasesSnap.docs) };
    const results = [];
    const include = (type) => entityFilter === 'all' || entityFilter === type;
    for (const doc of users.docs) {
        const identity = customerIdentityProjection(doc.id, doc.data());
        const provider = providerMapProjection(doc.id, doc.data());
        const haystack = normalizeTurkishSearch([
            identity.firstName, identity.lastName, identity.fullName, identity.email,
            identity.phoneNumber, provider.displayName, provider.serviceCity,
            ...provider.serviceDistricts, ...provider.serviceNeighborhoods,
            provider.primaryCategory, ...provider.serviceCategories,
        ].join(' '));
        if (!haystack.includes(needle))
            continue;
        // `isProvider` is only ever set by sandbox test-account seeding — real
        // production providers never get that boolean written (they're marked
        // via `providerStatus` / `isProviderApproved` on approval instead, see
        // admin_control_center.ts), so matching on `isProvider` alone hid every
        // live provider from admin search.
        const type = isAnyProviderUser(doc.data()) ? 'provider' : 'customer';
        if (!include(type))
            continue;
        results.push({
            type,
            ...identity,
            email: masked(identity.email),
            phoneNumber: masked(identity.phoneNumber),
            provider: doc.data().isProvider === true ? provider : null,
        });
    }
    for (const doc of jobs.docs) {
        const data = doc.data();
        const desk = data.projectDesk;
        const isProjectDesk = desk != null && typeof desk === 'object';
        const haystack = normalizeTurkishSearch([
            doc.id,
            data.title,
            data.category,
            data.district,
            data.neighborhood,
            data.city,
        ].join(' '));
        if (!haystack.includes(needle))
            continue;
        if (isProjectDesk && include('project_desk')) {
            results.push({
                type: 'project_desk',
                id: doc.id,
                title: data.title ?? doc.id,
                queue: desk?.queue ?? null,
                classification: data.projectClassification ?? desk?.classification ?? null,
                city: data.city,
                district: data.district,
                environment,
            });
            continue;
        }
        if (include('job')) {
            results.push({
                type: 'job',
                id: doc.id,
                title: data.title ?? doc.id,
                status: data.status,
                category: data.category,
                district: data.district,
                neighborhood: data.neighborhood,
                environment,
            });
        }
    }
    for (const doc of supportCases.docs) {
        const data = doc.data();
        if (!include('support_case'))
            continue;
        const haystack = normalizeTurkishSearch([
            doc.id,
            data.title,
            data.caseType,
            data.status,
            data.customerId,
            data.subject,
        ].join(' '));
        if (!haystack.includes(needle))
            continue;
        results.push({
            type: 'support_case',
            id: doc.id,
            title: data.title ?? data.subject ?? doc.id,
            caseType: data.caseType,
            status: data.status,
            environment,
        });
    }
    for (const doc of payments.docs) {
        const data = doc.data();
        if (!include('payment'))
            continue;
        if (normalizeTurkishSearch(`${doc.id} ${data.paymentReference ?? ''} ${data.conversationId ?? ''}`).includes(needle)) {
            results.push({ type: 'payment', id: doc.id, status: data.status, paymentReference: data.paymentReference, environment });
        }
    }
    return { environment, query: needle, bounded: true, limit: MAX_QUERY_LIMIT, results: results.slice(0, 50) };
}
function isCustomerUser(data) {
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
    return data.isCustomer === true || data.userType === 'customer' || roles.includes('customer');
}
function isApprovedProviderUser(data) {
    return data.isProvider === true
        && data.providerStatus === 'approved'
        && data.isProviderApproved === true;
}
// A registered provider is not necessarily an *approved* one (that's
// isApprovedProviderUser, above) — `isProvider` alone is also unreliable
// since real production signups are marked via providerStatus/roles/
// userType instead (see searchAdminRecords history). This is the "did this
// account register as a provider at all, at any approval stage" check —
// the single definition other admin surfaces (search, daily-signup counts)
// should share instead of re-deriving their own.
function isAnyProviderUser(data) {
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
    return data.isProvider === true
        || data.userType === 'provider'
        || roles.includes('provider')
        || (typeof data.providerStatus === 'string' && data.providerStatus !== '')
        || data.isProviderApproved === true;
}
async function listApprovedProvidersHandler(request) {
    await assertAdminPermission(request, 'providers.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const isTest = environment === 'sandbox';
    const limit = Math.min(Math.max(Number(body.limit ?? 100), 1), MAX_QUERY_LIMIT);
    const snap = await db().collection('users')
        .where('providerStatus', '==', 'approved')
        .where('isProviderApproved', '==', true)
        .limit(MAX_QUERY_LIMIT)
        .get();
    const scoped = snap.docs.filter((doc) => matchesEnvironmentScope(doc.data(), isTest));
    const providers = scoped.slice(0, limit).map((doc) => ({
        ...providerMapProjection(doc.id, doc.data()),
        id: doc.id,
        displayName: String(doc.data().displayName ?? doc.data().email ?? ''),
        email: masked(doc.data().email),
    }));
    return { environment, bounded: true, limit, providers };
}
async function listAdminCustomersHandler(request) {
    await assertAdminPermission(request, 'customers.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const isTest = environment === 'sandbox';
    const limit = Math.min(Math.max(Number(body.limit ?? 100), 1), MAX_QUERY_LIMIT);
    // Newest-registered-first — call-center needs to see who just joined at
    // the top, not buried in whatever order Firestore happens to return.
    const snap = await db().collection('users')
        .orderBy('createdAt', 'desc')
        .limit(MAX_QUERY_LIMIT)
        .get();
    const customers = snap.docs
        .filter((doc) => matchesEnvironmentScope(doc.data(), isTest))
        .filter((doc) => isCustomerUser(doc.data()) && !isApprovedProviderUser(doc.data()))
        .slice(0, limit)
        .map((doc) => {
        const identity = customerIdentityProjection(doc.id, doc.data());
        const data = doc.data();
        return {
            type: 'customer',
            ...identity,
            // CRM staff calling/messaging customers need the real contact
            // details, not the masked preview used in bulk search results —
            // this endpoint is already gated behind customers.read.
            email: identity.email,
            phoneNumber: identity.phoneNumber,
            city: String(data.city ?? ''),
            district: String(data.district ?? ''),
        };
    });
    return { environment, bounded: true, limit, customers };
}
/// CRM "Tüm Kullanıcılar" directory — customers and providers in one unmasked
/// contact list (name, phone, city/district). Gated on customers.read, the
/// same unmasked-contact sensitivity listAdminCustomers already uses.
async function listAdminAllUsersHandler(request) {
    await assertAdminPermission(request, 'customers.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const isTest = environment === 'sandbox';
    const limit = Math.min(Math.max(Number(body.limit ?? 100), 1), MAX_QUERY_LIMIT);
    const snap = await db().collection('users')
        .orderBy('createdAt', 'desc')
        .limit(MAX_QUERY_LIMIT)
        .get();
    const users = snap.docs
        .filter((doc) => matchesEnvironmentScope(doc.data(), isTest))
        .slice(0, limit)
        .map((doc) => {
        const data = doc.data();
        const identity = customerIdentityProjection(doc.id, data);
        const isCustomer = isCustomerUser(data);
        const isProvider = isAnyProviderUser(data);
        const userType = isCustomer && isProvider
            ? 'both'
            : isCustomer
                ? 'customer'
                : isProvider
                    ? 'provider'
                    : 'other';
        return {
            id: doc.id,
            fullName: identity.fullName,
            phoneNumber: identity.phoneNumber,
            email: identity.email,
            city: String(data.city ?? data.serviceCity ?? ''),
            district: String(data.district ?? ''),
            userType,
            createdAt: identity.createdAt,
        };
    });
    return { environment, bounded: true, limit, users };
}
async function getProviderMapData(request) {
    await assertAdminPermission(request, 'provider_map.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const testRunId = String(body.testRunId ?? '').trim() || undefined;
    const limit = Math.min(Math.max(Number(body.limit ?? 50), 1), MAX_QUERY_LIMIT);
    // `.where('isTestData', '==', environment === 'sandbox')` excludes docs
    // where the field was never set — real live ustas approved before
    // isTestData existed (or via a path that never wrote it) silently
    // vanished from the map even though they're genuinely live and approved.
    // Same trap already fixed in searchAdminRecords; scope in-memory instead
    // (matchesEnvironmentScope), same convention (2026-10-28).
    const snap = await db().collection('users')
        .where('providerStatus', '==', 'approved')
        .limit(MAX_QUERY_LIMIT).get();
    const filters = {
        city: String(body.city ?? '') || undefined,
        district: String(body.district ?? '') || undefined,
        neighborhood: String(body.neighborhood ?? '') || undefined,
        category: String(body.category ?? '') || undefined,
        availableOnly: body.availableOnly === true,
        emergencyOnly: body.emergencyOnly === true,
    };
    const providers = snap.docs
        .filter((doc) => matchesEnvironmentScope(doc.data(), environment === 'sandbox'))
        .filter((doc) => matchesRequestedTestRun(doc.data(), testRunId)).map((doc) => {
        const data = doc.data();
        (0, admin_control_center_1.assertEnvironmentIsolation)(data, environment, testRunId);
        return providerMapProjection(doc.id, data);
    }).filter((provider) => matchesProviderMapFilters(provider, filters)).slice(0, limit);
    const coverage = {};
    for (const provider of providers) {
        for (const neighborhood of provider.serviceNeighborhoods) {
            const row = coverage[neighborhood] ?? (coverage[neighborhood] = { total: 0, available: 0, emergency: 0, categories: {} });
            row.total++;
            if (provider.availableNow === true)
                row.available++;
            if (provider.emergencyCapable === true)
                row.emergency++;
            for (const category of [String(provider.primaryCategory), ...provider.serviceCategories].filter(Boolean)) {
                row.categories[category] = (row.categories[category] ?? 0) + 1;
            }
        }
    }
    return { environment, bounded: true, limit, providers, coverage };
}
async function getEmergencyCandidates(request) {
    await assertAdminPermission(request, 'emergency.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const jobId = String(body.jobId ?? '').trim();
    const testRunId = String(body.testRunId ?? '').trim() || undefined;
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği zorunludur.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    const category = String(job.categoryId ?? job.category ?? '');
    const jobCentroid = job.serviceAreaCentroid;
    const jobLat = jobCentroid instanceof firestore_1.GeoPoint ? jobCentroid.latitude : Number(jobCentroid?.lat);
    const jobLng = jobCentroid instanceof firestore_1.GeoPoint ? jobCentroid.longitude : Number(jobCentroid?.lng);
    const providersSnap = await db().collection('users')
        .where('providerStatus', '==', 'approved')
        .limit(MAX_QUERY_LIMIT).get();
    const projected = providersSnap.docs
        .filter((doc) => matchesEnvironmentScope(doc.data(), environment === 'sandbox'))
        .filter((doc) => matchesRequestedTestRun(doc.data(), testRunId)).map((doc) => {
        const data = doc.data();
        (0, admin_control_center_1.assertEnvironmentIsolation)(data, environment, testRunId);
        const provider = providerMapProjection(doc.id, data);
        const pLat = Number(provider.centroidLat);
        const pLng = Number(provider.centroidLng);
        return {
            ...provider,
            approximateDistanceKm: Number.isFinite(jobLat) && Number.isFinite(jobLng)
                && Number.isFinite(pLat) && Number.isFinite(pLng)
                ? Math.round(distanceKm(jobLat, jobLng, pLat, pLng) * 10) / 10
                : 999,
        };
    });
    const ranked = rankEmergencyCandidates(projected, category);
    const candidates = ranked.slice(0, 3).map((candidate, index) => ({
        ...candidate,
        rank: index + 1,
        rankLabel: index === 0 ? 'nearest_eligible' : index === 1 ? 'first_backup' : 'second_backup',
        eligibilityReasons: ['approved', 'documents_valid', 'available', 'service_match', 'emergency_capable'],
        estimatedArrivalMinutes: Math.max(Number(candidate.avgResponseMinutes ?? 0), Math.ceil(Number(candidate.approximateDistanceKm ?? 0) * 2)),
        acceptanceDeadlineMinutes: 10,
    }));
    const exclusions = projected.flatMap((provider) => {
        const exclusionReason = emergencyCapacityExclusionReason(provider, category);
        if (!exclusionReason)
            return [];
        return [{
                id: provider.id,
                displayName: provider.displayName,
                exclusionReason,
                activeJobCount: provider.activeJobCount,
                capacity: provider.capacity,
            }];
    });
    return { jobId, category, environment, bounded: true, limit: MAX_QUERY_LIMIT, candidates, exclusions };
}
async function correctCustomerIdentity(request) {
    console.log('CORRECT_IDENTITY_DEBUG_START', {
        hasCustomerId: Boolean(request.data?.customerId),
        hasEmail: Boolean(request.data?.email),
        hasFirstName: Boolean(request.data?.firstName),
        hasLastName: Boolean(request.data?.lastName),
        hasReason: Boolean(request.data?.reason),
        hasIdentityNumber: Boolean(request.data?.identityNumber),
        hasVerifiedAddress: Boolean(request.data?.verifiedAddress),
        environment: request.data?.environment,
    });
    await assertAdminPermission(request, 'customers.update_identity');
    console.log('CORRECT_IDENTITY_DEBUG_PERMISSION_OK');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    let targetId = String(body.customerId ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!targetId && email) {
        const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
        console.log('CORRECT_IDENTITY_DEBUG_EMAIL_LOOKUP', { email, found: !byEmail.empty });
        if (byEmail.empty)
            throw new https_1.HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
        targetId = byEmail.docs[0].id;
    }
    const firstName = (0, person_name_1.tidyName)(String(body.firstName ?? '').trim());
    const lastName = (0, person_name_1.tidyName)(String(body.lastName ?? '').trim());
    const reason = String(body.reason ?? '').trim();
    if (!targetId || !firstName || !lastName || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Ad, soyad ve gerekçe zorunludur.');
    // Optional — fills the same billing/KYC fields iyzico_checkout.ts's
    // required() reads (fullName/identityNumber/verifiedAddress), which no
    // customer-facing screen currently writes (see docs — customer KYC UI is
    // not yet built). Admin-only stopgap; never invented, only set when the
    // operator supplies the customer's own real values.
    const identityNumber = String(body.identityNumber ?? '').trim();
    const verifiedAddress = String(body.verifiedAddress ?? '').trim();
    const ref = db().collection('users').doc(targetId);
    const auditRef = db().collection('adminAuditEvents').doc();
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Müşteri bulunamadı.');
        const before = snap.data();
        console.log('CORRECT_IDENTITY_DEBUG_ISOLATION', {
            requestedEnvironment: environment,
            docEnvironment: before.environment,
            docIsTestData: before.isTestData,
            docIsProduction: before.isProduction,
        });
        (0, admin_control_center_1.assertEnvironmentIsolation)(before, environment, String(body.testRunId ?? '') || undefined);
        const beforeProjection = customerIdentityProjection(targetId, before);
        const patch = {
            firstName,
            lastName,
            fullName: `${firstName} ${lastName}`,
            normalizedFullName: normalizeTurkishSearch(`${firstName} ${lastName}`),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        };
        if (identityNumber)
            patch.hasPaymentIdentity = true;
        if (verifiedAddress)
            patch.verifiedAddress = verifiedAddress;
        tx.update(ref, patch);
        if (identityNumber) {
            tx.set(db().collection(customer_identity_private_1.CUSTOMER_PAYMENT_PRIVATE).doc(targetId), { customerId: targetId, identityNumber, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        }
        tx.create(auditRef, { actorUid: request.auth.uid, action: 'customer_identity_correction', targetType: 'customer', targetId, before: beforeProjection, after: customerIdentityProjection(targetId, { ...before, ...patch }), reason, environment, testRunId: body.testRunId ?? null, correlationId: (0, crypto_1.randomUUID)(), serverTimestamp: firestore_1.FieldValue.serverTimestamp() });
    });
    return { ok: true };
}
/**
 * Reverts an accidental provider registration on a real customer account.
 * The provider interview screen writes `isProvider:true` the moment the
 * wizard is entered (before it's submitted or reviewed) — a customer who
 * only glanced at the "Usta" workspace switcher ends up permanently
 * misrouted to the provider home on every reload, since provider outranks
 * customer in the fixed-priority resolver by design. Guarded to refuse
 * anyone whose application actually reached admin review, so this can't be
 * used to strip a real provider of their role.
 */
async function revertAccidentalProviderRegistration(request) {
    await assertAdminPermission(request, 'customers.update_identity');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const reason = String(body.reason ?? '').trim();
    let targetId = String(body.userId ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!targetId && email) {
        const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
        if (byEmail.empty)
            throw new https_1.HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
        targetId = byEmail.docs[0].id;
    }
    if (!targetId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Kullanıcı ve gerekçe zorunludur.');
    const ref = db().collection('users').doc(targetId);
    const auditRef = db().collection('adminAuditEvents').doc();
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı.');
        const before = snap.data();
        (0, admin_control_center_1.assertEnvironmentIsolation)(before, environment, String(body.testRunId ?? '') || undefined);
        const status = String(before.providerStatus ?? '');
        if (status && status !== 'pending_review') {
            throw new https_1.HttpsError('failed-precondition', 'Bu hesabın usta başvurusu incelemeye alınmış veya onaylanmış — bu araçla geri alınamaz.');
        }
        // provider_interview_screen.dart also arrayUnions 'provider' into roles
        // the moment the wizard opens — UserModel.hasRole/hasProviderCapability
        // check roles independently of isProvider, so leaving it behind kept
        // routing the account to the provider home. FieldValue.arrayRemove
        // rejected this document's roles value (nested-array validation error),
        // so filter and write the plain array instead.
        const existingRoles = Array.isArray(before.roles) ? before.roles : [];
        const patch = {
            isProvider: false,
            roles: existingRoles.filter((r) => r !== 'provider'),
            providerStatus: firestore_1.FieldValue.delete(),
            providerTier: firestore_1.FieldValue.delete(),
            isProviderApproved: firestore_1.FieldValue.delete(),
            selectedCategories: firestore_1.FieldValue.delete(),
            serviceCategories: firestore_1.FieldValue.delete(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        };
        tx.update(ref, patch);
        tx.create(auditRef, {
            actorUid: request.auth.uid,
            action: 'accidental_provider_registration_reverted',
            targetType: 'customer',
            targetId,
            before: { isProvider: before.isProvider ?? null, providerStatus: before.providerStatus ?? null },
            after: { isProvider: false, providerStatus: null },
            reason,
            environment,
            testRunId: body.testRunId ?? null,
            correlationId: (0, crypto_1.randomUUID)(),
            serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { ok: true };
}
async function sendEmergencyInvitation(request) {
    await assertAdminPermission(request, 'emergency.invite');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const jobId = String(body.jobId ?? '').trim();
    const providerId = String(body.providerId ?? '').trim();
    const reason = String(body.reason ?? '').trim();
    const testRunId = String(body.testRunId ?? '').trim() || undefined;
    if (!jobId || !providerId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Davet bilgileri eksik.');
    const jobRef = db().collection('jobs').doc(jobId);
    const providerRef = db().collection('users').doc(providerId);
    const invitationRef = db().collection('emergencyAdminInvitations').doc(`${jobId}_${providerId}`);
    const auditRef = db().collection('adminAuditEvents').doc();
    await db().runTransaction(async (tx) => {
        const [jobSnap, providerSnap, existing] = await Promise.all([tx.get(jobRef), tx.get(providerRef), tx.get(invitationRef)]);
        if (!jobSnap.exists || !providerSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş veya usta bulunamadı.');
        if (existing.exists)
            throw new https_1.HttpsError('already-exists', 'Bu acil davet daha önce gönderildi.');
        const job = jobSnap.data();
        const provider = providerSnap.data();
        (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
        (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
        const projected = providerMapProjection(providerId, provider);
        const category = String(job.categoryId ?? job.category ?? '');
        const invitationFailure = emergencyInvitationEligibilityFailure(projected, job, category, body.approximateDistanceKm);
        if (invitationFailure === 'FULL_CAPACITY')
            throw new https_1.HttpsError('failed-precondition', 'Usta kapasitesi dolu.');
        if (invitationFailure != null)
            throw new https_1.HttpsError('failed-precondition', 'Usta bu acil iş için uygun değil.');
        const { validateSchedulingAssignment, recordSchedulingDenial } = await Promise.resolve().then(() => __importStar(require('../marketplace/scheduling_system')));
        const schedulingValidation = await validateSchedulingAssignment({
            providerId,
            job: { ...job, id: jobId },
            environment,
            testRunId,
            isEmergency: true,
            excludeJobId: jobId,
        });
        if (!schedulingValidation.ok) {
            await recordSchedulingDenial({
                actorId: request.auth.uid,
                actorRole: 'emergency_dispatch',
                action: 'emergency_invitation_denied',
                jobId,
                providerId,
                reason: schedulingValidation.reason,
                environment,
                testRunId: testRunId ?? null,
                correlationId: (0, crypto_1.randomUUID)(),
            });
            throw new https_1.HttpsError('failed-precondition', schedulingValidation.reason);
        }
        tx.create(invitationRef, { jobId, providerId, status: 'pending', acceptanceDeadline: body.acceptanceDeadline ?? null, requiredEquipment: job.requiredEquipment ?? [], isTestData: job.isTestData === true, testRunId: testRunId ?? null, environment, createdAt: firestore_1.FieldValue.serverTimestamp(), createdByAdminUid: request.auth.uid });
        tx.create(auditRef, { actorUid: request.auth.uid, action: 'emergency_invitation_sent', targetType: 'emergency_invitation', targetId: invitationRef.id, before: null, after: { jobId, providerId, status: 'pending' }, reason, environment, testRunId: testRunId ?? null, correlationId: (0, crypto_1.randomUUID)(), serverTimestamp: firestore_1.FieldValue.serverTimestamp() });
    });
    return { ok: true, invitationId: invitationRef.id };
}
async function getAuthorizedOperationalLocation(request) {
    await assertAdminPermission(request, 'operational_location.read');
    const body = (request.data ?? {});
    const environment = environmentFrom(body);
    const jobId = String(body.jobId ?? '').trim();
    const reason = String(body.reason ?? '').trim();
    const testRunId = String(body.testRunId ?? '').trim() || undefined;
    if (!jobId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'İş ve erişim gerekçesi zorunludur.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    const activeStatuses = new Set(['accepted', 'in_progress', 'waiting_customer_confirmation']);
    if (!activeStatuses.has(String(job.status ?? '')) || job.addressAccessEnabled !== true) {
        throw new https_1.HttpsError('permission-denied', 'Konum erişimi bu iş için etkin değil.');
    }
    await audit(request, { action: 'exact_operational_location_access', targetType: 'job', targetId: jobId, reason, environment, testRunId: testRunId ?? null });
    return { jobId, operationalLocation: job.operationalLocation ?? null, exactAddress: job.address ?? null, correlationAudited: true };
}
/**
 * One-off admin correction for a real job wrongly stamped isTestData:true at
 * creation (root cause: the owning user's account carried isTestAccount:true).
 * Every provider/admin candidate query filters isTestData==false, so a
 * mis-stamped real job is invisible everywhere at once with no other symptom
 * — this is the fix path, since the client is not allowed to write this field
 * directly (firestore.rules' isValidStaffAdminJobUpdate whitelist excludes
 * it, by design, to keep sandbox isolation server-verified). Also clears the
 * owning customer's isTestAccount flag so their next job isn't affected too.
 */
async function repairJobTestDataFlag(request) {
    await assertAdminPermission(request, 'customers.update_identity');
    const body = (request.data ?? {});
    const jobId = String(body.jobId ?? '').trim();
    const reason = String(body.reason ?? '').trim();
    if (!jobId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'jobId ve gerekçe zorunludur.');
    const jobRef = db().collection('jobs').doc(jobId);
    const auditRef = db().collection('adminAuditEvents').doc();
    const result = await db().runTransaction(async (tx) => {
        const jobSnap = await tx.get(jobRef);
        if (!jobSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const job = jobSnap.data();
        const customerId = String(job.customerId ?? '');
        let customerFlagCleared = false;
        if (customerId) {
            const userRef = db().collection('users').doc(customerId);
            const userSnap = await tx.get(userRef);
            if (userSnap.exists && userSnap.data()?.isTestAccount === true) {
                tx.update(userRef, { isTestAccount: false, updatedAt: firestore_1.FieldValue.serverTimestamp() });
                customerFlagCleared = true;
            }
        }
        tx.update(jobRef, { isTestData: false, updatedAt: firestore_1.FieldValue.serverTimestamp() });
        tx.create(auditRef, {
            actorUid: request.auth.uid,
            action: 'job_test_data_flag_repair',
            targetType: 'job',
            targetId: jobId,
            before: { isTestData: job.isTestData ?? null },
            after: { isTestData: false },
            reason,
            customerId,
            customerFlagCleared,
            correlationId: (0, crypto_1.randomUUID)(),
            serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
        });
        return { customerId, customerFlagCleared, previousIsTestData: job.isTestData ?? null };
    });
    return { ok: true, jobId, ...result };
}
exports.adminGlobalSearch = (0, https_1.onCall)({ enforceAppCheck: true }, searchAdminRecords);
exports.listAdminApprovedProviders = (0, https_1.onCall)({ enforceAppCheck: true }, listApprovedProvidersHandler);
exports.listAdminCustomers = (0, https_1.onCall)({ enforceAppCheck: true }, listAdminCustomersHandler);
exports.listAdminAllUsers = (0, https_1.onCall)({ enforceAppCheck: true }, listAdminAllUsersHandler);
exports.getAdminProviderMap = (0, https_1.onCall)({ enforceAppCheck: true }, getProviderMapData);
exports.getAdminEmergencyCandidates = (0, https_1.onCall)({ enforceAppCheck: true }, getEmergencyCandidates);
exports.correctAdminCustomerIdentity = (0, https_1.onCall)({ enforceAppCheck: true }, correctCustomerIdentity);
exports.adminRevertAccidentalProviderRegistration = (0, https_1.onCall)({ enforceAppCheck: true }, revertAccidentalProviderRegistration);
exports.sendAdminEmergencyInvitation = (0, https_1.onCall)({ enforceAppCheck: true }, sendEmergencyInvitation);
exports.getAdminOperationalLocation = (0, https_1.onCall)({ enforceAppCheck: true }, getAuthorizedOperationalLocation);
exports.repairAdminJobTestDataFlag = (0, https_1.onCall)({ enforceAppCheck: true }, repairJobTestDataFlag);
