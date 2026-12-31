import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:geolocator/geolocator.dart';

typedef FoundDistrict = ({String city, String district});

/// Where the device is ([here] is null outside the known provinces) and how
/// far each known district is, in km to its nearest border; 0 for [here].
typedef NearbyDistricts = ({
  FoundDistrict? here,
  Map<FoundDistrict, double> km,
});

/// What the server checks before an usta may work in another province.
typedef DevicePosition = ({
  double latitude,
  double longitude,
  double accuracy,
  bool mocked,
});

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
  static const off = DistrictLookupFailure(
    'Telefonunun konumu kapalı. Açıp tekrar deneyebilir ya da '
    'listeden seçebilirsin.',
  );
  static const outside = DistrictLookupFailure(
    'Bulunduğun yer için öneri veremiyoruz. İl ve ilçeni listeden seçebilirsin.',
  );
}

/// Finds the province and district of the device. The position is compared
/// with district borders inside the app: it is neither saved nor sent. Only
/// [position] is handed on, when an usta asks to work in another province.
///
/// Borders: assets/data/tr_district_areas.json, İzmir, İstanbul and Ankara
/// only; elsewhere the usta picks from the list. Data from OpenStreetMap contributors
/// (ODbL); the note under the button is the required credit.
class DistrictFromLocation {
  DistrictFromLocation._();

  static const assetPath = 'assets/data/tr_district_areas.json';

  static Future<Map<String, dynamic>>? _areas;

  static Future<FoundDistrict> find() async {
    final position = await _position();
    final areas = await _loadAreas();
    return districtAt(areas, position.latitude, position.longitude) ??
        (throw DistrictLookupFailure.outside);
  }

  /// For sorting jobs from near to far. Works with whole districts on purpose:
  /// a job's exact place is not shown to an usta before the payment.
  static Future<NearbyDistricts> nearby() async {
    final position = await _position();
    final areas = await _loadAreas();
    return nearbyAt(areas, position.latitude, position.longitude);
  }

  static Future<DevicePosition> position() async {
    final position = await _position();
    return (
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      mocked: position.isMocked,
    );
  }

  static Future<Map<String, dynamic>> _loadAreas() async {
    // Loaded only when asked for; a failed load is tried again next time.
    final loading = _areas ??= rootBundle
        .loadString(assetPath)
        .then((raw) => jsonDecode(raw) as Map<String, dynamic>);
    try {
      return await loading;
    } catch (_) {
      _areas = null;
      throw DistrictLookupFailure.unavailable;
    }
  }

  static Future<Position> _position() async {
    try {
      // Browsers ask by themselves, and Safari cannot always be asked first.
      if (!kIsWeb) {
        if (!await Geolocator.isLocationServiceEnabled()) {
          throw DistrictLookupFailure.off;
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
      for (final district in (province.value as Map<String, dynamic>).entries) {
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

  @visibleForTesting
  static NearbyDistricts nearbyAt(
    Map<String, dynamic> data,
    double latitude,
    double longitude,
  ) {
    final here = districtAt(data, latitude, longitude);
    final unit = (data['unit'] as num).toDouble();
    // Flat map around the device: exact enough to order districts.
    final kmPerLat = 111.32 * unit;
    final kmPerLng = kmPerLat * math.cos(latitude * math.pi / 180);
    final lat = latitude / unit, lng = longitude / unit;
    final km = <FoundDistrict, double>{};
    for (final province in (data['areas'] as Map<String, dynamic>).entries) {
      for (final district in (province.value as Map<String, dynamic>).entries) {
        final key = (city: province.key, district: district.key);
        var nearest = double.infinity; // squared
        for (final polygon in district.value as List) {
          for (final ring in polygon as List) {
            nearest = math.min(
              nearest,
              _squaredKmToRing(ring as List, lat, lng, kmPerLat, kmPerLng),
            );
          }
        }
        km[key] = key == here ? 0 : math.sqrt(nearest);
      }
    }
    return (here: here, km: km);
  }

  static double _squaredKmToRing(
    List ring,
    double lat,
    double lng,
    double kmPerLat,
    double kmPerLng,
  ) {
    var nearest = double.infinity;
    for (var i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      final ax = ((ring[j + 1] as num) - lng) * kmPerLng;
      final ay = ((ring[j] as num) - lat) * kmPerLat;
      final dx = ((ring[i + 1] as num) - lng) * kmPerLng - ax;
      final dy = ((ring[i] as num) - lat) * kmPerLat - ay;
      final length = dx * dx + dy * dy;
      final t = length == 0
          ? 0.0
          : (-(ax * dx + ay * dy) / length).clamp(0.0, 1.0);
      final x = ax + t * dx, y = ay + t * dy;
      nearest = math.min(nearest, x * x + y * y);
    }
    return nearest;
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
