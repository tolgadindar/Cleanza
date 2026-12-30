import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/utils/turkish_cities.dart';
import 'package:cleanza/core/utils/safe_dropdown.dart';

void main() {
  test('usta sign-up provinces list every district the server knows', () {
    final server = jsonDecode(
      File('functions/data/tr_provinces_districts.json').readAsStringSync(),
    ) as Map<String, dynamic>;
    for (final city in TurkishCities.providerCities) {
      expect(
        TurkishCities.districtsForCity(city).toSet(),
        (server[city] as List).cast<String>().toSet(),
        reason: city,
      );
    }
  });

  test('a saved province outside the list stays selectable', () {
    expect(TurkishCities.providerCityChoices('bursa').last, 'Bursa');
    expect(
      TurkishCities.providerCityChoices('Ankara'),
      TurkishCities.providerCities,
    );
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
