import { randomUUID } from 'crypto';
import { FieldValue, GeoPoint } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertPanelAdmin } from '../test_accounts/panel_admin_auth';
import { tidyName } from '../identity/person_name';
import { assertEnvironmentIsolation } from './admin_control_center';
import { assertStaffPermission, loadStaffContext, PermissionScope } from './staff_permissions';
import { resolveIzmirDistrictCentroid } from './izmir_district_centroids';
import { CUSTOMER_PAYMENT_PRIVATE } from '../payments/customer_identity_private';
import { documentsApproved as resolveDocumentsApproved, ProviderUserDoc } from '../marketplace/provider_match_helpers';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';
const db = () => adminFirestore();
const MAX_QUERY_LIMIT = 100;

export function normalizeTurkishSearch(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKD')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s@+._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function customerIdentityProjection(id: string, data: Json): Json {
  const firstName = String(data.firstName ?? '').trim();
  const lastName = String(data.lastName ?? '').trim();
  const structured = firstName.length > 0 && lastName.length > 0;
  const profileName = structured
    ? `${firstName} ${lastName}`
    : String(data.displayName ?? '').trim();
  const warnings: string[] = [];
  if (!firstName) warnings.push('first_name_missing');
  if (!lastName) warnings.push('last_name_missing');
  if (!structured && profileName) warnings.push('unstructured_display_name_only');
  const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
  const isCustomer = data.isCustomer === true || data.userType === 'customer' || roles.includes('customer');
  const isProvider = data.isProvider === true || data.userType === 'provider' || roles.includes('provider');
  if (isCustomer && isProvider && data.activeWorkspace == null) warnings.push('inconsistent_role_record');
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

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((v) => v.trim()).filter(Boolean) : [];
}

export function resolveProviderCapacity(data: Json): number {
  const raw = Number(data.maxConcurrentJobs);
  if (!Number.isFinite(raw) || raw < 0) return 1;
  return Math.max(0, raw);
}

export function isProviderAtFullCapacity(provider: Json): boolean {
  const activeJobs = Number(provider.activeJobCount ?? 0);
  const capacity = Number.isFinite(Number(provider.capacity))
    ? Number(provider.capacity)
    : resolveProviderCapacity(provider);
  return activeJobs >= capacity;
}

export function matchesEmergencyServiceContext(provider: Json, requiredCategory: string): boolean {
  const eq = (a: unknown, b: unknown) => normalizeTurkishSearch(a) === normalizeTurkishSearch(b);
  const categories = [String(provider.primaryCategory ?? ''), ...stringList(provider.serviceCategories)];
  return provider.providerStatus === 'approved'
    && provider.documentsValid === true
    && provider.availableNow === true
    && provider.emergencyCapable === true
    && categories.some((v) => eq(v, requiredCategory));
}

export function emergencyCapacityExclusionReason(provider: Json, requiredCategory: string): 'FULL_CAPACITY' | null {
  if (!matchesEmergencyServiceContext(provider, requiredCategory)) return null;
  return isProviderAtFullCapacity(provider) ? 'FULL_CAPACITY' : null;
}

export function emergencyInvitationEligibilityFailure(
  projected: Json,
  job: Json,
  requiredCategory: string,
  approximateDistanceKm: unknown,
): 'FULL_CAPACITY' | 'job_closed' | 'not_eligible' | null {
  if (String(job.status ?? '') === 'closed') return 'job_closed';
  if (isProviderAtFullCapacity(projected)) return 'FULL_CAPACITY';
  const ranked = rankEmergencyCandidates([{ ...projected, approximateDistanceKm }], requiredCategory);
  return ranked.length === 1 ? null : 'not_eligible';
}

function masked(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.includes('@')) {
    const [name, domain] = text.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return text.length <= 4 ? '***' : `${text.slice(0, 2)}***${text.slice(-2)}`;
}

