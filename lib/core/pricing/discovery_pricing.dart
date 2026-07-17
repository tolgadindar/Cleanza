import 'cleanza_pricing.dart';

/// Sabit keşif fiyatlandırması (Saha Keşif Operatörü modeli).
///
/// Keşifte teklif/pazarlık yoktur; müşteri sabit keşif bedelini öder.
/// Operatör yalnızca [operatorBaseAmount] kazanır.
enum DiscoveryTier { basic, standard, complex }

class DiscoveryTierConfig {
  const DiscoveryTierConfig({
    required this.tier,
    required this.key,
    required this.label,
    required this.operatorBaseAmount,
  });

  final DiscoveryTier tier;
  final String key;
  final String label;
  final double operatorBaseAmount;
}

class DiscoveryPricing {
  const DiscoveryPricing({
    required this.tier,
    required this.label,
    required this.operatorBaseAmount,
    required this.platformCommissionRate,
    required this.platformFeeNet,
    required this.vatRate,
    required this.platformFeeVat,
    required this.subtotalBeforeIyzico,
    required this.iyzicoRate,
    required this.iyzicoFeeGross,
    required this.customerTotal,
    required this.currency,
  });

  final String tier;
  final String label;
  final double operatorBaseAmount;
  final double platformCommissionRate;
  final double platformFeeNet;
  final double vatRate;
  final double platformFeeVat;
  final double subtotalBeforeIyzico;
  final double iyzicoRate;
  final double iyzicoFeeGross;
  final double customerTotal;
  final String currency;

  bool get isFixedPrice => true;

  Map<String, dynamic> toMap() => {
    'tier': tier,
    'label': label,
    'operatorBaseAmount': operatorBaseAmount,
    'platformCommissionRate': platformCommissionRate,
    'platformFeeNet': platformFeeNet,
    'vatRate': vatRate,
    'platformFeeVat': platformFeeVat,
    'subtotalBeforeIyzico': subtotalBeforeIyzico,
    'iyzicoRate': iyzicoRate,
    'iyzicoFeeGross': iyzicoFeeGross,
    'customerTotal': customerTotal,
    'currency': currency,
    'isFixedPrice': true,
  };

  static double _d(dynamic v) {
    if (v is num) return v.toDouble();
    if (v is String) return double.tryParse(v) ?? 0;
    return 0;
  }

  static DiscoveryPricing? fromMap(Map<String, dynamic>? map) {
    if (map == null || map.isEmpty) return null;
    return DiscoveryPricing(
      tier: (map['tier'] ?? 'standard').toString(),
      label: (map['label'] ?? '').toString(),
      operatorBaseAmount: _d(map['operatorBaseAmount']),
      platformCommissionRate: _d(map['platformCommissionRate']),
      platformFeeNet: _d(map['platformFeeNet']),
      vatRate: _d(map['vatRate']),
      platformFeeVat: _d(map['platformFeeVat']),
      subtotalBeforeIyzico: _d(map['subtotalBeforeIyzico']),
      iyzicoRate: _d(map['iyzicoRate']),
      iyzicoFeeGross: _d(map['iyzicoFeeGross']),
      customerTotal: _d(map['customerTotal']),
      currency: (map['currency'] ?? 'TRY').toString(),
    );
  }
}

class CleanzaDiscoveryPricing {
  CleanzaDiscoveryPricing._();

  static const tiers = <String, DiscoveryTierConfig>{
    'basic': DiscoveryTierConfig(
      tier: DiscoveryTier.basic,
      key: 'basic',
      label: 'Basit Keşif',
      operatorBaseAmount: 500,
    ),
    'standard': DiscoveryTierConfig(
      tier: DiscoveryTier.standard,
      key: 'standard',
      label: 'Standart Keşif',
      operatorBaseAmount: 750,
    ),
    'complex': DiscoveryTierConfig(
      tier: DiscoveryTier.complex,
      key: 'complex',
      label: 'Kapsamlı Keşif',
      operatorBaseAmount: 1000,
    ),
  };

  static const _complexReasons = {
    'komple_tadilat',
    'multi_trade',
    'demolition',
    'bathroom_renovation',
    'kitchen_renovation',
  };

  static const _standardReasons = {
    'tadilat',
    'measurement_required',
    'customer_requested_onsite_discovery',
    'high_uncertainty',
    'category_requires_discovery',
  };

  static String selectTier(List<String> reasonCodes) {
    for (final code in reasonCodes) {
      if (_complexReasons.contains(code)) return 'complex';
    }
    for (final code in reasonCodes) {
      if (_standardReasons.contains(code)) return 'standard';
    }
    return 'basic';
  }

  static DiscoveryPricing compute(String tierKey) {
    final config = tiers[tierKey] ?? tiers['standard']!;
    final result = CleanzaPricing.calculate(config.operatorBaseAmount);
    return DiscoveryPricing(
      tier: config.key,
      label: config.label,
      operatorBaseAmount: config.operatorBaseAmount,
      platformCommissionRate: result.platformCommissionRate,
      platformFeeNet: result.platformFeeNet,
      vatRate: result.vatRate,
      platformFeeVat: result.platformFeeVat,
      subtotalBeforeIyzico: result.subtotalBeforeIyzico,
      iyzicoRate: result.iyzicoRate,
      iyzicoFeeGross: result.iyzicoFeeGross,
      customerTotal: result.customerTotal,
      currency: result.currency,
    );
  }
}
