/**
 * Sabit keşif fiyatlandırması (Saha Keşif Operatörü modeli).
 *
 * Keşifte teklif/pazarlık yoktur; müşteri sabit keşif bedelini öder.
 * Operatör yalnızca `operatorBaseAmount` kazanır. Anayasa: CLEANZA_CORE_SPEC.md.
 */

export type DiscoveryTier = 'basic' | 'standard' | 'complex';

export type DiscoveryTierConfig = {
  tier: DiscoveryTier;
  label: string;
  operatorBaseAmount: number;
};

// Başlangıç değerleri — ileride admin ayarlarından yapılandırılabilir.
export const DISCOVERY_TIERS: Record<DiscoveryTier, DiscoveryTierConfig> = {
  basic: { tier: 'basic', label: 'Basit Keşif', operatorBaseAmount: 500 },
  standard: { tier: 'standard', label: 'Standart Keşif', operatorBaseAmount: 750 },
  complex: { tier: 'complex', label: 'Kapsamlı Keşif', operatorBaseAmount: 1000 },
};

// Cleanza fiyat formülü ile uyumlu oranlar (cleanza_formula_v2). Keşif
// bedelleri (500-1000 TL) her zaman 100.000 TL diliminin altında kaldığı
// için %15 komisyon her zaman doğrudur — bkz. cleanza_pricing.ts
// resolveCommissionRate.
const COMMISSION_RATE = 0.15;
const VAT_RATE = 0.2;
// Cleanza'nın iç ödeme işleme maliyeti — müşteriye asla yansıtılmaz, bkz.
// cleanza_pricing.ts calculateCleanzaPricing. Gerçek iyzico "Pazaryeri Sanal
// POS Kullanım Sözleşmesi" (Madde 9) oranı: %2.29 + 0.25TRY (BSMV dahil).
const IYZICO_RATE = 0.0229;
const IYZICO_FIXED_FEE_TRY = 0.25;
const CURRENCY = 'TRY';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export type DiscoveryPricing = {
  tier: DiscoveryTier;
  label: string;
  operatorBaseAmount: number;
  platformCommissionRate: number;
  platformFeeNet: number;
  vatRate: number;
  platformFeeVat: number;
  subtotalBeforeIyzico: number;
  iyzicoRate: number;
  iyzicoFeeGross: number;
  customerTotal: number;
  currency: string;
  isFixedPrice: true;
};

export function computeDiscoveryPricing(tier: DiscoveryTier): DiscoveryPricing {
  const config = DISCOVERY_TIERS[tier] ?? DISCOVERY_TIERS.standard;
  const x = config.operatorBaseAmount;
  const platformFeeNet = round2(x * COMMISSION_RATE);
  const platformFeeVat = round2(platformFeeNet * VAT_RATE);
  const subtotalBeforeIyzico = round2(x + platformFeeNet + platformFeeVat);
  // iyzico's cost is Cleanza's internal cost — customerTotal is always
  // exactly subtotalBeforeIyzico, never grossed up for it.
  const customerTotal = subtotalBeforeIyzico;
  const iyzicoFeeGross = round2(
    subtotalBeforeIyzico * IYZICO_RATE + IYZICO_FIXED_FEE_TRY,
  );

  return {
    tier: config.tier,
    label: config.label,
    operatorBaseAmount: x,
    platformCommissionRate: COMMISSION_RATE,
    platformFeeNet,
    vatRate: VAT_RATE,
    platformFeeVat,
    subtotalBeforeIyzico,
    iyzicoRate: IYZICO_RATE,
    iyzicoFeeGross,
    customerTotal,
    currency: CURRENCY,
    isFixedPrice: true,
  };
}

const COMPLEX_REASONS = new Set([
  'komple_tadilat',
  'multi_trade',
  'demolition',
  'bathroom_renovation',
  'kitchen_renovation',
]);

const STANDARD_REASONS = new Set([
  'tadilat',
  'measurement_required',
  'customer_requested_onsite_discovery',
  'high_uncertainty',
  'category_requires_discovery',
]);

/** Keşif gereklilik sebep kodlarından fiyat seviyesini belirler. */
export function selectDiscoveryTier(reasonCodes: string[]): DiscoveryTier {
  const codes = reasonCodes ?? [];
  for (const code of codes) {
    if (COMPLEX_REASONS.has(code)) return 'complex';
  }
  for (const code of codes) {
    if (STANDARD_REASONS.has(code)) return 'standard';
  }
  return 'basic';
}
