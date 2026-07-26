import 'package:cloud_functions/cloud_functions.dart';

class PricingService {
  PricingService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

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

  Future<Map<String, dynamic>> recordVerifiedPriceObservation(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('recordVerifiedPriceObservation')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }
}
