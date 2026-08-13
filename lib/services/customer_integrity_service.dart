import 'package:cloud_functions/cloud_functions.dart';

/// Phase 20 P1 — Customer integrity callables (estimates, addresses, messaging, search).
class CustomerIntegrityService {
  CustomerIntegrityService({FirebaseFunctions? functions})
    : _functions =
          functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFunctions _functions;

  Future<String> savePriceEstimate({
    required Map<String, dynamic> estimate,
    required Map<String, dynamic> input,
    String? estimateId,
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('saveCustomerPriceEstimate')
        .call({
          'estimate': estimate,
          'input': input,
          if (estimateId != null) 'estimateId': estimateId,
          'environment': 'sandbox',
          if (testRunId != null) 'testRunId': testRunId,
        });
    final data = Map<String, dynamic>.from(result.data as Map);
    return data['estimateId']?.toString() ?? '';
  }

  Future<List<Map<String, dynamic>>> listPriceEstimates({
    int limit = 20,
  }) async {
    final result = await _functions
        .httpsCallable('listCustomerPriceEstimates')
        .call({'limit': limit});
    final data = Map<String, dynamic>.from(result.data as Map);
    final list = data['estimates'];
    if (list is! List) return [];
    return list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  Future<Map<String, dynamic>> getPriceEstimate(String estimateId) async {
    final result = await _functions
        .httpsCallable('getCustomerPriceEstimateRecord')
        .call({'estimateId': estimateId});
    final data = Map<String, dynamic>.from(result.data as Map);
    return Map<String, dynamic>.from(data['estimate'] as Map);
  }

  Future<Map<String, dynamic>> listSavedAddresses() async {
    final result = await _functions
        .httpsCallable('listCustomerSavedAddresses')
        .call();
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> upsertSavedAddress({
    required Map<String, dynamic> address,
    String? addressId,
  }) async {
    final result = await _functions
        .httpsCallable('upsertCustomerSavedAddress')
        .call({
          'address': address,
          if (addressId != null) 'addressId': addressId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> archiveSavedAddress(String addressId) async {
    final result = await _functions
        .httpsCallable('archiveCustomerSavedAddress')
        .call({'addressId': addressId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> searchProviders({
    String query = '',
    String? city,
    String? district,
    String? cursor,
  }) async {
    final result = await _functions
        .httpsCallable('searchMarketplaceProviders')
        .call({
          'query': query,
          if (city != null) 'city': city,
          if (district != null) 'district': district,
          if (cursor != null) 'cursor': cursor,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<String> reportMessage({
    required String messageId,
    required String reason,
    String severity = 'medium',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('reportPlatformMessage')
        .call({
          'messageId': messageId,
          'reason': reason,
          'severity': severity,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(
          result.data as Map,
        )['reportId']?.toString() ??
        '';
  }

  Future<void> blockParticipant(String blockedUserId) async {
    await _functions.httpsCallable('blockPlatformParticipant').call({
      'blockedUserId': blockedUserId,
    });
  }

  Future<int> getUnreadCount() async {
    final result = await _functions
        .httpsCallable('getPlatformUnreadCount')
        .call();
    final data = Map<String, dynamic>.from(result.data as Map);
    return (data['totalUnread'] as num?)?.toInt() ?? 0;
  }
}
