import 'package:cloud_functions/cloud_functions.dart';

class ProviderTrustService {
  ProviderTrustService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> getProviderTrustProfile({
    required String providerId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getProviderTrustProfile')
        .call({
          'providerId': providerId,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminProviderQualityQueue({
    required String view,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminProviderQualityQueue')
        .call({
          'view': view,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminProviderQualityDetail({
    required String providerId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminProviderQualityDetail')
        .call({
          'providerId': providerId,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> applyProviderQualityAction(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('applyProviderQualityAction')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<List<String>> getCustomerProviderTrustBadges(String providerId) async {
    final result = await _functions
        .httpsCallable('getCustomerProviderTrustBadges')
        .call({'providerId': providerId});
    final data = Map<String, dynamic>.from(result.data as Map);
    return List<String>.from(data['badges'] as List? ?? const []);
  }
}
