"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listProviderFixedPrices = exports.getFixedPriceComparison = exports.getPublicProviderProfile = exports.suggestFixedPriceJob = exports.fixedPriceReminder = exports.setMyFixedPrices = exports.getMyFixedPrices = void 0;
exports.getMyFixedPricesHandler = getMyFixedPricesHandler;
exports.setMyFixedPricesHandler = setMyFixedPricesHandler;
exports.fixedPriceReminderHandler = fixedPriceReminderHandler;
exports.suggestFixedPriceJobHandler = suggestFixedPriceJobHandler;
exports.getPublicProviderProfileHandler = getPublicProviderProfileHandler;
exports.getFixedPriceComparisonHandler = getFixedPriceComparisonHandler;
exports.listProviderFixedPricesHandler = listProviderFixedPricesHandler;
/**
 * "Fiyatlarım": the usta's fixed prices and district service fees.
 *
 * `providerFixedPrices/{uid}` is server only (no firestore.rules match), so the
 * usta's own amounts and other ustas' prices never reach a client directly.
 * Customers see nothing until `system_settings/fixedPrices.customerOpen` is
 * true; an usta can always look at their own page.
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const tr_provinces_1 = require("../admin/tr_provinces");
const staff_alert_1 = require("../notifications/staff_alert");
const finance_config_1 = require("../pricing/finance_config");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const fixed_price_core_1 = require("./fixed_price_core");
const fixed_price_jobs_1 = require("./fixed_price_jobs");
const fixed_price_orders_1 = require("./fixed_price_orders");
const product_order_core_1 = require("./product_order_core");
const provider_match_helpers_1 = require("./provider_match_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
const priceRef = (uid) => db().collection('providerFixedPrices').doc(uid);
/** Server only, like the prices: first shown / opened and last dismissed time of the home page card. */
const reminderRef = (uid) => db().collection('fixedPriceReminders').doc(uid);
const millis = (value) => value?.toMillis?.() ?? null;
function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}
function requireUid(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return uid;
}
async function loadUser(uid) {
    return (await db().collection('users').doc(uid).get()).data() ?? {};
}
function amounts(raw) {
    const entries = Object.entries((raw ?? {}));
    return Object.fromEntries(entries.filter((e) => typeof e[1] === 'number'));
}
async function getMyFixedPricesHandler(request) {
    const uid = requireUid(request);
    const [user, snap] = await Promise.all([loadUser(uid), priceRef(uid).get()]);
    const saved = snap.data() ?? {};
    const jobs = (0, fixed_price_core_1.fixedPriceJobsFor)(user);
    const city = (0, provider_match_helpers_1.servedProvince)(user) ?? (0, product_order_core_1.productCity)(saved.city);
    // Fees written for another province say nothing about this one.
    const fees = (0, product_order_core_1.productCity)(saved.city) === city ? amounts(saved.fees) : {};
    return {
        eligible: jobs.length > 0,
        city,
        services: Object.entries(fixed_price_jobs_1.FIXED_PRICE_SERVICES)
            .map(([serviceId, name]) => ({ serviceId, name, jobs: jobs.filter((job) => job.serviceId === serviceId) }))
            .filter((service) => service.jobs.length > 0),
        prices: amounts(saved.prices),
        fees: Object.fromEntries(Object.entries(fees).map(([name, fee]) => [(0, tr_provinces_1.canonicalDistrict)(city, name) ?? name, fee])),
        terms: {
            version: fixed_price_core_1.FIXED_PRICE_TERMS_VERSION,
            items: [...fixed_price_core_1.FIXED_PRICE_TERMS],
            accepted: saved.termsVersion === fixed_price_core_1.FIXED_PRICE_TERMS_VERSION,
        },
    };
}
async function setMyFixedPricesHandler(request) {
    const uid = requireUid(request);
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'setMyFixedPrices', ...abuse_rate_limit_1.RATE_LIMITS.setMyFixedPrices });
    const data = request.data ?? {};
    const user = await loadUser(uid);
    const jobs = (0, fixed_price_core_1.fixedPriceJobsFor)(user);
    if (jobs.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Sabit fiyat için onaylı usta hesabı ve listemizdeki bir hizmet alanı gerekir.');
    }
    const city = (0, tr_provinces_1.canonicalProvince)(data.city);
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'İl seçin.');
    const home = (0, provider_match_helpers_1.servedProvince)(user);
    if (home && city !== home) {
        throw new https_1.HttpsError('failed-precondition', `Servis ücretleri hizmet verdiğiniz il (${home}) için yazılır. İlinizi Çalışma Bölgeleri ekranından değiştirebilirsiniz.`);
    }
    const prices = (0, fixed_price_core_1.normalizeFixedPrices)(data.prices, jobs);
    const fees = (0, fixed_price_core_1.normalizeServiceFees)(data.fees, city);
    const confirmed = Array.isArray(data.confirmedJobIds) ? data.confirmedJobIds.map(text) : [];
    // The confirm check compares with what is stored, so it reads in the same transaction.
    return db().runTransaction(async (tx) => {
        const before = (await tx.get(priceRef(uid))).data() ?? {};
        const termsKnown = before.termsVersion === fixed_price_core_1.FIXED_PRICE_TERMS_VERSION;
        if (!termsKnown && text(data.acceptedTermsVersion) !== fixed_price_core_1.FIXED_PRICE_TERMS_VERSION) {
            throw new https_1.HttpsError('failed-precondition', 'Kaydetmek için sabit fiyat kurallarını onaylayın.');
        }
        const ask = (0, fixed_price_core_1.pricesToConfirm)(prices, amounts(before.prices), confirmed);
        if (ask.length > 0)
            return { ok: false, confirmJobIds: ask };
        const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        const isTestData = user.isTestAccount === true;
        const step = (doc) => {
            const { jobCount, feeCount } = (0, fixed_price_core_1.fixedPriceProgress)(user, doc);
            return (0, fixed_price_core_1.missingFixedPriceStep)(jobCount, feeCount);
        };
        // A list that was already complete before this field existed was completed at its last save.
        const completedBefore = before.completedAt
            ?? (step({ prices: amounts(before.prices), fees: amounts(before.fees) }) === null ? before.confirmedAt : null)
            ?? null;
        // Whole record on purpose: a job or district left out is taken away.
        tx.set(priceRef(uid), {
            providerId: uid,
            city,
            prices,
            fees,
            jobIds: Object.keys(prices).sort(),
            districts: Object.keys(fees).sort(),
            termsVersion: fixed_price_core_1.FIXED_PRICE_TERMS_VERSION,
            termsAcceptedAt: termsKnown ? before.termsAcceptedAt ?? ts : ts,
            // Every save confirms the whole list; the stale-price reminder counts from here.
            confirmedAt: ts,
            completedAt: completedBefore ?? (step({ prices, fees }) === null ? ts : null),
            createdAt: before.createdAt ?? ts,
            updatedAt: ts,
            isTestData,
            testRunId: isTestData ? text(user.activeSuperTestRunId) || text(user.testRunId) || null : null,
        });
        return { ok: true, jobCount: Object.keys(prices).length, districtCount: Object.keys(fees).length };
    });
}
/**
 * The card on the usta's home page that asks for the missing prices. The pause
 * after closing it is kept here, so it is the same on the phone and the web.
 * `event` records what the usta did; without one the call only reads.
 */
