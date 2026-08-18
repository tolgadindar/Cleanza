"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const submit_provider_offer_1 = require("./submit_provider_offer");
(0, node_test_1.describe)('resolveOfferEquipmentMatch — soft equipment matching signal (not a hard filter)', () => {
    (0, node_test_1.it)('returns true when the category has no equipment requirement', () => {
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)([], { category: 'temizlik' }), true);
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)(undefined, { category: 'temizlik' }), true);
    });
    (0, node_test_1.it)('returns true when the provider owns every required item for the category', () => {
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)(['Vakum Pompası', 'Manifold Seti', 'Extra Tool'], { category: 'klima' }), true);
    });
    (0, node_test_1.it)('returns false when the provider is missing a required item', () => {
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)(['Vakum Pompası'], { category: 'klima' }), false);
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)(undefined, { category: 'klima' }), false);
    });
    (0, node_test_1.it)('falls back to the fallback category (no equipment) for an unknown category', () => {
        strict_1.default.equal((0, submit_provider_offer_1.resolveOfferEquipmentMatch)([], { category: 'bilinmeyen_kategori_xyz' }), true);
    });
});
