"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_FINANCE_CONFIG = exports.CURRENCY = exports.PRICING_VERSION = void 0;
exports.normalizeFinanceConfig = normalizeFinanceConfig;
exports.roundMoney = roundMoney;
exports.resolveCommissionRate = resolveCommissionRate;
exports.resolveQuantityCommissionRate = resolveQuantityCommissionRate;
exports.calculateCleanzaPricing = calculateCleanzaPricing;
exports.pricingFieldsForFirestore = pricingFieldsForFirestore;
exports.pricingFieldsForCustomer = pricingFieldsForCustomer;
exports.readProviderAmountFromOffer = readProviderAmountFromOffer;
exports.PRICING_VERSION = 'cleanza_formula_v2';
exports.CURRENCY = 'TRY';
// Acil iş ek ücreti — providerAmount üzerinden, ustanın payına dokunmadan
// tamamen Cleanza komisyonuna eklenir. Sabit bir oran; kategoriye, şehre
// veya admin ayarına göre değişmez (resolveCommissionRate ile aynı ilke).
const EMERGENCY_SURCHARGE_RATE = 0.15;
exports.DEFAULT_FINANCE_CONFIG = {
    platformCommissionRate: 0.15,
    vatRate: 0.2,
    // Cleanza's internal payment-processing cost (CLEANZA_PRICING_ARCHITECTURE
    // §11/§22.17) — never passed on to the customer or deducted from the
    // provider's payout, see calculateCleanzaPricing. Matches the real iyzico
    // "Pazaryeri Sanal POS Kullanım Sözleşmesi" (Madde 9, GENEL ESASLAR):
    // "iyzico, %2.29 + 0.25TRY'lik kısmını (BSMV dahil) Komisyon Ücreti olarak
    // kendisi alır." iyzico may change this rate unilaterally with written
    // notice (Madde 9.d) — revisit if a renewed contract changes the figure.
    iyzicoRate: 0.0229,
    iyzicoFixedFeeTry: 0.25,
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
        iyzicoFixedFeeTry: readRate(raw?.iyzicoFixedFeeTry, exports.DEFAULT_FINANCE_CONFIG.iyzicoFixedFeeTry),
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
const TIERED_COMMISSION_THRESHOLD = 100000;
const TIERED_COMMISSION_RATE_BELOW_OR_AT_THRESHOLD = 0.15;
const TIERED_COMMISSION_RATE_ABOVE_THRESHOLD = 0.08;
/**
 * Sabit komisyon dilimi — providerAmount <= 100.000 TL için %15, üzeri için
 * %8. Kategoriye, şehre, kullanıcıya, kampanyaya veya admin ayarına göre asla
 * değişmez (CLEANZA_PRICING_ARCHITECTURE §2/§22.27-31).
 */
function resolveCommissionRate(providerAmount) {
    return providerAmount <= TIERED_COMMISSION_THRESHOLD
        ? TIERED_COMMISSION_RATE_BELOW_OR_AT_THRESHOLD
        : TIERED_COMMISSION_RATE_ABOVE_THRESHOLD;
}
// Çoklu ürün indirimi (sahip kararı 2026-12-07, ürün + montaj siparişi):
// toplam adet 1 → %15, 2 → %12, 3+ → %10. İndirim yalnız komisyondan; ustanın
// tutarı değişmez. Tutar kademesi (%8) daha düşükse o korunur.
const QUANTITY_COMMISSION_RATE_TWO_ITEMS = 0.12;
const QUANTITY_COMMISSION_RATE_THREE_PLUS = 0.1;
function resolveQuantityCommissionRate(itemCount) {
    const count = Math.floor(Number(itemCount));
    if (!Number.isFinite(count) || count <= 1)
        return TIERED_COMMISSION_RATE_BELOW_OR_AT_THRESHOLD;
    if (count === 2)
        return QUANTITY_COMMISSION_RATE_TWO_ITEMS;
    return QUANTITY_COMMISSION_RATE_THREE_PLUS;
}
function calculateCleanzaPricing(providerAmountRaw, config = exports.DEFAULT_FINANCE_CONFIG, options = {}) {
    const providerAmount = roundMoney(providerAmountRaw);
    if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
        throw new Error('providerAmount must be a positive number');
    }
    // Commission is a fixed, amount-based tier — never taken from config (see
    // resolveCommissionRate doc comment). config.platformCommissionRate is
    // kept only for backward-compatible FinanceConfig shape and is ignored.
    const platformCommissionRate = options.itemCount != null
        ? Math.min(resolveCommissionRate(providerAmount), resolveQuantityCommissionRate(options.itemCount))
        : resolveCommissionRate(providerAmount);
    const vatRate = config.vatRate;
    const iyzicoRate = config.iyzicoRate;
    const iyzicoFixedFeeTry = config.iyzicoFixedFeeTry;
    const platformFeeNet = roundMoney(providerAmount * platformCommissionRate);
    const platformFeeVat = roundMoney(platformFeeNet * vatRate);
    const isEmergency = options.isEmergency === true;
    const emergencySurchargeRate = isEmergency ? EMERGENCY_SURCHARGE_RATE : 0;
    const emergencySurchargeNet = isEmergency
        ? roundMoney(providerAmount * emergencySurchargeRate)
        : 0;
    const emergencySurchargeVat = roundMoney(emergencySurchargeNet * vatRate);
    const subtotalBeforeIyzico = roundMoney(providerAmount +
        platformFeeNet +
        platformFeeVat +
        emergencySurchargeNet +
        emergencySurchargeVat);
    if (iyzicoRate >= 1) {
        throw new Error('iyzicoRate must be less than 1');
    }
    // iyzico's cost is Cleanza's internal payment-processing expense — it must
    // never be passed on to the customer (CLEANZA_PRICING_ARCHITECTURE
    // §11/§21.3: "iyzico maliyeti müşteriye ayrıca eklenmez"). customerTotal
    // is therefore always exactly subtotalBeforeIyzico; iyzicoFeeGross is
    // computed separately, purely to record what Cleanza pays out of its own
    // commission revenue (see cleanzaNetAfterIyzico below). Formula matches
    // the real iyzico contract: percentage + fixed fee per transaction, not a
    // flat percentage (see DEFAULT_FINANCE_CONFIG doc comment).
    const customerTotal = subtotalBeforeIyzico;
    const iyzicoFeeGross = roundMoney(subtotalBeforeIyzico * iyzicoRate + iyzicoFixedFeeTry);
    const providerPayoutAmount = providerAmount;
    const cleanzaGrossRevenue = roundMoney(platformFeeNet + emergencySurchargeNet);
    const cleanzaNetAfterIyzico = roundMoney(cleanzaGrossRevenue - iyzicoFeeGross);
    const pricing = {
        providerAmount,
        platformCommissionRate,
        platformFeeNet,
        vatRate,
        platformFeeVat,
        isEmergency,
        emergencySurchargeRate,
        emergencySurchargeNet,
        emergencySurchargeVat,
        subtotalBeforeIyzico,
        iyzicoRate,
        iyzicoFixedFeeTry,
        iyzicoFeeGross,
        customerTotal,
        providerPayoutAmount,
        cleanzaGrossRevenue,
        cleanzaNetAfterIyzico,
        currency: config.currency,
        pricingVersion: config.pricingVersion,
    };
    if (options.quiet)
        return pricing;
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
        console.log('IYZICO_FEE_INTERNAL_COST_ONLY', {
            customerTotal: pricing.customerTotal,
            iyzicoFeeGross: pricing.iyzicoFeeGross,
            iyzicoRate: pricing.iyzicoRate,
            cleanzaNetAfterIyzico: pricing.cleanzaNetAfterIyzico,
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
        isEmergency: pricing.isEmergency,
        emergencySurchargeRate: pricing.emergencySurchargeRate,
        emergencySurchargeNet: pricing.emergencySurchargeNet,
        emergencySurchargeVat: pricing.emergencySurchargeVat,
        subtotalBeforeIyzico: pricing.subtotalBeforeIyzico,
        iyzicoRate: pricing.iyzicoRate,
        iyzicoFixedFeeTry: pricing.iyzicoFixedFeeTry,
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
    // The offers/{offerId} doc is readable by any signed-in user (see
    // firestore.rules) so competing providers can see each other's base
    // providerAmount for competitive bidding — but per spec §6.3 they must
    // never see the CUSTOMER's total. customerTotal/providerPayoutAmount are
    // therefore intentionally omitted here; the customer's own client already
    // recomputes them locally from providerAmount via the same canonical
    // formula whenever the stored field is absent (CustomerOfferPricing /
    // OfferPricingSnapshot .fromOfferMap fallbacks in lib/core/pricing/).
    return {
        providerAmount: pricing.providerAmount,
        platformCommissionRate: pricing.platformCommissionRate,
        platformFeeNet: pricing.platformFeeNet,
        vatRate: pricing.vatRate,
        platformFeeVat: pricing.platformFeeVat,
        isEmergency: pricing.isEmergency,
        emergencySurchargeRate: pricing.emergencySurchargeRate,
        emergencySurchargeNet: pricing.emergencySurchargeNet,
        emergencySurchargeVat: pricing.emergencySurchargeVat,
        subtotalBeforeIyzico: pricing.subtotalBeforeIyzico,
        iyzicoRate: pricing.iyzicoRate,
        iyzicoFeeGross: pricing.iyzicoFeeGross,
        currency: pricing.currency,
        pricingVersion: pricing.pricingVersion,
    };
}
function readProviderAmountFromOffer(offer) {
    const raw = offer?.providerAmount ?? offer?.price ?? 0;
    return roundMoney(Number(raw));
}
