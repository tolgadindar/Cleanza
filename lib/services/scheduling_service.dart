import 'package:cloud_functions/cloud_functions.dart';

class SchedulingService {
  SchedulingService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> getProviderCalendar({
    String? providerId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getProviderCalendar').call({
      if (providerId != null) 'providerId': providerId,
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> updateProviderAvailability(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('updateProviderAvailability')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getProviderCapacity({
    required String providerId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getProviderCapacity').call({
      'providerId': providerId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAdminScheduleOverview({
    String view = 'daily',
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getAdminScheduleOverview')
        .call({
          'view': view,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> assignScheduledProvider(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('assignScheduledProvider')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> activateBackupProvider(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('activateBackupProvider')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> rescheduleJob(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('rescheduleJob')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getBackupProviderCandidates({
    required String jobId,
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getBackupProviderCandidates')
        .call({'jobId': jobId, if (testRunId != null) 'testRunId': testRunId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getCustomerAppointment({
    required String jobId,
  }) async {
    final result = await _functions
        .httpsCallable('getCustomerAppointment')
        .call({'jobId': jobId});
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Customer self-service "usta gelmedi" — without [activateSlot] this only
  /// lists backup candidates (read-only); with it, activates that backup.
  Future<Map<String, dynamic>> reportProviderNoShow({
    required String jobId,
    String? activateSlot,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('reportProviderNoShow').call({
      'jobId': jobId,
      if (activateSlot != null) 'activateSlot': activateSlot,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Provider's dispute right against a "gelmedi" (no-show) report filed
  /// against them — attaches a statement, never deletes the report.
  Future<Map<String, dynamic>> disputeProviderNoShowReport({
    required String reportId,
    required String statement,
  }) async {
    final result = await _functions
        .httpsCallable('disputeProviderNoShowReport')
        .call({'reportId': reportId, 'statement': statement});
    return Map<String, dynamic>.from(result.data as Map);
  }
}
