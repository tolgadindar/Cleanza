export const PRICING_VERSION = 'cleanza_formula_v2';
export const CURRENCY = 'TRY';

export type FinanceConfig = {
  platformCommissionRate: number;
  vatRate: number;
  iyzicoRate: number;
  currency: string;
  pricingVersion: string;
};

export type CleanzaPricingResult = {
  providerAmount: number;
  platformCommissionRate: number;
  platformFeeNet: number;
  vatRate: number;
  platformFeeVat: number;
  subtotalBeforeIyzico: number;
  iyzicoRate: number;
  iyzicoFeeGross: number;
  customerTotal: number;
  providerPayoutAmount: number;
  cleanzaGrossRevenue: number;
  cleanzaNetAfterIyzico: number;
  currency: string;
  pricingVersion: string;
};

export const DEFAULT_FINANCE_CONFIG: FinanceConfig = {
  platformCommissionRate: 0.15,
  vatRate: 0.2,
  iyzicoRate: 0,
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

export function calculateCleanzaPricing(
  providerAmountRaw: number,
  config: FinanceConfig = DEFAULT_FINANCE_CONFIG,
): CleanzaPricingResult {
  const providerAmount = roundMoney(providerAmountRaw);
  if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
    throw new Error('providerAmount must be a positive number');
  }

  const platformCommissionRate = config.platformCommissionRate;
  const vatRate = config.vatRate;
  const iyzicoRate = config.iyzicoRate;

  const platformFeeNet = roundMoney(providerAmount * platformCommissionRate);
  const platformFeeVat = roundMoney(platformFeeNet * vatRate);
  const subtotalBeforeIyzico = roundMoney(
    providerAmount + platformFeeNet + platformFeeVat,
  );

  if (iyzicoRate >= 1) {
    throw new Error('iyzicoRate must be less than 1');
  }

  const customerTotal =
    iyzicoRate <= 0
      ? subtotalBeforeIyzico
      : roundMoney(subtotalBeforeIyzico / (1 - iyzicoRate));
  const iyzicoFeeGross = roundMoney(customerTotal * iyzicoRate);
  const providerPayoutAmount = providerAmount;
  const cleanzaGrossRevenue = platformFeeNet;
  const cleanzaNetAfterIyzico = roundMoney(platformFeeNet - iyzicoFeeGross);

  const pricing: CleanzaPricingResult = {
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

export function pricingFieldsForFirestore(
  pricing: CleanzaPricingResult,
): Record<string, unknown> {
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

export function pricingFieldsForCustomer(
  pricing: CleanzaPricingResult,
): Record<string, unknown> {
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

export function readProviderAmountFromOffer(
  offer: Record<string, unknown> | undefined,
): number {
  const raw = offer?.providerAmount ?? offer?.price ?? 0;
  return roundMoney(Number(raw));
}
