"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIzmirPilotStatus = exports.getMarketEligibility = exports.updateMarketLocationSettings = exports.getAdminMarketLocationDetail = exports.getAdminMarketLocations = void 0;
exports.assertMarketLocationAllowed = assertMarketLocationAllowed;
exports.buildIzmirPilotStatus = buildIzmirPilotStatus;
exports.getAdminMarketLocationsHandler = getAdminMarketLocationsHandler;
exports.getAdminMarketLocationDetailHandler = getAdminMarketLocationDetailHandler;
exports.updateMarketLocationSettingsHandler = updateMarketLocationSettingsHandler;
exports.resolveMarketEligibilityForAddress = resolveMarketEligibilityForAddress;
exports.getMarketEligibilityHandler = getMarketEligibilityHandler;
exports.getIzmirPilotStatusHandler = getIzmirPilotStatusHandler;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const market_location_policy_1 = require("./market_location_policy");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const IZMIR_DISTRICTS = [
    'Bornova', 'Karşıyaka', 'Konak', 'Buca', 'Çiğli', 'Gaziemir', 'Bayraklı',
    'Bergama', 'Çeşme', 'Dikili', 'Foça', 'Karaburun', 'Kemalpaşa', 'Kınık',
    'Kiraz', 'Menderes', 'Menemen', 'Narlıdere', 'Ödemiş', 'Seferihisar',
    'Selçuk', 'Tire', 'Torbalı', 'Urla', 'Karabağlar', 'Balçova',
];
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
    const filterDoc = (doc) => {
        if (!doc)
            return null;
        if (params.environment === 'sandbox') {
            if (!doc.isTestData)
                return null;
            if (params.testRunId && doc.testRunId && doc.testRunId !== params.testRunId)
                return null;
        }
        else if (doc.isTestData) {
            return null;
        }
        return doc;
    };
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
    });
    const scopeResolved = (0, market_location_policy_1.resolveScopeUsed)(effective, districtDoc, cityDoc);
    const result = (0, market_location_policy_1.evaluateMarketEligibility)(effective, params.action, scopeResolved);
    if (!result.allowed) {
        throw new https_1.HttpsError('failed-precondition', result.message ?? market_location_policy_1.CONSUMER_DENIED_MESSAGE);
    }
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
    const districts = cityLabel === 'İzmir' ? IZMIR_DISTRICTS : [];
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
    const cities = ['İzmir', 'Ankara', 'İstanbul'];
    const rows = await Promise.all(cities.map((city) => summarizeCity(city, environment, testRunId)));
    return { cities: rows, environment, testRunId: testRunId ?? null };
}
async function getAdminMarketLocationDetailHandler(request) {
    await assertMarketRead(request);
    const environment = resolveEnvironment(request.data ?? {});
    const testRunId = resolveTestRunId(request.data ?? {});
    const city = (0, market_location_policy_1.normalizeCityLabel)(request.data?.city ?? '');
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'Şehir bilgisi gerekli.');
    const districts = city === 'İzmir' ? IZMIR_DISTRICTS : [];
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
async function resolveMarketEligibilityForAddress(params) {
    const city = (0, market_location_policy_1.normalizeCityLabel)(params.city);
    const district = (0, market_location_policy_1.normalizeDistrictLabel)(params.district);
    const environment = params.environment ?? 'live';
    const { effective, cityDoc, districtDoc } = await resolveMarketContext({
        city,
        district,
        environment,
        testRunId: params.testRunId,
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
exports.getMarketEligibility = (0, https_1.onCall)({ cors: true }, getMarketEligibilityHandler);
exports.getIzmirPilotStatus = (0, https_1.onCall)({ cors: true }, getIzmirPilotStatusHandler);
