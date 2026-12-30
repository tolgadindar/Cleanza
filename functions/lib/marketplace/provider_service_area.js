"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewProviderServiceArea = exports.providerServiceArea = exports.MAX_SERVICE_DISTRICTS = void 0;
exports.parseArea = parseArea;
exports.providerServiceAreaHandler = providerServiceAreaHandler;
exports.reviewProviderServiceAreaHandler = reviewProviderServiceAreaHandler;
/**
 * Province and districts of an APPROVED usta (owner, 30 Dec 2026).
 * firestore.rules keeps these fields closed to the usta once approved, so this
 * is the only way they change:
 *
 * - other districts of the same province: at once;
 * - another province: a request the team approves. Without that, naming a
 *   province here would be a way round provider_travel_city.ts, where another
 *   province is opened only from the position of the device;
 * - the team can also set both directly from the usta's record in the CRM.
 *
 * What moves with a new province: districts, service areas, neighborhoods and
 * the fixed-price service fees of the old one are cleared; job prices stay.
 * Offers already given and accepted jobs are not touched. Install zones of
 * products are chosen separately by the seller and stay as they are. The old
 * values are kept on the audit row. Approval, rating and rights are never
 * written here.
 *
 * `providerAreaRequests/{uid}` is server only (no firestore.rules match).
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const tr_provinces_1 = require("../admin/tr_provinces");
const notification_engine_1 = require("../notifications/notification_engine");
const staff_alert_1 = require("../notifications/staff_alert");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_match_helpers_1 = require("./provider_match_helpers");
/** Same limit as the app: ProviderServiceArea.maxDistricts. */
exports.MAX_SERVICE_DISTRICTS = 5;
const db = () => (0, admin_sdk_1.adminFirestore)();
const userRef = (uid) => db().collection('users').doc(uid);
/** Older accounts have a second copy here, and the app lets it win over `users`. */
const copyRef = (uid) => db().collection('providers').doc(uid);
const requestRef = (uid) => db().collection('providerAreaRequests').doc(uid);
const priceRef = (uid) => db().collection('providerFixedPrices').doc(uid);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const millis = (value) => value?.toMillis?.() ?? null;
/** The asked province and 1 to 5 of its districts, spelled as our list does. */
function parseArea(data) {
    const city = (0, tr_provinces_1.canonicalProvince)(data.city);
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'Hizmet ilini seçin.');
    const districts = new Set();
    for (const raw of Array.isArray(data.districts) ? data.districts : []) {
        const district = (0, tr_provinces_1.canonicalDistrict)(city, raw);
        if (!district)
            throw new https_1.HttpsError('invalid-argument', `${city} ilinde böyle bir ilçe yok: ${text(raw).slice(0, 40)}`);
        districts.add(district);
    }
    if (districts.size === 0)
        throw new https_1.HttpsError('invalid-argument', 'En az 1 ilçe seçin.');
    if (districts.size > exports.MAX_SERVICE_DISTRICTS) {
        throw new https_1.HttpsError('invalid-argument', `En fazla ${exports.MAX_SERVICE_DISTRICTS} ilçe seçilebilir.`);
    }
    return { city, districts: [...districts] };
}
const sameArea = (a, b) => a.city === b.city && [...a.districts].sort().join('|') === [...b.districts].sort().join('|');
function isApprovedUsta(user) {
    return !!user && text(user.providerStatus) !== 'closed' && (0, provider_match_helpers_1.isApprovedProviderDoc)(user);
}
const pendingArea = (request) => request?.status === 'pending' ? { city: text(request.city), districts: list(request.districts) } : null;
/**
 * Writes the new area. [check] sees the usta and the open request inside the
 * same transaction and throws to stop it.
 */
