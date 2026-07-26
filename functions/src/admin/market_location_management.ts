import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  CONSUMER_DENIED_MESSAGE,
  CORPORATE_DENIED_MESSAGE,
  IZMIR_PILOT_REVIEW_MESSAGE,
  IZMIR_PILOT_TARGET,
  MarketAction,
  MarketLocationSettings,
  defaultCitySettings,
  defaultCountrySettings,
  defaultDistrictSettings,
  evaluateMarketEligibility,
  isCleanPilotJob,
  marketDocId,
  normalizeCityLabel,
  normalizeDistrictLabel,
  normalizeMarketKey,
  parseMarketLocationDoc,
  pilotReviewRequired,
  resolveEffectiveMarketSettings,
  resolveScopeUsed,
  sanitizeMarketProjection,
} from './market_location_policy';
import { assertStaffPermission, loadStaffContext } from './staff_permissions';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const IZMIR_DISTRICTS = [
  'Bornova', 'Karşıyaka', 'Konak', 'Buca', 'Çiğli', 'Gaziemir', 'Bayraklı',
  'Bergama', 'Çeşme', 'Dikili', 'Foça', 'Karaburun', 'Kemalpaşa', 'Kınık',
  'Kiraz', 'Menderes', 'Menemen', 'Narlıdere', 'Ödemiş', 'Seferihisar',
  'Selçuk', 'Tire', 'Torbalı', 'Urla', 'Karabağlar', 'Balçova',
];

function requireReason(data: Json): string {
  const reason = String(data.reason ?? '').trim();
  if (reason.length < 3) throw new HttpsError('invalid-argument', 'İşlem gerekçesi zorunludur.');
  return reason;
}

function resolveEnvironment(data: Json): 'sandbox' | 'live' {
  return String(data.environment ?? 'live').trim() === 'sandbox' ? 'sandbox' : 'live';
}

function resolveTestRunId(data: Json): string | undefined {
  const value = String(data.testRunId ?? '').trim();
  return value || undefined;
}

async function assertMarketManage(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffPermission(actor, 'market_locations.manage');
  if (actor.employmentStatus === 'suspended') {
    throw new HttpsError('permission-denied', 'Hesabınız aktif değil.');
  }
  return actor;
}

async function assertMarketRead(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffPermission(actor, 'market_locations.read');
  return actor;
}

function assertSandboxWriteIsolation(
  actor: Awaited<ReturnType<typeof loadStaffContext>>,
  environment: 'sandbox' | 'live',
  testRunId?: string,
): void {
  if (environment === 'sandbox') {
    if (actor.isProtectedSuperAdmin && testRunId) {
      return;
    }
    if (!actor.isTestData) {
      throw new HttpsError('permission-denied', 'Sandbox pazar ayarları yalnızca test personeli tarafından yönetilebilir.');
    }
    if (testRunId && actor.testRunId && testRunId !== actor.testRunId) {
      throw new HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
    }
    return;
  }
  if (actor.isTestData) {
    throw new HttpsError('permission-denied', 'Test personeli canlı pazar ayarlarını değiştiremez.');
  }
}

async function loadMarketDoc(id: string): Promise<MarketLocationSettings | null> {
  const snap = await db().collection('market_locations').doc(id).get();
  if (!snap.exists) return null;
  return parseMarketLocationDoc(snap.id, snap.data() as Json);
}

async function resolveMarketContext(params: {
  city: string;
  district: string;
  environment: 'sandbox' | 'live';
  testRunId?: string;
}) {
  const cityLabel = normalizeCityLabel(params.city);
  const districtLabel = normalizeDistrictLabel(params.district);
  const countryId = marketDocId('country', { country: 'Türkiye' });
  const cityId = marketDocId('city', { city: cityLabel });
  const districtId = marketDocId('district', { city: cityLabel, district: districtLabel });
  const [countryDoc, cityDoc, districtDoc] = await Promise.all([
    loadMarketDoc(countryId),
    loadMarketDoc(cityId),
    loadMarketDoc(districtId),
  ]);
  const filterDoc = (doc: MarketLocationSettings | null) => {
    if (!doc) return null;
    if (params.environment === 'sandbox') {
      if (!doc.isTestData) return null;
      if (params.testRunId && doc.testRunId && doc.testRunId !== params.testRunId) return null;
    } else if (doc.isTestData) {
      return null;
    }
    return doc;
  };
  const effective = resolveEffectiveMarketSettings({
    city: cityLabel,
    district: districtLabel,
    countryDoc: filterDoc(countryDoc),
    cityDoc: filterDoc(cityDoc),
    districtDoc: filterDoc(districtDoc),
    environment: params.environment,
  });
  return {
    cityLabel,
    districtLabel,
    effective,
    countryDoc: filterDoc(countryDoc),
    cityDoc: filterDoc(cityDoc),
    districtDoc: filterDoc(districtDoc),
  };
}

