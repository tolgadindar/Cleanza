import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateCleanzaPricing,
  DEFAULT_FINANCE_CONFIG,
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
    });
    const p = calculateCleanzaPricing(100, config);
    assert.equal(p.platformFeeNet, 15);
    assert.equal(p.platformFeeVat, 3);
    assert.equal(p.subtotalBeforeIyzico, 118);
    assert.equal(p.iyzicoFeeGross, 0);
    assert.equal(p.customerTotal, 118);
    assert.equal(p.providerPayoutAmount, 100);
  });

  it('case 2: X=100, C=0.15, V=0.20, I=0.04', () => {
    const config = withRates({
      platformCommissionRate: 0.15,
      vatRate: 0.2,
      iyzicoRate: 0.04,
    });
    const p = calculateCleanzaPricing(100, config);
    assert.equal(p.platformFeeNet, 15);
    assert.equal(p.platformFeeVat, 3);
    assert.equal(p.subtotalBeforeIyzico, 118);
    assert.equal(p.customerTotal, 122.92);
    assert.equal(p.iyzicoFeeGross, 4.92);
    assert.equal(p.providerPayoutAmount, 100);
  });

  it('case 3: X=1000, C=0.15, V=0.20, I=0.04', () => {
    const config = withRates({
      platformCommissionRate: 0.15,
      vatRate: 0.2,
      iyzicoRate: 0.04,
    });
    const p = calculateCleanzaPricing(1000, config);
    assert.equal(p.platformFeeNet, 150);
    assert.equal(p.platformFeeVat, 30);
    assert.equal(p.subtotalBeforeIyzico, 1180);
    assert.equal(p.customerTotal, 1229.17);
    assert.equal(p.iyzicoFeeGross, 49.17);
    assert.equal(p.providerPayoutAmount, 1000);
  });

  it('iyzicoFeeGross equals customerTotal * iyzicoRate', () => {
    const config = withRates({ iyzicoRate: 0.04 });
    const p = calculateCleanzaPricing(1000, config);
    assert.equal(p.iyzicoFeeGross, Math.round(p.customerTotal * 0.04 * 100) / 100);
  });
});
