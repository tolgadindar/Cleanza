"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pricedPlaces = pricedPlaces;
exports.withoutClosedPlaces = withoutClosedPlaces;
/**
 * Where is an usta priced? The one definition behind "a district and category
 * open only where an usta with a price is" (owner, 1 Jan 2027). Pure.
 */
const tr_provinces_1 = require("../admin/tr_provinces");
const fixed_price_core_1 = require("./fixed_price_core");
const product_order_core_1 = require("./product_order_core");
const amounts = (raw) => Object.entries((raw ?? {})).filter((e) => typeof e[1] === 'number');
/**
 * Null: not approved, no job price, no district, or a list nobody confirmed for
 * 60 days. `saved` is the usta's `providerFixedPrices` record.
 */
function pricedPlaces(user, saved, nowMs) {
    if (!saved || (0, fixed_price_core_1.isStalePrice)((0, fixed_price_core_1.timeMs)(saved.confirmedAt), nowMs))
        return null;
    const priced = new Set(amounts(saved.prices).map(([id]) => id));
    const serviceIds = [...new Set((0, fixed_price_core_1.fixedPriceJobsFor)(user).filter((job) => priced.has(job.id)).map((job) => job.serviceId))];
    const city = (0, product_order_core_1.productCity)(saved.city);
    const districts = amounts(saved.fees).map(([name]) => (0, tr_provinces_1.canonicalDistrict)(city, name) ?? name);
    return serviceIds.length > 0 && districts.length > 0 ? { city, districts, serviceIds } : null;
}
/**
 * The districts staff did not close in system_settings/fixedPrices.closedPlaces:
 * "Ankara" or "Ankara|Merkez", as a district name alone exists in several provinces.
 */
function withoutClosedPlaces(settings, city, districts) {
    const list = Array.isArray(settings.closedPlaces) ? settings.closedPlaces : [];
    const closed = new Set(list.map((place) => (typeof place === 'string' ? place.trim() : '')));
    return closed.has(city) ? [] : districts.filter((district) => !closed.has(`${city}|${district}`));
}