export async function assertMarketLocationAllowed(params: {
  city: string;
  district: string;
  action: MarketAction;
  environment?: 'sandbox' | 'live';
  testRunId?: string;
}): Promise<void> {
  const environment = params.environment ?? 'live';
  const { effective, cityDoc, districtDoc } = await resolveMarketContext({
    city: params.city,
    district: params.district,
    environment,
    testRunId: params.testRunId,
  });
  const scopeResolved = resolveScopeUsed(effective, districtDoc, cityDoc);
  const result = evaluateMarketEligibility(effective, params.action, scopeResolved);
  if (!result.allowed) {
    throw new HttpsError('failed-precondition', result.message ?? CONSUMER_DENIED_MESSAGE);
  }
}

async function countJobsForCity(
  cityKey: string,
  environment: 'sandbox' | 'live',
  testRunId?: string,
): Promise<Json[]> {
  let query = db().collection('jobs').where('city', '==', normalizeCityLabel(cityKey)).limit(250);
  if (environment === 'sandbox' && testRunId) {
    query = db()
      .collection('jobs')
      .where('isTestData', '==', true)
      .where('testRunId', '==', testRunId)
      .limit(250);
  }
  const snap = await query.get();
  return snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() } as Json))
    .filter((job) => normalizeMarketKey(job.city ?? job.serviceCity ?? '') === cityKey);
}

export async function buildIzmirPilotStatus(params: {
  environment: 'sandbox' | 'live';
  testRunId?: string;
}) {
  const jobs = await countJobsForCity('izmir', params.environment, params.testRunId);
  const cleanJobs = jobs.filter(isCleanPilotJob);
  const activeJobs = jobs.filter((job) => {
    const status = String(job.status ?? '');
    return status !== 'closed' && status !== 'cancelled';
  });
  const correctionJobs = jobs.filter(
    (job) => job.correctionRequired === true || String(job.correctionStatus ?? '') === 'open',
  );
  const districtBreakdown: Record<string, number> = {};
  const categoryBreakdown: Record<string, number> = {};
  for (const job of cleanJobs) {
    const district = normalizeDistrictLabel(job.district ?? '');
    const category = String(job.categoryName ?? job.category ?? 'unknown');
    districtBreakdown[district] = (districtBreakdown[district] ?? 0) + 1;
    categoryBreakdown[category] = (categoryBreakdown[category] ?? 0) + 1;
  }
  const cleanCount = cleanJobs.length;
  return {
    city: 'İzmir',
    targetCleanJobs: IZMIR_PILOT_TARGET,
    cleanJobsCompleted: cleanCount,
    activeJobs: activeJobs.length,
    correctionRequiredJobs: correctionJobs.length,
    complaints: jobs.filter((j) => j.hasOpenComplaint === true).length,
    disputes: jobs.filter((j) => j.hasOpenDispute === true).length,
    cancellations: jobs.filter((j) => String(j.status ?? '') === 'cancelled').length,
    paymentFailures: jobs.filter((j) => String(j.paymentStatus ?? '') === 'failed').length,
    providerReleasePending: jobs.filter((j) => String(j.paymentStatus ?? '') === 'paid_held').length,
    districtBreakdown,
    categoryBreakdown,
    pilotReviewRequired: pilotReviewRequired(cleanCount),
    pilotReviewMessage: pilotReviewRequired(cleanCount) ? IZMIR_PILOT_REVIEW_MESSAGE : null,
    automaticExpansionBlocked: true,
  };
}

