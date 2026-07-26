import 'package:cloud_functions/cloud_functions.dart';

class DisputeService {
  DisputeService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> getJobWarrantyStatus({
    required String jobId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getJobWarrantyStatus').call({
      'jobId': jobId,
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitWarrantyClaim(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitWarrantyClaim')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitDamageReport(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitDamageReport')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> listDisputeCases({
    required String queue,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('listDisputeCases').call({
      'queue': queue,
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getDisputeCase({
    required String disputeId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getDisputeCase').call({
      'disputeId': disputeId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> updateDisputeStatus(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('updateDisputeStatus')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> makeDisputeDecision(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('makeDisputeDecision')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> applyProviderReleaseHold(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('applyProviderReleaseHold')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> removeProviderReleaseHold(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('removeProviderReleaseHold')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> createCorrectionJob(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('createCorrectionJob')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> scheduleCorrectionJob(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('scheduleCorrectionJob')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> approveDisputeRefund(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('approveDisputeRefund')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getCustomerDisputeProjection({
    required String disputeId,
  }) async {
    final result = await _functions
        .httpsCallable('getCustomerDisputeProjection')
        .call({'disputeId': disputeId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getProviderDisputeProjection({
    required String disputeId,
  }) async {
    final result = await _functions
        .httpsCallable('getProviderDisputeProjection')
        .call({'disputeId': disputeId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminDisputeOverview({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminDisputeOverview')
        .call({
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }
}
