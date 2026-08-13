import 'package:cleanza/core/pricing/cleanza_pricing.dart';
import 'package:flutter_test/flutter_test.dart';

CleanzaPricingConfig _config({
  double platformCommissionRate = 0.15,
  double vatRate = 0.20,
  double iyzicoRate = 0.00,
  double iyzicoFixedFeeTry = 0.00,
}) {
  return CleanzaPricingConfig(
    platformCommissionRate: platformCommissionRate,
    vatRate: vatRate,
    iyzicoRate: iyzicoRate,
    iyzicoFixedFeeTry: iyzicoFixedFeeTry,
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

    test(
      'case 2: X=100, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal',
      () {
        final p = CleanzaPricing.calculate(
          100,
          config: _config(iyzicoRate: 0.04, iyzicoFixedFeeTry: 0.25),
        );
        expect(p.platformFeeNet, 15);
        expect(p.platformFeeVat, 3);
        expect(p.subtotalBeforeIyzico, 118);
        expect(p.customerTotal, 118);
        expect(p.iyzicoFeeGross, 4.97);
        expect(p.cleanzaNetAfterIyzico, 10.03);
        expect(p.providerPayoutAmount, 100);
      },
    );

    test(
      'case 3: X=1000, C=0.15, V=0.20, I=0.04 — iyzico cost never inflates customerTotal',
      () {
        final p = CleanzaPricing.calculate(
          1000,
          config: _config(iyzicoRate: 0.04, iyzicoFixedFeeTry: 0.25),
        );
        expect(p.platformFeeNet, 150);
        expect(p.platformFeeVat, 30);
        expect(p.subtotalBeforeIyzico, 1180);
        expect(p.customerTotal, 1180);
        expect(p.iyzicoFeeGross, 47.45);
        expect(p.cleanzaNetAfterIyzico, 102.55);
        expect(p.providerPayoutAmount, 1000);
      },
    );

    test(
      'iyzicoFeeGross equals subtotalBeforeIyzico * iyzicoRate + iyzicoFixedFeeTry (an internal cost, not derived from customerTotal via gross-up)',
      () {
        final p = CleanzaPricing.calculate(
          1000,
          config: _config(iyzicoRate: 0.04, iyzicoFixedFeeTry: 0.25),
        );
        expect(
          p.iyzicoFeeGross,
          CleanzaPricing.roundMoney(p.subtotalBeforeIyzico * 0.04 + 0.25),
        );
      },
    );

    test(
      'customerTotal is identical whether iyzicoRate is 0 or the real 2.29% + 0.25TRY rate — a changed iyzicoRate can never raise what the customer pays',
      () {
        final without = CleanzaPricing.calculate(
          1000,
          config: _config(iyzicoRate: 0, iyzicoFixedFeeTry: 0),
        );
        final withIyzico = CleanzaPricing.calculate(
          1000,
          config: _config(iyzicoRate: 0.0229, iyzicoFixedFeeTry: 0.25),
        );
        expect(without.customerTotal, withIyzico.customerTotal);
        expect(without.iyzicoFeeGross, isNot(withIyzico.iyzicoFeeGross));
      },
    );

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

  group('CleanzaPricing defaults', () {
    test(
      'iyzicoRate defaults to the real contracted cost (Pazaryeri Sanal POS Kullanım Sözleşmesi Madde 9: %2.29 + 0.25TRY)',
      () {
        expect(CleanzaPricing.iyzicoRate, 0.0229);
        expect(CleanzaPricing.iyzicoFixedFeeTry, 0.25);
      },
    );
  });

  group(
    'CleanzaPricing.resolveCommissionRate — fixed 100.000 TL tier (CLEANZA_PRICING_ARCHITECTURE §2)',
    () {
      test('is %15 at and below the 100.000 TL threshold', () {
        expect(CleanzaPricing.resolveCommissionRate(1), 0.15);
        expect(CleanzaPricing.resolveCommissionRate(1000), 0.15);
        expect(CleanzaPricing.resolveCommissionRate(100000), 0.15);
      });

      test('is %8 above the 100.000 TL threshold', () {
        expect(CleanzaPricing.resolveCommissionRate(100000.01), 0.08);
        expect(CleanzaPricing.resolveCommissionRate(150000), 0.08);
      });

      test('config.platformCommissionRate is ignored — the tier always wins', () {
        final p = CleanzaPricing.calculate(
          150000,
          config: _config(platformCommissionRate: 0.01),
        );
        expect(p.platformCommissionRate, 0.08);
        expect(p.platformFeeNet, 12000);
      });
    },
  );

  group('CleanzaPricing.calculate — doküman örnekleri (§4/§5/§6/§7)', () {
    test('1.000 TL teklif -> 1.180 TL müşteri toplamı', () {
      final p = CleanzaPricing.calculate(1000, config: _config(iyzicoRate: 0));
      expect(p.platformCommissionRate, 0.15);
      expect(p.platformFeeNet, 150);
      expect(p.platformFeeVat, 30);
      expect(p.customerTotal, 1180);
      expect(p.providerPayoutAmount, 1000);
    });

    test('100.000 TL teklif (sınırda, %15) -> 118.000 TL müşteri toplamı', () {
      final p = CleanzaPricing.calculate(
        100000,
        config: _config(iyzicoRate: 0),
      );
      expect(p.platformCommissionRate, 0.15);
      expect(p.platformFeeNet, 15000);
      expect(p.platformFeeVat, 3000);
      expect(p.customerTotal, 118000);
    });

    test('100.001 TL teklif (%8 dilimi) -> 109.601,10 TL müşteri toplamı', () {
      final p = CleanzaPricing.calculate(
        100001,
        config: _config(iyzicoRate: 0),
      );
      expect(p.platformCommissionRate, 0.08);
      expect(p.platformFeeNet, 8000.08);
      expect(p.platformFeeVat, 1600.02);
      expect(p.customerTotal, 109601.1);
    });

    test('150.000 TL teklif -> 164.400 TL müşteri toplamı', () {
      final p = CleanzaPricing.calculate(150000, config: _config(iyzicoRate: 0));
      expect(p.platformCommissionRate, 0.08);
      expect(p.platformFeeNet, 12000);
      expect(p.platformFeeVat, 2400);
      expect(p.customerTotal, 164400);
      expect(p.providerPayoutAmount, 150000);
    });
  });
}