async function fixedPriceReminderHandler(request) {
    const uid = requireUid(request);
    const event = text(request.data?.event);
    if (event && !['shown', 'opened', 'dismissed'].includes(event)) {
        throw new https_1.HttpsError('invalid-argument', 'Bilinmeyen işlem.');
    }
    const [user, priceSnap] = await Promise.all([loadUser(uid), priceRef(uid).get()]);
    const saved = priceSnap.data() ?? {};
    const { jobCount, feeCount } = (0, fixed_price_core_1.fixedPriceProgress)(user, { prices: amounts(saved.prices), fees: amounts(saved.fees) });
    const step = (0, fixed_price_core_1.fixedPriceJobsFor)(user).length === 0 ? null : (0, fixed_price_core_1.missingFixedPriceStep)(jobCount, feeCount);
    if (!step)
        return { show: false };
    if (event) {
        await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'fixedPriceReminder', ...abuse_rate_limit_1.RATE_LIMITS.fixedPriceReminder });
        await db().runTransaction(async (tx) => {
            const before = (await tx.get(reminderRef(uid))).data() ?? {};
            const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            tx.set(reminderRef(uid), {
                ...before,
                providerId: uid,
                shownAt: before.shownAt ?? ts,
                ...(event === 'opened' ? { openedAt: before.openedAt ?? ts } : {}),
                ...(event === 'dismissed' ? { dismissedAt: ts } : {}),
                isTestData: user.isTestAccount === true,
            });
        });
        return { ok: true };
    }
    const reminder = (await reminderRef(uid).get()).data() ?? {};
    const pauseLeft = (millis(reminder.dismissedAt) ?? 0) + fixed_price_core_1.FIXED_PRICE_REMINDER_PAUSE_MS - Date.now();
    if (pauseLeft > 0)
        return { show: false, againInMs: pauseLeft };
    return { show: true, step, jobCount, feeCount };
}
/** "My job is not on the list": the team decides whether it is added. */
async function suggestFixedPriceJobHandler(request) {
    const uid = requireUid(request);
    const suggestion = text(request.data?.suggestion).replace(/\s+/g, ' ');
    if (suggestion.length < 5 || suggestion.length > fixed_price_core_1.MAX_JOB_SUGGESTION_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', `İşi 5 ile ${fixed_price_core_1.MAX_JOB_SUGGESTION_LENGTH} harf arasında yazın.`);
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'suggestFixedPriceJob', ...abuse_rate_limit_1.RATE_LIMITS.suggestFixedPriceJob });
    const user = await loadUser(uid);
    if ((0, fixed_price_core_1.fixedPriceJobsFor)(user).length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Sabit fiyat için onaylı usta hesabı ve listemizdeki bir hizmet alanı gerekir.');
    }
    const isTestData = user.isTestAccount === true;
    await db().collection('fixedPriceJobSuggestions').add({
        providerId: uid,
        suggestion,
        status: 'new',
        isTestData,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    if (!isTestData) {
        await (0, staff_alert_1.notifyStaffOfEvent)('Usta yeni sabit fiyatlı iş önerdi', suggestion, { type: 'fixed_price_suggestion' }).catch((error) => console.error('FIXED_PRICE_SUGGESTION_ALERT_FAILED', { error: String(error) }));
    }
    return { ok: true };
}
/** Prices are open to customers, or this is a test account trying them before that. */
async function customersMayLook(viewer) {
    if (viewer.isTestAccount === true)
        return true;
    return (await db().collection('system_settings').doc('fixedPrices').get()).data()?.customerOpen === true;
}
/**
 * Prices are for customers. An usta account sees only its own, never those of
 * another usta (owner decision 30 Dec 2026).
 */
function isOtherUsta(viewer) {
    return viewer.userType === 'provider' || viewer.isProvider === true;
}
async function getPublicProviderProfileHandler(request) {
    const providerId = text(request.data?.providerId);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId))
        throw new https_1.HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
    const own = request.auth?.uid === providerId;
    const notFound = () => new https_1.HttpsError('not-found', 'Usta profili bulunamadı.');
    const viewer = request.auth?.uid && !own ? await loadUser(request.auth.uid) : {};
    if (!own && (isOtherUsta(viewer) || !(await customersMayLook(viewer))))
        throw notFound();
    const [user, snap, config] = await Promise.all([loadUser(providerId), priceRef(providerId).get(), (0, finance_config_1.readFinanceConfig)()]);
    const saved = snap.data();
    // Test accounts see test ustas only, and nobody else sees those.
    if (!saved || (!own && (user.isTestAccount === true) !== (viewer.isTestAccount === true)) || (0, fixed_price_core_1.fixedPriceJobsFor)(user).length === 0)
        throw notFound();
    return {
        ...(0, fixed_price_core_1.publicProviderProfile)(providerId, user, { city: (0, product_order_core_1.productCity)(saved.city), prices: amounts(saved.prices), fees: amounts(saved.fees) }, config),
        order: own ? null : await (0, fixed_price_orders_1.fixedPriceOrderOptions)({ viewer, user, saved }),
    };
}
/**
 * "Fiyat Araştırması": what the ustas of a district ask for one job. Without a
 * job it answers with the job list. `open: false` tells the app to keep its
 * older estimate form.
 */
