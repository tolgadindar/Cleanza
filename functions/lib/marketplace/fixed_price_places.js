"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withoutClosedPlaces = withoutClosedPlaces;
/**
 * The districts staff did not close in system_settings/fixedPrices.closedPlaces:
 * "Ankara" or "Ankara|Merkez", as a district name alone exists in several provinces.
 */
function withoutClosedPlaces(settings, city, districts) {
    const list = Array.isArray(settings.closedPlaces) ? settings.closedPlaces : [];
    const closed = new Set(list.map((place) => (typeof place === 'string' ? place.trim() : '')));
    return closed.has(city) ? [] : districts.filter((district) => !closed.has(`${city}|${district}`));
}