export function providerMapProjection(id: string, data: Json): Json {
  const centroid = data.serviceAreaCentroid as Json | GeoPoint | undefined;
  let lat = centroid instanceof GeoPoint ? centroid.latitude : Number((centroid as Json | undefined)?.lat);
  let lng = centroid instanceof GeoPoint ? centroid.longitude : Number((centroid as Json | undefined)?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    // No real geocoded centroid on file for this provider yet — fall back to an
    // approximate district-center pin (İzmir pilot only) so the CRM map isn't empty.
    const fallback = resolveIzmirDistrictCentroid(
      String(data.serviceCity ?? ''),
      stringList(data.serviceDistricts),
    );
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
    documentsValid:
      resolveDocumentsApproved({ ...data, uid: id } as ProviderUserDoc) && data.documentsExpired !== true,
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

export type ProviderMapFilters = {
  city?: string; district?: string; neighborhood?: string; category?: string;
  availableOnly?: boolean; emergencyOnly?: boolean;
};

export function matchesProviderMapFilters(provider: Json, filters: ProviderMapFilters): boolean {
  const eq = (a: unknown, b: unknown) => normalizeTurkishSearch(a) === normalizeTurkishSearch(b);
  if (filters.city && !eq(provider.serviceCity, filters.city)) return false;
  if (filters.district && !stringList(provider.serviceDistricts).some((v) => eq(v, filters.district))) return false;
  if (filters.neighborhood && !stringList(provider.serviceNeighborhoods).some((v) => eq(v, filters.neighborhood))) return false;
  if (filters.category) {
    const categories = [String(provider.primaryCategory ?? ''), ...stringList(provider.serviceCategories)];
    if (!categories.some((v) => eq(v, filters.category))) return false;
  }
  if (filters.availableOnly && provider.availableNow !== true) return false;
  if (filters.availableOnly && isProviderAtFullCapacity(provider)) return false;
  if (filters.emergencyOnly && provider.emergencyCapable !== true) return false;
  return provider.providerStatus === 'approved' && provider.documentsValid === true;
}

export function matchesRequestedTestRun(data: Json, testRunId?: string): boolean {
  if (!testRunId) return true;
  return String(data.testRunId ?? data.activeSuperTestRunId ?? '').trim() === testRunId;
}

// Firestore's `.where('isTestData', '==', isTest)` excludes docs where the
// field was never set — real accounts created before isTestData existed (or
// via a path that never wrote it) silently vanish from the live CRM list
// even though they're genuinely live. Scope in-memory instead so "missing"
// counts as live, matching this field's fallback convention everywhere else
// (see listApprovedProvidersHandler, where this was first fixed).
export function matchesEnvironmentScope(data: Json, isTest: boolean): boolean {
  return (data.isTestData === true) === isTest;
}

export function rankEmergencyCandidates(providers: Json[], requiredCategory: string): Json[] {
  return providers
    .filter((p) => matchesProviderMapFilters(p, { category: requiredCategory, availableOnly: true, emergencyOnly: true }))
    .map((p): Json => {
      const distance = Number(p.approximateDistanceKm ?? 999);
      const response = Number(p.avgResponseMinutes ?? 999);
      const workload = Number(p.activeJobCount ?? 0);
      const tierBoost = p.providerTier === 'emergency' ? 20 : p.providerTier === 'discovery' ? 10 : 0;
      const score = tierBoost + Number(p.rating ?? 0) * 5 + Number(p.capacityRemaining ?? 0) * 4 - distance * 2 - response * 0.2 - workload * 8;
      return { ...p, eligibilityScore: score };
    })
    .sort((a, b) => Number(b.eligibilityScore) - Number(a.eligibilityScore) || String(a.id).localeCompare(String(b.id)));
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(bLat - aLat);
  const dLng = radians(bLng - aLng);
  const value = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function environmentFrom(body: Json): Environment {
  const environment = String(body.environment ?? '') as Environment;
  if (environment !== 'sandbox' && environment !== 'live') throw new HttpsError('invalid-argument', 'Ortam geçersiz.');
  return environment;
}

async function assertAdminPermission(request: CallableRequest, permission: PermissionScope): Promise<void> {
  try {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, permission);
    return;
  } catch (error) {
    if (error instanceof HttpsError && error.code !== 'permission-denied') throw error;
  }
  await assertPanelAdmin(request);
}

async function audit(request: CallableRequest, fields: Json): Promise<void> {
  await db().collection('adminAuditEvents').add({
    actorUid: request.auth!.uid,
    correlationId: randomUUID(),
    serverTimestamp: FieldValue.serverTimestamp(),
    ...fields,
  });
}

export async function searchAdminRecords(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'customers.read');
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  const needle = normalizeTurkishSearch(body.query);
  if (needle.length < 2) throw new HttpsError('invalid-argument', 'En az iki karakter girin.');
  const entityFilter = String(body.entityType ?? 'all').trim();
  const isTest = environment === 'sandbox';
  // Sandbox records always explicitly set isTestData:true (see seeding
  // scripts), so an equality filter works there. Real/live records never
  // write isTestData at all — Firestore equality (and !=) filters exclude
  // documents missing the field entirely, so `where('isTestData','==',false)`
  // silently returned zero live records. For 'live' we fetch unfiltered and
  // exclude isTestData===true in memory instead.
  const isTestDataFilter = <T>(q: FirebaseFirestore.Query<T>) =>
    isTest ? q.where('isTestData', '==', true) : q;
  const excludeTestData = (docs: FirebaseFirestore.QueryDocumentSnapshot[]) =>
    isTest ? docs : docs.filter((d) => d.data().isTestData !== true);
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
  const results: Json[] = [];
  const include = (type: string) => entityFilter === 'all' || entityFilter === type;
  for (const doc of users.docs) {
    const identity = customerIdentityProjection(doc.id, doc.data());
    const provider = providerMapProjection(doc.id, doc.data());
    const haystack = normalizeTurkishSearch([
      identity.firstName, identity.lastName, identity.fullName, identity.email,
      identity.phoneNumber, provider.displayName, provider.serviceCity,
      ...(provider.serviceDistricts as string[]), ...(provider.serviceNeighborhoods as string[]),
      provider.primaryCategory, ...(provider.serviceCategories as string[]),
    ].join(' '));
    if (!haystack.includes(needle)) continue;
    // `isProvider` is only ever set by sandbox test-account seeding — real
    // production providers never get that boolean written (they're marked
    // via `providerStatus` / `isProviderApproved` on approval instead, see
    // admin_control_center.ts), so matching on `isProvider` alone hid every
    // live provider from admin search.
    const type = isAnyProviderUser(doc.data()) ? 'provider' : 'customer';
    if (!include(type)) continue;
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
    const desk = data.projectDesk as Json | undefined;
    const isProjectDesk = desk != null && typeof desk === 'object';
    const haystack = normalizeTurkishSearch([
      doc.id,
      data.title,
      data.category,
      data.district,
      data.neighborhood,
      data.city,
    ].join(' '));
    if (!haystack.includes(needle)) continue;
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
    if (!include('support_case')) continue;
    const haystack = normalizeTurkishSearch([
      doc.id,
      data.title,
      data.caseType,
      data.status,
      data.customerId,
      data.subject,
    ].join(' '));
    if (!haystack.includes(needle)) continue;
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
    if (!include('payment')) continue;
    if (normalizeTurkishSearch(`${doc.id} ${data.paymentReference ?? ''} ${data.conversationId ?? ''}`).includes(needle)) {
      results.push({ type: 'payment', id: doc.id, status: data.status, paymentReference: data.paymentReference, environment });
    }
  }
  return { environment, query: needle, bounded: true, limit: MAX_QUERY_LIMIT, results: results.slice(0, 50) };
}

export function isCustomerUser(data: Json): boolean {
  const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
  return data.isCustomer === true || data.userType === 'customer' || roles.includes('customer');
}

export function isApprovedProviderUser(data: Json): boolean {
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
export function isAnyProviderUser(data: Json): boolean {
  const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
  return data.isProvider === true
    || data.userType === 'provider'
    || roles.includes('provider')
    || (typeof data.providerStatus === 'string' && data.providerStatus !== '')
    || data.isProviderApproved === true;
}

export async function listApprovedProvidersHandler(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'providers.read');
  const body = (request.data ?? {}) as Json;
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

export async function listAdminCustomersHandler(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'customers.read');
  const body = (request.data ?? {}) as Json;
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
export async function listAdminAllUsersHandler(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'customers.read');
  const body = (request.data ?? {}) as Json;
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

export async function getProviderMapData(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'provider_map.read');
  const body = (request.data ?? {}) as Json;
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
  const filters: ProviderMapFilters = {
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
    assertEnvironmentIsolation(data, environment, testRunId);
    return providerMapProjection(doc.id, data);
  }).filter((provider) => matchesProviderMapFilters(provider, filters)).slice(0, limit);
  const coverage: Record<string, { total: number; available: number; emergency: number; categories: Record<string, number> }> = {};
  for (const provider of providers) {
    for (const neighborhood of provider.serviceNeighborhoods as string[]) {
      const row = coverage[neighborhood] ??= { total: 0, available: 0, emergency: 0, categories: {} };
      row.total++;
      if (provider.availableNow === true) row.available++;
      if (provider.emergencyCapable === true) row.emergency++;
      for (const category of [String(provider.primaryCategory), ...(provider.serviceCategories as string[])].filter(Boolean)) {
        row.categories[category] = (row.categories[category] ?? 0) + 1;
      }
    }
  }
  return { environment, bounded: true, limit, providers, coverage };
}

