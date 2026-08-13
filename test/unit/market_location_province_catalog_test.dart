import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/crm/market_location_labels.dart';

void main() {
  group('Market location province catalog', () {
    test(
      'functions province catalog contains 81 provinces including İstanbul',
      () {
        final file = File('functions/data/tr_provinces_districts.json');
        expect(file.existsSync(), isTrue);
        final data =
            json.decode(file.readAsStringSync()) as Map<String, dynamic>;
        expect(data.keys.length, 81);
        expect(data.containsKey('İstanbul'), isTrue);
        final istanbulDistricts = List<String>.from(data['İstanbul'] as List);
        expect(istanbulDistricts, contains('Kadıköy'));
        expect(istanbulDistricts.length, greaterThan(30));
      },
    );

    test('region mode labels are Turkish', () {
      expect(MarketLocationLabels.marketStateFor('closed'), 'Kapalı');
      expect(MarketLocationLabels.marketStateFor('fully_open'), 'Tam Aktif');
    });
  });
}
