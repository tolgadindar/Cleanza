import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/utils/turkish_cities.dart';
import 'package:cleanza/core/utils/safe_dropdown.dart';

void main() {
  test('usta sign-up offers all 81 provinces, first cities on top', () {
    final cities = TurkishCities.providerCities;
    expect(cities.take(4), ['İzmir', 'İstanbul', 'Ankara', 'Adana']);
    expect(cities.last, 'Zonguldak');
    expect(cities.toSet().length, 81);
    // The ad form and the app show the same provinces in the same order.
    final form = File('web/go/usta-basvuru.html').readAsStringSync();
    final listed = RegExp(r'var PROVINCES = (\[.*?\]);', dotAll: true)
        .firstMatch(form)!
        .group(1)!;
    expect(TurkishCities.allCities, jsonDecode(listed));
  });

  test('app and server name the same 81 provinces and 973 districts', () {
    final server = jsonDecode(
      File('functions/data/tr_provinces_districts.json').readAsStringSync(),
    ) as Map<String, dynamic>;
    expect(server.keys.toSet(), TurkishCities.providerCities.toSet());
    var count = 0;
    for (final city in TurkishCities.providerCities) {
      final districts = TurkishCities.citiesWithDistricts[city]!;
      expect(
        districts.toSet(),
        (server[city] as List).cast<String>().toSet(),
        reason: city,
      );
      // No name twice, not even spelled another way.
      expect(
        districts.map(TurkishCities.foldForCompare).toSet().length,
        districts.length,
        reason: city,
      );
      count += districts.length;
    }
    expect(count, 973);
  });

  test('names on older accounts are read as today\'s district', () {
    for (final (city, old, now) in [
      ('Kastamonu', 'Kastamonu', 'Merkez'),
      ('Trabzon', 'Trabzon', 'Ortahisar'),
      ('Zonguldak', 'Karadenizereğli', 'Ereğli'),
      ('Şanlıurfa', 'Akcakale', 'Akçakale'),
      ('Samsun', 'Ondokuzmayıs', '19 Mayıs'),
    ]) {
      expect(TurkishCities.normalizeDistrict(city, old), now);
    }
    // Split in two: only the usta knows which one.
    expect(TurkishCities.normalizeDistrict('Van', 'Van'), isNull);
    // Every renamed district leads to one that exists.
    for (final MapEntry(key: city, value: names)
        in TurkishCities.renamedDistricts.entries) {
      for (final now in names.values) {
        expect(TurkishCities.citiesWithDistricts[city], contains(now));
      }
    }
  });

  test('normalizeCity maps Izmir alias to İzmir', () {
    expect(TurkishCities.normalizeCity('Izmir'), 'İzmir');
    expect(TurkishCities.normalizeCity('izmir'), 'İzmir');
    expect(TurkishCities.normalizeCity('IZMIR'), 'İzmir');
    expect(TurkishCities.normalizeCity(' İzmir '), 'İzmir');
  });

  test('SafeDropdown resolves stale Izmir value against İzmir items', () {
    final resolved = SafeDropdown.resolveValue(
      dropdownName: 'test-city',
      selectedValue: 'Izmir',
      itemValues: const ['İzmir'],
      normalizeAsCity: true,
    );
    expect(resolved, 'İzmir');
  });

  test('districtsForCity deduplicates duplicate district names', () {
    final districts = TurkishCities.districtsForCity('Bursa');
    expect(districts.where((d) => d == 'Mudanya').length, 1);
  });
}
