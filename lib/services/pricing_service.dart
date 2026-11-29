import 'package:cloud_functions/cloud_functions.dart';

class PricingService {
  PricingService({FirebaseFunctions? functions})
    : _functions =
          functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> getCustomerPriceEstimate(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('getCustomerPriceEstimate')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getProviderPriceGuidance(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('getProviderPriceGuidance')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminPriceSegments({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getAdminPriceSegments').call(
      {
        'environment': environment,
        if (testRunId != null) 'testRunId': testRunId,
      },
    );
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminGrowthOverview({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminGrowthOverview')
        .call({
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// CRM "Dönüşüm Analizi" tab — GA4 + Meta Ads read-only snapshot.
  Future<Map<String, dynamic>> getGrowthDashboardSnapshot({
    int days = 7,
  }) async {
    final result = await _functions
        .httpsCallable('getGrowthDashboardSnapshot')
        .call({'days': days});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getFixedPriceCandidates({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getFixedPriceCandidates')
        .call({
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> createCampaign(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('createCampaign')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> approveCampaign({
    required String campaignId,
    required String reason,
  }) async {
    final result = await _functions.httpsCallable('approveCampaign').call({
      'campaignId': campaignId,
      'reason': reason,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> recordVerifiedPriceObservation(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('recordVerifiedPriceObservation')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> updateCampaign(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('updateCampaign')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminPriceSegmentDetail({
    required String segmentId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminPriceSegmentDetail')
        .call({
          'segmentId': segmentId,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> reviewPriceOutlier({
    required String observationId,
    required String action,
    required String reason,
  }) async {
    final result = await _functions.httpsCallable('reviewPriceOutlier').call({
      'observationId': observationId,
      'action': action,
      'reason': reason,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> approveFixedPricePilot({
    required String candidateId,
    required String reason,
    required int customerPriceMinor,
    required int providerNetMinor,
  }) async {
    final result = await _functions
        .httpsCallable('approveFixedPricePilot')
        .call({
          'candidateId': candidateId,
          'reason': reason,
          'customerPriceMinor': customerPriceMinor,
          'providerNetMinor': providerNetMinor,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> pauseFixedPricePackage({
    required String packageId,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('pauseFixedPricePackage')
        .call({'packageId': packageId, 'reason': reason});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Kullanıcının kendi referans kodunu üretir/döndürür (idempotent).
  Future<Map<String, dynamic>> createReferralCode({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('createReferralCode').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Başka birinin referans kodunun geçerli olup olmadığını doğrular.
  Future<Map<String, dynamic>> validateReferralCode(String code) async {
    final result = await _functions.httpsCallable('validateReferralCode').call({
      'code': code,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }
}
