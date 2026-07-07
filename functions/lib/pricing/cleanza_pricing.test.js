"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const cleanza_pricing_1 = require("./cleanza_pricing");
function withRates(overrides) {
    return { ...cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, ...overrides };
}
(0, node_test_1.describe)('calculateCleanzaPricing v2', () => {
    (0, node_test_1.it)('case 1: X=100, C=0.15, V=0.20, I=0', () => {
        const config = withRates({
            platformCommissionRate: 0.15,
            vatRate: 0.2,
            iyzicoRate: 0,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100, config);
        strict_1.default.equal(p.platformFeeNet, 15);
        strict_1.default.equal(p.platformFeeVat, 3);
        strict_1.default.equal(p.subtotalBeforeIyzico, 118);
        strict_1.default.equal(p.iyzicoFeeGross, 0);
        strict_1.default.equal(p.customerTotal, 118);
        strict_1.default.equal(p.providerPayoutAmount, 100);
    });
    (0, node_test_1.it)('case 2: X=100, C=0.15, V=0.20, I=0.04', () => {
        const config = withRates({
            platformCommissionRate: 0.15,
            vatRate: 0.2,
            iyzicoRate: 0.04,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100, config);
        strict_1.default.equal(p.platformFeeNet, 15);
        strict_1.default.equal(p.platformFeeVat, 3);
        strict_1.default.equal(p.subtotalBeforeIyzico, 118);
        strict_1.default.equal(p.customerTotal, 122.92);
        strict_1.default.equal(p.iyzicoFeeGross, 4.92);
        strict_1.default.equal(p.providerPayoutAmount, 100);
    });
    (0, node_test_1.it)('case 3: X=1000, C=0.15, V=0.20, I=0.04', () => {
        const config = withRates({
            platformCommissionRate: 0.15,
            vatRate: 0.2,
            iyzicoRate: 0.04,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, config);
        strict_1.default.equal(p.platformFeeNet, 150);
        strict_1.default.equal(p.platformFeeVat, 30);
        strict_1.default.equal(p.subtotalBeforeIyzico, 1180);
        strict_1.default.equal(p.customerTotal, 1229.17);
        strict_1.default.equal(p.iyzicoFeeGross, 49.17);
        strict_1.default.equal(p.providerPayoutAmount, 1000);
    });
    (0, node_test_1.it)('iyzicoFeeGross equals customerTotal * iyzicoRate', () => {
        const config = withRates({ iyzicoRate: 0.04 });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, config);
        strict_1.default.equal(p.iyzicoFeeGross, Math.round(p.customerTotal * 0.04 * 100) / 100);
    });
});
