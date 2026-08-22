import 'package:cloud_functions/cloud_functions.dart';

class MarketCitySummary {
  const MarketCitySummary({
    required this.id,
    required this.city,
    required this.marketState,
    required this.consumerOnboarding,
    required this.corporateOnboarding,
    required this.providerOnboarding,
    required this.normalJobs,
    required this.emergencyJobs,
    required this.enabledConsumerDistrictCount,
    required this.enabledCorporateDistrictCount,
    required this.providerApplicationStatus,
    required this.activeJobs,
    required this.cleanCompletedJobs,
    required this.unresolvedQualityCases,
    required this.pilotReviewRequired,
    required this.pilotReviewMessage,
    required this.environment,
    required this.isTestData,
    this.testRunId,
  });

  final String id;
  final String city;
  final String marketState;
  final bool consumerOnboarding;
  final bool corporateOnboarding;
  final bool providerOnboarding;
  final bool normalJobs;
  final bool emergencyJobs;
  final int enabledConsumerDistrictCount;
  final int enabledCorporateDistrictCount;
  final String providerApplicationStatus;
  final int activeJobs;
  final int cleanCompletedJobs;
  final int unresolvedQualityCases;
  final bool pilotReviewRequired;
  final String? pilotReviewMessage;
  final String environment;
  final bool isTestData;
  final String? testRunId;

  factory MarketCitySummary.fromMap(Map<String, dynamic> map) =>
      MarketCitySummary(
        id: map['id'] as String? ?? '',
        city: map['city'] as String? ?? '',
        marketState: map['marketState'] as String? ?? 'closed',
        consumerOnboarding: map['consumerOnboarding'] == true,
        corporateOnboarding: map['corporateOnboarding'] == true,
        providerOnboarding: map['providerOnboarding'] == true,
        normalJobs: map['normalJobs'] == true,
        emergencyJobs: map['emergencyJobs'] == true,
        enabledConsumerDistrictCount:
            (map['enabledConsumerDistrictCount'] as num?)?.toInt() ?? 0,
        enabledCorporateDistrictCount:
            (map['enabledCorporateDistrictCount'] as num?)?.toInt() ?? 0,
        providerApplicationStatus:
            map['providerApplicationStatus'] as String? ?? 'closed',
        activeJobs: (map['activeJobs'] as num?)?.toInt() ?? 0,
        cleanCompletedJobs: (map['cleanCompletedJobs'] as num?)?.toInt() ?? 0,
        unresolvedQualityCases:
            (map['unresolvedQualityCases'] as num?)?.toInt() ?? 0,
        pilotReviewRequired: map['pilotReviewRequired'] == true,
        pilotReviewMessage: map['pilotReviewMessage'] as String?,
        environment: map['environment'] as String? ?? 'live',
        isTestData: map['isTestData'] == true,
        testRunId: map['testRunId'] as String?,
      );
}

class MarketDistrictSummary {
  const MarketDistrictSummary({
    required this.id,
    required this.city,
    required this.district,
    required this.marketState,
    required this.consumerOnboarding,
    required this.corporateOnboarding,
    required this.providerOnboarding,
    required this.normalJobs,
    required this.emergencyJobs,
    required this.lastChangeReason,
    required this.updatedByStaffId,
    required this.categoryOverrides,
  });

  final String id;
  final String city;
  final String district;
  final String marketState;
  final bool consumerOnboarding;
  final bool corporateOnboarding;
  final bool providerOnboarding;
  final bool normalJobs;
  final bool emergencyJobs;
  final String? lastChangeReason;
  final String? updatedByStaffId;
  /// categoryId -> true (admin açık) / false (admin kapalı). Anahtar yoksa
  /// otomatik usta-eşleşmesi davranışı geçerlidir.
  final Map<String, bool> categoryOverrides;

  factory MarketDistrictSummary.fromMap(Map<String, dynamic> map) =>
      MarketDistrictSummary(
        id: map['id'] as String? ?? '',
        city: map['city'] as String? ?? '',
        district: map['district'] as String? ?? '',
        marketState: map['marketState'] as String? ?? 'closed',
        consumerOnboarding: map['consumerOnboarding'] == true,
        corporateOnboarding: map['corporateOnboarding'] == true,
        providerOnboarding: map['providerOnboarding'] == true,
        normalJobs: map['normalJobs'] == true,
        emergencyJobs: map['emergencyJobs'] == true,
        lastChangeReason: map['lastChangeReason'] as String?,
        updatedByStaffId: map['updatedByStaffId'] as String?,
        categoryOverrides: (map['categoryOverrides'] as Map?)?.map(
              (key, value) => MapEntry(key as String, value == true),
            ) ??
            const {},
      );
}

