import 'dart:math' as math;

import 'package:flutter/foundation.dart';

/// Central Google Maps / Yandex navigation URL builders.
class NavigationRouteBuilder {
  NavigationRouteBuilder._();

  /// Google Maps directions. Origin is left to the Maps app/browser (device location).
  static Uri googleMapsDirections({
    double? latitude,
    double? longitude,
    String? address,
    String travelMode = 'driving',
  }) {
    if (_hasCoordinates(latitude, longitude)) {
      return Uri.https('www.google.com', '/maps/dir/', {
        'api': '1',
        'destination':
            '${latitude!.toStringAsFixed(6)},${longitude!.toStringAsFixed(6)}',
        'travelmode': travelMode,
      });
    }

    final encoded = _encodeAddress(address);
    if (encoded == null) {
      throw StateError('NAV_DESTINATION_MISSING');
    }
    return Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'destination': encoded,
      'travelmode': travelMode,
    });
  }

  /// Yandex Maps route. `rtext=~lat,lng` uses current location as origin when supported.
  static Uri yandexMapsRoute({
    double? latitude,
    double? longitude,
    String? address,
  }) {
    if (_hasCoordinates(latitude, longitude)) {
      final dest =
          '${latitude!.toStringAsFixed(6)},${longitude!.toStringAsFixed(6)}';
      return Uri.https('yandex.com', '/maps/', {
        'rtext': '~$dest',
        'rtt': 'auto',
      });
    }

    final encoded = _encodeAddress(address);
    if (encoded == null) {
      throw StateError('NAV_DESTINATION_MISSING');
    }
    return Uri.https('yandex.com', '/maps/', {
      'text': encoded,
      'mode': 'routes',
    });
  }

  static bool hasCoordinates(double? latitude, double? longitude) =>
      _hasCoordinates(latitude, longitude);

  static bool _hasCoordinates(double? latitude, double? longitude) {
    if (latitude == null || longitude == null) return false;
    if (latitude.isNaN || longitude.isNaN) return false;
    if (latitude.abs() < 1e-8 && longitude.abs() < 1e-8) return false;
    if (latitude.abs() > 90 || longitude.abs() > 180) return false;
    return true;
  }

  static String? _encodeAddress(String? address) {
    final trimmed = address?.trim();
    if (trimmed == null || trimmed.isEmpty) return null;
    if (trimmed.length < 3) return null;
    return trimmed;
  }

  /// Haversine distance helper for tests / diagnostics (meters).
  @visibleForTesting
  static double distanceMeters({
    required double lat1,
    required double lng1,
    required double lat2,
    required double lng2,
  }) {
    const r = 6371000.0;
    final dLat = _rad(lat2 - lat1);
    final dLng = _rad(lng2 - lng1);
    final a =
        math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(_rad(lat1)) *
            math.cos(_rad(lat2)) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    return 2 * r * math.asin(math.sqrt(a));
  }

  static double _rad(double deg) => deg * math.pi / 180.0;
}