async function summarizeCity(city: string, environment: 'sandbox' | 'live', testRunId?: string) {
  const cityLabel = normalizeCityLabel(city);
  const cityId = marketDocId('city', { city: cityLabel });
  const cityDoc = await loadMarketDoc(cityId);
  const effectiveCity = resolveEffectiveMarketSettings({
    city: cityLabel,
    district: '',
    cityDoc: cityDoc && ((environment === 'sandbox') === cityDoc.isTestData) ? cityDoc : null,
    environment,
  });
  const districts = cityLabel === 'İzmir' ? IZMIR_DISTRICTS : [];
  let enabledConsumer = 0;
  let enabledCorporate = 0;
  for (const district of districts) {
    const ctx = await resolveMarketContext({ city: cityLabel, district, environment, testRunId });
    if (ctx.effective.consumerOnboarding) enabledConsumer += 1;
    if (ctx.effective.corporateOnboarding) enabledCorporate += 1;
  }
  const pilot = cityLabel === 'İzmir'
    ? await buildIzmirPilotStatus({ environment, testRunId })
    : null;
  return sanitizeMarketProjection({
    id: cityId,
    city: cityLabel,
    marketState: effectiveCity.marketState,
    consumerOnboarding: effectiveCity.consumerOnboarding,
    corporateOnboarding: effectiveCity.corporateOnboarding,
    providerOnboarding: effectiveCity.providerOnboarding,
    normalJobs: effectiveCity.normalJobs,
    emergencyJobs: effectiveCity.emergencyJobs,
    isPilotCity: effectiveCity.isPilotCity === true,
    enabledConsumerDistrictCount: enabledConsumer,
    enabledCorporateDistrictCount: enabledCorporate,
    providerApplicationStatus: effectiveCity.providerOnboarding ? 'open' : 'closed',
    activeJobs: pilot?.activeJobs ?? 0,
    cleanCompletedJobs: pilot?.cleanJobsCompleted ?? 0,
    unresolvedQualityCases: pilot?.correctionRequiredJobs ?? 0,
    uncoveredCategories: 0,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: testRunId ?? null,
    pilotReviewRequired: pilot?.pilotReviewRequired ?? false,
    pilotReviewMessage: pilot?.pilotReviewMessage ?? null,
  });
}

export async function getAdminMarketLocationsHandler(request: CallableRequest<Json>) {
  await assertMarketRead(request);
  const environment = resolveEnvironment(request.data ?? {});
  const testRunId = resolveTestRunId(request.data ?? {});
  const cities = ['İzmir', 'Ankara', 'İstanbul'];
  const rows = await Promise.all(cities.map((city) => summarizeCity(city, environment, testRunId)));
  return { cities: rows, environment, testRunId: testRunId ?? null };
}

export async function getAdminMarketLocationDetailHandler(request: CallableRequest<Json>) {
  await assertMarketRead(request);
  const environment = resolveEnvironment(request.data ?? {});
  const testRunId = resolveTestRunId(request.data ?? {});
  const city = normalizeCityLabel(request.data?.city ?? '');
  if (!city) throw new HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
  const districts = city === 'İzmir' ? IZMIR_DISTRICTS : [];
  const districtRows = [];
  for (const district of districts) {
    const ctx = await resolveMarketContext({ city, district, environment, testRunId });
    districtRows.push(sanitizeMarketProjection({
      id: marketDocId('district', { city, district }),
      city,
      district,
      marketState: ctx.effective.marketState,
      consumerOnboarding: ctx.effective.consumerOnboarding,
      corporateOnboarding: ctx.effective.corporateOnboarding,
      providerOnboarding: ctx.effective.providerOnboarding,
      normalJobs: ctx.effective.normalJobs,
      emergencyJobs: ctx.effective.emergencyJobs,
      lastChangeReason: ctx.districtDoc?.lastChangeReason ?? ctx.cityDoc?.lastChangeReason ?? null,
      updatedAt: ctx.districtDoc?.updatedAt ?? ctx.cityDoc?.updatedAt ?? null,
      updatedByStaffId: ctx.districtDoc?.updatedByStaffId ?? ctx.cityDoc?.updatedByStaffId ?? null,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: testRunId ?? null,
    }));
  }
  const citySummary = await summarizeCity(city, environment, testRunId);
  return { city: citySummary, districts: districtRows, environment, testRunId: testRunId ?? null };
}

