"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requiredBeforeLabels = requiredBeforeLabels;
exports.requiredAfterLabels = requiredAfterLabels;
/**
 * Category-specific required before/after evidence shots (Kanıt ve kalite
 * sistemi §11 of the product spec). Categories not listed here keep the
 * generic "any one before photo + any one after photo" requirement in
 * evaluateEvidenceComplete — this is additive, not a breaking change for the
 * other catalog categories.
 */
const REQUIRED_BEFORE_LABELS = {
    'Temizlik': ['Genel alan öncesi', 'Yoğun lekeler'],
    'Su Tesisatı': ['Sorun noktası', 'Eski parça'],
    'Elektrik': ['Eski bağlantı', 'Pano'],
    'Boya Badana': ['Eski yüzey', 'Nem ve kusurlar'],
};
const REQUIRED_AFTER_LABELS = {
    'Temizlik': ['İş sonrası genel alan', 'Kritik bölgeler'],
    'Su Tesisatı': ['Yeni bağlantı', 'Sızdırmazlık kontrolü'],
    'Elektrik': ['Yeni bağlantı', 'Çalışma kontrolü'],
    'Boya Badana': ['Zemin koruma', 'Son yüzey'],
};
function requiredBeforeLabels(category) {
    return REQUIRED_BEFORE_LABELS[category.trim()] ?? [];
}
function requiredAfterLabels(category) {
    return REQUIRED_AFTER_LABELS[category.trim()] ?? [];
}
