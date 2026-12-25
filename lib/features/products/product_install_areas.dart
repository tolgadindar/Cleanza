import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;

/// The provinces and districts a seller can install in. Read from the same
/// file the server checks install zones against (see pubspec.yaml), because
/// `TurkishCities` spells and counts districts differently and the server
/// refuses a district it does not know.
class ProductInstallAreas {
  ProductInstallAreas._();

  static const assetPath = 'functions/data/tr_provinces_districts.json';

  static Future<Map<String, List<String>>>? _loaded;

  static Future<Map<String, List<String>>> load() =>
      _loaded ??= rootBundle.loadString(assetPath).then(parse);

  /// Province -> its districts, provinces in Turkish alphabetical order.
  static Map<String, List<String>> parse(String json) {
    final raw = jsonDecode(json) as Map<String, dynamic>;
    final names = raw.keys.toList()..sort(compareTurkish);
    return {
      for (final name in names)
        name: (raw[name] as List).map((d) => '$d').toList(),
    };
  }

  static const _alphabet = 'abcçdefgğhıijklmnoöprsştuüvyz';

  static int compareTurkish(String a, String b) {
    final x = _fold(a);
    final y = _fold(b);
    for (var i = 0; i < x.length && i < y.length; i++) {
      final d = _alphabet.indexOf(x[i]) - _alphabet.indexOf(y[i]);
      if (d != 0) return d;
    }
    return x.length - y.length;
  }

  static String _fold(String value) =>
      value.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase();
}
