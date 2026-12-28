import 'dart:io';

import 'package:cleanza/core/pricing/customer_offer_pricing.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the customer sees the total to pay, not the usta amount', () {
    expect(
      CustomerOfferPricing.acceptedTotal(
        acceptedOfferId: 'o1',
        agreedPrice: 1000,
        offers: const [
          {'id': 'o0', 'price': 5000},
          {'id': 'o1', 'price': 1000, 'providerAmount': 1000},
        ],
      ),
      1180,
    );
    // Offers not loaded yet: still never the bare usta amount.
    expect(
      CustomerOfferPricing.acceptedTotal(
        acceptedOfferId: 'o1',
        agreedPrice: 1000,
      ),
      1180,
    );
    expect(
      CustomerOfferPricing.acceptedTotal(
        acceptedOfferId: null,
        agreedPrice: null,
      ),
      isNull,
    );
  });

  test('the urgent-job fee stored by the server is part of the total', () {
    expect(
      CustomerOfferPricing.fromOfferMap(const {
        'providerAmount': 1000,
        'emergencySurchargeNet': 150,
        'emergencySurchargeVat': 30,
      }).customerTotal,
      1360,
    );
  });

  test('the SMS link parameter is the one the home screen opens', () {
    final server = File(
      'functions/src/notifications/offer_received_copy.ts',
    ).readAsStringSync();
    final link = File(
      'lib/core/routing/customer_job_link.dart',
    ).readAsStringSync();
    final home = File('lib/screens/home_screen.dart').readAsStringSync();
    expect(server, contains('/#/customer-home?is='));
    expect(link, contains("_param = 'is'"));
    expect(home, contains('CustomerJobLink.take()'));
  });
}
