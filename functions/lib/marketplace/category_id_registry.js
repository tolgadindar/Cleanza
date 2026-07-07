"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canonicalCategoryKey = canonicalCategoryKey;
exports.matchCategoryKeys = matchCategoryKeys;
const text_normalize_1 = require("./text_normalize");
const CANONICAL = {
    electric: 'elektrik',
    elektrik: 'elektrik',
    renovation: 'tadilat',
    tadilat: 'tadilat',
    plumbing: 'tesisat',
    tesisat: 'tesisat',
    'su tesisati': 'tesisat',
    cleaning: 'temizlik',
    temizlik: 'temizlik',
    painting: 'boya',
    boya: 'boya',
    installation: 'montaj',
    montaj: 'montaj',
};
function canonicalCategoryKey(value) {
    const normalized = (0, text_normalize_1.normalizeTr)(value);
    if (!normalized)
        return '';
    return CANONICAL[normalized] ?? normalized;
}
function matchCategoryKeys(value) {
    const normalized = (0, text_normalize_1.normalizeTr)(value);
    if (!normalized)
        return [];
    const canonical = canonicalCategoryKey(normalized);
    const keys = new Set([normalized, canonical]);
    for (const [alias, target] of Object.entries(CANONICAL)) {
        if (target === canonical)
            keys.add(alias);
    }
    return [...keys];
}
