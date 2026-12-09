import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateCleanzaPricing,
  DEFAULT_FINANCE_CONFIG,
  pricingFieldsForCustomer,
  resolveCommissionRate,
  resolveQuantityCommissionRate,
  type FinanceConfig,
} from './cleanza_pricing';

function withRates(overrides: Partial<FinanceConfig>): FinanceConfig {
  return { ...DEFAULT_FINANCE_CONFIG, ...overrides };
}

describe('calculateCleanzaPricing v2', () => {
  it('case 1: X=100, C=0.15, V=0.20, I=0', () => {
    const config = withRates({
      platformCommissionRate: 0.15,
      vatRate: 0.2,
      iyzicoRate: 0,
      iyzicoFixedFeeTry: 0,
    });
    const p = calculateCleanzaPricing(100, config);
    assert.equal(p.platformFeeNet, 15);
    assert.equal(p.platformFeeVat, 3);
    assert.equal(p.subtotalBeforeIyzico, 118);
    assert.equal(p.iyzicoFeeGross, 0);
    assert.equal(p.customerTotal, 118);
    assert.equal(p.providerPayoutAmount, 100);
  });

  it('case 2: X=100, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal', () => {
    const config = withRates({
      platformCommissionRate: 0.15,
      vatRate: 0.2,
      iyzicoRate: 0.04,
      iyzicoFixedFeeTry: 0.25,
    });
    const p = calculateCleanzaPricing(100, config);
    assert.equal(p.platformFeeNet, 15);
    assert.equal(p.platformFeeVat, 3);
    assert.equal(p.subtotalBeforeIyzico, 118);
    assert.equal(p.customerTotal, 118);
    assert.equal(p.iyzicoFeeGross, 4.97);
    assert.equal(p.cleanzaNetAfterIyzico, 10.03);
    assert.equal(p.providerPayoutAmount, 100);
  });

  it('case 3: X=1000, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal', () => {
    const config = withRates({
      platformCommissionRate: 0.15,
      vatRate: 0.2,
      iyzicoRate: 0.04,
      iyzicoFixedFeeTry: 0.25,
    });
    const p = calculateCleanzaPricing(1000, config);
    assert.equal(p.platformFeeNet, 150);
    assert.equal(p.platformFeeVat, 30);
    assert.equal(p.subtotalBeforeIyzico, 1180);
    assert.equal(p.customerTotal, 1180);
    assert.equal(p.iyzicoFeeGross, 47.45);
    assert.equal(p.cleanzaNetAfterIyzico, 102.55);
    assert.equal(p.providerPayoutAmount, 1000);
  });

  it('iyzicoFeeGross equals subtotalBeforeIyzico * iyzicoRate + iyzicoFixedFeeTry (an internal cost, not derived from customerTotal via gross-up)', () => {
    const config = withRates({ iyzicoRate: 0.04, iyzicoFixedFeeTry: 0.25 });
    const p = calculateCleanzaPricing(1000, config);
    assert.equal(
      p.iyzicoFeeGross,
      Math.round((p.subtotalBeforeIyzico * 0.04 + 0.25) * 100) / 100,
    );
  });

  it('customerTotal is identical whether iyzicoRate is 0 or the real 2.29% + 0.25TRY rate — a spoofed/changed iyzicoRate can never raise what the customer pays', () => {
    const withoutIyzico = calculateCleanzaPricing(
      1000,
      withRates({ iyzicoRate: 0, iyzicoFixedFeeTry: 0 }),
    );
    const withIyzico = calculateCleanzaPricing(
      1000,
      withRates({ iyzicoRate: 0.0229, iyzicoFixedFeeTry: 0.25 }),
    );
    assert.equal(withoutIyzico.customerTotal, withIyzico.customerTotal);
    assert.notEqual(withoutIyzico.iyzicoFeeGross, withIyzico.iyzicoFeeGross);
  });
});

describe('DEFAULT_FINANCE_CONFIG', () => {
  it('iyzicoRate defaults to the real contracted cost (Pazaryeri Sanal POS Kullanım Sözleşmesi Madde 9: %2.29 + 0.25TRY)', () => {
    assert.equal(DEFAULT_FINANCE_CONFIG.iyzicoRate, 0.0229);
    assert.equal(DEFAULT_FINANCE_CONFIG.iyzicoFixedFeeTry, 0.25);
  });
});

describe('resolveCommissionRate — fixed 100.000 TL tier (CLEANZA_PRICING_ARCHITECTURE §2)', () => {
  it('is %15 at and below the 100.000 TL threshold', () => {
    assert.equal(resolveCommissionRate(1), 0.15);
    assert.equal(resolveCommissionRate(1000), 0.15);
    assert.equal(resolveCommissionRate(100000), 0.15);
  });

  it('is %8 above the 100.000 TL threshold', () => {
    assert.equal(resolveCommissionRate(100000.01), 0.08);
    assert.equal(resolveCommissionRate(150000), 0.08);
  });

  it('config.platformCommissionRate is ignored — the tier always wins', () => {
    const spoofedConfig = withRates({ platformCommissionRate: 0.01 });
    const p = calculateCleanzaPricing(150000, spoofedConfig);
    assert.equal(p.platformCommissionRate, 0.08);
    assert.equal(p.platformFeeNet, 12000);
  });
});

