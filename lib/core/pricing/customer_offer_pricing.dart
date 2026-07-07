import 'cleanza_pricing.dart';

/// Customer-safe view: final payable amount only.
class CustomerOfferPricing {
  const CustomerOfferPricing({required this.customerTotal});

  final double customerTotal;

  factory CustomerOfferPricing.fromOfferMap(Map<String, dynamic> offer) {
    final pricingMap = offer['pricing'];
    final nestedTotal = pricingMap is Map
        ? _readDouble(pricingMap['customerTotal'])
        : null;
    final storedTotal = _readDouble(offer['customerTotal']) ?? nestedTotal;
    if (storedTotal != null && storedTotal > 0) {
      return CustomerOfferPricing(customerTotal: storedTotal);
    }

    final providerAmount = _readDouble(offer['providerAmount']) ??
        (pricingMap is Map ? _readDouble(pricingMap['providerAmount']) : null) ??
        _readDouble(offer['price']);
    if (providerAmount != null && providerAmount > 0) {
      return CustomerOfferPricing(
        customerTotal: CleanzaPricing.calculate(providerAmount).customerTotal,
      );
    }

    return const CustomerOfferPricing(customerTotal: 0);
  }

  static double? _readDouble(dynamic value) {
    if (value is num) return value.toDouble();
    return null;
  }
}

/// Provider-safe view: own offer amount only.
class ProviderOfferPricing {
  const ProviderOfferPricing({required this.providerAmount});

  final double providerAmount;

  factory ProviderOfferPricing.fromOfferMap(Map<String, dynamic> offer) {
    final pricingMap = offer['pricing'];
    final amount = _readDouble(offer['providerAmount']) ??
        (pricingMap is Map ? _readDouble(pricingMap['providerAmount']) : null) ??
        _readDouble(offer['price']) ??
        0;
    return ProviderOfferPricing(providerAmount: amount);
  }

  static double? _readDouble(dynamic value) {
    if (value is num) return value.toDouble();
    return null;
  }
}
