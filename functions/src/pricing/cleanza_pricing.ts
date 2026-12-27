export const PRICING_VERSION = 'cleanza_formula_v2';
export const CURRENCY = 'TRY';

export type FinanceConfig = {
  platformCommissionRate: number;
  vatRate: number;
  iyzicoRate: number;
  iyzicoFixedFeeTry: number;
  currency: string;
  pricingVersion: string;
};

export type CleanzaPricingResult = {
  providerAmount: number;
  platformCommissionRate: number;
  platformFeeNet: number;
  vatRate: number;
  platformFeeVat: number;
  isEmergency: boolean;
  emergencySurchargeRate: number;
  emergencySurchargeNet: number;
  emergencySurchargeVat: number;
  subtotalBeforeIyzico: number;
  iyzicoRate: number;
  iyzicoFixedFeeTry: number;
  iyzicoFeeGross: number;
  customerTotal: number;
  providerPayoutAmount: number;
  cleanzaGrossRevenue: number;
  cleanzaNetAfterIyzico: number;
  currency: string;
  pricingVersion: string;
};

export type CleanzaPricingOptions = {
  /** Skips the log lines: a price list works out hundreds of totals per view. */
  quiet?: boolean;
  isEmergency?: boolean;
  /**
   * Ürün + montaj siparişi (jobKind 'product_install'): aynı satıcıdan toplam
   * adet. Verilirse oran = min(tutar kademesi, adet kademesi) — bkz.
   * resolveQuantityCommissionRate. Diğer işler bunu hiç vermez.
   */
  itemCount?: number;
};

// Acil iş ek ücreti — providerAmount üzerinden, ustanın payına dokunmadan
// tamamen Cleanza komisyonuna eklenir. Sabit bir oran; kategoriye, şehre
// veya admin ayarına göre değişmez (resolveCommissionRate ile aynı ilke).
const EMERGENCY_SURCHARGE_RATE = 0.15;

export const DEFAULT_FINANCE_CONFIG: FinanceConfig = {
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
  currency: CURRENCY,
  pricingVersion: PRICING_VERSION,
};

function readRate(value: unknown, fallback: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return fallback;
  return numeric;
}

export function normalizeFinanceConfig(
  raw?: Record<string, unknown>,
): FinanceConfig {
  return {
    platformCommissionRate: readRate(
      raw?.platformCommissionRate,
      DEFAULT_FINANCE_CONFIG.platformCommissionRate,
    ),
    vatRate: readRate(raw?.vatRate, DEFAULT_FINANCE_CONFIG.vatRate),
    iyzicoRate: readRate(raw?.iyzicoRate, DEFAULT_FINANCE_CONFIG.iyzicoRate),
    iyzicoFixedFeeTry: readRate(
      raw?.iyzicoFixedFeeTry,
      DEFAULT_FINANCE_CONFIG.iyzicoFixedFeeTry,
    ),
    currency:
      typeof raw?.currency === 'string' && raw.currency.trim().length > 0
        ? raw.currency.trim()
        : DEFAULT_FINANCE_CONFIG.currency,
    pricingVersion:
      typeof raw?.pricingVersion === 'string' && raw.pricingVersion.trim().length > 0
        ? raw.pricingVersion.trim()
        : DEFAULT_FINANCE_CONFIG.pricingVersion,
  };
}

export function roundMoney(value: number): number {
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
export function resolveCommissionRate(providerAmount: number): number {
  return providerAmount <= TIERED_COMMISSION_THRESHOLD
    ? TIERED_COMMISSION_RATE_BELOW_OR_AT_THRESHOLD
    : TIERED_COMMISSION_RATE_ABOVE_THRESHOLD;
}

// Çoklu ürün indirimi (sahip kararı 2026-12-07, ürün + montaj siparişi):
// toplam adet 1 → %15, 2 → %12, 3+ → %10. İndirim yalnız komisyondan; ustanın
// tutarı değişmez. Tutar kademesi (%8) daha düşükse o korunur.
const QUANTITY_COMMISSION_RATE_TWO_ITEMS = 0.12;
const QUANTITY_COMMISSION_RATE_THREE_PLUS = 0.1;

export function resolveQuantityCommissionRate(itemCount: number): number {
  const count = Math.floor(Number(itemCount));
  if (!Number.isFinite(count) || count <= 1) return TIERED_COMMISSION_RATE_BELOW_OR_AT_THRESHOLD;
  if (count === 2) return QUANTITY_COMMISSION_RATE_TWO_ITEMS;
  return QUANTITY_COMMISSION_RATE_THREE_PLUS;
}

export function calculateCleanzaPricing(
  providerAmountRaw: number,
  config: FinanceConfig = DEFAULT_FINANCE_CONFIG,
  options: CleanzaPricingOptions = {},
): CleanzaPricingResult {
  const providerAmount = roundMoney(providerAmountRaw);
  if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
    throw new Error('providerAmount must be a positive number');
  }

  // Commission is a fixed, amount-based tier — never taken from config (see
  // resolveCommissionRate doc comment). config.platformCommissionRate is
  // kept only for backward-compatible FinanceConfig shape and is ignored.
  const platformCommissionRate =
    options.itemCount != null
      ? Math.min(
          resolveCommissionRate(providerAmount),
          resolveQuantityCommissionRate(options.itemCount),
        )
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

  const subtotalBeforeIyzico = roundMoney(
    providerAmount +
      platformFeeNet +
      platformFeeVat +
      emergencySurchargeNet +
      emergencySurchargeVat,
  );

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
  const iyzicoFeeGross = roundMoney(
    subtotalBeforeIyzico * iyzicoRate + iyzicoFixedFeeTry,
  );
  const providerPayoutAmount = providerAmount;
  const cleanzaGrossRevenue = roundMoney(platformFeeNet + emergencySurchargeNet);
  const cleanzaNetAfterIyzico = roundMoney(cleanzaGrossRevenue - iyzicoFeeGross);

  const pricing: CleanzaPricingResult = {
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

  if (options.quiet) return pricing;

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

export function pricingFieldsForFirestore(
  pricing: CleanzaPricingResult,
): Record<string, unknown> {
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

export function pricingFieldsForCustomer(
  pricing: CleanzaPricingResult,
): Record<string, unknown> {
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

export function readProviderAmountFromOffer(
  offer: Record<string, unknown> | undefined,
): number {
  const raw = offer?.providerAmount ?? offer?.price ?? 0;
  return roundMoney(Number(raw));
}
