"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTr = normalizeTr;
exports.hasText = hasText;
function normalizeTr(value) {
    if (value == null)
        return '';
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/ı/g, 'i')
        .replace(/İ/g, 'i')
        .replace(/I/g, 'i')
        .replace(/ş/g, 's')
        .replace(/Ş/g, 's')
        .replace(/ğ/g, 'g')
        .replace(/Ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/Ü/g, 'u')
        .replace(/ö/g, 'o')
        .replace(/Ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/Ç/g, 'c')
        .replace(/\s+/g, ' ');
}
function hasText(value) {
    return normalizeTr(value).length > 0;
}