class IzmirPilotStatus {
  const IzmirPilotStatus({
    required this.cleanJobsCompleted,
    required this.targetCleanJobs,
    required this.pilotReviewRequired,
    required this.pilotReviewMessage,
    required this.activeJobs,
    required this.correctionRequiredJobs,
  });

  final int cleanJobsCompleted;
  final int targetCleanJobs;
  final bool pilotReviewRequired;
  final String? pilotReviewMessage;
  final int activeJobs;
  final int correctionRequiredJobs;

  factory IzmirPilotStatus.fromMap(Map<String, dynamic> map) =>
      IzmirPilotStatus(
        cleanJobsCompleted: (map['cleanJobsCompleted'] as num?)?.toInt() ?? 0,
        targetCleanJobs: (map['targetCleanJobs'] as num?)?.toInt() ?? 20,
        pilotReviewRequired: map['pilotReviewRequired'] == true,
        pilotReviewMessage: map['pilotReviewMessage'] as String?,
        activeJobs: (map['activeJobs'] as num?)?.toInt() ?? 0,
        correctionRequiredJobs:
            (map['correctionRequiredJobs'] as num?)?.toInt() ?? 0,
      );
}

class MarketLocationService {
  MarketLocationService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<List<MarketCitySummary>> listCities({
    String environment = 'sandbox',
    String? testRunId,
    String? query,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminMarketLocations')
        .call({
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
          if (query != null && query.trim().isNotEmpty) 'query': query.trim(),
        });
    final data = Map<String, dynamic>.from(result.data as Map);
    final cities = (data['cities'] as List? ?? const [])
        .map(
          (row) =>
              MarketCitySummary.fromMap(Map<String, dynamic>.from(row as Map)),
        )
        .toList();
    return cities;
  }

  Future<({MarketCitySummary city, List<MarketDistrictSummary> districts})>
  loadCityDetail({
    required String city,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminMarketLocationDetail')
        .call({
          'city': city,
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    final data = Map<String, dynamic>.from(result.data as Map);
    final citySummary = MarketCitySummary.fromMap(
      Map<String, dynamic>.from(data['city'] as Map),
    );
    final districts = (data['districts'] as List? ?? const [])
        .map(
          (row) => MarketDistrictSummary.fromMap(
            Map<String, dynamic>.from(row as Map),
          ),
        )
        .toList();
    return (city: citySummary, districts: districts);
  }

  Future<void> updateDistrictSettings({
    required String city,
    required String district,
    required String reason,
    required bool consumerOnboarding,
    required bool corporateOnboarding,
    required bool providerOnboarding,
    required bool normalJobs,
    required bool emergencyJobs,
    String marketState = 'customer_pilot',
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    await _functions.httpsCallable('updateMarketLocationSettings').call({
      'scopeType': 'district',
      'city': city,
      'district': district,
      'reason': reason,
      'marketState': marketState,
      'consumerOnboarding': consumerOnboarding,
      'corporateOnboarding': corporateOnboarding,
      'providerOnboarding': providerOnboarding,
      'normalJobs': normalJobs,
      'emergencyJobs': emergencyJobs,
      'environment': environment,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
  }

  /// Bir ilin tüm ilçelerini açar VE tüm katalog kategorilerini manuel
  /// "usta var" (categoryOverrides) olarak işaretler — kayıtlı usta
  /// olmasa bile müşteri iş talebi oluşturabilsin, personel bu işleri
  /// kendi ekibine (Cleanza İç Ekip) manuel yönlendirsin diye.
  Future<Map<String, dynamic>> bulkOpenCityAllCategories({
    required String city,
    required String reason,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('bulkOpenCityAllCategories')
        .call<Map<String, dynamic>>({
          'city': city,
          'reason': reason,
          'environment': environment,
          if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data);
  }

  /// Admin manuel kategori aç/kapa. `available: null` -> override'ı temizler
  /// (otomatik usta-eşleşmesi davranışına döner).
  Future<void> setCategoryAvailabilityOverride({
    required String city,
    required String district,
    required String categoryId,
    required bool? available,
    required String reason,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    await _functions.httpsCallable('setCategoryAvailabilityOverride').call({
      'city': city,
      'district': district,
      'categoryId': categoryId,
      'available': available,
      'reason': reason,
      'environment': environment,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
  }

  Future<Map<String, dynamic>> getMarketEligibility({
    required String city,
    required String district,
    required String action,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getMarketEligibility').call({
      'city': city,
      'district': district,
      'action': action,
      'environment': environment,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<IzmirPilotStatus> getIzmirPilotStatus({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getIzmirPilotStatus').call({
      'environment': environment,
      if (testRunId != null && testRunId.isNotEmpty) 'testRunId': testRunId,
    });
    return IzmirPilotStatus.fromMap(
      Map<String, dynamic>.from(result.data as Map),
    );
  }
}
