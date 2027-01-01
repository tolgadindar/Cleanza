import 'dart:convert';
import 'dart:io';

import 'package:cleanza/core/locality/district_from_location.dart';
import 'package:cleanza/core/locality/locality_service.dart';
import 'package:cleanza/utils/turkish_cities.dart';
import 'package:flutter_test/flutter_test.dart';

/// Official district lists of the three provinces ustas sign up in, written
/// out here so that a slip in any of the four data files shows.
const _official = {
  'İstanbul': 'Adalar Arnavutköy Ataşehir Avcılar Bağcılar Bahçelievler Bakırköy '
      'Başakşehir Bayrampaşa Beşiktaş Beykoz Beylikdüzü Beyoğlu Büyükçekmece Çatalca '
      'Çekmeköy Esenler Esenyurt Eyüpsultan Fatih Gaziosmanpaşa Güngören Kadıköy '
      'Kağıthane Kartal Küçükçekmece Maltepe Pendik Sancaktepe Sarıyer Silivri '
      'Sultanbeyli Sultangazi Şile Şişli Tuzla Ümraniye Üsküdar Zeytinburnu',
  'Ankara': 'Akyurt Altındağ Ayaş Balâ Beypazarı Çamlıdere Çankaya Çubuk Elmadağ '
      'Etimesgut Evren Gölbaşı Güdül Haymana Kahramankazan Kalecik Keçiören '
      'Kızılcahamam Mamak Nallıhan Polatlı Pursaklar Sincan Şereflikoçhisar Yenimahalle',
  'İzmir': 'Aliağa Balçova Bayındır Bayraklı Bergama Beydağ Bornova Buca Çeşme Çiğli '
      'Dikili Foça Gaziemir Güzelbahçe Karabağlar Karaburun Karşıyaka Kemalpaşa Kınık '
      'Kiraz Konak Menderes Menemen Narlıdere Ödemiş Seferihisar Selçuk Tire Torbalı Urla',
};

Map<String, dynamic> _json(String path) =>
    json.decode(File(path).readAsStringSync()) as Map<String, dynamic>;

/// "Balâ" and "Bala" are both in use.
Set<String> _plain(Iterable<dynamic> names) => {
  for (final name in names) '$name'.replaceAll('â', 'a'),
};

void main() {
  final server = _json('functions/data/tr_provinces_districts.json');
  final borders = _json('assets/data/tr_district_areas.json')['areas'] as Map;
  final localities = _json('assets/data/tr_localities.json');

  for (final MapEntry(key: city, value: names) in _official.entries) {
    test('$city: app, server and border file name the official districts', () {
      final official = _plain(names.split(' '));
      expect(official.length, {'İstanbul': 39, 'Ankara': 25, 'İzmir': 30}[city]);
      expect(_plain(TurkishCities.districtsForCity(city)), official);
      expect(_plain(server[city] as List), official);
      expect(_plain((borders[city] as Map).keys), official);
      if (city == 'Ankara') {
        expect(_plain((localities[city] as Map).keys), official);
      }
    });
  }

  test('a customer can pick a neighborhood in every district of Türkiye', () {
    final problems = <String>[
      for (final MapEntry(key: city, value: districts) in server.entries)
        for (final district in districts as List)
          if (((localities[city] as Map?)?[district] as List?)?.isEmpty ?? true) '$city/$district',
      for (final MapEntry(key: city, value: districts) in localities.entries)
        for (final district in (districts as Map).keys)
          if (!_plain(server[city] as List).contains(_plain([district]).single)) 'unknown $city/$district',
    ];
    expect(problems, isEmpty);
  });

  test('no district of one of these provinces is accepted in another', () {
    for (final city in _official.keys) {
      for (final other in _official.keys.where((c) => c != city)) {
        for (final district in TurkishCities.districtsForCity(other)) {
          expect(TurkishCities.normalizeDistrict(city, district), isNull);
        }
      }
    }
  });

  test('"Kazan" on older accounts reads as Kahramankazan, in Ankara only', () {
    expect(TurkishCities.normalizeDistrict('Ankara', 'Kazan'), 'Kahramankazan');
    expect(TurkishCities.normalizeDistrict('ankara', 'KAZAN'), 'Kahramankazan');
    expect(TurkishCities.normalizeDistrict('İstanbul', 'Kazan'), isNull);
    LocalityService.seedForTest({
      'Ankara': {
        'Kahramankazan': ['Satıkadın'],
      },
    });
    addTearDown(LocalityService.resetForTest);
    expect(LocalityService.getNeighborhoods('Ankara', 'Kazan'), ['Satıkadın']);
  });

  test('well-known places fall in their province and district', () {
    final areas = _json('assets/data/tr_district_areas.json');
    for (final (lat, lng, city, district) in [
      (40.9903, 29.0290, 'İstanbul', 'Kadıköy'), // Kadıköy pier
      (41.0370, 28.9850, 'İstanbul', 'Beyoğlu'), // Taksim square
      (41.0086, 28.9802, 'İstanbul', 'Fatih'), // Hagia Sophia
      (39.9251, 32.8369, 'Ankara', 'Çankaya'), // Anıtkabir
      (40.2050, 32.6830, 'Ankara', 'Kahramankazan'), // town centre
      (39.9410, 32.8640, 'Ankara', 'Altındağ'), // Ankara castle
      (38.4189, 27.1287, 'İzmir', 'Konak'), // clock tower
    ]) {
      final found = DistrictFromLocation.districtAt(areas, lat, lng);
      expect((found?.city, found?.district), (city, district));
    }
  });
}
