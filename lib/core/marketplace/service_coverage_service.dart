import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import '../../models/job_card.dart';
import '../../models/user_model.dart';
import 'provider_job_matcher.dart';
import 'provider_permission_resolver.dart';
import 'service_availability_response.dart';

enum ServiceAvailabilityReasonCode {
  available,
  noProvider,
  noDiscoveryProvider,
  missingLocation,
  missingCategory,
  marketClosed,
  /// Callable transport, App Check, or malformed response — not a coverage decision.
  callableUnavailable,
}

class ServiceAvailabilityResult {
  const ServiceAvailabilityResult({
    required this.available,
    required this.reasonCode,
    this.message,
    this.matchedProviderCount = 0,
    this.matchedDiscoveryProviderCount = 0,
    this.requiresDiscovery = false,
  });

  final bool available;
  final ServiceAvailabilityReasonCode reasonCode;
  final String? message;
  final int matchedProviderCount;
  final int matchedDiscoveryProviderCount;
  final bool requiresDiscovery;

  static const unavailableMessage =
      'Bu bölgede bu hizmet için henüz aktif ustamız bulunmamaktadır.';

  static const discoveryUnavailableMessage =
      'Bu bölgede keşif hizmeti verebilecek aktif ustamız bulunmamaktadır.';

  static const missingLocationMessage = 'Önce hizmet konumunuzu seçin.';

  static const missingCategoryMessage = 'Hizmet kategorisi seçilemedi.';
}

