export type PricingRates = {
  platformCommissionRate: number;
  vatRate: number;
  iyzicoRate: number;
  pricingVersion: string;
};

export type OfferFinancialBreakdown = {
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
  pricingVersion: string;
  calculationStatus: 'stored' | 'fallback_calculated';
};

export const DEFAULT_PRICING_RATES: PricingRates = {
  platformCommissionRate: 0.15,
  vatRate: 0.2,
  iyzicoRate: 0,
  pricingVersion: 'cleanza_formula_v2',
};

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateFallbackPricing(
  providerAmountRaw: number,
  rates: PricingRates = DEFAULT_PRICING_RATES,
): OfferFinancialBreakdown {
  const providerAmount = roundMoney(Number(providerAmountRaw));
  const platformFeeNet = roundMoney(providerAmount * rates.platformCommissionRate);
  const platformFeeVat = roundMoney(platformFeeNet * rates.vatRate);
  const subtotalBeforeIyzico = roundMoney(
    providerAmount + platformFeeNet + platformFeeVat,
  );
  const customerTotal =
    rates.iyzicoRate <= 0
      ? subtotalBeforeIyzico
      : roundMoney(subtotalBeforeIyzico / (1 - rates.iyzicoRate));
  const iyzicoFeeGross = roundMoney(customerTotal * rates.iyzicoRate);

  return {
    providerAmount,
    platformCommissionRate: rates.platformCommissionRate,
    platformFeeNet,
    vatRate: rates.vatRate,
    platformFeeVat,
    subtotalBeforeIyzico,
    iyzicoRate: rates.iyzicoRate,
    iyzicoFeeGross,
    customerTotal,
    providerPayoutAmount: providerAmount,
    cleanzaGrossRevenue: platformFeeNet,
    cleanzaNetAfterIyzico: roundMoney(platformFeeNet - iyzicoFeeGross),
    pricingVersion: rates.pricingVersion,
    calculationStatus: 'fallback_calculated',
  };
}

export function resolveOfferFinancialBreakdown(
  offer: Record<string, unknown>,
  adminFinancials?: Record<string, unknown> | null,
): OfferFinancialBreakdown {
  const source = adminFinancials ?? offer;
  const providerAmount = Number(
    source.providerAmount ?? offer.providerAmount ?? offer.price ?? 0,
  );

  if (
    Number.isFinite(Number(source.customerTotal)) &&
    Number.isFinite(Number(source.platformFeeNet))
  ) {
    return {
      providerAmount: roundMoney(providerAmount),
      platformCommissionRate: Number(
        source.platformCommissionRate ?? DEFAULT_PRICING_RATES.platformCommissionRate,
      ),
      platformFeeNet: roundMoney(Number(source.platformFeeNet)),
      vatRate: Number(source.vatRate ?? DEFAULT_PRICING_RATES.vatRate),
      platformFeeVat: roundMoney(Number(source.platformFeeVat ?? 0)),
      subtotalBeforeIyzico: roundMoney(
        Number(source.subtotalBeforeIyzico ?? source.customerTotal ?? 0),
      ),
      iyzicoRate: Number(source.iyzicoRate ?? DEFAULT_PRICING_RATES.iyzicoRate),
      iyzicoFeeGross: roundMoney(Number(source.iyzicoFeeGross ?? 0)),
      customerTotal: roundMoney(Number(source.customerTotal)),
      providerPayoutAmount: roundMoney(
        Number(source.providerPayoutAmount ?? providerAmount),
      ),
      cleanzaGrossRevenue: roundMoney(
        Number(source.cleanzaGrossRevenue ?? source.platformFeeNet ?? 0),
      ),
      cleanzaNetAfterIyzico: roundMoney(Number(source.cleanzaNetAfterIyzico ?? 0)),
      pricingVersion: String(source.pricingVersion ?? DEFAULT_PRICING_RATES.pricingVersion),
      calculationStatus: 'stored',
    };
  }

  return calculateFallbackPricing(providerAmount);
}

export function formatMoney(value: unknown): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return `₺${numeric.toFixed(2)}`;
}
