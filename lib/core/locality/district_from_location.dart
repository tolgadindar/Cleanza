import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:geolocator/geolocator.dart';

typedef FoundDistrict = ({String city, String district});

/// Why no district could be suggested; [message] is shown as it is.
class DistrictLookupFailure implements Exception {
  const DistrictLookupFailure(this.message);

  final String message;

  static const denied = DistrictLookupFailure(
    'Konum izni verilmedi. İl ve ilçeni listeden seçebilirsin.',
  );
  static const unavailable = DistrictLookupFailure(
    'Konumun alınamadı. İl ve ilçeni listeden seçebilirsin.',
  );
  static const outside = DistrictLookupFailure(
    'Bulunduğun yer için öneri veremiyoruz. İl ve ilçeni listeden seçebilirsin.',
  );
}

/// Finds the province and district of the device. The position is compared
/// with district borders inside the app: it is neither saved nor sent.
///
/// Borders: assets/data/tr_district_areas.json, İzmir, İstanbul and Ankara
/// (`TurkishCities.providerCities`). Data from OpenStreetMap contributors
/// (ODbL); the note under the button is the required credit.
class DistrictFromLocation {
  DistrictFromLocation._();

  static const assetPath = 'assets/data/tr_district_areas.json';

  static Future<Map<String, dynamic>>? _areas;

  static Future<FoundDistrict> find() async {
    final position = await _position();
    // Loaded only when asked for; a failed load is tried again next time.
    final loading = _areas ??= rootBundle
        .loadString(assetPath)
        .then((raw) => jsonDecode(raw) as Map<String, dynamic>);
    final Map<String, dynamic> areas;
    try {
      areas = await loading;
    } catch (_) {
      _areas = null;
      throw DistrictLookupFailure.unavailable;
    }
    return districtAt(areas, position.latitude, position.longitude) ??
        (throw DistrictLookupFailure.outside);
  }

  static Future<Position> _position() async {
    try {
      // Browsers ask by themselves, and Safari cannot always be asked first.
      if (!kIsWeb) {
        if (!await Geolocator.isLocationServiceEnabled()) {
          throw const DistrictLookupFailure(
            'Telefonunun konumu kapalı. Açıp tekrar deneyebilir ya da '
            'listeden seçebilirsin.',
          );
        }
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (permission == LocationPermission.denied ||
            permission == LocationPermission.deniedForever) {
          throw DistrictLookupFailure.denied;
        }
      }
      return await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 15),
        ),
      );
    } on DistrictLookupFailure {
      rethrow;
    } on PermissionDeniedException {
      throw DistrictLookupFailure.denied;
    } catch (_) {
      throw DistrictLookupFailure.unavailable;
    }
  }

  /// [data] is the decoded asset: province -> district -> polygons -> rings,
  /// a ring being a flat [lat, lng, lat, lng...] list in units of `unit`.
  @visibleForTesting
  static FoundDistrict? districtAt(
    Map<String, dynamic> data,
    double latitude,
    double longitude,
  ) {
    final unit = (data['unit'] as num).toDouble();
    final lat = latitude / unit;
    final lng = longitude / unit;
    for (final province in (data['areas'] as Map<String, dynamic>).entries) {
      for (final district
          in (province.value as Map<String, dynamic>).entries) {
        for (final polygon in district.value as List) {
          // Odd number of crossings over all rings, so holes are left out.
          var inside = false;
          for (final ring in polygon as List) {
            if (_crossesOdd(ring as List, lat, lng)) inside = !inside;
          }
          if (inside) return (city: province.key, district: district.key);
        }
      }
    }
    return null;
  }

  static bool _crossesOdd(List ring, double lat, double lng) {
    var odd = false;
    for (var i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      final latI = ring[i] as num, lngI = ring[i + 1] as num;
      final latJ = ring[j] as num, lngJ = ring[j + 1] as num;
      if ((latI > lat) != (latJ > lat) &&
          lng < (lngJ - lngI) * (lat - latI) / (latJ - latI) + lngI) {
        odd = !odd;
      }
    }
    return odd;
  }
}
