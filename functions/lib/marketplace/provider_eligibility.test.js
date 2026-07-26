"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const provider_eligibility_1 = require("./provider_eligibility");
(0, node_test_1.describe)('provider eligibility', () => {
    (0, node_test_1.it)('denies critical risk providers', () => {
        const result = (0, provider_eligibility_1.evaluateTrustRestrictions)({ riskLevel: 'critical', trustLevel: 'standard', trustScore: 50 }, { providerId: 'p1', category: 'Elektrik', environment: 'sandbox' });
        strict_1.default.equal(result.ok, false);
    });
    (0, node_test_1.it)('denies missing mandatory training via certifications', () => {
        const result = (0, provider_eligibility_1.evaluateMandatoryTraining)([], ['academy_cleanza_system'], 'Elektrik');
        strict_1.default.equal(result.ok, false);
    });
    (0, node_test_1.it)('allows active certification', () => {
        const result = (0, provider_eligibility_1.evaluateMandatoryTraining)([{ courseId: 'academy_cleanza_system', competency: 'Genel', status: 'active' }], ['academy_cleanza_system'], 'Elektrik');
        strict_1.default.equal(result.ok, true);
    });
    (0, node_test_1.it)('respects category restriction', () => {
        const result = (0, provider_eligibility_1.evaluateTrustRestrictions)({
            trustLevel: 'trusted',
            riskLevel: 'low',
            operationalRestrictions: { blockedCategories: ['Elektrik'] },
        }, { providerId: 'p1', category: 'Elektrik', environment: 'sandbox' });
        strict_1.default.equal(result.ok, false);
    });
});
