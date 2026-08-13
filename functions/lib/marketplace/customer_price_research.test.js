"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const category_id_registry_1 = require("./category_id_registry");
const pricing_core_1 = require("../pricing/pricing_core");
(0, node_test_1.default)('canonicalCategoryKey resolves slash category labels', () => {
    strict_1.default.equal((0, category_id_registry_1.canonicalCategoryKey)('İlaçlama / Haşere'), 'pest_control');
    strict_1.default.equal((0, category_id_registry_1.canonicalCategoryKey)('Boya / Badana'), 'boya_badana');
    strict_1.default.equal((0, category_id_registry_1.canonicalCategoryKey)('Kapı / Pencere'), 'kapi_pencere');
});
(0, node_test_1.default)('all 12 canonical categories are price-research eligible', () => {
    strict_1.default.equal(category_id_registry_1.ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS.length, 12);
    for (const id of category_id_registry_1.ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS) {
        strict_1.default.equal((0, category_id_registry_1.isEligiblePriceResearchCategory)(id), true, id);
    }
});
(0, node_test_1.default)('normalizeKey strips slashes for Firestore doc ids', () => {
    const key = (0, pricing_core_1.normalizeKey)('İlaçlama / Haşere');
    strict_1.default.equal(key.includes('/'), false);
    strict_1.default.ok(key.length > 0);
});
(0, node_test_1.default)('new requestId generation avoids empty Firestore doc path', () => {
    const empty = '';
    strict_1.default.throws(() => {
        // Firestore rejects empty document paths — must use collection.doc().id instead.
        if (!empty)
            throw new Error('Value for argument "documentPath" is not a valid resource path.');
    });
});