/// Centralized provider availability checks for customer category/service gating.
class ServiceAvailabilityService {
  ServiceAvailabilityService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  })  : _firestore = firestore,
        _functions = functions;

  final FirebaseFirestore? _firestore;
  final FirebaseFunctions? _functions;
  static const _functionsRegion = 'us-central1';

  FirebaseFirestore get _firestoreInstance =>
      _firestore ?? FirebaseFirestore.instance;

  FirebaseFunctions get _functionsInstance =>
      _functions ?? FirebaseFunctions.instanceFor(region: _functionsRegion);

  Future<ServiceAvailabilityResult> checkServiceAvailability({
    required String city,
    required String district,
    String? neighborhood,
    required String categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    required bool requiresDiscovery,
  }) async {
    final cityText = city.trim();
    final districtText = district.trim();
    final categoryIdText = categoryId.trim();
    final categoryLabel = (categoryName ?? '').trim();

    debugPrint(
      'CUSTOMER_AVAILABILITY_CHECK_STARTED city=$cityText district=$districtText '
      'neighborhood=$neighborhood categoryId=$categoryIdText categoryName=$categoryLabel '
      'serviceId=$serviceId serviceName=$serviceName requiresDiscovery=$requiresDiscovery',
    );

    if (categoryIdText.isEmpty && categoryLabel.isEmpty) {
      return const ServiceAvailabilityResult(
        available: false,
        reasonCode: ServiceAvailabilityReasonCode.missingCategory,
        message: ServiceAvailabilityResult.missingCategoryMessage,
      );
    }

    if (cityText.length < 2 || districtText.length < 2) {
      return const ServiceAvailabilityResult(
        available: false,
        reasonCode: ServiceAvailabilityReasonCode.missingLocation,
        message: ServiceAvailabilityResult.missingLocationMessage,
      );
    }

    final serverResult = await _checkViaCallable(
      city: cityText,
      district: districtText,
      neighborhood: neighborhood?.trim(),
      categoryId: categoryIdText,
      categoryName: categoryLabel.isEmpty ? categoryIdText : categoryLabel,
      serviceId: serviceId,
      serviceName: serviceName,
      requiresDiscovery: requiresDiscovery,
    );
    if (serverResult != null) {
      return serverResult;
    }

    if (requiresDiscovery) {
      return _checkDiscoveryProviderAvailability(
        city: cityText,
        district: districtText,
        neighborhood: neighborhood?.trim(),
        categoryName: categoryLabel.isEmpty ? categoryIdText : categoryLabel,
        categoryId: categoryIdText,
        serviceId: serviceId,
        serviceName: serviceName,
      );
    }

    return _checkNormalProviderAvailability(
      city: cityText,
      district: districtText,
      neighborhood: neighborhood?.trim(),
      categoryName: categoryLabel.isEmpty ? categoryIdText : categoryLabel,
      categoryId: categoryIdText,
      serviceId: serviceId,
      serviceName: serviceName,
    );
  }

  Future<ServiceAvailabilityResult> _checkNormalProviderAvailability({
    required String city,
    required String district,
    String? neighborhood,
    required String categoryName,
    required String categoryId,
    String? serviceId,
    String? serviceName,
  }) async {
    debugPrint(
      'JOB_AVAILABILITY_CHECK_STARTED city=$city district=$district '
      'neighborhood=$neighborhood category=$categoryName',
    );

    final probeJob = _coverageProbeJob(
      categoryName: categoryName,
      categoryId: categoryId,
      serviceId: serviceId,
      serviceName: serviceName,
      city: city,
      district: district,
      neighborhood: neighborhood,
    );

    final providers = await _loadApprovedProviders();
    final matching = providers.where((provider) {
      if (!_isEligibleNormalProvider(provider)) return false;
      if (!ProviderJobMatcher.hasServiceAreaConfigured(provider)) return false;
      if (!ProviderJobMatcher.categoryMatches(provider, probeJob)) return false;
      return ProviderJobMatcher.locationMatches(provider, probeJob);
    }).toList(growable: false);

    if (matching.isEmpty) {
      debugPrint(
        'CUSTOMER_AVAILABILITY_NO_PROVIDER category=$categoryName city=$city district=$district',
      );
      debugPrint(
        'CUSTOMER_CATEGORY_BLOCKED_NO_PROVIDER category=$categoryName city=$city',
      );
      return const ServiceAvailabilityResult(
        available: false,
        reasonCode: ServiceAvailabilityReasonCode.noProvider,
        message: ServiceAvailabilityResult.unavailableMessage,
      );
    }

    for (final provider in matching) {
      debugPrint(
        'CUSTOMER_AVAILABILITY_MATCHED_PROVIDER uid=${provider.uid} email=${provider.email}',
      );
    }

    debugPrint(
      'CUSTOMER_CATEGORY_AVAILABLE category=$categoryName matchedProviders=${matching.length}',
    );
    return ServiceAvailabilityResult(
      available: true,
      reasonCode: ServiceAvailabilityReasonCode.available,
      matchedProviderCount: matching.length,
    );
  }

  Future<ServiceAvailabilityResult> _checkDiscoveryProviderAvailability({
    required String city,
    required String district,
    String? neighborhood,
    required String categoryName,
    required String categoryId,
    String? serviceId,
    String? serviceName,
  }) async {
    debugPrint(
      'DISCOVERY_PROVIDER_MATCH_STARTED city=$city district=$district '
      'category=$categoryName categoryId=$categoryId serviceName=$serviceName',
    );

    final categoryProbe = _coverageProbeJob(
      categoryName: categoryName,
      categoryId: categoryId,
      serviceId: serviceId,
      serviceName: serviceName,
      city: city,
      district: district,
      neighborhood: neighborhood,
    );
    final locationProbe = _coverageProbeJob(
      categoryName: categoryName,
      categoryId: categoryId,
      city: city,
      district: district,
      neighborhood: neighborhood,
    );

    final providers = await _loadApprovedProviders();
    final discoveryProviders =
        providers.where(_isEligibleDiscoveryProvider).toList(growable: false);

    var matching = discoveryProviders.where((provider) {
      if (!ProviderJobMatcher.hasServiceAreaConfigured(provider)) return false;
      if (!ProviderJobMatcher.categoryMatches(provider, categoryProbe)) return false;
      return ProviderJobMatcher.locationMatches(provider, categoryProbe);
    }).toList(growable: false);

    if (matching.isEmpty) {
      matching = discoveryProviders.where((provider) {
        if (!ProviderJobMatcher.hasServiceAreaConfigured(provider)) return false;
        return ProviderJobMatcher.locationMatches(provider, locationProbe);
      }).toList(growable: false);
    }

    if (matching.isEmpty) {
      debugPrint(
        'DISCOVERY_PROVIDER_MATCH_EMPTY city=$city district=$district',
      );
      debugPrint(
        'CUSTOMER_CATEGORY_DISCOVERY_PENDING_ASSIGNMENT category=$categoryName city=$city',
      );
      return const ServiceAvailabilityResult(
        available: true,
        reasonCode: ServiceAvailabilityReasonCode.available,
        matchedProviderCount: 0,
        matchedDiscoveryProviderCount: 0,
        requiresDiscovery: true,
      );
    }

    debugPrint('DISCOVERY_PROVIDER_MATCH_SUCCESS count=${matching.length}');
    debugPrint(
      'CUSTOMER_CATEGORY_AVAILABLE category=$categoryName discoveryProviders=${matching.length}',
    );
    return ServiceAvailabilityResult(
      available: true,
      reasonCode: ServiceAvailabilityReasonCode.available,
      matchedProviderCount: matching.length,
      matchedDiscoveryProviderCount: matching.length,
      requiresDiscovery: true,
    );
  }

  Future<ServiceAvailabilityResult?> _checkViaCallable({
    required String city,
    required String district,
    String? neighborhood,
    required String categoryId,
    required String categoryName,
    String? serviceId,
    String? serviceName,
    required bool requiresDiscovery,
  }) async {
    try {
      final callable =
          _functionsInstance.httpsCallable('checkCustomerServiceAvailability');
      final response = await callable.call<Map<String, dynamic>>({
        'city': city,
        'district': district,
        if (neighborhood != null && neighborhood.isNotEmpty) 'neighborhood': neighborhood,
        'categoryId': categoryId,
        'categoryName': categoryName,
        if (serviceId != null && serviceId.isNotEmpty) 'serviceId': serviceId,
        if (serviceName != null && serviceName.isNotEmpty) 'serviceName': serviceName,
        'requiresDiscovery': requiresDiscovery,
      });
      final rawData = response.data;
      if (rawData is! Map) {
        debugPrint(
          'CUSTOMER_AVAILABILITY_CALLABLE_FAILED invalid_response_type=${rawData.runtimeType}',
        );
        return ServiceAvailabilityResponse.callableFailed(
          requiresDiscoveryHint: requiresDiscovery,
          debugIssue: 'invalid_response_type',
        ).result;
      }
      final parsed = ServiceAvailabilityResponse.fromCallableMap(
        Map<String, dynamic>.from(rawData),
        requiresDiscoveryHint: requiresDiscovery,
      );
      debugPrint(
        'CUSTOMER_AVAILABILITY_CALLABLE_RESULT available=${parsed.result.available} '
        'reason=${parsed.result.reasonCode} matched=${parsed.result.matchedProviderCount} '
        'parseOk=${parsed.parseOk}',
      );
      return parsed.result;
    } on FirebaseFunctionsException catch (e) {
      debugPrint(
        'CUSTOMER_AVAILABILITY_CALLABLE_FAILED code=${e.code} message=${e.message}',
      );
      return ServiceAvailabilityResponse.callableFailed(
        requiresDiscoveryHint: requiresDiscovery,
        debugIssue: 'functions_${e.code}',
      ).result;
    } catch (e) {
      debugPrint('CUSTOMER_AVAILABILITY_CALLABLE_FAILED error=$e');
      return ServiceAvailabilityResponse.callableFailed(
        requiresDiscoveryHint: requiresDiscovery,
        debugIssue: 'unexpected_${e.runtimeType}',
      ).result;
    }
  }

  bool _isEligibleNormalProvider(UserModel provider) {
    if (UserModel.parseBool(provider.isDiscoveryProvider) == true) return false;
    if (provider.providerStatus != 'approved') return false;
    if (!provider.isApprovedProvider) return false;
    if (!provider.documentsApproved) return false;
    if (!provider.isProviderActive) return false;
    if (provider.needsInterviewApproval) return false;
    return true;
  }

  bool _isEligibleDiscoveryProvider(UserModel provider) {
    if (!_isEligibleNormalProvider(provider)) return false;
    if (ProviderPermissionResolver.canProposeDiscovery(provider)) return true;
    if (provider.roles?.any((role) => _normalizeRole(role) == 'discovery') == true) {
      return true;
    }
    return false;
  }

  String _normalizeRole(String role) => role.trim().toLowerCase();

  Future<List<UserModel>> _loadApprovedProviders() async {
    final snap = await _firestoreInstance
        .collection('users')
        .where('providerStatus', isEqualTo: 'approved')
        .where('isProviderApproved', isEqualTo: true)
        .limit(500)
        .get();

    return snap.docs
        .map((doc) => UserModel.fromMap({...doc.data(), 'uid': doc.id}))
        .where((provider) => provider.isApprovedProvider)
        .toList();
  }

  JobCard _coverageProbeJob({
    required String categoryName,
    required String city,
    required String district,
    String? neighborhood,
    String? categoryId,
    String? serviceId,
    String? serviceName,
  }) {
    return JobCard(
      id: 'coverage-probe',
      customerId: 'coverage-probe',
      title: categoryName,
      description: 'coverage probe',
      category: categoryName,
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      serviceType: serviceName ?? categoryName,
      city: city,
      district: district,
      neighborhood: neighborhood,
      location: JobCard.formatJobLocationParts(
        city: city,
        district: district,
        neighborhood: neighborhood,
      ),
      firestoreStatus: 'waiting_offers',
      offerStatus: JobOfferStatus.waitingOffers,
      createdAt: DateTime.now(),
    );
  }
  /// Central entry used by customer category cards, intake, and job create.
  Future<ServiceAvailabilityResult> checkCustomerServiceAvailability({
    required String city,
    required String district,
    String? neighborhood,
    required String categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    bool requiresDiscovery = false,
  }) {
    return checkServiceAvailability(
      city: city,
      district: district,
      neighborhood: neighborhood,
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
      serviceName: serviceName,
      requiresDiscovery: requiresDiscovery,
    );
  }
}

