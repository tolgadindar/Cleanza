import 'dart:math' as math;

class CleanzaPricingConfig {
  const CleanzaPricingConfig({
    required this.platformCommissionRate,
    required this.vatRate,
    required this.iyzicoRate,
    required this.iyzicoFixedFeeTry,
    required this.currency,
    required this.pricingVersion,
  });

  final double platformCommissionRate;
  final double vatRate;
  final double iyzicoRate;
  final double iyzicoFixedFeeTry;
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
    required this.iyzicoFixedFeeTry,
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
  final double iyzicoFixedFeeTry;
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
      'iyzicoFixedFeeTry': iyzicoFixedFeeTry,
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
      'iyzicoFixedFeeTry': iyzicoFixedFeeTry,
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
  // Cleanza's internal payment-processing cost — never passed on to the
  // customer or deducted from the provider's payout, see calculate().
  // Matches the real iyzico "Pazaryeri Sanal POS Kullanım Sözleşmesi"
  // (Madde 9): "%2.29 + 0.25TRY'lik kısmını (BSMV dahil) Komisyon Ücreti
  // olarak kendisi alır."
  static const iyzicoRate = 0.0229;
  static const iyzicoFixedFeeTry = 0.25;
  static const currency = 'TRY';

  static const _tieredCommissionThreshold = 100000;
  static const _tieredCommissionRateBelowOrAtThreshold = 0.15;
  static const _tieredCommissionRateAboveThreshold = 0.08;

  /// Sabit komisyon dilimi — providerAmount <= 100.000 TL için %15, üzeri
  /// için %8. Yalnızca önizleme/görüntüleme amaçlıdır; sunucu
  /// (functions/src/pricing/cleanza_pricing.ts:resolveCommissionRate) her
  /// zaman yeniden hesaplar ve tek yetkili kaynaktır.
  static double resolveCommissionRate(double providerAmount) {
    return providerAmount <= _tieredCommissionThreshold
        ? _tieredCommissionRateBelowOrAtThreshold
        : _tieredCommissionRateAboveThreshold;
  }

  /// Ürün + montaj siparişi çoklu ürün kademesi — sunucu aynası
  /// (functions/src/pricing/cleanza_pricing.ts:resolveQuantityCommissionRate):
  /// toplam adet 1 → %15, 2 → %12, 3+ → %10. Yalnız önizleme; kesin fiyatı
  /// `quoteProductOrder` / `createProductOrder` sunucuda hesaplar.
  static double resolveQuantityCommissionRate(int itemCount) {
    if (itemCount <= 1) return _tieredCommissionRateBelowOrAtThreshold;
    if (itemCount == 2) return 0.12;
    return 0.10;
  }

  static const defaultConfig = CleanzaPricingConfig(
    platformCommissionRate: platformCommissionRate,
    vatRate: vatRate,
    iyzicoRate: iyzicoRate,
    iyzicoFixedFeeTry: iyzicoFixedFeeTry,
    currency: currency,
    pricingVersion: pricingVersion,
  );

  static double roundMoney(double value) {
    return (value * 100).roundToDouble() / 100;
  }

  /// Preview only — does not know about the emergency-job surcharge the
  /// server applies (functions/src/pricing/cleanza_pricing.ts,
  /// EMERGENCY_SURCHARGE_RATE). Real offers/checkout always show the
  /// server-stored customerTotal (see OfferPricingSnapshot.fromOfferMap),
  /// which already includes it — this fallback only runs before any
  /// server-side pricing fields exist yet.
  static CleanzaPricingResult calculate(
    double providerAmountRaw, {
    CleanzaPricingConfig config = defaultConfig,
    int? itemCount,
  }) {
    final providerAmount = roundMoney(providerAmountRaw);
    if (providerAmount <= 0) {
      throw ArgumentError('providerAmount must be positive');
    }

    if (config.iyzicoRate >= 1) {
      throw ArgumentError('iyzicoRate must be less than 1');
    }

    // Commission is a fixed, amount-based tier — never taken from config
    // (see resolveCommissionRate doc comment). config.platformCommissionRate
    // is kept only for backward-compatible CleanzaPricingConfig shape and is
    // ignored.
    final platformCommissionRate = itemCount == null
        ? resolveCommissionRate(providerAmount)
        : math.min(
            resolveCommissionRate(providerAmount),
            resolveQuantityCommissionRate(itemCount),
          );
    final platformFeeNet = roundMoney(providerAmount * platformCommissionRate);
    final platformFeeVat = roundMoney(platformFeeNet * config.vatRate);
    final subtotalBeforeIyzico = roundMoney(
      providerAmount + platformFeeNet + platformFeeVat,
    );
    // iyzico's cost is Cleanza's internal payment-processing expense — it
    // must never be passed on to the customer. customerTotal is therefore
    // always exactly subtotalBeforeIyzico; iyzicoFeeGross is computed
    // separately, purely to record what Cleanza pays out of its own
    // commission revenue (see cleanzaNetAfterIyzico below).
    final customerTotal = subtotalBeforeIyzico;
    final iyzicoFeeGross = roundMoney(
      subtotalBeforeIyzico * config.iyzicoRate + config.iyzicoFixedFeeTry,
    );

    return CleanzaPricingResult(
      providerAmount: providerAmount,
      platformCommissionRate: platformCommissionRate,
      platformFeeNet: platformFeeNet,
      platformFeeVat: platformFeeVat,
      vatRate: config.vatRate,
      subtotalBeforeIyzico: subtotalBeforeIyzico,
      iyzicoRate: config.iyzicoRate,
      iyzicoFixedFeeTry: config.iyzicoFixedFeeTry,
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
