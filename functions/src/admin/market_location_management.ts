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
import { allServices } from '../services/service_catalog';
import { TR_PROVINCES_DISTRICTS, allProvinceNames } from './tr_provinces';

type Json = Record<string, unknown>;
const db = () => adminFirestore();

function districtsForProvince(city: string): string[] {
  const cityLabel = normalizeCityLabel(city);
  const key = Object.keys(TR_PROVINCES_DISTRICTS).find(
    (province) => normalizeCityLabel(province) === cityLabel,
  );
  return key ? TR_PROVINCES_DISTRICTS[key] : [];
}

const IZMIR_DISTRICTS = districtsForProvince('İzmir');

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

/**
 * A place has one document id, so a province with live settings can never also
 * have test settings: every test customer saw it as closed. With
 * `sandboxReadsLiveMarket` a test request follows the live opening of the place
 * (read only; the job itself stays marked as test data). A live request never
 * sees test settings.
 */
export function marketDocForEnvironment(
  doc: MarketLocationSettings | null,
  params: { environment: 'sandbox' | 'live'; testRunId?: string; sandboxReadsLiveMarket?: boolean },
): MarketLocationSettings | null {
  if (!doc) return null;
  if (params.environment === 'live') return doc.isTestData ? null : doc;
  if (!doc.isTestData) return params.sandboxReadsLiveMarket ? doc : null;
  if (params.testRunId && doc.testRunId && doc.testRunId !== params.testRunId) return null;
  return doc;
}

