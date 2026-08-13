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

  Future<Map<String, dynamic>> completeCorrectionJob(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('completeCorrectionJob')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Customer approves the finished job's quality — moves job to otp_pending.
  Future<Map<String, dynamic>> approveJobQualityReview({
    required String jobId,
  }) async {
    final result = await _functions
        .httpsCallable('approveJobQualityReview')
        .call({'jobId': jobId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Customer rejects the finished job and asks the provider to fix it —
  /// moves job to correction_required.
  Future<Map<String, dynamic>> requestJobCorrection({
    required String jobId,
    required String reason,
    List<String>? requiredItems,
  }) async {
    final result = await _functions.httpsCallable('requestJobCorrection').call({
      'jobId': jobId,
      'reason': reason,
      if (requiredItems != null) 'requiredItems': requiredItems,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Provider resubmits evidence after a customer-requested correction —
  /// moves job to correction_resubmitted (awaiting customer re-review).
  Future<Map<String, dynamic>> submitJobCorrection({
    required String jobId,
    String? correctionId,
    String? notes,
  }) async {
    final result = await _functions.httpsCallable('submitJobCorrection').call({
      'jobId': jobId,
      if (correctionId != null) 'correctionId': correctionId,
      if (notes != null) 'notes': notes,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> requestDisputeRefund(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('requestDisputeRefund')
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

  Future<Map<String, dynamic>> addDisputeEvidence(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('addDisputeEvidence')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitDisputeStatement(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitDisputeStatement')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> appealDisputeDecision(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('appealDisputeDecision')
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