/// Backward-compatible alias used by older call sites.
typedef ServiceCoverageService = ServiceAvailabilityService;

class JobAvailabilityResult {
  const JobAvailabilityResult({
    required this.available,
    this.approvedProviderCount = 0,
    this.message,
  });

  final bool available;
  final int approvedProviderCount;
  final String? message;

  static const unavailableMessage = ServiceAvailabilityResult.unavailableMessage;
  static const discoveryUnavailableMessage =
      ServiceAvailabilityResult.discoveryUnavailableMessage;

  factory JobAvailabilityResult.fromServiceAvailability(
    ServiceAvailabilityResult result,
  ) {
    return JobAvailabilityResult(
      available: result.available,
      approvedProviderCount: result.matchedProviderCount,
      message: result.message,
    );
  }
}

extension ServiceAvailabilityServiceLegacy on ServiceAvailabilityService {
  Future<JobAvailabilityResult> checkJobAvailability({
    required String city,
    required String district,
    required String? neighborhood,
    required String categoryName,
    bool requiresDiscovery = false,
    String? categoryId,
    String? serviceName,
  }) async {
    final result = await checkServiceAvailability(
      city: city,
      district: district,
      neighborhood: neighborhood,
      categoryId: categoryId ?? categoryName,
      categoryName: categoryName,
      serviceName: serviceName,
      requiresDiscovery: requiresDiscovery,
    );
    return JobAvailabilityResult.fromServiceAvailability(result);
  }
}
