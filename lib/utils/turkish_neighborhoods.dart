/// Backward-compatible wrapper over [LocalityService].
library;

export '../core/locality/locality_service.dart' show LocalityService;

import '../core/locality/locality_service.dart';

class TurkishNeighborhoods {
  TurkishNeighborhoods._();

  static List<String> neighborhoodsFor({required String city, required String district}) {
    return LocalityService.getNeighborhoods(city, district);
  }

  static bool isKnownNeighborhood({
    required String city,
    required String district,
    required String neighborhood,
  }) {
    return LocalityService.normalizeNeighborhood(
          city: city,
          district: district,
          neighborhood: neighborhood,
        ) !=
        null;
  }
}
