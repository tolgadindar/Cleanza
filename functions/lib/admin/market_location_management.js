"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkOpenCityAllCategories = exports.getIzmirPilotStatus = exports.getMarketEligibility = exports.setCategoryAvailabilityOverride = exports.updateMarketLocationSettings = exports.getAdminMarketLocationDetail = exports.getAdminMarketLocations = void 0;
exports.marketDocForEnvironment = marketDocForEnvironment;
exports.assertMarketLocationAllowed = assertMarketLocationAllowed;
exports.buildIzmirPilotStatus = buildIzmirPilotStatus;
exports.countEnabledIzmirConsumerDistricts = countEnabledIzmirConsumerDistricts;
exports.getAdminMarketLocationsHandler = getAdminMarketLocationsHandler;
exports.getAdminMarketLocationDetailHandler = getAdminMarketLocationDetailHandler;
exports.updateMarketLocationSettingsHandler = updateMarketLocationSettingsHandler;
exports.setCategoryAvailabilityOverrideHandler = setCategoryAvailabilityOverrideHandler;
exports.bulkOpenCityAllCategoriesHandler = bulkOpenCityAllCategoriesHandler;
exports.resolveMarketEligibilityForAddress = resolveMarketEligibilityForAddress;
exports.getMarketEligibilityHandler = getMarketEligibilityHandler;
exports.getIzmirPilotStatusHandler = getIzmirPilotStatusHandler;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const market_location_policy_1 = require("./market_location_policy");
const staff_permissions_1 = require("./staff_permissions");
const service_catalog_1 = require("../services/service_catalog");
const tr_provinces_1 = require("./tr_provinces");
const db = () => (0, admin_sdk_1.adminFirestore)();
function districtsForProvince(city) {
    const cityLabel = (0, market_location_policy_1.normalizeCityLabel)(city);
    const key = Object.keys(tr_provinces_1.TR_PROVINCES_DISTRICTS).find((province) => (0, market_location_policy_1.normalizeCityLabel)(province) === cityLabel);
    return key ? tr_provinces_1.TR_PROVINCES_DISTRICTS[key] : [];
}
const IZMIR_DISTRICTS = districtsForProvince('İzmir');
function requireReason(data) {
    const reason = String(data.reason ?? '').trim();
    if (reason.length < 3)
        throw new https_1.HttpsError('invalid-argument', 'İşlem gerekçesi zorunludur.');
    return reason;
}
function resolveEnvironment(data) {
    return String(data.environment ?? 'live').trim() === 'sandbox' ? 'sandbox' : 'live';
}
function resolveTestRunId(data) {
    const value = String(data.testRunId ?? '').trim();
    return value || undefined;
}
async function assertMarketManage(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(actor, 'market_locations.manage');
    if (actor.employmentStatus === 'suspended') {
        throw new https_1.HttpsError('permission-denied', 'Hesabınız aktif değil.');
    }
    return actor;
}
async function assertMarketRead(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(actor, 'market_locations.read');
    return actor;
}
function assertSandboxWriteIsolation(actor, environment, testRunId) {
    if (environment === 'sandbox') {
        if (actor.isProtectedSuperAdmin && testRunId) {
            return;
        }
        if (!actor.isTestData) {
            throw new https_1.HttpsError('permission-denied', 'Sandbox pazar ayarları yalnızca test personeli tarafından yönetilebilir.');
        }
        if (testRunId && actor.testRunId && testRunId !== actor.testRunId) {
            throw new https_1.HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
        }
        return;
    }
    if (actor.isTestData) {
        throw new https_1.HttpsError('permission-denied', 'Test personeli canlı pazar ayarlarını değiştiremez.');
    }
}
async function loadMarketDoc(id) {
    const snap = await db().collection('market_locations').doc(id).get();
    if (!snap.exists)
        return null;
    return (0, market_location_policy_1.parseMarketLocationDoc)(snap.id, snap.data());
}
/**
 * A place has one document id, so a province with live settings can never also
 * have test settings: every test customer saw it as closed. With
 * `sandboxReadsLiveMarket` a test request follows the live opening of the place
 * (read only; the job itself stays marked as test data). A live request never
 * sees test settings.
 */
