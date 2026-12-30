"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RENAMED_DISTRICTS = exports.TR_PROVINCES_DISTRICTS = void 0;
exports.allProvinceNames = allProvinceNames;
exports.canonicalProvince = canonicalProvince;
exports.canonicalDistrict = canonicalDistrict;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
/**
 * Türkiye's 81 provinces and their districts: the one loader of
 * functions/data/tr_provinces_districts.json. Market locations, the usta
 * application form and product listings all name places from this list.
 */
exports.TR_PROVINCES_DISTRICTS = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../data/tr_provinces_districts.json'), 'utf8'));
const fold = (value) => value.trim().toLocaleLowerCase('tr');
const PROVINCE_BY_FOLDED = new Map(Object.keys(exports.TR_PROVINCES_DISTRICTS).map((name) => [fold(name), name]));
function allProvinceNames() {
    return Object.keys(exports.TR_PROVINCES_DISTRICTS).sort((a, b) => a.localeCompare(b, 'tr'));
}
/** The province as the list spells it, or null when it is not one of the 81. */
function canonicalProvince(raw) {
    if (typeof raw !== 'string')
        return null;
    return PROVINCE_BY_FOLDED.get(fold(raw)) ?? null;
}
/**
 * Districts whose official name changed: accounts, saved fees and older app
 * versions still carry the old one. Same list: TurkishCities.renamedDistricts.
 */
exports.RENAMED_DISTRICTS = {
    Ankara: { Kazan: 'Kahramankazan' },
};
/** The district of that province as the list spells it today, or null when it has none by that name. */
function canonicalDistrict(province, raw) {
    const city = canonicalProvince(province);
    if (!city || typeof raw !== 'string')
        return null;
    const wanted = fold(raw);
    const renamed = Object.entries(exports.RENAMED_DISTRICTS[city] ?? {}).find(([old]) => fold(old) === wanted)?.[1];
    return renamed ?? exports.TR_PROVINCES_DISTRICTS[city].find((name) => fold(name) === wanted) ?? null;
}
