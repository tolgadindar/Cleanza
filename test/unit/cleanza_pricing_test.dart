import 'package:cleanza/core/pricing/cleanza_pricing.dart';
import 'package:flutter_test/flutter_test.dart';

CleanzaPricingConfig _config({
  double platformCommissionRate = 0.15,
  double vatRate = 0.20,
  double iyzicoRate = 0.00,
}) {
  return CleanzaPricingConfig(
    platformCommissionRate: platformCommissionRate,
    vatRate: vatRate,
    iyzicoRate: iyzicoRate,
    currency: CleanzaPricing.currency,
    pricingVersion: CleanzaPricing.pricingVersion,
  );
}

void main() {
  group('CleanzaPricing.calculate v2', () {
    test('case 1: X=100, C=0.15, V=0.20, I=0', () {
      final p = CleanzaPricing.calculate(
        100,
        config: _config(iyzicoRate: 0),
      );
      expect(p.platformFeeNet, 15);
      expect(p.platformFeeVat, 3);
      expect(p.subtotalBeforeIyzico, 118);
      expect(p.iyzicoFeeGross, 0);
      expect(p.customerTotal, 118);
      expect(p.providerPayoutAmount, 100);
    });

    test('case 2: X=100, C=0.15, V=0.20, I=0.04', () {
      final p = CleanzaPricing.calculate(
        100,
        config: _config(iyzicoRate: 0.04),
      );
      expect(p.platformFeeNet, 15);
      expect(p.platformFeeVat, 3);
      expect(p.subtotalBeforeIyzico, 118);
      expect(p.customerTotal, 122.92);
      expect(p.iyzicoFeeGross, 4.92);
      expect(p.providerPayoutAmount, 100);
    });

    test('case 3: X=1000, C=0.15, V=0.20, I=0.04', () {
      final p = CleanzaPricing.calculate(
        1000,
        config: _config(iyzicoRate: 0.04),
      );
      expect(p.platformFeeNet, 150);
      expect(p.platformFeeVat, 30);
      expect(p.subtotalBeforeIyzico, 1180);
      expect(p.customerTotal, 1229.17);
      expect(p.iyzicoFeeGross, 49.17);
      expect(p.providerPayoutAmount, 1000);
    });

    test('iyzicoFeeGross equals customerTotal * iyzicoRate', () {
      final p = CleanzaPricing.calculate(
        1000,
        config: _config(iyzicoRate: 0.04),
      );
      expect(
        p.iyzicoFeeGross,
        CleanzaPricing.roundMoney(p.customerTotal * 0.04),
      );
    });

    test('toPublicOfferFields excludes admin-only finance fields', () {
      final p = CleanzaPricing.calculate(250);
      final fields = p.toPublicOfferFields();

      expect(fields.containsKey('cleanzaNetAfterIyzico'), isFalse);
      expect(fields.containsKey('cleanzaGrossRevenue'), isFalse);

      final pricing = fields['pricing'] as Map<String, dynamic>;
      expect(pricing.containsKey('cleanzaNetAfterIyzico'), isFalse);
      expect(pricing.containsKey('cleanzaGrossRevenue'), isFalse);
      expect(pricing['customerTotal'], p.customerTotal);
      expect(pricing['providerAmount'], p.providerAmount);
    });

    test('toAdminFinancialFields keeps admin breakdown fields', () {
      final p = CleanzaPricing.calculate(250);
      final fields = p.toAdminFinancialFields();

      expect(fields.containsKey('cleanzaNetAfterIyzico'), isTrue);
      expect(fields.containsKey('cleanzaGrossRevenue'), isTrue);
    });
  });
}
