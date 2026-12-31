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
/** Districts also match without Turkish letters ("Akcakale"), as in the app. */
const foldDistrict = (value) => fold(value).replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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
 * versions still carry the old one. A central district that was split in two is
 * left out: the usta picks again. Same list: TurkishCities.renamedDistricts.
 */
exports.RENAMED_DISTRICTS = {
    Afyonkarahisar: { Sincanlı: 'Sinanpaşa' },
    Ankara: { Kazan: 'Kahramankazan' },
    Aydın: { Aydın: 'Efeler' },
    Kahramanmaraş: { Çağlıyancerit: 'Çağlayancerit' },
    Malatya: { Arapkir: 'Arapgir' },
    Mardin: { Mardin: 'Artuklu' },
    Muğla: { Muğla: 'Menteşe' },
    Ordu: { Ordu: 'Altınordu' },
    Samsun: { Ondokuzmayıs: '19 Mayıs' },
    Siirt: { Aydınlar: 'Tillo' },
    Tekirdağ: { Tekirdağ: 'Süleymanpaşa' },
    Trabzon: { Trabzon: 'Ortahisar' },
    Zonguldak: { Karadenizereğli: 'Ereğli' },
};
/** The district of that province as the list spells it today, or null when it has none by that name. */
function canonicalDistrict(province, raw) {
    const city = canonicalProvince(province);
    if (!city || typeof raw !== 'string')
        return null;
    const wanted = foldDistrict(raw);
    const districts = exports.TR_PROVINCES_DISTRICTS[city];
    const renamed = Object.entries(exports.RENAMED_DISTRICTS[city] ?? {}).find(([old]) => foldDistrict(old) === wanted)?.[1];
    // "Kastamonu" as a district of Kastamonu is its central district.
    if (!renamed && wanted === foldDistrict(city) && districts.includes('Merkez'))
        return 'Merkez';
    return renamed ?? districts.find((name) => foldDistrict(name) === wanted) ?? null;
}
