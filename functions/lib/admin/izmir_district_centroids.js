"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IZMIR_DISTRICT_CENTROIDS = void 0;
exports.resolveIzmirDistrictCentroid = resolveIzmirDistrictCentroid;
/**
 * Approximate district-center coordinates for İzmir (Cleanza's current pilot market,
 * see IZMIR_PILOT_TARGET in market_location_policy.ts). Used only as a fallback
 * pin location for the CRM Usta Haritası when a provider has no real geocoded
 * serviceAreaCentroid — these are public district-seat coordinates, not exact
 * addresses, and intentionally approximate (see providerMapProjection).
 */
exports.IZMIR_DISTRICT_CENTROIDS = {
    'Aliağa': { lat: 38.8000, lng: 26.9719 },
    'Balçova': { lat: 38.3833, lng: 27.0500 },
    'Bayındır': { lat: 38.2167, lng: 27.6500 },
    'Bayraklı': { lat: 38.4636, lng: 27.1728 },
    'Bergama': { lat: 39.1167, lng: 27.1833 },
    'Beydağ': { lat: 38.0833, lng: 28.2167 },
    'Bornova': { lat: 38.4692, lng: 27.2158 },
    'Buca': { lat: 38.3833, lng: 27.1667 },
    'Çeşme': { lat: 38.3236, lng: 26.3036 },
    'Çiğli': { lat: 38.5000, lng: 27.0600 },
    'Dikili': { lat: 39.0700, lng: 26.8900 },
    'Foça': { lat: 38.6700, lng: 26.7500 },
    'Gaziemir': { lat: 38.3200, lng: 27.1300 },
    'Güzelbahçe': { lat: 38.3700, lng: 26.9000 },
    'Karabağlar': { lat: 38.3900, lng: 27.1300 },
    'Karaburun': { lat: 38.6400, lng: 26.5100 },
    'Karşıyaka': { lat: 38.4600, lng: 27.1100 },
    'Kemalpaşa': { lat: 38.4300, lng: 27.4200 },
    'Kınık': { lat: 39.0900, lng: 27.3800 },
    'Kiraz': { lat: 38.2300, lng: 28.2000 },
    'Konak': { lat: 38.4200, lng: 27.1300 },
    'Menderes': { lat: 38.2500, lng: 27.1300 },
    'Menemen': { lat: 38.6000, lng: 27.0700 },
    'Narlıdere': { lat: 38.3900, lng: 26.9900 },
    'Ödemiş': { lat: 38.2300, lng: 27.9700 },
    'Seferihisar': { lat: 38.2000, lng: 26.8400 },
    'Selçuk': { lat: 37.9500, lng: 27.3700 },
    'Tire': { lat: 38.0900, lng: 27.7300 },
    'Torbalı': { lat: 38.1600, lng: 27.3600 },
    'Urla': { lat: 38.3200, lng: 26.7700 },
};
const IZMIR_CENTER = { lat: 38.4237, lng: 27.1428 };
function resolveIzmirDistrictCentroid(city, districts) {
    const cityNormalized = normalize(city ?? '');
    if (cityNormalized !== normalize('İzmir'))
        return null;
    for (const district of districts) {
        const match = Object.keys(exports.IZMIR_DISTRICT_CENTROIDS).find((key) => normalize(key) === normalize(district));
        if (match)
            return exports.IZMIR_DISTRICT_CENTROIDS[match];
    }
    return districts.length > 0 ? IZMIR_CENTER : null;
}
function normalize(value) {
    return value
        .normalize('NFKD')
        .toLocaleLowerCase('tr-TR')
        .replace(/ı/g, 'i')
        .replace(/[̀-ͯ]/g, '')
        .trim();
}
