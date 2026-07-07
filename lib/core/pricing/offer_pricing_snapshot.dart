import 'cleanza_pricing.dart';

class OfferPricingSnapshot {
  const OfferPricingSnapshot({
    required this.providerAmount,
    required this.platformCommissionRate,
    required this.platformFeeNet,
    required this.platformFeeVat,
    required this.vatRate,
    required this.subtotalBeforeIyzico,
    required this.iyzicoRate,
    required this.iyzicoFeeGross,
    required this.customerTotal,
    required this.providerPayoutAmount,
    required this.currency,
    required this.pricingVersion,
    this.cleanzaGrossRevenue,
    this.cleanzaNetAfterIyzico,
  });

  final double providerAmount;
  final double platformCommissionRate;
  final double platformFeeNet;
  final double platformFeeVat;
  final double vatRate;
  final double subtotalBeforeIyzico;
  final double iyzicoRate;
  final double iyzicoFeeGross;
  final double customerTotal;
  final double providerPayoutAmount;
  final String currency;
  final String pricingVersion;
  final double? cleanzaGrossRevenue;
  final double? cleanzaNetAfterIyzico;

  factory OfferPricingSnapshot.fromOfferMap(Map<String, dynamic> offer) {
    final storedProviderAmount = _readDouble(offer['providerAmount']);
    final legacyPrice = _readDouble(offer['price']);
    final providerAmount = storedProviderAmount ?? legacyPrice ?? 0;

    final storedCustomerTotal = _readDouble(offer['customerTotal']);
    if (providerAmount > 0 &&
        storedCustomerTotal != null &&
        _readDouble(offer['platformFeeNet']) != null) {
      return OfferPricingSnapshot(
        providerAmount: providerAmount,
        platformCommissionRate: _readDouble(offer['platformCommissionRate']) ??
            _readDouble(offer['commissionRate']) ??
            CleanzaPricing.platformCommissionRate,
        platformFeeNet: _readDouble(offer['platformFeeNet']) ?? 0,
        platformFeeVat: _readDouble(offer['platformFeeVat']) ?? 0,
        vatRate: _readDouble(offer['vatRate']) ?? CleanzaPricing.vatRate,
        subtotalBeforeIyzico:
            _readDouble(offer['subtotalBeforeIyzico']) ?? storedCustomerTotal,
        iyzicoRate: _readDouble(offer['iyzicoRate']) ?? CleanzaPricing.iyzicoRate,
        iyzicoFeeGross: _readDouble(offer['iyzicoFeeGross']) ?? 0,
        customerTotal: storedCustomerTotal,
        providerPayoutAmount:
            _readDouble(offer['providerPayoutAmount']) ?? providerAmount,
        currency: offer['currency'] as String? ?? CleanzaPricing.currency,
        pricingVersion:
            offer['pricingVersion'] as String? ?? CleanzaPricing.pricingVersion,
        cleanzaGrossRevenue: _readDouble(offer['cleanzaGrossRevenue']),
        cleanzaNetAfterIyzico: _readDouble(offer['cleanzaNetAfterIyzico']),
      );
    }

    if (providerAmount <= 0) {
      return OfferPricingSnapshot(
        providerAmount: 0,
        platformCommissionRate: CleanzaPricing.platformCommissionRate,
        platformFeeNet: 0,
        platformFeeVat: 0,
        vatRate: CleanzaPricing.vatRate,
        subtotalBeforeIyzico: 0,
        iyzicoRate: CleanzaPricing.iyzicoRate,
        iyzicoFeeGross: 0,
        customerTotal: 0,
        providerPayoutAmount: 0,
        currency: CleanzaPricing.currency,
        pricingVersion: CleanzaPricing.pricingVersion,
      );
    }

    final calculated = CleanzaPricing.calculate(providerAmount);
    return OfferPricingSnapshot(
      providerAmount: calculated.providerAmount,
      platformCommissionRate: calculated.platformCommissionRate,
      platformFeeNet: calculated.platformFeeNet,
      platformFeeVat: calculated.platformFeeVat,
      vatRate: calculated.vatRate,
      subtotalBeforeIyzico: calculated.subtotalBeforeIyzico,
      iyzicoRate: calculated.iyzicoRate,
      iyzicoFeeGross: calculated.iyzicoFeeGross,
      customerTotal: calculated.customerTotal,
      providerPayoutAmount: calculated.providerPayoutAmount,
      currency: calculated.currency,
      pricingVersion: calculated.pricingVersion,
      cleanzaGrossRevenue: calculated.cleanzaGrossRevenue,
      cleanzaNetAfterIyzico: calculated.cleanzaNetAfterIyzico,
    );
  }

  static double? _readDouble(dynamic value) {
    if (value is num) return value.toDouble();
    return null;
  }
}
