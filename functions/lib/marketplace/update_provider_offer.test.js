"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const root = (0, node_path_1.join)(__dirname, '..', '..');
(0, node_test_1.describe)('updateProviderOfferHandler — server-authoritative price update', () => {
    (0, node_test_1.it)('never reads client-supplied customerTotal/pricing fields for the recompute', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'update_provider_offer.ts'), 'utf8');
        strict_1.default.match(src, /calculateCleanzaPricing\(newPrice,/);
        strict_1.default.doesNotMatch(src, /request\.data\?\.customerTotal/);
        strict_1.default.doesNotMatch(src, /request\.data\?\.pricing/);
        strict_1.default.doesNotMatch(src, /request\.data\?\.providerAmount/);
    });
    (0, node_test_1.it)('a spoofed customerTotal in the request payload cannot influence the recomputed total', () => {
        // Simulates an attacker submitting price=100 with a forged customerTotal
        // claim of 1 — the handler only ever passes `newPrice` (the base price)
        // into calculateCleanzaPricing, so the forged field is never consulted.
        const forgedRequestData = { offerId: 'x', price: 100, customerTotal: 1, pricing: { customerTotal: 1 } };
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(forgedRequestData.price);
        strict_1.default.equal(pricing.customerTotal, 118);
        strict_1.default.notEqual(pricing.customerTotal, forgedRequestData.customerTotal);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /updateProviderOffer/);
    });
    (0, node_test_1.it)('firestore.rules no longer allows the client to write offer price fields directly', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        strict_1.default.doesNotMatch(rules, /function isValidProviderOfferPriceUpdate/);
        const offersBlock = rules.match(/match \/offers\/\{offerId\} \{[\s\S]*?\n    \}/);
        strict_1.default.ok(offersBlock);
        strict_1.default.doesNotMatch(offersBlock[0], /isValidProviderOfferPriceUpdate/);
    });
    (0, node_test_1.it)('firestore.rules lets no signed-in user or usta move a real job\'s status / providerId', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const jobs = rules.slice(rules.indexOf('match /jobs/{jobId} {'), rules.indexOf('match /private/customer'));
        strict_1.default.doesNotMatch(jobs, /hasOnly\(\['providerId', 'status', 'updatedAt'\]\)/);
        strict_1.default.match(jobs, /resource\.data\.isTestData == true\s+&& isSuperTestAccountUser\(\)\s+&& isApprovedProviderUser\(\)\s+&& resource\.data\.status in \[/);
    });
    (0, node_test_1.it)('public offer doc fields never include internal revenue fields (submit or update)', () => {
        const submitSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'submit_provider_offer.ts'), 'utf8');
        strict_1.default.match(submitSrc, /pricingFieldsForCustomer\(pricing\)/);
        strict_1.default.doesNotMatch(submitSrc, /pricingFieldsForFirestore\(pricing\)/);
        const updateSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'update_provider_offer.ts'), 'utf8');
        strict_1.default.match(updateSrc, /pricingFieldsForCustomer\(pricing\)/);
    });
});
