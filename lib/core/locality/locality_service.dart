import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../../utils/turkish_cities.dart';

/// Official-style Turkey locality hierarchy: city → district → neighborhood.
class LocalityService {
  LocalityService._();

  static const assetPath = 'assets/data/tr_localities.json';

  static Map<String, Map<String, List<String>>>? _cache;
  static bool _loadAttempted = false;

  @visibleForTesting
  static void resetForTest() {
    _cache = null;
    _loadAttempted = false;
  }

  @visibleForTesting
  static void seedForTest(Map<String, Map<String, List<String>>> data) {
    _cache = data;
    _loadAttempted = true;
  }

  static Future<void> ensureLoaded() async {
    if (_cache != null || _loadAttempted) return;
    _loadAttempted = true;
    try {
      final raw = await rootBundle.loadString(assetPath);
      _cache = _parseJson(raw);
    } catch (error, stack) {
      debugPrint('[LocalityService] loadFailed error=$error');
      debugPrint('[LocalityService] stack=$stack');
      _cache = const {};
    }
  }

  static Map<String, Map<String, List<String>>> _parseJson(String raw) {
    final decoded = json.decode(raw) as Map<String, dynamic>;
    return decoded.map(
      (city, districts) => MapEntry(
        city,
        (districts as Map<String, dynamic>).map(
          (district, neighborhoods) => MapEntry(
            district,
            List<String>.from(neighborhoods as List<dynamic>),
          ),
        ),
      ),
    );
  }

  static Map<String, Map<String, List<String>>> get _data => _cache ?? const {};

  static List<String> getCities() {
    final cities = _data.keys.toList(growable: false)
      ..sort((a, b) => _compareTr(a, b));
    return cities;
  }

  static List<String> getDistricts(String? city) {
    if (city == null || city.trim().isEmpty) return const [];
    final cityKey = _findCityKey(city);
    if (cityKey == null) return const [];
    final districts = _data[cityKey]!.keys.toList(growable: false)
      ..sort((a, b) => _compareTr(a, b));
    return districts;
  }

  static List<String> getNeighborhoods(String? city, String? district) {
    if (city == null || district == null) return const [];
    final cityKey = _findCityKey(city);
    if (cityKey == null) return const [];
    final districtKey = _findDistrictKey(cityKey, district);
    if (districtKey == null) return const [];
    return List<String>.from(_data[cityKey]![districtKey]!);
  }

  static String? normalizeCity(String? value) {
    if (value == null || value.trim().isEmpty) return null;
    return _findCityKey(value.trim());
  }

  static String? normalizeDistrict(String? city, String? district) {
    if (city == null || district == null) return null;
    final cityKey = normalizeCity(city);
    if (cityKey == null) return null;
    return _findDistrictKey(cityKey, district.trim());
  }

  static String? normalizeNeighborhood({
    required String city,
    required String district,
    required String neighborhood,
  }) {
    final options = getNeighborhoods(city, district);
    if (options.isEmpty) return null;
    final target = _normalizeToken(neighborhood);
    for (final option in options) {
      if (_normalizeToken(option) == target) return option;
    }
    return null;
  }

  static String? validate({
    required String? city,
    required String? district,
    required String? neighborhood,
  }) {
    final normalizedCity = normalizeCity(city);
    if (normalizedCity == null) return 'Lütfen il seçin.';
    final normalizedDistrict = normalizeDistrict(normalizedCity, district);
    if (normalizedDistrict == null) return 'Lütfen ilçe seçin.';
    if (neighborhood == null || neighborhood.trim().length < 2) {
      return 'Lütfen mahalle seçin.';
    }
    if (normalizeNeighborhood(
          city: normalizedCity,
          district: normalizedDistrict,
          neighborhood: neighborhood,
        ) ==
        null) {
      return 'Lütfen listeden mahalle seçin.';
    }
    return null;
  }

  static String buildApproximateLocationText({
    required String city,
    required String district,
    String? neighborhood,
  }) {
    final parts = [
      if (neighborhood != null && neighborhood.trim().isNotEmpty) neighborhood.trim(),
      district.trim(),
      city.trim(),
    ];
    return parts.join(', ');
  }

  static String? _findCityKey(String value) {
    final target = _normalizeToken(value);
    for (final city in _data.keys) {
      if (_normalizeToken(city) == target) return city;
    }
    return null;
  }

  static String? _findDistrictKey(String cityKey, String district) {
    final districts = _data[cityKey];
    if (districts == null) return null;
    final target = _normalizeToken(
      TurkishCities.currentDistrictName(cityKey, district),
    );
    for (final name in districts.keys) {
      if (_normalizeToken(name) == target) return name;
    }
    return null;
  }

  static String _normalizeToken(String value) {
    return value
        .trim()
        .toLowerCase()
        .replaceAll('ı', 'i')
        .replaceAll('İ', 'i')
        .replaceAll('ş', 's')
        .replaceAll('ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('ö', 'o')
        .replaceAll('ç', 'c');
  }

  static int _compareTr(String a, String b) => _normalizeToken(a).compareTo(_normalizeToken(b));
}
