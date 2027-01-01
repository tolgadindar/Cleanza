"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setProviderTravelCity = void 0;
exports.provinceAt = provinceAt;
exports.districtsNearFirst = districtsNearFirst;
exports.setProviderTravelCityHandler = setProviderTravelCityHandler;
/**
 * An usta away from home opens the province they are in for bids. The province
 * comes from the position of the device, worked out here with the same district
 * borders as the app; the usta cannot name one. `users.travelCity` and
 * `travelCityAt` are server only (firestore.rules), read by `activeTravelCity`
 * in provider_match_helpers.ts.
 *
 * What this cannot prove: a position is always reported by the device. Mock
 * locations Android marks are refused and App Check asks for a genuine app, but
 * a modified phone or a browser's developer tools can still send a false one.
 *
 * The position is never stored or logged.
 */
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const https_1 = require("firebase-functions/v2/https");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_match_helpers_1 = require("./provider_match_helpers");
/** A coarser fix (an address guessed from the internet line) could be in another province. */
const MAX_ACCURACY_M = 5000;
let areas;
/** Same file as the app's assets/data/tr_district_areas.json (test); loaded on first use. */
function loadAreas() {
    return (areas ?? (areas = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../data/tr_district_areas.json'), 'utf8'))));
}
function crossesOdd(ring, lat, lng) {
    let odd = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const latI = ring[i], lngI = ring[i + 1], latJ = ring[j], lngJ = ring[j + 1];
        if (latI > lat !== latJ > lat && lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI)
            odd = !odd;
    }
    return odd;
}
/** The province of a point, or null outside the provinces we have borders for. */
function provinceAt(latitude, longitude) {
    const { unit, areas: provinces } = loadAreas();
    const lat = latitude / unit, lng = longitude / unit;
    for (const [province, districts] of Object.entries(provinces)) {
        for (const polygons of Object.values(districts)) {
            // Odd number of crossings over all rings, so holes are left out.
            if (polygons.some((rings) => rings.filter((ring) => crossesOdd(ring, lat, lng)).length % 2 === 1))
                return province;
        }
    }
    return null;
}
/**
 * The districts of one province from near to far, seen from `from`, measured
 * between their middles. Where we have no borders the order is alphabetical.
 */
function districtsNearFirst(province, from, names) {
    const districts = loadAreas().areas[province] ?? {};
    const middle = (name) => {
        const points = (districts[name] ?? []).flatMap((rings) => rings[0] ?? []);
        if (!points.length)
            return null;
        let lat = 0, lng = 0;
        for (let i = 0; i < points.length; i += 2) {
            lat += points[i];
            lng += points[i + 1];
        }
        return [(2 * lat) / points.length, (2 * lng) / points.length];
    };
    const start = middle(from);
    const distance = new Map(names.map((name) => {
        const to = start && middle(name);
        // 0.78: a degree of longitude against one of latitude in Türkiye.
        return [name, to ? Math.hypot(to[0] - start[0], (to[1] - start[1]) * 0.78) : Number.MAX_VALUE];
    }));
    return [...names].sort((a, b) => distance.get(a) - distance.get(b) || a.localeCompare(b, 'tr'));
}
/** `{ close: true }`, or the position: `{ latitude, longitude, accuracy, mocked }`. */
async function setProviderTravelCityHandler(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const data = request.data ?? {};
    const ref = (0, admin_sdk_1.adminFirestore)().collection('users').doc(uid);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    if (data.close === true) {
        await ref.update({ travelCity: FieldValue.delete(), travelCityAt: FieldValue.delete() });
        return { travelCity: null };
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'setProviderTravelCity', ...abuse_rate_limit_1.RATE_LIMITS.setProviderTravelCity });
    const user = (await ref.get()).data();
    if (!user || !(0, provider_match_helpers_1.isApprovedProviderDoc)(user)) {
        throw new https_1.HttpsError('failed-precondition', 'Şehir dışı çalışma için onaylı usta hesabı gerekir.');
    }
    const { latitude, longitude, accuracy, mocked } = data;
    const inRange = (value, limit) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
    if (!inRange(latitude, 90) || !inRange(longitude, 180) || typeof accuracy !== 'number' || !(accuracy >= 0)) {
        throw new https_1.HttpsError('invalid-argument', 'Konumun alınamadı. Tekrar deneyebilirsin.');
    }
    if (mocked !== false) {
        throw new https_1.HttpsError('failed-precondition', 'Telefonunda sahte konum açık görünüyor. Kapatıp tekrar dene.');
    }
    if (accuracy > MAX_ACCURACY_M) {
        throw new https_1.HttpsError('failed-precondition', 'Konumun yeterince net değil. Telefonunun konumunu açıp açık bir yerde tekrar dene.');
    }
    const travelCity = provinceAt(latitude, longitude);
    if (!travelCity) {
        throw new https_1.HttpsError('failed-precondition', 'Bulunduğun yerde henüz şehir dışı çalışma açılamıyor.');
    }
    await ref.update({ travelCity, travelCityAt: FieldValue.serverTimestamp() });
    return { travelCity };
}
exports.setProviderTravelCity = (0, https_1.onCall)({ enforceAppCheck: true }, setProviderTravelCityHandler);
