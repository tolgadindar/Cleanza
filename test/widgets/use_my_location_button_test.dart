import 'dart:convert';
import 'dart:io';

import 'package:cleanza/core/locality/district_from_location.dart';
import 'package:cleanza/utils/turkish_cities.dart';
import 'package:cleanza/widgets/common/use_my_location_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final data =
      jsonDecode(File(DistrictFromLocation.assetPath).readAsStringSync())
          as Map<String, dynamic>;

  test('known places fall in their district', () {
    FoundDistrict? at(double lat, double lng) =>
        DistrictFromLocation.districtAt(data, lat, lng);
    // Saat Kulesi, Karşıyaka çarşı, Kadıköy Moda, Taksim, Büyükada, Kızılay.
    expect(at(38.4189, 27.1287), (city: 'İzmir', district: 'Konak'));
    expect(at(38.4595, 27.1150), (city: 'İzmir', district: 'Karşıyaka'));
    expect(at(40.9820, 29.0250), (city: 'İstanbul', district: 'Kadıköy'));
    expect(at(41.0370, 28.9850), (city: 'İstanbul', district: 'Beyoğlu'));
    expect(at(40.8600, 29.1200), (city: 'İstanbul', district: 'Adalar'));
    expect(at(39.9208, 32.8541), (city: 'Ankara', district: 'Çankaya'));
    expect(at(40.1950, 29.0600), isNull); // Bursa
    expect(at(0, 0), isNull);
  });

  test('İzmir, İstanbul and Ankara have borders for every district, spelled as in the lists', () {
    final areas = data['areas'] as Map<String, dynamic>;
    expect(areas.keys.toSet(), {'İzmir', 'İstanbul', 'Ankara'});
    for (final city in areas.keys) {
      expect(
        (areas[city] as Map).keys.toSet(),
        TurkishCities.districtsForCity(city).toSet(),
      );
    }
  });

  Future<List<String>> pump(
    WidgetTester tester,
    Future<FoundDistrict> Function() find,
  ) async {
    final accepted = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: UseMyLocationButton(
            find: find,
            onAccepted: (city, district) => accepted.add('$city/$district'),
          ),
        ),
      ),
    );
    await tester.tap(find_('Konumumu kullan'));
    await tester.pumpAndSettle();
    return accepted;
  }

  testWidgets('nothing is filled in before the person confirms', (
    tester,
  ) async {
    final accepted = await pump(
      tester,
      () async => (city: 'Ankara', district: 'Çankaya'),
    );
    expect(find.textContaining('Ankara, Çankaya'), findsOneWidget);
    expect(accepted, isEmpty);
    await tester.tap(find.text('Evet, kullan'));
    await tester.pumpAndSettle();
    expect(accepted, ['Ankara/Çankaya']);
    expect(find.text('Evet, kullan'), findsNothing);
  });

  testWidgets('a refusal points to the list and can be tried again', (
    tester,
  ) async {
    final accepted = await pump(
      tester,
      () async => throw DistrictLookupFailure.denied,
    );
    expect(find.text(DistrictLookupFailure.denied.message), findsOneWidget);
    expect(find.text('Konumumu kullan'), findsOneWidget);
    expect(accepted, isEmpty);
  });
}

Finder find_(String text) => find.text(text);