async function getFixedPriceComparisonHandler(request) {
    const viewer = request.auth?.uid ? await loadUser(request.auth.uid) : {};
    const forTest = viewer.isTestAccount === true;
    if (isOtherUsta(viewer) || !(await customersMayLook(viewer)))
        return { open: false };
    const jobId = text(request.data?.jobId);
    if (!jobId)
        return { open: true, services: (0, fixed_price_core_1.fixedPriceCatalog)() };
    const city = (0, tr_provinces_1.canonicalProvince)(request.data?.city);
    const district = text(request.data?.district);
    if (!(0, fixed_price_core_1.fixedPriceJob)(jobId))
        throw new https_1.HttpsError('invalid-argument', 'Listeden bir iş seçin.');
    if (!city || !(0, product_order_core_1.productDistricts)(city).includes(district)) {
        throw new https_1.HttpsError('invalid-argument', 'İl ve ilçe seçin.');
    }
    const snap = await db().collection('providerFixedPrices').where('jobIds', 'array-contains', jobId).get();
    const saved = snap.docs.filter((doc) => (doc.data().isTestData === true) === forTest && (0, tr_provinces_1.canonicalProvince)(doc.data().city) === city);
    const [config, ustas] = await Promise.all([
        (0, finance_config_1.readFinanceConfig)(),
        Promise.all(saved.map(async (doc) => ({
            providerId: doc.id,
            user: await loadUser(doc.id),
            saved: { city, prices: amounts(doc.data().prices), fees: amounts(doc.data().fees) },
        }))),
    ]);
    return { open: true, ...(0, fixed_price_core_1.compareFixedPrices)({ ustas, jobId, city, district, config, forTest }) };
}
/** CRM: which approved ustas have entered prices and which have not. Read only. */
async function listProviderFixedPricesHandler(request) {
    requireUid(request);
    (0, staff_permissions_1.assertStaffPermission)(await (0, staff_permissions_1.loadStaffContext)(request), 'providers.read');
    const users = db().collection('users');
    const [byType, byFlag, saved, cards] = await Promise.all([
        users.where('userType', '==', 'provider').get(),
        users.where('isProvider', '==', true).get(),
        db().collection('providerFixedPrices').get(),
        db().collection('fixedPriceReminders').get(),
    ]);
    const cardById = new Map(cards.docs.map((doc) => [doc.id, doc.data()]));
    const savedById = new Map(saved.docs.map((doc) => [doc.id, doc.data()]));
    const userById = new Map([...byType.docs, ...byFlag.docs].map((doc) => [doc.id, doc.data()]));
    const ustas = [];
    for (const [uid, user] of userById) {
        const doc = savedById.get(uid);
        const entry = (0, fixed_price_core_1.fixedPriceEntry)(uid, user, doc ? {
            city: doc.city,
            prices: amounts(doc.prices),
            fees: amounts(doc.fees),
            confirmedAtMs: millis(doc.confirmedAt),
        } : null, {
            shownAtMs: millis(cardById.get(uid)?.shownAt),
            openedAtMs: millis(cardById.get(uid)?.openedAt),
            completedAtMs: millis(doc?.completedAt),
        });
        if (entry)
            ustas.push(entry);
    }
    return { ustas: ustas.sort((a, b) => a.name.localeCompare(b.name, 'tr')) };
}
exports.getMyFixedPrices = (0, https_1.onCall)({ enforceAppCheck: true }, getMyFixedPricesHandler);
exports.setMyFixedPrices = (0, https_1.onCall)({ enforceAppCheck: true }, setMyFixedPricesHandler);
exports.fixedPriceReminder = (0, https_1.onCall)({ enforceAppCheck: true }, fixedPriceReminderHandler);
exports.suggestFixedPriceJob = (0, https_1.onCall)({ enforceAppCheck: true }, suggestFixedPriceJobHandler);
exports.getPublicProviderProfile = (0, https_1.onCall)({ enforceAppCheck: true }, getPublicProviderProfileHandler);
exports.getFixedPriceComparison = (0, https_1.onCall)({ enforceAppCheck: true }, getFixedPriceComparisonHandler);
exports.listProviderFixedPrices = (0, https_1.onCall)({ enforceAppCheck: true }, listProviderFixedPricesHandler);