export async function updateMarketLocationSettingsHandler(request: CallableRequest<Json>) {
  const actor = await assertMarketManage(request);
  const data = request.data ?? {};
  const reason = requireReason(data);
  const environment = resolveEnvironment(data);
  const testRunId = resolveTestRunId(data);
  if (environment === 'sandbox' && !testRunId) {
    throw new HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
  }
  assertSandboxWriteIsolation(actor, environment, testRunId);
  const scopeType = String(data.scopeType ?? 'district') as 'country' | 'city' | 'district';
  const city = normalizeCityLabel(data.city ?? '');
  const district = normalizeDistrictLabel(data.district ?? '');
  if (scopeType !== 'country' && !city) {
    throw new HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
  }
  if (scopeType === 'district' && !district) {
    throw new HttpsError('invalid-argument', 'İlçe bilgisi gerekli.');
  }
  const docId =
    scopeType === 'country'
      ? marketDocId('country', { country: 'Türkiye' })
      : scopeType === 'city'
        ? marketDocId('city', { city })
        : marketDocId('district', { city, district });
  const beforeSnap = await db().collection('market_locations').doc(docId).get();
  const before = beforeSnap.exists ? parseMarketLocationDoc(docId, beforeSnap.data() as Json) : null;
  const base =
    scopeType === 'country'
      ? defaultCountrySettings(environment)
      : scopeType === 'city'
        ? defaultCitySettings(city, environment)
        : defaultDistrictSettings(city, district, environment);
  const patch: MarketLocationSettings = {
    ...base,
    marketState: String(data.marketState ?? base.marketState) as MarketLocationSettings['marketState'],
    consumerOnboarding: data.consumerOnboarding === true,
    corporateOnboarding: data.corporateOnboarding === true,
    providerOnboarding: data.providerOnboarding !== false,
    normalJobs: data.normalJobs === true,
    emergencyJobs: data.emergencyJobs === true,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: environment === 'sandbox' ? testRunId : undefined,
    updatedByStaffId: actor.staffId,
    lastChangeReason: reason,
  };
  const correlationId = randomUUID();
  await db().collection('market_locations').doc(docId).set({
    ...patch,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await db().collection('adminAuditEvents').add({
    actorUid: actor.staffId,
    action: 'market_location_update',
    targetType: 'market_location',
    targetId: docId,
    reason,
    environment,
    testRunId: testRunId ?? null,
    correlationId,
    before: before ? sanitizeMarketProjection(before as unknown as Json) : null,
    after: sanitizeMarketProjection(patch as unknown as Json),
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return { ok: true, id: docId, correlationId, after: sanitizeMarketProjection(patch as unknown as Json) };
}

export async function resolveMarketEligibilityForAddress(params: {
  city: string;
  district: string;
  action: MarketAction;
  environment?: 'sandbox' | 'live';
  testRunId?: string;
}) {
  const city = normalizeCityLabel(params.city);
  const district = normalizeDistrictLabel(params.district);
  const environment = params.environment ?? 'live';
  const { effective, cityDoc, districtDoc } = await resolveMarketContext({
    city,
    district,
    environment,
    testRunId: params.testRunId,
  });
  const scopeResolved = resolveScopeUsed(effective, districtDoc, cityDoc);
  const result = evaluateMarketEligibility(effective, params.action, scopeResolved);
  return {
    ...result,
    city,
    district,
    environment,
    testRunId: params.testRunId ?? null,
    consumerMessage: params.action === 'corporate_onboarding' ? CORPORATE_DENIED_MESSAGE : CONSUMER_DENIED_MESSAGE,
  };
}

export async function getMarketEligibilityHandler(request: CallableRequest<Json>) {
  const data = request.data ?? {};
  const city = normalizeCityLabel(data.city ?? '');
  const district = normalizeDistrictLabel(data.district ?? '');
  const action = String(data.action ?? 'normal_job') as MarketAction;
  if (!city || !district) {
    throw new HttpsError('invalid-argument', 'Hizmet adresi için şehir ve ilçe gerekli.');
  }
  return resolveMarketEligibilityForAddress({
    city,
    district,
    action,
    environment: resolveEnvironment(data),
    testRunId: resolveTestRunId(data),
  });
}

export async function getIzmirPilotStatusHandler(request: CallableRequest<Json>) {
  await assertMarketRead(request);
  const environment = resolveEnvironment(request.data ?? {});
  const testRunId = resolveTestRunId(request.data ?? {});
  return buildIzmirPilotStatus({ environment, testRunId });
}

export const getAdminMarketLocations = onCall({ cors: true }, getAdminMarketLocationsHandler);
export const getAdminMarketLocationDetail = onCall({ cors: true }, getAdminMarketLocationDetailHandler);
export const updateMarketLocationSettings = onCall({ cors: true }, updateMarketLocationSettingsHandler);
export const getMarketEligibility = onCall({ cors: true }, getMarketEligibilityHandler);
export const getIzmirPilotStatus = onCall({ cors: true }, getIzmirPilotStatusHandler);