async function resolveMarketContext(params: {
  city: string;
  district: string;
  environment: 'sandbox' | 'live';
  testRunId?: string;
  sandboxReadsLiveMarket?: boolean;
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
  const filterDoc = (doc: MarketLocationSettings | null) =>
    marketDocForEnvironment(doc, params);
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
  sandboxReadsLiveMarket?: boolean;
}): Promise<{ categoryOverrides: Record<string, boolean> }> {
  const environment = params.environment ?? 'live';
  const { effective, cityDoc, districtDoc } = await resolveMarketContext({
    city: params.city,
    district: params.district,
    environment,
    testRunId: params.testRunId,
    sandboxReadsLiveMarket: params.sandboxReadsLiveMarket,
  });
  const scopeResolved = resolveScopeUsed(effective, districtDoc, cityDoc);
  const result = evaluateMarketEligibility(effective, params.action, scopeResolved);
  if (!result.allowed) {
    // usta_opening.ts reads the overrides: a category closed by hand stays closed.
    throw new HttpsError('failed-precondition', result.message ?? CONSUMER_DENIED_MESSAGE, {
      categoryOverrides: effective.categoryOverrides ?? {},
    });
  }
  return { categoryOverrides: effective.categoryOverrides ?? {} };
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

/**
 * Read-only Phase 18 readiness metric. Counts districts whose effective
 * configuration really allows consumer onboarding; it does not mutate or
 * activate a market.
 */
export async function countEnabledIzmirConsumerDistricts(params: {
  environment: 'sandbox' | 'live';
  testRunId?: string;
}): Promise<number> {
  let enabled = 0;
  for (const district of IZMIR_DISTRICTS) {
    const ctx = await resolveMarketContext({
      city: 'İzmir',
      district,
      environment: params.environment,
      testRunId: params.testRunId,
    });
    if (ctx.effective.consumerOnboarding) enabled += 1;
  }
  return enabled;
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
  const districts = districtsForProvince(cityLabel);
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
  const query = String(request.data?.query ?? '').trim().toLowerCase();
  const provinces = allProvinceNames().filter((city) => {
    if (!query) return true;
    return normalizeMarketKey(city).includes(normalizeMarketKey(query));
  });
  const rows = await Promise.all(
    provinces.map((city) => summarizeCity(city, environment, testRunId)),
  );
  return {
    cities: rows,
    provinceCount: allProvinceNames().length,
    environment,
    testRunId: testRunId ?? null,
  };
}

export async function getAdminMarketLocationDetailHandler(request: CallableRequest<Json>) {
  await assertMarketRead(request);
  const environment = resolveEnvironment(request.data ?? {});
  const testRunId = resolveTestRunId(request.data ?? {});
  const city = normalizeCityLabel(request.data?.city ?? '');
  if (!city) throw new HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
  const districts = districtsForProvince(city);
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
      categoryOverrides: ctx.effective.categoryOverrides ?? {},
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
    // Firestore's set() rejects `undefined` values outright (patch.testRunId
    // is `undefined` for live/non-sandbox writes) — FieldValue.delete() is
    // the correct sentinel to clear/omit a field, mirroring the working
    // pattern already used a few lines below in setCategoryAvailabilityOverrideHandler.
    testRunId: environment === 'sandbox' ? testRunId : FieldValue.delete(),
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

/**
 * Bir kategorinin bir ilçedeki manuel admin durumunu ayarlar/kaldırır.
 * available:true -> otomatik usta-eşleşmesinden bağımsız açık.
 * available:false -> otomatik usta-eşleşmesinden bağımsız kapalı.
 * available:null -> override kaldırılır, otomatik usta-eşleşmesine döner
 * (eski davranış). Usta-varsa-açılır otomatik sistemin manuel admin
 * kontrolüyle değiştirilmesi talebi için eklendi.
 */
export async function setCategoryAvailabilityOverrideHandler(request: CallableRequest<Json>) {
  const actor = await assertMarketManage(request);
  const data = request.data ?? {};
  const reason = requireReason(data);
  const environment = resolveEnvironment(data);
  const testRunId = resolveTestRunId(data);
  if (environment === 'sandbox' && !testRunId) {
    throw new HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
  }
  assertSandboxWriteIsolation(actor, environment, testRunId);
  const city = normalizeCityLabel(data.city ?? '');
  const district = normalizeDistrictLabel(data.district ?? '');
  const categoryId = String(data.categoryId ?? '').trim();
  if (!city || !district) throw new HttpsError('invalid-argument', 'Şehir ve ilçe bilgisi gerekli.');
  if (!categoryId) throw new HttpsError('invalid-argument', 'Kategori kimliği gerekli.');
  const availableRaw = data.available;
  const clear = availableRaw === null || availableRaw === undefined;
  const available = availableRaw === true;

  const docId = marketDocId('district', { city, district });
  const docRef = db().collection('market_locations').doc(docId);
  const beforeSnap = await docRef.get();
  const before = beforeSnap.exists ? parseMarketLocationDoc(docId, beforeSnap.data() as Json) : null;
  const base = defaultDistrictSettings(city, district, environment);
  const correlationId = randomUUID();

  // merge:true only touches the fields listed below — this deliberately does
  // NOT spread `before`/`base` here, since a document already carrying real
  // normalJobs/consumerOnboarding settings (set via updateMarketLocationSettingsHandler)
  // must not be reset back to defaults by an unrelated category-toggle write.
  // scopeType/country/etc. are only needed the very first time this doc is
  // created (beforeSnap.exists === false); after that merge:true preserves them.
  const baseIfNew = beforeSnap.exists
    ? {}
    : {
        scopeType: base.scopeType,
        country: base.country,
        city: base.city,
        district: base.district,
        normalizedCountry: base.normalizedCountry,
        normalizedCity: base.normalizedCity,
        normalizedDistrict: base.normalizedDistrict,
        marketState: base.marketState,
        consumerOnboarding: base.consumerOnboarding,
        corporateOnboarding: base.corporateOnboarding,
        providerOnboarding: base.providerOnboarding,
        normalJobs: base.normalJobs,
        emergencyJobs: base.emergencyJobs,
      };

  await docRef.set(
    {
      ...baseIfNew,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: environment === 'sandbox' ? testRunId : FieldValue.delete(),
      updatedByStaffId: actor.staffId,
      lastChangeReason: reason,
      updatedAt: FieldValue.serverTimestamp(),
      // Nested-map merge (not a dot-path top-level key): Firestore's
      // set(..., {merge:true}) deep-merges a nested object, updating only
      // this categoryId inside categoryOverrides and leaving sibling
      // category entries untouched.
      categoryOverrides: {
        [categoryId]: clear ? FieldValue.delete() : available,
      },
    },
    { merge: true },
  );

  await db().collection('adminAuditEvents').add({
    actorUid: actor.staffId,
    action: 'category_availability_override',
    targetType: 'market_location',
    targetId: docId,
    reason,
    environment,
    testRunId: testRunId ?? null,
    correlationId,
    before: before ? sanitizeMarketProjection(before as unknown as Json) : null,
    after: { categoryId, available: clear ? null : available },
    serverTimestamp: FieldValue.serverTimestamp(),
  });

  return { ok: true, id: docId, categoryId, available: clear ? null : available, correlationId };
}

/**
 * "Kayıtlı usta yok ama kendi (sisteme kayıtlı olmayan) ekibim işi
 * halledebilir" senaryosu için: bir ilin TÜM ilçelerinde TÜM katalog
 * kategorilerini manuel "usta var" (categoryOverrides[categoryId]=true)
 * olarak işaretler — normal otomatik usta-eşleşmesini (resolveServiceAvailability
 * içindeki providerCoversLocation/providerServesCategory) tamamen atlar, tıpkı
 * setCategoryAvailabilityOverrideHandler'ın tek kategori için yaptığı gibi.
 * Sonuç: müşteri iş talebi oluşturabilir (create_customer_job_request.ts artık
 * bloklamaz) ama işi hiçbir kayıtlı usta otomatik görmez — personel bu işleri
 * CRM'den görüp dispatchJobToInternalTeam ile kendi ekibine manuel yönlendirmelidir.
 * Bilinçli olarak sadece consumerOnboarding/normalJobs vb. ile aynı yerde,
 * tek bir set() çağrısıyla birlikte yazılır (ilçe başına 15+ ayrı çağrı yerine).
 */
export async function bulkOpenCityAllCategoriesHandler(request: CallableRequest<Json>) {
  const actor = await assertMarketManage(request);
  const data = request.data ?? {};
  const reason = requireReason(data);
  const environment = resolveEnvironment(data);
  const testRunId = resolveTestRunId(data);
  if (environment === 'sandbox' && !testRunId) {
    throw new HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
  }
  assertSandboxWriteIsolation(actor, environment, testRunId);
  const city = normalizeCityLabel(data.city ?? '');
  if (!city) throw new HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
  const districts = districtsForProvince(city);
  if (districts.length === 0) {
    throw new HttpsError('invalid-argument', 'Bu il için ilçe listesi bulunamadı.');
  }

  const categoryIds = allServices().map((s) => s.serviceId);
  const categoryOverrides: Record<string, boolean> = {};
  for (const id of categoryIds) categoryOverrides[id] = true;

  await Promise.all(
    districts.map(async (district) => {
      const districtLabel = normalizeDistrictLabel(district);
      const docId = marketDocId('district', { city, district: districtLabel });
      const base = defaultDistrictSettings(city, districtLabel, environment);
      await db()
        .collection('market_locations')
        .doc(docId)
        .set(
          {
            ...base,
            marketState: 'customer_pilot',
            consumerOnboarding: true,
            corporateOnboarding: true,
            providerOnboarding: true,
            normalJobs: true,
            emergencyJobs: true,
            environment,
            isTestData: environment === 'sandbox',
            testRunId: environment === 'sandbox' ? testRunId : FieldValue.delete(),
            updatedByStaffId: actor.staffId,
            lastChangeReason: reason,
            updatedAt: FieldValue.serverTimestamp(),
            categoryOverrides,
          },
          { merge: true },
        );
    }),
  );

  await db()
    .collection('adminAuditEvents')
    .add({
      actorUid: actor.staffId,
      action: 'market_location_bulk_open_all_categories',
      targetType: 'market_location',
      targetId: `city:${city}`,
      reason,
      environment,
      testRunId: testRunId ?? null,
      districtCount: districts.length,
      categoryCount: categoryIds.length,
      serverTimestamp: FieldValue.serverTimestamp(),
    });

  return { ok: true, districtCount: districts.length, categoryCount: categoryIds.length };
}

export async function resolveMarketEligibilityForAddress(params: {
  city: string;
  district: string;
  action: MarketAction;
  environment?: 'sandbox' | 'live';
  testRunId?: string;
  sandboxReadsLiveMarket?: boolean;
}) {
  const city = normalizeCityLabel(params.city);
  const district = normalizeDistrictLabel(params.district);
  const environment = params.environment ?? 'live';
  const { effective, cityDoc, districtDoc } = await resolveMarketContext({
    city,
    district,
    environment,
    testRunId: params.testRunId,
    sandboxReadsLiveMarket: params.sandboxReadsLiveMarket,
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
    categoryOverrides: effective.categoryOverrides ?? {},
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
export const setCategoryAvailabilityOverride = onCall({ cors: true }, setCategoryAvailabilityOverrideHandler);
export const getMarketEligibility = onCall({ cors: true }, getMarketEligibilityHandler);
export const getIzmirPilotStatus = onCall({ cors: true }, getIzmirPilotStatusHandler);
export const bulkOpenCityAllCategories = onCall({ cors: true }, bulkOpenCityAllCategoriesHandler);
