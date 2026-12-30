import '../../models/job_card.dart';
import '../../models/user_model.dart';
import '../../utils/turkish_cities.dart';
import 'category_id_registry.dart';

class ProviderJobLocation {
  const ProviderJobLocation({
    this.city,
    this.district,
    this.neighborhood,
  });

  final String? city;
  final String? district;
  final String? neighborhood;

  bool get hasAny =>
      _hasText(city) || _hasText(district) || _hasText(neighborhood);

  static bool _hasText(String? value) => value != null && value.trim().isNotEmpty;
}

class ProviderServiceArea {
  const ProviderServiceArea({
    this.city,
    this.district,
    this.neighborhood,
    this.label,
  });

  final String? city;
  final String? district;
  final String? neighborhood;
  final String? label;
}

class ProviderJobMatchHelpers {
  ProviderJobMatchHelpers._();

  static String normalizeTr(String? value) {
    if (value == null) return '';
    return value
        .trim()
        .toLowerCase()
        .replaceAll('ı', 'i')
        .replaceAll('İ', 'i')
        .replaceAll('I', 'i')
        .replaceAll('ş', 's')
        .replaceAll('Ş', 's')
        .replaceAll('ğ', 'g')
        .replaceAll('Ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('Ü', 'u')
        .replaceAll('ö', 'o')
        .replaceAll('Ö', 'o')
        .replaceAll('ç', 'c')
        .replaceAll('Ç', 'c');
  }

  static List<String> getJobCategoryKeys(JobCard job) {
    final keys = <String>{};
    void add(String? value) => CategoryIdRegistry.addMatchKeys(keys, value);

    add(job.categoryId);
    add(job.serviceId);
    add(job.categoryName);
    add(job.serviceName);
    add(job.category);
    add(job.serviceType);
    add(job.subCategory);

    return keys.toList(growable: false);
  }

  static List<String> getProviderCategoryKeys(UserModel provider) {
    final keys = <String>{};
    void add(String? value) => CategoryIdRegistry.addMatchKeys(keys, value);

    for (final id in provider.serviceIds ?? const <String>[]) {
      add(id);
    }
    for (final id in provider.categoryIds ?? const <String>[]) {
      add(id);
    }
    for (final name in provider.serviceNames ?? const <String>[]) {
      add(name);
    }
    for (final name in provider.categoryNames ?? const <String>[]) {
      add(name);
    }
    for (final service in provider.services ?? const <String>[]) {
      add(service);
    }
    for (final category in provider.serviceCategories ?? const <String>[]) {
      add(category);
    }
    for (final category in provider.legacyCategories ?? const <String>[]) {
      add(category);
    }
    for (final service in provider.legacyServiceTypes ?? const <String>[]) {
      add(service);
    }
    for (final skill in provider.subSkills ?? const <String>[]) {
      add(skill);
    }
    add(provider.primaryCategory);
    add(provider.profession);

    return keys.toList(growable: false);
  }

  static ProviderJobLocation getJobLocation(JobCard job) {
    var city = _clean(job.city);
    var district = _clean(job.district);
    var neighborhood = _clean(job.neighborhood);

    if ((!_hasText(city) || !_hasText(district)) && job.coordinates != null) {
      // coordinates only — keep parsing below
    }

    if (!_hasText(city) && !_hasText(district) && job.location.trim().isNotEmpty) {
      final parsed = _parseLocationString(job.location);
      city ??= parsed.city;
      district ??= parsed.district;
      neighborhood ??= parsed.neighborhood;
    }

    city = _normalizeCity(city);
    district = _normalizeDistrict(city, district);
    neighborhood = neighborhood?.trim();

    return ProviderJobLocation(
      city: city,
      district: district,
      neighborhood: neighborhood,
    );
  }

  static ProviderJobLocation getJobLocationFromMap(Map<String, dynamic> map) {
    var city = _clean(map['city']?.toString());
    var district = _clean(map['district']?.toString());
    var neighborhood = _clean(map['neighborhood']?.toString());
    final nested = map['location'];
    if (nested is Map) {
      city ??= _clean(nested['city']?.toString());
      district ??= _clean(nested['district']?.toString());
      neighborhood ??= _clean(nested['neighborhood']?.toString());
    }
    city = _normalizeCity(city);
    district = _normalizeDistrict(city, district);
    return ProviderJobLocation(
      city: city,
      district: district,
      neighborhood: neighborhood?.trim(),
    );
  }

  static List<ProviderServiceArea> getProviderServiceAreas(UserModel provider) {
    final areas = <ProviderServiceArea>[];
    final seen = <String>{};

    void addArea(ProviderServiceArea area) {
      final key = [
        normalizeTr(area.city),
        normalizeTr(area.district),
        normalizeTr(area.neighborhood),
        normalizeTr(area.label),
      ].join('|');
      if (key == '|||') return;
      if (seen.add(key)) areas.add(area);
    }

    final baseCity = _normalizeCity(provider.serviceCity ?? provider.city);
    final districts = <String>{
      ...?provider.serviceDistricts?.map((value) => value.trim()).where(_hasText),
      ...?provider.legacyApprovedDistricts?.map((value) => value.trim()).where(_hasText),
      ...?provider.legacyDistricts?.map((value) => value.trim()).where(_hasText),
      if (_hasText(provider.district)) provider.district!.trim(),
    };
    final neighborhoods = <String>{
      ...?provider.serviceNeighborhoods?.map((value) => value.trim()).where(_hasText),
    };

    for (final district in districts) {
      addArea(
        ProviderServiceArea(
          city: baseCity,
          district: _normalizeDistrict(baseCity, district),
        ),
      );
    }

    for (final neighborhood in neighborhoods) {
      for (final district in districts.isEmpty ? {null} : districts) {
        addArea(
          ProviderServiceArea(
            city: baseCity,
            district: district == null ? null : _normalizeDistrict(baseCity, district),
            neighborhood: neighborhood,
          ),
        );
      }
    }

    if (baseCity != null && districts.isEmpty && neighborhoods.isEmpty) {
      addArea(ProviderServiceArea(city: baseCity));
    }

    for (final rawArea in provider.serviceAreas ?? const <String>[]) {
      final parsed = _parseLocationString(rawArea);
      addArea(
        ProviderServiceArea(
          city: parsed.city ?? baseCity,
          district: parsed.district,
          neighborhood: parsed.neighborhood,
          label: rawArea.trim(),
        ),
      );
    }

    for (final rawArea in provider.serviceAreaObjects ?? const <Map<String, dynamic>>[]) {
      addArea(
        ProviderServiceArea(
          city: _normalizeCity(rawArea['city']?.toString() ?? baseCity),
          district: _normalizeDistrict(
            rawArea['city']?.toString() ?? baseCity,
            rawArea['district']?.toString(),
          ),
          neighborhood: rawArea['neighborhood']?.toString().trim(),
          label: rawArea['label']?.toString().trim(),
        ),
      );
    }

    return areas;
  }

  static bool doesProviderServeCategory(UserModel provider, JobCard job) {
    final jobKeys = getJobCategoryKeys(job);
    if (jobKeys.isEmpty) return false;

    final providerKeys = getProviderCategoryKeys(provider);
    if (providerKeys.isEmpty) return false;

    for (final jobKey in jobKeys) {
      for (final providerKey in providerKeys) {
        if (jobKey == providerKey) return true;
        if (jobKey.contains(providerKey) || providerKey.contains(jobKey)) {
          return true;
        }
      }
    }
    return false;
  }

  static bool doesProviderCoverJob(UserModel provider, JobCard job) {
    final jobLocation = getJobLocation(job);
    if (!jobLocation.hasAny) return true;

    final areas = getProviderServiceAreas(provider);
    if (areas.isEmpty) {
      return provider.servesJobLocation(
        city: jobLocation.city,
        district: jobLocation.district,
      );
    }

    final jobCity = normalizeTr(jobLocation.city);
    final jobDistrict = normalizeTr(jobLocation.district);
    final jobNeighborhood = normalizeTr(jobLocation.neighborhood);

    for (final area in areas) {
      final areaCity = normalizeTr(area.city);
      final areaDistrict = normalizeTr(area.district);
      final areaNeighborhood = normalizeTr(area.neighborhood);
      final areaLabel = normalizeTr(area.label);

      if (_hasText(jobNeighborhood) &&
          _hasText(areaNeighborhood) &&
          (jobNeighborhood == areaNeighborhood ||
              areaLabel.contains(jobNeighborhood) ||
              jobNeighborhood.contains(areaNeighborhood))) {
        if (!_hasText(jobCity) || !_hasText(areaCity) || jobCity == areaCity) {
          if (!_hasText(jobDistrict) ||
              !_hasText(areaDistrict) ||
              jobDistrict == areaDistrict) {
            return true;
          }
        }
      }

      if (_hasText(jobDistrict) &&
          _hasText(areaDistrict) &&
          jobDistrict == areaDistrict) {
        if (!_hasText(jobCity) || !_hasText(areaCity) || jobCity == areaCity) {
          return true;
        }
      }

      // Early-stage marketplace: usta coverage is too thin to gate visibility
      // by district/neighborhood — a provider approved for a city must see
      // every job in that city, regardless of which district(s) they picked
      // during onboarding. Revisit once usta density supports narrower routing.
      if (_hasText(jobCity) && _hasText(areaCity) && jobCity == areaCity) {
        return true;
      }

      // A label is free text: "İstanbul/Fatih" must not match the Fatih
      // neighborhood of İzmir.
      final otherProvince =
          _hasText(jobCity) &&
          TurkishCities.normalizeCity(area.city) != null &&
          areaCity != jobCity;
      if (_hasText(areaLabel) && !otherProvince) {
        if (_hasText(jobNeighborhood) && areaLabel.contains(jobNeighborhood)) {
          return true;
        }
        if (_hasText(jobDistrict) && areaLabel.contains(jobDistrict)) {
          return true;
        }
        if (_hasText(jobCity) && areaLabel.contains(jobCity)) {
          return true;
        }
      }
    }

    return false;
  }

  /// The usta is away from home and has opened the province of this job
  /// ([UserModel.activeTravelCity]). Kept out of [doesProviderCoverJob]: that
  /// one also answers whether a service has ustas of its own in a place.
  static bool isInTravelCity(UserModel provider, JobCard job) {
    final travelCity = normalizeTr(provider.activeTravelCity);
    return travelCity.isNotEmpty &&
        travelCity == normalizeTr(getJobLocation(job).city);
  }

  static bool hasServiceAreaConfigured(UserModel provider) {
    if (_hasText(provider.serviceCity) || _hasText(provider.city)) return true;
    if (provider.serviceDistricts != null && provider.serviceDistricts!.isNotEmpty) {
      return true;
    }
    if (provider.serviceNeighborhoods != null &&
        provider.serviceNeighborhoods!.isNotEmpty) {
      return true;
    }
    if (provider.serviceAreas != null && provider.serviceAreas!.isNotEmpty) {
      return true;
    }
    if (provider.serviceAreaObjects != null &&
        provider.serviceAreaObjects!.isNotEmpty) {
      return true;
    }
    if (provider.legacyApprovedDistricts != null &&
        provider.legacyApprovedDistricts!.isNotEmpty) {
      return true;
    }
    if (_hasText(provider.district)) return true;
    return false;
  }

  static ProviderJobLocation _parseLocationString(String raw) {
    final parts = raw
        .split(',')
        .map((part) => part.trim())
        .where(_hasText)
        .toList();
    if (parts.isEmpty) {
      return const ProviderJobLocation();
    }
    // The usta screens save "İzmir/Konak".
    final slash = parts.length == 1 ? parts[0].split('/') : const <String>[];
    if (slash.length == 2 && TurkishCities.normalizeCity(slash[0]) != null) {
      return ProviderJobLocation(
        city: slash[0].trim(),
        district: slash[1].trim(),
      );
    }
    if (parts.length >= 3) {
      return ProviderJobLocation(
        neighborhood: parts[0],
        district: parts[1],
        city: parts[2],
      );
    }
    if (parts.length == 2) {
      return ProviderJobLocation(
        district: parts[0],
        city: parts[1],
      );
    }
    return ProviderJobLocation(city: parts[0]);
  }

  static String? _clean(String? value) {
    if (!_hasText(value)) return null;
    return value!.trim();
  }

  static bool _hasText(String? value) => value != null && value.trim().isNotEmpty;

  static String? _normalizeCity(String? value) {
    if (!_hasText(value)) return null;
    return TurkishCities.normalizeCity(value!.trim()) ?? value.trim();
  }

  static String? _normalizeDistrict(String? city, String? district) {
    if (!_hasText(district)) return null;
    final normalizedCity = _normalizeCity(city);
    if (normalizedCity == null) return district!.trim();
    return TurkishCities.normalizeDistrict(normalizedCity, district!.trim()) ??
        district.trim();
  }
}
