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
      // The server leaves customerTotal off the shared offer but keeps the
      // urgent-job fee, which the checkout charges on top.
      return CustomerOfferPricing(
        customerTotal: CleanzaPricing.roundMoney(
          CleanzaPricing.calculate(providerAmount).customerTotal +
              (_readDouble(offer['emergencySurchargeNet']) ?? 0) +
              (_readDouble(offer['emergencySurchargeVat']) ?? 0),
        ),
      );
    }

    return const CustomerOfferPricing(customerTotal: 0);
  }

  /// What the customer pays for the accepted offer of a job. `agreedPrice` on
  /// the job is the usta's own amount, never show it to the customer as is.
  static double? acceptedTotal({
    required String? acceptedOfferId,
    required double? agreedPrice,
    List<Map<String, dynamic>>? offers,
  }) {
    for (final offer in offers ?? const <Map<String, dynamic>>[]) {
      if (acceptedOfferId != null && offer['id'] == acceptedOfferId) {
        final total = CustomerOfferPricing.fromOfferMap(offer).customerTotal;
        if (total > 0) return total;
      }
    }
    if (agreedPrice == null || agreedPrice <= 0) return null;
    return CleanzaPricing.calculate(agreedPrice).customerTotal;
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
