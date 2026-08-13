import 'package:cloud_functions/cloud_functions.dart';

import '../core/crm/provider_map_data.dart';

class AdminOperationsService {
  AdminOperationsService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<List<Map<String, dynamic>>> search({
    required String query,
    required String environment,
    String entityType = 'all',
  }) async {
    final response = await _functions.httpsCallable('adminGlobalSearch').call({
      'query': query,
      'environment': environment,
      if (entityType != 'all') 'entityType': entityType,
    });
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['results'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<List<Map<String, dynamic>>> listApprovedProviders({
    required String environment,
    int limit = 100,
  }) async {
    final response = await _functions
        .httpsCallable('listAdminApprovedProviders')
        .call({'environment': environment, 'limit': limit});
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['providers'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<List<Map<String, dynamic>>> listCustomers({
    required String environment,
    int limit = 100,
  }) async {
    final response = await _functions.httpsCallable('listAdminCustomers').call({
      'environment': environment,
      'limit': limit,
    });
    final data = Map<String, dynamic>.from(response.data as Map);
    return (data['customers'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  Future<AdminProviderMapResult> providerMap({
    required String environment,
    required String testRunId,
    String? city,
    String? district,
    String? neighborhood,
    String? category,
    bool availableOnly = false,
    bool emergencyOnly = false,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminProviderMap')
        .call({
          'environment': environment,
          if (testRunId.isNotEmpty) 'testRunId': testRunId,
          if (city?.isNotEmpty == true) 'city': city,
          if (district?.isNotEmpty == true) 'district': district,
          if (neighborhood?.isNotEmpty == true) 'neighborhood': neighborhood,
          if (category?.isNotEmpty == true) 'category': category,
          'availableOnly': availableOnly,
          'emergencyOnly': emergencyOnly,
          'limit': 100,
        });
    return AdminProviderMapResult.fromMap(
      Map<String, dynamic>.from(response.data as Map),
    );
  }

  Future<Map<String, dynamic>> emergencyCandidates({
    required String jobId,
    required String testRunId,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminEmergencyCandidates')
        .call({
          'jobId': jobId,
          'testRunId': testRunId,
          'environment': 'sandbox',
        });
    final data = Map<String, dynamic>.from(response.data as Map);
    if (data['bounded'] != true) {
      throw StateError('Acil sevk sorgusu sınırlandırılamadı.');
    }
    return {
      'candidates': (data['candidates'] as List? ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList(),
      'exclusions': (data['exclusions'] as List? ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList(),
    };
  }

  Future<void> sendEmergencyInvitation({
    required String jobId,
    required String providerId,
    required String testRunId,
    required double approximateDistanceKm,
  }) async {
    await _functions.httpsCallable('sendAdminEmergencyInvitation').call({
      'jobId': jobId,
      'providerId': providerId,
      'testRunId': testRunId,
      'environment': 'sandbox',
      'approximateDistanceKm': approximateDistanceKm,
      'reason': 'Phase 13 izole acil operasyon sevki',
    });
  }

  Future<Map<String, dynamic>> operationalLocation({
    required String jobId,
    required String testRunId,
  }) async {
    final response = await _functions
        .httpsCallable('getAdminOperationalLocation')
        .call({
          'jobId': jobId,
          'testRunId': testRunId,
          'environment': 'sandbox',
          'reason': 'Phase 13 izole operasyon konumu incelemesi',
        });
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<void> correctCustomerIdentity({
    required String customerId,
    required String firstName,
    required String lastName,
    required String reason,
    required String testRunId,
  }) async {
    await _functions.httpsCallable('correctAdminCustomerIdentity').call({
      'customerId': customerId,
      'firstName': firstName,
      'lastName': lastName,
      'reason': reason,
      'environment': 'sandbox',
      'testRunId': testRunId,
    });
  }
}