describe('calculateCleanzaPricing — doküman örnekleri (§4/§5/§6/§7)', () => {
  it('1.000 TL teklif -> 1.180 TL müşteri toplamı', () => {
    const p = calculateCleanzaPricing(1000, withRates({ iyzicoRate: 0 }));
    assert.equal(p.platformCommissionRate, 0.15);
    assert.equal(p.platformFeeNet, 150);
    assert.equal(p.platformFeeVat, 30);
    assert.equal(p.customerTotal, 1180);
    assert.equal(p.providerPayoutAmount, 1000);
  });

  it('100.000 TL teklif (sınırda, %15) -> 118.000 TL müşteri toplamı', () => {
    const p = calculateCleanzaPricing(100000, withRates({ iyzicoRate: 0 }));
    assert.equal(p.platformCommissionRate, 0.15);
    assert.equal(p.platformFeeNet, 15000);
    assert.equal(p.platformFeeVat, 3000);
    assert.equal(p.customerTotal, 118000);
  });

  it('100.001 TL teklif (%8 dilimi) -> 109.601,10 TL müşteri toplamı', () => {
    const p = calculateCleanzaPricing(100001, withRates({ iyzicoRate: 0 }));
    assert.equal(p.platformCommissionRate, 0.08);
    assert.equal(p.platformFeeNet, 8000.08);
    assert.equal(p.platformFeeVat, 1600.02);
    assert.equal(p.customerTotal, 109601.1);
  });

  it('150.000 TL teklif -> 164.400 TL müşteri toplamı', () => {
    const p = calculateCleanzaPricing(150000, withRates({ iyzicoRate: 0 }));
    assert.equal(p.platformCommissionRate, 0.08);
    assert.equal(p.platformFeeNet, 12000);
    assert.equal(p.platformFeeVat, 2400);
    assert.equal(p.customerTotal, 164400);
    assert.equal(p.providerPayoutAmount, 150000);
  });
});

describe('pricingFieldsForCustomer — public offer doc must not leak the customer total to other providers', () => {
  it('omits customerTotal and providerPayoutAmount from the shared/public offer fields', () => {
    const pricing = calculateCleanzaPricing(1000, withRates({ iyzicoRate: 0 }));
    const fields = pricingFieldsForCustomer(pricing);
    assert.equal('customerTotal' in fields, false);
    assert.equal('providerPayoutAmount' in fields, false);
    // providerAmount stays public — other bidding providers must still see it
    // for competitive bidding (spec §6.3).
    assert.equal(fields.providerAmount, 1000);
  });
});

describe('ürün + montaj adet kademesi (sahip kararı 2026-12-07)', () => {
  it('1 adet %15, 2 adet %12, 3+ adet %10', () => {
    assert.equal(resolveQuantityCommissionRate(1), 0.15);
    assert.equal(resolveQuantityCommissionRate(2), 0.12);
    assert.equal(resolveQuantityCommissionRate(3), 0.1);
    assert.equal(resolveQuantityCommissionRate(7), 0.1);
    assert.equal(resolveQuantityCommissionRate(0), 0.15);
  });

  it('belge örneği: 1.000 TL avize + 1.000 TL montaj → müşteri 2.360 TL, usta 2.000 TL', () => {
    const p = calculateCleanzaPricing(2000, DEFAULT_FINANCE_CONFIG, { itemCount: 1 });
    assert.equal(p.platformFeeNet, 300);
    assert.equal(p.platformFeeVat, 60);
    assert.equal(p.customerTotal, 2360);
    assert.equal(p.providerPayoutAmount, 2000);
  });

  it('2 adette komisyon %12, ustanın tutarı değişmez', () => {
    const p = calculateCleanzaPricing(4000, DEFAULT_FINANCE_CONFIG, { itemCount: 2 });
    assert.equal(p.platformCommissionRate, 0.12);
    assert.equal(p.customerTotal, 4000 + 480 + 96);
    assert.equal(p.providerPayoutAmount, 4000);
  });

  it('100.000 TL üstünde %8 korunur (oran = min)', () => {
    const p = calculateCleanzaPricing(150000, DEFAULT_FINANCE_CONFIG, { itemCount: 3 });
    assert.equal(p.platformCommissionRate, 0.08);
  });

  it('itemCount verilmezse mevcut davranış aynen kalır', () => {
    assert.equal(calculateCleanzaPricing(2000).platformCommissionRate, 0.15);
  });
});