function marketDocForEnvironment(doc, params) {
    if (!doc)
        return null;
    if (params.environment === 'live')
        return doc.isTestData ? null : doc;
    if (!doc.isTestData)
        return params.sandboxReadsLiveMarket ? doc : null;
    if (params.testRunId && doc.testRunId && doc.testRunId !== params.testRunId)
        return null;
    return doc;
}
async function resolveMarketContext(params) {
    const cityLabel = (0, market_location_policy_1.normalizeCityLabel)(params.city);
    const districtLabel = (0, market_location_policy_1.normalizeDistrictLabel)(params.district);
    const countryId = (0, market_location_policy_1.marketDocId)('country', { country: 'Türkiye' });
    const cityId = (0, market_location_policy_1.marketDocId)('city', { city: cityLabel });
    const districtId = (0, market_location_policy_1.marketDocId)('district', { city: cityLabel, district: districtLabel });
    const [countryDoc, cityDoc, districtDoc] = await Promise.all([
        loadMarketDoc(countryId),
        loadMarketDoc(cityId),
        loadMarketDoc(districtId),
    ]);
    const filterDoc = (doc) => marketDocForEnvironment(doc, params);
    const effective = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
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
async function assertMarketLocationAllowed(params) {
    const environment = params.environment ?? 'live';
    const { effective, cityDoc, districtDoc } = await resolveMarketContext({
        city: params.city,
        district: params.district,
        environment,
        testRunId: params.testRunId,
        sandboxReadsLiveMarket: params.sandboxReadsLiveMarket,
    });
    const scopeResolved = (0, market_location_policy_1.resolveScopeUsed)(effective, districtDoc, cityDoc);
    const result = (0, market_location_policy_1.evaluateMarketEligibility)(effective, params.action, scopeResolved);
    if (!result.allowed) {
        // usta_opening.ts reads the overrides: a category closed by hand stays closed.
        throw new https_1.HttpsError('failed-precondition', result.message ?? market_location_policy_1.CONSUMER_DENIED_MESSAGE, {
            categoryOverrides: effective.categoryOverrides ?? {},
        });
    }
    return { categoryOverrides: effective.categoryOverrides ?? {} };
}
async function countJobsForCity(cityKey, environment, testRunId) {
    let query = db().collection('jobs').where('city', '==', (0, market_location_policy_1.normalizeCityLabel)(cityKey)).limit(250);
    if (environment === 'sandbox' && testRunId) {
        query = db()
            .collection('jobs')
            .where('isTestData', '==', true)
            .where('testRunId', '==', testRunId)
            .limit(250);
    }
    const snap = await query.get();
    return snap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((job) => (0, market_location_policy_1.normalizeMarketKey)(job.city ?? job.serviceCity ?? '') === cityKey);
}
async function buildIzmirPilotStatus(params) {
    const jobs = await countJobsForCity('izmir', params.environment, params.testRunId);
    const cleanJobs = jobs.filter(market_location_policy_1.isCleanPilotJob);
    const activeJobs = jobs.filter((job) => {
        const status = String(job.status ?? '');
        return status !== 'closed' && status !== 'cancelled';
    });
    const correctionJobs = jobs.filter((job) => job.correctionRequired === true || String(job.correctionStatus ?? '') === 'open');
    const districtBreakdown = {};
    const categoryBreakdown = {};
    for (const job of cleanJobs) {
        const district = (0, market_location_policy_1.normalizeDistrictLabel)(job.district ?? '');
        const category = String(job.categoryName ?? job.category ?? 'unknown');
        districtBreakdown[district] = (districtBreakdown[district] ?? 0) + 1;
        categoryBreakdown[category] = (categoryBreakdown[category] ?? 0) + 1;
    }
    const cleanCount = cleanJobs.length;
    return {
        city: 'İzmir',
        targetCleanJobs: market_location_policy_1.IZMIR_PILOT_TARGET,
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
        pilotReviewRequired: (0, market_location_policy_1.pilotReviewRequired)(cleanCount),
        pilotReviewMessage: (0, market_location_policy_1.pilotReviewRequired)(cleanCount) ? market_location_policy_1.IZMIR_PILOT_REVIEW_MESSAGE : null,
        automaticExpansionBlocked: true,
    };
}
/**
 * Read-only Phase 18 readiness metric. Counts districts whose effective
 * configuration really allows consumer onboarding; it does not mutate or
 * activate a market.
 */
async function countEnabledIzmirConsumerDistricts(params) {
    let enabled = 0;
    for (const district of IZMIR_DISTRICTS) {
        const ctx = await resolveMarketContext({
            city: 'İzmir',
            district,
            environment: params.environment,
            testRunId: params.testRunId,
        });
        if (ctx.effective.consumerOnboarding)
            enabled += 1;
    }
    return enabled;
}
async function summarizeCity(city, environment, testRunId) {
    const cityLabel = (0, market_location_policy_1.normalizeCityLabel)(city);
    const cityId = (0, market_location_policy_1.marketDocId)('city', { city: cityLabel });
    const cityDoc = await loadMarketDoc(cityId);
    const effectiveCity = (0, market_location_policy_1.resolveEffectiveMarketSettings)({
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
        if (ctx.effective.consumerOnboarding)
            enabledConsumer += 1;
        if (ctx.effective.corporateOnboarding)
            enabledCorporate += 1;
    }
    const pilot = cityLabel === 'İzmir'
        ? await buildIzmirPilotStatus({ environment, testRunId })
        : null;
    return (0, market_location_policy_1.sanitizeMarketProjection)({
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
async function getAdminMarketLocationsHandler(request) {
    await assertMarketRead(request);
    const environment = resolveEnvironment(request.data ?? {});
    const testRunId = resolveTestRunId(request.data ?? {});
    const query = String(request.data?.query ?? '').trim().toLowerCase();
    const provinces = (0, tr_provinces_1.allProvinceNames)().filter((city) => {
        if (!query)
            return true;
        return (0, market_location_policy_1.normalizeMarketKey)(city).includes((0, market_location_policy_1.normalizeMarketKey)(query));
    });
    const rows = await Promise.all(provinces.map((city) => summarizeCity(city, environment, testRunId)));
    return {
        cities: rows,
        provinceCount: (0, tr_provinces_1.allProvinceNames)().length,
        environment,
        testRunId: testRunId ?? null,
    };
}
async function getAdminMarketLocationDetailHandler(request) {
    await assertMarketRead(request);
    const environment = resolveEnvironment(request.data ?? {});
    const testRunId = resolveTestRunId(request.data ?? {});
    const city = (0, market_location_policy_1.normalizeCityLabel)(request.data?.city ?? '');
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
    const districts = districtsForProvince(city);
    const districtRows = [];
    for (const district of districts) {
        const ctx = await resolveMarketContext({ city, district, environment, testRunId });
        districtRows.push((0, market_location_policy_1.sanitizeMarketProjection)({
            id: (0, market_location_policy_1.marketDocId)('district', { city, district }),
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
async function updateMarketLocationSettingsHandler(request) {
    const actor = await assertMarketManage(request);
    const data = request.data ?? {};
    const reason = requireReason(data);
    const environment = resolveEnvironment(data);
    const testRunId = resolveTestRunId(data);
    if (environment === 'sandbox' && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
    }
    assertSandboxWriteIsolation(actor, environment, testRunId);
    const scopeType = String(data.scopeType ?? 'district');
    const city = (0, market_location_policy_1.normalizeCityLabel)(data.city ?? '');
    const district = (0, market_location_policy_1.normalizeDistrictLabel)(data.district ?? '');
    if (scopeType !== 'country' && !city) {
        throw new https_1.HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
    }
    if (scopeType === 'district' && !district) {
        throw new https_1.HttpsError('invalid-argument', 'İlçe bilgisi gerekli.');
    }
    const docId = scopeType === 'country'
        ? (0, market_location_policy_1.marketDocId)('country', { country: 'Türkiye' })
        : scopeType === 'city'
            ? (0, market_location_policy_1.marketDocId)('city', { city })
            : (0, market_location_policy_1.marketDocId)('district', { city, district });
    const beforeSnap = await db().collection('market_locations').doc(docId).get();
    const before = beforeSnap.exists ? (0, market_location_policy_1.parseMarketLocationDoc)(docId, beforeSnap.data()) : null;
    const base = scopeType === 'country'
        ? (0, market_location_policy_1.defaultCountrySettings)(environment)
        : scopeType === 'city'
            ? (0, market_location_policy_1.defaultCitySettings)(city, environment)
            : (0, market_location_policy_1.defaultDistrictSettings)(city, district, environment);
    const patch = {
        ...base,
        marketState: String(data.marketState ?? base.marketState),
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
    const correlationId = (0, crypto_1.randomUUID)();
    await db().collection('market_locations').doc(docId).set({
        ...patch,
        // Firestore's set() rejects `undefined` values outright (patch.testRunId
        // is `undefined` for live/non-sandbox writes) — FieldValue.delete() is
        // the correct sentinel to clear/omit a field, mirroring the working
        // pattern already used a few lines below in setCategoryAvailabilityOverrideHandler.
        testRunId: environment === 'sandbox' ? testRunId : firestore_1.FieldValue.delete(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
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
        before: before ? (0, market_location_policy_1.sanitizeMarketProjection)(before) : null,
        after: (0, market_location_policy_1.sanitizeMarketProjection)(patch),
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, id: docId, correlationId, after: (0, market_location_policy_1.sanitizeMarketProjection)(patch) };
}
/**
 * Bir kategorinin bir ilçedeki manuel admin durumunu ayarlar/kaldırır.
 * available:true -> otomatik usta-eşleşmesinden bağımsız açık.
 * available:false -> otomatik usta-eşleşmesinden bağımsız kapalı.
 * available:null -> override kaldırılır, otomatik usta-eşleşmesine döner
 * (eski davranış). Usta-varsa-açılır otomatik sistemin manuel admin
 * kontrolüyle değiştirilmesi talebi için eklendi.
 */
async function setCategoryAvailabilityOverrideHandler(request) {
    const actor = await assertMarketManage(request);
    const data = request.data ?? {};
    const reason = requireReason(data);
    const environment = resolveEnvironment(data);
    const testRunId = resolveTestRunId(data);
    if (environment === 'sandbox' && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
    }
    assertSandboxWriteIsolation(actor, environment, testRunId);
    const city = (0, market_location_policy_1.normalizeCityLabel)(data.city ?? '');
    const district = (0, market_location_policy_1.normalizeDistrictLabel)(data.district ?? '');
    const categoryId = String(data.categoryId ?? '').trim();
    if (!city || !district)
        throw new https_1.HttpsError('invalid-argument', 'Şehir ve ilçe bilgisi gerekli.');
    if (!categoryId)
        throw new https_1.HttpsError('invalid-argument', 'Kategori kimliği gerekli.');
    const availableRaw = data.available;
    const clear = availableRaw === null || availableRaw === undefined;
    const available = availableRaw === true;
    const docId = (0, market_location_policy_1.marketDocId)('district', { city, district });
    const docRef = db().collection('market_locations').doc(docId);
    const beforeSnap = await docRef.get();
    const before = beforeSnap.exists ? (0, market_location_policy_1.parseMarketLocationDoc)(docId, beforeSnap.data()) : null;
    const base = (0, market_location_policy_1.defaultDistrictSettings)(city, district, environment);
    const correlationId = (0, crypto_1.randomUUID)();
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
    await docRef.set({
        ...baseIfNew,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: environment === 'sandbox' ? testRunId : firestore_1.FieldValue.delete(),
        updatedByStaffId: actor.staffId,
        lastChangeReason: reason,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        // Nested-map merge (not a dot-path top-level key): Firestore's
        // set(..., {merge:true}) deep-merges a nested object, updating only
        // this categoryId inside categoryOverrides and leaving sibling
        // category entries untouched.
        categoryOverrides: {
            [categoryId]: clear ? firestore_1.FieldValue.delete() : available,
        },
    }, { merge: true });
    await db().collection('adminAuditEvents').add({
        actorUid: actor.staffId,
        action: 'category_availability_override',
        targetType: 'market_location',
        targetId: docId,
        reason,
        environment,
        testRunId: testRunId ?? null,
        correlationId,
        before: before ? (0, market_location_policy_1.sanitizeMarketProjection)(before) : null,
        after: { categoryId, available: clear ? null : available },
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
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
async function bulkOpenCityAllCategoriesHandler(request) {
    const actor = await assertMarketManage(request);
    const data = request.data ?? {};
    const reason = requireReason(data);
    const environment = resolveEnvironment(data);
    const testRunId = resolveTestRunId(data);
    if (environment === 'sandbox' && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'Sandbox işlemlerinde testRunId zorunludur.');
    }
    assertSandboxWriteIsolation(actor, environment, testRunId);
    const city = (0, market_location_policy_1.normalizeCityLabel)(data.city ?? '');
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
    const districts = districtsForProvince(city);
    if (districts.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'Bu il için ilçe listesi bulunamadı.');
    }
    const categoryIds = (0, service_catalog_1.allServices)().map((s) => s.serviceId);
    const categoryOverrides = {};
    for (const id of categoryIds)
        categoryOverrides[id] = true;
    await Promise.all(districts.map(async (district) => {
        const districtLabel = (0, market_location_policy_1.normalizeDistrictLabel)(district);
        const docId = (0, market_location_policy_1.marketDocId)('district', { city, district: districtLabel });
        const base = (0, market_location_policy_1.defaultDistrictSettings)(city, districtLabel, environment);
        await db()
            .collection('market_locations')
            .doc(docId)
            .set({
            ...base,
            marketState: 'customer_pilot',
            consumerOnboarding: true,
            corporateOnboarding: true,
            providerOnboarding: true,
            normalJobs: true,
            emergencyJobs: true,
            environment,
            isTestData: environment === 'sandbox',
            testRunId: environment === 'sandbox' ? testRunId : firestore_1.FieldValue.delete(),
            updatedByStaffId: actor.staffId,
            lastChangeReason: reason,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            categoryOverrides,
        }, { merge: true });
    }));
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
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, districtCount: districts.length, categoryCount: categoryIds.length };
}
async function resolveMarketEligibilityForAddress(params) {
    const city = (0, market_location_policy_1.normalizeCityLabel)(params.city);
    const district = (0, market_location_policy_1.normalizeDistrictLabel)(params.district);
    const environment = params.environment ?? 'live';
    const { effective, cityDoc, districtDoc } = await resolveMarketContext({
        city,
        district,
        environment,
        testRunId: params.testRunId,
        sandboxReadsLiveMarket: params.sandboxReadsLiveMarket,
    });
    const scopeResolved = (0, market_location_policy_1.resolveScopeUsed)(effective, districtDoc, cityDoc);
    const result = (0, market_location_policy_1.evaluateMarketEligibility)(effective, params.action, scopeResolved);
    return {
        ...result,
        city,
        district,
        environment,
        testRunId: params.testRunId ?? null,
        consumerMessage: params.action === 'corporate_onboarding' ? market_location_policy_1.CORPORATE_DENIED_MESSAGE : market_location_policy_1.CONSUMER_DENIED_MESSAGE,
        categoryOverrides: effective.categoryOverrides ?? {},
    };
}
async function getMarketEligibilityHandler(request) {
    const data = request.data ?? {};
    const city = (0, market_location_policy_1.normalizeCityLabel)(data.city ?? '');
    const district = (0, market_location_policy_1.normalizeDistrictLabel)(data.district ?? '');
    const action = String(data.action ?? 'normal_job');
    if (!city || !district) {
        throw new https_1.HttpsError('invalid-argument', 'Hizmet adresi için şehir ve ilçe gerekli.');
    }
    return resolveMarketEligibilityForAddress({
        city,
        district,
        action,
        environment: resolveEnvironment(data),
        testRunId: resolveTestRunId(data),
    });
}
async function getIzmirPilotStatusHandler(request) {
    await assertMarketRead(request);
    const environment = resolveEnvironment(request.data ?? {});
    const testRunId = resolveTestRunId(request.data ?? {});
    return buildIzmirPilotStatus({ environment, testRunId });
}
exports.getAdminMarketLocations = (0, https_1.onCall)({ cors: true }, getAdminMarketLocationsHandler);
exports.getAdminMarketLocationDetail = (0, https_1.onCall)({ cors: true }, getAdminMarketLocationDetailHandler);
exports.updateMarketLocationSettings = (0, https_1.onCall)({ cors: true }, updateMarketLocationSettingsHandler);
exports.setCategoryAvailabilityOverride = (0, https_1.onCall)({ cors: true }, setCategoryAvailabilityOverrideHandler);
exports.getMarketEligibility = (0, https_1.onCall)({ cors: true }, getMarketEligibilityHandler);
exports.getIzmirPilotStatus = (0, https_1.onCall)({ cors: true }, getIzmirPilotStatusHandler);
exports.bulkOpenCityAllCategories = (0, https_1.onCall)({ cors: true }, bulkOpenCityAllCategoriesHandler);