async function applyArea(uid, area, check, closeRequest) {
    return db().runTransaction(async (tx) => {
        const [userSnap, requestSnap, priceSnap, copySnap] = [
            await tx.get(userRef(uid)),
            await tx.get(requestRef(uid)),
            await tx.get(priceRef(uid)),
            await tx.get(copyRef(uid)),
        ];
        const user = userSnap.data();
        if (!isApprovedUsta(user))
            throw new https_1.HttpsError('failed-precondition', 'Usta hesabı onaylı değil.');
        const request = requestSnap.data();
        check(user, request);
        const FieldValue = (0, admin_sdk_1.adminFieldValue)();
        const ts = FieldValue.serverTimestamp();
        const provinceChanged = (0, provider_match_helpers_1.servedProvince)(user) !== area.city;
        const prices = priceSnap.data();
        const movesFees = !!prices && (0, tr_provinces_1.canonicalProvince)(prices.city) !== area.city;
        const served = {
            serviceCity: area.city,
            serviceDistricts: area.districts,
            serviceAreas: area.districts.map((district) => `${area.city}/${district}`),
            // Older fields that matching still reads.
            approvedDistricts: FieldValue.delete(),
            districts: FieldValue.delete(),
            ...(provinceChanged ? { serviceNeighborhoods: [] } : {}),
            updatedAt: ts,
        };
        tx.update(userRef(uid), {
            ...served,
            // Opened for the province that is now the usta's own.
            ...((0, tr_provinces_1.canonicalProvince)(user.travelCity) === area.city
                ? { travelCity: FieldValue.delete(), travelCityAt: FieldValue.delete() }
                : {}),
        });
        // Without this the usta (and the CRM) keeps seeing the old districts.
        if (copySnap.data())
            tx.update(copyRef(uid), served);
        if (movesFees)
            tx.update(priceRef(uid), { city: area.city, fees: {}, districts: [], updatedAt: ts });
        // New districts in the same province leave a request for another one open.
        if (request?.status === 'pending' && (provinceChanged || closeRequest.status === 'approved')) {
            tx.update(requestRef(uid), { ...closeRequest, decidedAt: ts });
        }
        return {
            user,
            provinceChanged,
            before: {
                serviceCity: user.serviceCity ?? null,
                serviceDistricts: list(user.serviceDistricts),
                serviceNeighborhoods: list(user.serviceNeighborhoods),
                approvedDistricts: list(user.approvedDistricts),
                ...(movesFees ? { fixedPriceCity: prices.city ?? null, fixedPriceFees: prices.fees ?? {} } : {}),
            },
        };
    });
}
function requestView(request) {
    const area = pendingArea(request);
    return area ? { ...area, requestedAtMs: millis(request?.requestedAt) } : null;
}
const nameOf = (user) => text(user.displayName) || text(user.fullName) || 'Bir usta';
/** The usta's own area. action: get, save (city, districts) or cancel (the open request). */
async function providerServiceAreaHandler(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const action = text(request.data?.action);
    if (action === 'get')
        return { request: requestView((await requestRef(uid).get()).data()) };
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'saveProviderServiceArea', ...abuse_rate_limit_1.RATE_LIMITS.saveProviderServiceArea });
    const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    if (action === 'cancel') {
        await db().runTransaction(async (tx) => {
            const open = (await tx.get(requestRef(uid))).data();
            if (open?.status === 'pending')
                tx.update(requestRef(uid), { status: 'cancelled', decidedAt: ts });
        });
        return { request: null };
    }
    if (action !== 'save')
        throw new https_1.HttpsError('invalid-argument', 'Bilinmeyen işlem.');
    const area = parseArea(request.data);
    const user = (await userRef(uid).get()).data();
    if (!isApprovedUsta(user))
        throw new https_1.HttpsError('failed-precondition', 'Bu değişiklik için onaylı usta hesabı gerekir.');
    if ((0, provider_match_helpers_1.servedProvince)(user) === area.city) {
        await applyArea(uid, area, (now) => {
            if ((0, provider_match_helpers_1.servedProvince)(now) !== area.city)
                throw new https_1.HttpsError('aborted', 'Hizmet iliniz az önce değişti. Sayfayı yenileyin.');
        }, {});
        return { status: 'saved', request: requestView((await requestRef(uid).get()).data()) };
    }
    const isTestData = user.isTestAccount === true || user.isTestData === true;
    const announce = await db().runTransaction(async (tx) => {
        const open = pendingArea((await tx.get(requestRef(uid))).data());
        if (open && sameArea(open, area))
            return false;
        tx.set(requestRef(uid), {
            providerId: uid,
            status: 'pending',
            ...area,
            isTestData,
            requestedAt: ts,
        });
        return open?.city !== area.city;
    });
    if (announce && !isTestData) {
        await (0, staff_alert_1.notifyStaffOfEvent)('Usta il değiştirmek istiyor', `${nameOf(user)}: ${(0, provider_match_helpers_1.servedProvince)(user) ?? 'il yok'} yerine ${area.city} (${area.districts.join(', ')})`, { type: 'provider_area_request', userId: uid }).catch((error) => console.error('PROVIDER_AREA_REQUEST_ALERT_FAILED', { error: String(error) }));
    }
    return { status: 'requested', request: requestView((await requestRef(uid).get()).data()) };
}
async function tellUsta(uid, title, body) {
    await (0, notification_engine_1.createNotificationForUser)(uid, 'providerApplicationStatus', { title, body, actionRoute: '/provider_home' }, { channelAllowlist: ['inApp', 'email'] }).catch((error) => console.error('PROVIDER_AREA_NOTICE_FAILED', { error: String(error) }));
}
/**
 * The team's side. action: list (open requests), get (one usta), approve
 * (with the city and districts shown on screen), reject (reason), set (city,
 * districts, reason).
 */
async function reviewProviderServiceAreaHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const data = request.data ?? {};
    const action = text(data.action);
    if (action === 'list') {
        const open = await db().collection('providerAreaRequests').where('status', '==', 'pending').get();
        const rows = await Promise.all(open.docs
            .filter((doc) => doc.data().isTestData !== true)
            .map(async (doc) => {
            const user = ((await userRef(doc.id).get()).data() ?? {});
            return {
                providerId: doc.id,
                name: nameOf(user),
                phoneNumber: text(user.phoneNumber),
                currentCity: (0, provider_match_helpers_1.servedProvince)(user) ?? '',
                ...requestView(doc.data()),
            };
        }));
        return { requests: rows };
    }
    const providerId = text(data.providerId);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId))
        throw new https_1.HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
    if (action === 'get')
        return { request: requestView((await requestRef(providerId).get()).data()) };
    const reason = text(data.reason).slice(0, 500);
    const decided = { decidedBy: ctx.uid, reason: reason || null };
    const gone = () => new https_1.HttpsError('aborted', 'Talep bu arada değişti ya da kapandı. Sayfayı yenileyin.');
    const audit = (eventType, user, extra) => (0, staff_permissions_1.writeStaffAudit)({
        eventType,
        targetType: 'providerServiceArea',
        actorUid: ctx.uid,
        providerId,
        reason: reason || null,
        isTestData: user.isTestData === true || user.isTestAccount === true,
        ...extra,
    });
    if (action === 'reject') {
        if (reason.length < 5)
            throw new https_1.HttpsError('invalid-argument', 'Ustaya gidecek nedeni yazın (en az 5 karakter).');
        const ts = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        const asked = await db().runTransaction(async (tx) => {
            const open = pendingArea((await tx.get(requestRef(providerId))).data());
            if (!open)
                throw gone();
            tx.update(requestRef(providerId), { status: 'rejected', ...decided, decidedAt: ts });
            return open;
        });
        const user = ((await userRef(providerId).get()).data() ?? {});
        await audit('provider_service_area_rejected', user, { asked });
        await tellUsta(providerId, 'İl değişikliği talebiniz onaylanmadı', `${asked.city} talebiniz onaylanmadı. Neden: ${reason} Hizmet iliniz aynı kaldı.`);
        return { ok: true };
    }
    if (action !== 'approve' && action !== 'set')
        throw new https_1.HttpsError('invalid-argument', 'Bilinmeyen işlem.');
    if (action === 'set' && reason.length < 5)
        throw new https_1.HttpsError('invalid-argument', 'Nedeni yazın (en az 5 karakter).');
    const area = parseArea(data);
    const { user, provinceChanged, before } = await applyArea(providerId, area, (_, open) => {
        if (action !== 'approve')
            return;
        const asked = pendingArea(open);
        if (!asked || !sameArea(asked, area))
            throw gone();
    }, { ...decided, status: action === 'approve' ? 'approved' : 'closed_by_staff' });
    await audit(action === 'approve' ? 'provider_service_area_approved' : 'provider_service_area_set', user, { before, after: area });
    await tellUsta(providerId, provinceChanged ? `Hizmet iliniz artık ${area.city}` : 'Hizmet ilçeleriniz güncellendi', `${area.city}: ${area.districts.join(', ')}. ` +
        (provinceChanged
            ? 'Verdiğiniz teklifler ve aldığınız işler aynen sürüyor. Eski ildeki servis ücretleriniz kaldırıldı, ' +
                'yenilerini Fiyatlarım ekranından yazın. Ürün satıyorsanız montaj ilçelerinizi Ürünlerim ekranından kontrol edin.'
            : 'Fiyatlarım ekranındaki servis ücretlerinizi kontrol edin.'));
    return { ok: true };
}
exports.providerServiceArea = (0, https_1.onCall)({ enforceAppCheck: true }, providerServiceAreaHandler);
exports.reviewProviderServiceArea = (0, https_1.onCall)({ enforceAppCheck: true }, reviewProviderServiceAreaHandler);