export async function getEmergencyCandidates(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'emergency.read');
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  const jobId = String(body.jobId ?? '').trim();
  const testRunId = String(body.testRunId ?? '').trim() || undefined;
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği zorunludur.');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  assertEnvironmentIsolation(job, environment, testRunId);
  const category = String(job.categoryId ?? job.category ?? '');
  const jobCentroid = job.serviceAreaCentroid as Json | GeoPoint | undefined;
  const jobLat = jobCentroid instanceof GeoPoint ? jobCentroid.latitude : Number((jobCentroid as Json | undefined)?.lat);
  const jobLng = jobCentroid instanceof GeoPoint ? jobCentroid.longitude : Number((jobCentroid as Json | undefined)?.lng);
  const providersSnap = await db().collection('users')
    .where('providerStatus', '==', 'approved')
    .limit(MAX_QUERY_LIMIT).get();
  const projected: Json[] = providersSnap.docs
    .filter((doc) => matchesEnvironmentScope(doc.data(), environment === 'sandbox'))
    .filter((doc) => matchesRequestedTestRun(doc.data(), testRunId)).map((doc) => {
    const data = doc.data();
    assertEnvironmentIsolation(data, environment, testRunId);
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
    if (!exclusionReason) return [];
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

export async function correctCustomerIdentity(request: CallableRequest): Promise<Json> {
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
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  let targetId = String(body.customerId ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!targetId && email) {
    const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
    console.log('CORRECT_IDENTITY_DEBUG_EMAIL_LOOKUP', { email, found: !byEmail.empty });
    if (byEmail.empty) throw new HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
    targetId = byEmail.docs[0].id;
  }
  const firstName = tidyName(String(body.firstName ?? '').trim());
  const lastName = tidyName(String(body.lastName ?? '').trim());
  const reason = String(body.reason ?? '').trim();
  if (!targetId || !firstName || !lastName || !reason) throw new HttpsError('invalid-argument', 'Ad, soyad ve gerekçe zorunludur.');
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
    if (!snap.exists) throw new HttpsError('not-found', 'Müşteri bulunamadı.');
    const before = snap.data() as Json;
    console.log('CORRECT_IDENTITY_DEBUG_ISOLATION', {
      requestedEnvironment: environment,
      docEnvironment: before.environment,
      docIsTestData: before.isTestData,
      docIsProduction: before.isProduction,
    });
    assertEnvironmentIsolation(before, environment, String(body.testRunId ?? '') || undefined);
    const beforeProjection = customerIdentityProjection(targetId, before);
    const patch: Json = {
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      normalizedFullName: normalizeTurkishSearch(`${firstName} ${lastName}`),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (identityNumber) patch.hasPaymentIdentity = true;
    if (verifiedAddress) patch.verifiedAddress = verifiedAddress;
    tx.update(ref, patch);
    if (identityNumber) {
      tx.set(
        db().collection(CUSTOMER_PAYMENT_PRIVATE).doc(targetId),
        { customerId: targetId, identityNumber, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    }
    tx.create(auditRef, { actorUid: request.auth!.uid, action: 'customer_identity_correction', targetType: 'customer', targetId, before: beforeProjection, after: customerIdentityProjection(targetId, { ...before, ...patch }), reason, environment, testRunId: body.testRunId ?? null, correlationId: randomUUID(), serverTimestamp: FieldValue.serverTimestamp() });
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
export async function revertAccidentalProviderRegistration(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'customers.update_identity');
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  const reason = String(body.reason ?? '').trim();
  let targetId = String(body.userId ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!targetId && email) {
    const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
    if (byEmail.empty) throw new HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
    targetId = byEmail.docs[0].id;
  }
  if (!targetId || !reason) throw new HttpsError('invalid-argument', 'Kullanıcı ve gerekçe zorunludur.');
  const ref = db().collection('users').doc(targetId);
  const auditRef = db().collection('adminAuditEvents').doc();
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Kullanıcı bulunamadı.');
    const before = snap.data() as Json;
    assertEnvironmentIsolation(before, environment, String(body.testRunId ?? '') || undefined);
    const status = String(before.providerStatus ?? '');
    if (status && status !== 'pending_review') {
      throw new HttpsError(
        'failed-precondition',
        'Bu hesabın usta başvurusu incelemeye alınmış veya onaylanmış — bu araçla geri alınamaz.',
      );
    }
    // provider_interview_screen.dart also arrayUnions 'provider' into roles
    // the moment the wizard opens — UserModel.hasRole/hasProviderCapability
    // check roles independently of isProvider, so leaving it behind kept
    // routing the account to the provider home. FieldValue.arrayRemove
    // rejected this document's roles value (nested-array validation error),
    // so filter and write the plain array instead.
    const existingRoles = Array.isArray(before.roles) ? before.roles : [];
    const patch: Json = {
      isProvider: false,
      roles: existingRoles.filter((r) => r !== 'provider'),
      providerStatus: FieldValue.delete(),
      providerTier: FieldValue.delete(),
      isProviderApproved: FieldValue.delete(),
      selectedCategories: FieldValue.delete(),
      serviceCategories: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    tx.update(ref, patch);
    tx.create(auditRef, {
      actorUid: request.auth!.uid,
      action: 'accidental_provider_registration_reverted',
      targetType: 'customer',
      targetId,
      before: { isProvider: before.isProvider ?? null, providerStatus: before.providerStatus ?? null },
      after: { isProvider: false, providerStatus: null },
      reason,
      environment,
      testRunId: body.testRunId ?? null,
      correlationId: randomUUID(),
      serverTimestamp: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true };
}

export async function sendEmergencyInvitation(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'emergency.invite');
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  const jobId = String(body.jobId ?? '').trim();
  const providerId = String(body.providerId ?? '').trim();
  const reason = String(body.reason ?? '').trim();
  const testRunId = String(body.testRunId ?? '').trim() || undefined;
  if (!jobId || !providerId || !reason) throw new HttpsError('invalid-argument', 'Davet bilgileri eksik.');
  const jobRef = db().collection('jobs').doc(jobId);
  const providerRef = db().collection('users').doc(providerId);
  const invitationRef = db().collection('emergencyAdminInvitations').doc(`${jobId}_${providerId}`);
  const auditRef = db().collection('adminAuditEvents').doc();
  await db().runTransaction(async (tx) => {
    const [jobSnap, providerSnap, existing] = await Promise.all([tx.get(jobRef), tx.get(providerRef), tx.get(invitationRef)]);
    if (!jobSnap.exists || !providerSnap.exists) throw new HttpsError('not-found', 'İş veya usta bulunamadı.');
    if (existing.exists) throw new HttpsError('already-exists', 'Bu acil davet daha önce gönderildi.');
    const job = jobSnap.data() as Json;
    const provider = providerSnap.data() as Json;
    assertEnvironmentIsolation(job, environment, testRunId);
    assertEnvironmentIsolation(provider, environment, testRunId);
    const projected = providerMapProjection(providerId, provider);
    const category = String(job.categoryId ?? job.category ?? '');
    const invitationFailure = emergencyInvitationEligibilityFailure(projected, job, category, body.approximateDistanceKm);
    if (invitationFailure === 'FULL_CAPACITY') throw new HttpsError('failed-precondition', 'Usta kapasitesi dolu.');
    if (invitationFailure != null) throw new HttpsError('failed-precondition', 'Usta bu acil iş için uygun değil.');
    const { validateSchedulingAssignment, recordSchedulingDenial } = await import('../marketplace/scheduling_system');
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
        actorId: request.auth!.uid,
        actorRole: 'emergency_dispatch',
        action: 'emergency_invitation_denied',
        jobId,
        providerId,
        reason: schedulingValidation.reason,
        environment,
        testRunId: testRunId ?? null,
        correlationId: randomUUID(),
      });
      throw new HttpsError('failed-precondition', schedulingValidation.reason);
    }
    tx.create(invitationRef, { jobId, providerId, status: 'pending', acceptanceDeadline: body.acceptanceDeadline ?? null, requiredEquipment: job.requiredEquipment ?? [], isTestData: job.isTestData === true, testRunId: testRunId ?? null, environment, createdAt: FieldValue.serverTimestamp(), createdByAdminUid: request.auth!.uid });
    tx.create(auditRef, { actorUid: request.auth!.uid, action: 'emergency_invitation_sent', targetType: 'emergency_invitation', targetId: invitationRef.id, before: null, after: { jobId, providerId, status: 'pending' }, reason, environment, testRunId: testRunId ?? null, correlationId: randomUUID(), serverTimestamp: FieldValue.serverTimestamp() });
  });
  return { ok: true, invitationId: invitationRef.id };
}

export async function getAuthorizedOperationalLocation(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'operational_location.read');
  const body = (request.data ?? {}) as Json;
  const environment = environmentFrom(body);
  const jobId = String(body.jobId ?? '').trim();
  const reason = String(body.reason ?? '').trim();
  const testRunId = String(body.testRunId ?? '').trim() || undefined;
  if (!jobId || !reason) throw new HttpsError('invalid-argument', 'İş ve erişim gerekçesi zorunludur.');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  assertEnvironmentIsolation(job, environment, testRunId);
  const activeStatuses = new Set(['accepted', 'in_progress', 'waiting_customer_confirmation']);
  if (!activeStatuses.has(String(job.status ?? '')) || job.addressAccessEnabled !== true) {
    throw new HttpsError('permission-denied', 'Konum erişimi bu iş için etkin değil.');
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
export async function repairJobTestDataFlag(request: CallableRequest): Promise<Json> {
  await assertAdminPermission(request, 'customers.update_identity');
  const body = (request.data ?? {}) as Json;
  const jobId = String(body.jobId ?? '').trim();
  const reason = String(body.reason ?? '').trim();
  if (!jobId || !reason) throw new HttpsError('invalid-argument', 'jobId ve gerekçe zorunludur.');

  const jobRef = db().collection('jobs').doc(jobId);
  const auditRef = db().collection('adminAuditEvents').doc();
  const result = await db().runTransaction(async (tx) => {
    const jobSnap = await tx.get(jobRef);
    if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() as Json;
    const customerId = String(job.customerId ?? '');
    let customerFlagCleared = false;
    if (customerId) {
      const userRef = db().collection('users').doc(customerId);
      const userSnap = await tx.get(userRef);
      if (userSnap.exists && userSnap.data()?.isTestAccount === true) {
        tx.update(userRef, { isTestAccount: false, updatedAt: FieldValue.serverTimestamp() });
        customerFlagCleared = true;
      }
    }
    tx.update(jobRef, { isTestData: false, updatedAt: FieldValue.serverTimestamp() });
    tx.create(auditRef, {
      actorUid: request.auth!.uid,
      action: 'job_test_data_flag_repair',
      targetType: 'job',
      targetId: jobId,
      before: { isTestData: job.isTestData ?? null },
      after: { isTestData: false },
      reason,
      customerId,
      customerFlagCleared,
      correlationId: randomUUID(),
      serverTimestamp: FieldValue.serverTimestamp(),
    });
    return { customerId, customerFlagCleared, previousIsTestData: job.isTestData ?? null };
  });

  return { ok: true, jobId, ...result };
}

export const adminGlobalSearch = onCall({ enforceAppCheck: true }, searchAdminRecords);
export const listAdminApprovedProviders = onCall({ enforceAppCheck: true }, listApprovedProvidersHandler);
export const listAdminCustomers = onCall({ enforceAppCheck: true }, listAdminCustomersHandler);
export const listAdminAllUsers = onCall({ enforceAppCheck: true }, listAdminAllUsersHandler);
export const getAdminProviderMap = onCall({ enforceAppCheck: true }, getProviderMapData);
export const getAdminEmergencyCandidates = onCall({ enforceAppCheck: true }, getEmergencyCandidates);
export const correctAdminCustomerIdentity = onCall({ enforceAppCheck: true }, correctCustomerIdentity);
export const adminRevertAccidentalProviderRegistration = onCall({ enforceAppCheck: true }, revertAccidentalProviderRegistration);
export const sendAdminEmergencyInvitation = onCall({ enforceAppCheck: true }, sendEmergencyInvitation);
export const getAdminOperationalLocation = onCall({ enforceAppCheck: true }, getAuthorizedOperationalLocation);
export const repairAdminJobTestDataFlag = onCall({ enforceAppCheck: true }, repairJobTestDataFlag);
