"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_FINANCE_CONFIG = exports.CURRENCY = exports.PRICING_VERSION = void 0;
exports.normalizeFinanceConfig = normalizeFinanceConfig;
exports.roundMoney = roundMoney;
exports.calculateCleanzaPricing = calculateCleanzaPricing;
exports.pricingFieldsForFirestore = pricingFieldsForFirestore;
exports.pricingFieldsForCustomer = pricingFieldsForCustomer;
exports.readProviderAmountFromOffer = readProviderAmountFromOffer;
exports.PRICING_VERSION = 'cleanza_formula_v2';
exports.CURRENCY = 'TRY';
exports.DEFAULT_FINANCE_CONFIG = {
    platformCommissionRate: 0.15,
    vatRate: 0.2,
    iyzicoRate: 0,
    currency: exports.CURRENCY,
    pricingVersion: exports.PRICING_VERSION,
};
function readRate(value, fallback) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0)
        return fallback;
    return numeric;
}
function normalizeFinanceConfig(raw) {
    return {
        platformCommissionRate: readRate(raw?.platformCommissionRate, exports.DEFAULT_FINANCE_CONFIG.platformCommissionRate),
        vatRate: readRate(raw?.vatRate, exports.DEFAULT_FINANCE_CONFIG.vatRate),
        iyzicoRate: readRate(raw?.iyzicoRate, exports.DEFAULT_FINANCE_CONFIG.iyzicoRate),
        currency: typeof raw?.currency === 'string' && raw.currency.trim().length > 0
            ? raw.currency.trim()
            : exports.DEFAULT_FINANCE_CONFIG.currency,
        pricingVersion: typeof raw?.pricingVersion === 'string' && raw.pricingVersion.trim().length > 0
            ? raw.pricingVersion.trim()
            : exports.DEFAULT_FINANCE_CONFIG.pricingVersion,
    };
}
function roundMoney(value) {
    return Math.round(value * 100) / 100;
}
function calculateCleanzaPricing(providerAmountRaw, config = exports.DEFAULT_FINANCE_CONFIG) {
    const providerAmount = roundMoney(providerAmountRaw);
    if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
        throw new Error('providerAmount must be a positive number');
    }
    const platformCommissionRate = config.platformCommissionRate;
    const vatRate = config.vatRate;
    const iyzicoRate = config.iyzicoRate;
    const platformFeeNet = roundMoney(providerAmount * platformCommissionRate);
    const platformFeeVat = roundMoney(platformFeeNet * vatRate);
    const subtotalBeforeIyzico = roundMoney(providerAmount + platformFeeNet + platformFeeVat);
    if (iyzicoRate >= 1) {
        throw new Error('iyzicoRate must be less than 1');
    }
    const customerTotal = iyzicoRate <= 0
        ? subtotalBeforeIyzico
        : roundMoney(subtotalBeforeIyzico / (1 - iyzicoRate));
    const iyzicoFeeGross = roundMoney(customerTotal * iyzicoRate);
    const providerPayoutAmount = providerAmount;
    const cleanzaGrossRevenue = platformFeeNet;
    const cleanzaNetAfterIyzico = roundMoney(platformFeeNet - iyzicoFeeGross);
    const pricing = {
        providerAmount,
        platformCommissionRate,
        platformFeeNet,
        vatRate,
        platformFeeVat,
        subtotalBeforeIyzico,
        iyzicoRate,
        iyzicoFeeGross,
        customerTotal,
        providerPayoutAmount,
        cleanzaGrossRevenue,
        cleanzaNetAfterIyzico,
        currency: config.currency,
        pricingVersion: config.pricingVersion,
    };
    console.log('PRICING_V2_CALCULATED', {
        providerAmount: pricing.providerAmount,
        platformFeeNet: pricing.platformFeeNet,
        platformFeeVat: pricing.platformFeeVat,
        subtotalBeforeIyzico: pricing.subtotalBeforeIyzico,
        iyzicoRate: pricing.iyzicoRate,
        iyzicoFeeGross: pricing.iyzicoFeeGross,
        customerTotal: pricing.customerTotal,
        providerPayoutAmount: pricing.providerPayoutAmount,
        pricingVersion: pricing.pricingVersion,
    });
    if (iyzicoRate > 0) {
        console.log('IYZICO_FEE_GROSSED_UP_FROM_CUSTOMER_TOTAL', {
            customerTotal: pricing.customerTotal,
            iyzicoFeeGross: pricing.iyzicoFeeGross,
            iyzicoRate: pricing.iyzicoRate,
        });
    }
    return pricing;
}
function pricingFieldsForFirestore(pricing) {
    return {
        providerAmount: pricing.providerAmount,
        platformCommissionRate: pricing.platformCommissionRate,
        platformFeeNet: pricing.platformFeeNet,
        vatRate: pricing.vatRate,
        platformFeeVat: pricing.platformFeeVat,
        subtotalBeforeIyzico: pricing.subtotalBeforeIyzico,
        iyzicoRate: pricing.iyzicoRate,
        iyzicoFeeGross: pricing.iyzicoFeeGross,
        customerTotal: pricing.customerTotal,
        providerPayoutAmount: pricing.providerPayoutAmount,
        cleanzaGrossRevenue: pricing.cleanzaGrossRevenue,
        cleanzaNetAfterIyzico: pricing.cleanzaNetAfterIyzico,
        currency: pricing.currency,
        pricingVersion: pricing.pricingVersion,
    };
}
function pricingFieldsForCustomer(pricing) {
    return {
        providerAmount: pricing.providerAmount,
        platformCommissionRate: pricing.platformCommissionRate,
        platformFeeNet: pricing.platformFeeNet,
        vatRate: pricing.vatRate,
        platformFeeVat: pricing.platformFeeVat,
        subtotalBeforeIyzico: pricing.subtotalBeforeIyzico,
        iyzicoRate: pricing.iyzicoRate,
        iyzicoFeeGross: pricing.iyzicoFeeGross,
        customerTotal: pricing.customerTotal,
        providerPayoutAmount: pricing.providerPayoutAmount,
        currency: pricing.currency,
        pricingVersion: pricing.pricingVersion,
    };
}
function readProviderAmountFromOffer(offer) {
    const raw = offer?.providerAmount ?? offer?.price ?? 0;
    return roundMoney(Number(raw));
}
