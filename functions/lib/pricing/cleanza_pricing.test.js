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
            iyzicoFixedFeeTry: 0,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100, config);
        strict_1.default.equal(p.platformFeeNet, 15);
        strict_1.default.equal(p.platformFeeVat, 3);
        strict_1.default.equal(p.subtotalBeforeIyzico, 118);
        strict_1.default.equal(p.iyzicoFeeGross, 0);
        strict_1.default.equal(p.customerTotal, 118);
        strict_1.default.equal(p.providerPayoutAmount, 100);
    });
    (0, node_test_1.it)('case 2: X=100, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal', () => {
        const config = withRates({
            platformCommissionRate: 0.15,
            vatRate: 0.2,
            iyzicoRate: 0.04,
            iyzicoFixedFeeTry: 0.25,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100, config);
        strict_1.default.equal(p.platformFeeNet, 15);
        strict_1.default.equal(p.platformFeeVat, 3);
        strict_1.default.equal(p.subtotalBeforeIyzico, 118);
        strict_1.default.equal(p.customerTotal, 118);
        strict_1.default.equal(p.iyzicoFeeGross, 4.97);
        strict_1.default.equal(p.cleanzaNetAfterIyzico, 10.03);
        strict_1.default.equal(p.providerPayoutAmount, 100);
    });
    (0, node_test_1.it)('case 3: X=1000, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal', () => {
        const config = withRates({
            platformCommissionRate: 0.15,
            vatRate: 0.2,
            iyzicoRate: 0.04,
            iyzicoFixedFeeTry: 0.25,
        });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, config);
        strict_1.default.equal(p.platformFeeNet, 150);
        strict_1.default.equal(p.platformFeeVat, 30);
        strict_1.default.equal(p.subtotalBeforeIyzico, 1180);
        strict_1.default.equal(p.customerTotal, 1180);
        strict_1.default.equal(p.iyzicoFeeGross, 47.45);
        strict_1.default.equal(p.cleanzaNetAfterIyzico, 102.55);
        strict_1.default.equal(p.providerPayoutAmount, 1000);
    });
    (0, node_test_1.it)('iyzicoFeeGross equals subtotalBeforeIyzico * iyzicoRate + iyzicoFixedFeeTry (an internal cost, not derived from customerTotal via gross-up)', () => {
        const config = withRates({ iyzicoRate: 0.04, iyzicoFixedFeeTry: 0.25 });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, config);
        strict_1.default.equal(p.iyzicoFeeGross, Math.round((p.subtotalBeforeIyzico * 0.04 + 0.25) * 100) / 100);
    });
    (0, node_test_1.it)('customerTotal is identical whether iyzicoRate is 0 or the real 2.29% + 0.25TRY rate — a spoofed/changed iyzicoRate can never raise what the customer pays', () => {
        const withoutIyzico = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, withRates({ iyzicoRate: 0, iyzicoFixedFeeTry: 0 }));
        const withIyzico = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, withRates({ iyzicoRate: 0.0229, iyzicoFixedFeeTry: 0.25 }));
        strict_1.default.equal(withoutIyzico.customerTotal, withIyzico.customerTotal);
        strict_1.default.notEqual(withoutIyzico.iyzicoFeeGross, withIyzico.iyzicoFeeGross);
    });
});
(0, node_test_1.describe)('DEFAULT_FINANCE_CONFIG', () => {
    (0, node_test_1.it)('iyzicoRate defaults to the real contracted cost (Pazaryeri Sanal POS Kullanım Sözleşmesi Madde 9: %2.29 + 0.25TRY)', () => {
        strict_1.default.equal(cleanza_pricing_1.DEFAULT_FINANCE_CONFIG.iyzicoRate, 0.0229);
        strict_1.default.equal(cleanza_pricing_1.DEFAULT_FINANCE_CONFIG.iyzicoFixedFeeTry, 0.25);
    });
});
(0, node_test_1.describe)('resolveCommissionRate — fixed 100.000 TL tier (CLEANZA_PRICING_ARCHITECTURE §2)', () => {
    (0, node_test_1.it)('is %15 at and below the 100.000 TL threshold', () => {
        strict_1.default.equal((0, cleanza_pricing_1.resolveCommissionRate)(1), 0.15);
        strict_1.default.equal((0, cleanza_pricing_1.resolveCommissionRate)(1000), 0.15);
        strict_1.default.equal((0, cleanza_pricing_1.resolveCommissionRate)(100000), 0.15);
    });
    (0, node_test_1.it)('is %8 above the 100.000 TL threshold', () => {
        strict_1.default.equal((0, cleanza_pricing_1.resolveCommissionRate)(100000.01), 0.08);
        strict_1.default.equal((0, cleanza_pricing_1.resolveCommissionRate)(150000), 0.08);
    });
    (0, node_test_1.it)('config.platformCommissionRate is ignored — the tier always wins', () => {
        const spoofedConfig = withRates({ platformCommissionRate: 0.01 });
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(150000, spoofedConfig);
        strict_1.default.equal(p.platformCommissionRate, 0.08);
        strict_1.default.equal(p.platformFeeNet, 12000);
    });
});
(0, node_test_1.describe)('calculateCleanzaPricing — doküman örnekleri (§4/§5/§6/§7)', () => {
    (0, node_test_1.it)('1.000 TL teklif -> 1.180 TL müşteri toplamı', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, withRates({ iyzicoRate: 0 }));
        strict_1.default.equal(p.platformCommissionRate, 0.15);
        strict_1.default.equal(p.platformFeeNet, 150);
        strict_1.default.equal(p.platformFeeVat, 30);
        strict_1.default.equal(p.customerTotal, 1180);
        strict_1.default.equal(p.providerPayoutAmount, 1000);
    });
    (0, node_test_1.it)('100.000 TL teklif (sınırda, %15) -> 118.000 TL müşteri toplamı', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100000, withRates({ iyzicoRate: 0 }));
        strict_1.default.equal(p.platformCommissionRate, 0.15);
        strict_1.default.equal(p.platformFeeNet, 15000);
        strict_1.default.equal(p.platformFeeVat, 3000);
        strict_1.default.equal(p.customerTotal, 118000);
    });
    (0, node_test_1.it)('100.001 TL teklif (%8 dilimi) -> 109.601,10 TL müşteri toplamı', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(100001, withRates({ iyzicoRate: 0 }));
        strict_1.default.equal(p.platformCommissionRate, 0.08);
        strict_1.default.equal(p.platformFeeNet, 8000.08);
        strict_1.default.equal(p.platformFeeVat, 1600.02);
        strict_1.default.equal(p.customerTotal, 109601.1);
    });
    (0, node_test_1.it)('150.000 TL teklif -> 164.400 TL müşteri toplamı', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(150000, withRates({ iyzicoRate: 0 }));
        strict_1.default.equal(p.platformCommissionRate, 0.08);
        strict_1.default.equal(p.platformFeeNet, 12000);
        strict_1.default.equal(p.platformFeeVat, 2400);
        strict_1.default.equal(p.customerTotal, 164400);
        strict_1.default.equal(p.providerPayoutAmount, 150000);
    });
});
(0, node_test_1.describe)('pricingFieldsForCustomer — public offer doc must not leak the customer total to other providers', () => {
    (0, node_test_1.it)('omits customerTotal and providerPayoutAmount from the shared/public offer fields', () => {
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(1000, withRates({ iyzicoRate: 0 }));
        const fields = (0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing);
        strict_1.default.equal('customerTotal' in fields, false);
        strict_1.default.equal('providerPayoutAmount' in fields, false);
        // providerAmount stays public — other bidding providers must still see it
        // for competitive bidding (spec §6.3).
        strict_1.default.equal(fields.providerAmount, 1000);
    });
});
(0, node_test_1.describe)('ürün + montaj adet kademesi (sahip kararı 2026-12-07)', () => {
    (0, node_test_1.it)('1 adet %15, 2 adet %12, 3+ adet %10', () => {
        strict_1.default.equal((0, cleanza_pricing_1.resolveQuantityCommissionRate)(1), 0.15);
        strict_1.default.equal((0, cleanza_pricing_1.resolveQuantityCommissionRate)(2), 0.12);
        strict_1.default.equal((0, cleanza_pricing_1.resolveQuantityCommissionRate)(3), 0.1);
        strict_1.default.equal((0, cleanza_pricing_1.resolveQuantityCommissionRate)(7), 0.1);
        strict_1.default.equal((0, cleanza_pricing_1.resolveQuantityCommissionRate)(0), 0.15);
    });
    (0, node_test_1.it)('belge örneği: 1.000 TL avize + 1.000 TL montaj → müşteri 2.360 TL, usta 2.000 TL', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(2000, cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, { itemCount: 1 });
        strict_1.default.equal(p.platformFeeNet, 300);
        strict_1.default.equal(p.platformFeeVat, 60);
        strict_1.default.equal(p.customerTotal, 2360);
        strict_1.default.equal(p.providerPayoutAmount, 2000);
    });
    (0, node_test_1.it)('2 adette komisyon %12, ustanın tutarı değişmez', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(4000, cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, { itemCount: 2 });
        strict_1.default.equal(p.platformCommissionRate, 0.12);
        strict_1.default.equal(p.customerTotal, 4000 + 480 + 96);
        strict_1.default.equal(p.providerPayoutAmount, 4000);
    });
    (0, node_test_1.it)('100.000 TL üstünde %8 korunur (oran = min)', () => {
        const p = (0, cleanza_pricing_1.calculateCleanzaPricing)(150000, cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, { itemCount: 3 });
        strict_1.default.equal(p.platformCommissionRate, 0.08);
    });
    (0, node_test_1.it)('itemCount verilmezse mevcut davranış aynen kalır', () => {
        strict_1.default.equal((0, cleanza_pricing_1.calculateCleanzaPricing)(2000).platformCommissionRate, 0.15);
    });
});
