import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final rules = File('firestore.rules').readAsStringSync();
  final indexes = File('firestore.indexes.json').readAsStringSync();

  test('pricing collections are server-authoritative', () {
    expect(rules.contains('match /price_observations/{observationId}'), isTrue);
    expect(
      rules.contains('match /campaign_redemptions/{redemptionId}'),
      isTrue,
    );
    expect(rules.contains('match /fixed_price_packages/{packageId}'), isTrue);
  });

  test('pricing indexes cover observation queries', () {
    expect(indexes.contains('price_observations'), isTrue);
    expect(indexes.contains('campaign_redemptions'), isTrue);
  });
}
