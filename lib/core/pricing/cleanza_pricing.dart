class CleanzaPricingConfig {
  const CleanzaPricingConfig({
    required this.platformCommissionRate,
    required this.vatRate,
    required this.iyzicoRate,
    required this.currency,
    required this.pricingVersion,
  });

  final double platformCommissionRate;
  final double vatRate;
  final double iyzicoRate;
  final String currency;
  final String pricingVersion;
}

class CleanzaPricingResult {
  const CleanzaPricingResult({
    required this.providerAmount,
    required this.platformCommissionRate,
    required this.platformFeeNet,
    required this.vatRate,
    required this.platformFeeVat,
    required this.subtotalBeforeIyzico,
    required this.iyzicoRate,
    required this.iyzicoFeeGross,
    required this.customerTotal,
    required this.providerPayoutAmount,
    required this.cleanzaGrossRevenue,
    required this.cleanzaNetAfterIyzico,
    required this.currency,
    required this.pricingVersion,
  });

  final double providerAmount;
  final double platformCommissionRate;
  final double platformFeeNet;
  final double vatRate;
  final double platformFeeVat;
  final double subtotalBeforeIyzico;
  final double iyzicoRate;
  final double iyzicoFeeGross;
  final double customerTotal;
  final double providerPayoutAmount;
  final double cleanzaGrossRevenue;
  final double cleanzaNetAfterIyzico;
  final String currency;
  final String pricingVersion;

  Map<String, dynamic> toPublicOfferFields() {
    return {
      'providerAmount': providerAmount,
      'customerTotal': customerTotal,
      'currency': currency,
      'pricingVersion': pricingVersion,
      'pricing': {
        'providerAmount': providerAmount,
        'platformCommissionRate': platformCommissionRate,
        'platformFeeNet': platformFeeNet,
        'vatRate': vatRate,
        'platformFeeVat': platformFeeVat,
        'subtotalBeforeIyzico': subtotalBeforeIyzico,
        'iyzicoRate': iyzicoRate,
        'iyzicoFeeGross': iyzicoFeeGross,
        'customerTotal': customerTotal,
        'providerPayoutAmount': providerPayoutAmount,
        'pricingVersion': pricingVersion,
        'configStatus': 'client_calculated',
        'currency': currency,
      },
    };
  }

  Map<String, dynamic> toAdminFinancialFields() {
    return {
      'providerAmount': providerAmount,
      'platformCommissionRate': platformCommissionRate,
      'platformFeeNet': platformFeeNet,
      'vatRate': vatRate,
      'platformFeeVat': platformFeeVat,
      'subtotalBeforeIyzico': subtotalBeforeIyzico,
      'iyzicoRate': iyzicoRate,
      'iyzicoFeeGross': iyzicoFeeGross,
      'customerTotal': customerTotal,
      'providerPayoutAmount': providerPayoutAmount,
      'cleanzaGrossRevenue': cleanzaGrossRevenue,
      'cleanzaNetAfterIyzico': cleanzaNetAfterIyzico,
      'currency': currency,
      'pricingVersion': pricingVersion,
    };
  }

  Map<String, dynamic> toFirestoreFields() {
    return {
      'providerAmount': providerAmount,
      'platformCommissionRate': platformCommissionRate,
      'platformFeeNet': platformFeeNet,
      'vatRate': vatRate,
      'platformFeeVat': platformFeeVat,
      'subtotalBeforeIyzico': subtotalBeforeIyzico,
      'iyzicoRate': iyzicoRate,
      'iyzicoFeeGross': iyzicoFeeGross,
      'customerTotal': customerTotal,
      'providerPayoutAmount': providerPayoutAmount,
      'cleanzaGrossRevenue': cleanzaGrossRevenue,
      'cleanzaNetAfterIyzico': cleanzaNetAfterIyzico,
      'currency': currency,
      'pricingVersion': pricingVersion,
    };
  }

  Map<String, dynamic> toCustomerVisibleFields() {
    return {
      'providerAmount': providerAmount,
      'platformCommissionRate': platformCommissionRate,
      'platformFeeNet': platformFeeNet,
      'vatRate': vatRate,
      'platformFeeVat': platformFeeVat,
      'subtotalBeforeIyzico': subtotalBeforeIyzico,
      'iyzicoRate': iyzicoRate,
      'iyzicoFeeGross': iyzicoFeeGross,
      'customerTotal': customerTotal,
      'providerPayoutAmount': providerPayoutAmount,
      'currency': currency,
      'pricingVersion': pricingVersion,
    };
  }
}

class CleanzaPricing {
  CleanzaPricing._();

  static const pricingVersion = 'cleanza_formula_v2';
  static const platformCommissionRate = 0.15;
  static const vatRate = 0.20;
  static const iyzicoRate = 0.00;
  static const currency = 'TRY';

  static const defaultConfig = CleanzaPricingConfig(
    platformCommissionRate: platformCommissionRate,
    vatRate: vatRate,
    iyzicoRate: iyzicoRate,
    currency: currency,
    pricingVersion: pricingVersion,
  );

  static double roundMoney(double value) {
    return (value * 100).roundToDouble() / 100;
  }

  static CleanzaPricingResult calculate(
    double providerAmountRaw, {
    CleanzaPricingConfig config = defaultConfig,
  }) {
    final providerAmount = roundMoney(providerAmountRaw);
    if (providerAmount <= 0) {
      throw ArgumentError('providerAmount must be positive');
    }

    if (config.iyzicoRate >= 1) {
      throw ArgumentError('iyzicoRate must be less than 1');
    }

    final platformFeeNet =
        roundMoney(providerAmount * config.platformCommissionRate);
    final platformFeeVat = roundMoney(platformFeeNet * config.vatRate);
    final subtotalBeforeIyzico = roundMoney(
      providerAmount + platformFeeNet + platformFeeVat,
    );
    final customerTotal = config.iyzicoRate <= 0
        ? subtotalBeforeIyzico
        : roundMoney(subtotalBeforeIyzico / (1 - config.iyzicoRate));
    final iyzicoFeeGross = roundMoney(customerTotal * config.iyzicoRate);

    return CleanzaPricingResult(
      providerAmount: providerAmount,
      platformCommissionRate: config.platformCommissionRate,
      platformFeeNet: platformFeeNet,
      platformFeeVat: platformFeeVat,
      vatRate: config.vatRate,
      subtotalBeforeIyzico: subtotalBeforeIyzico,
      iyzicoRate: config.iyzicoRate,
      iyzicoFeeGross: iyzicoFeeGross,
      customerTotal: customerTotal,
      providerPayoutAmount: providerAmount,
      cleanzaGrossRevenue: platformFeeNet,
      cleanzaNetAfterIyzico: roundMoney(platformFeeNet - iyzicoFeeGross),
      currency: config.currency,
      pricingVersion: config.pricingVersion,
    );
  }
}
