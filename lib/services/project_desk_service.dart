import 'package:cloud_functions/cloud_functions.dart';

class ProjectDeskService {
  ProjectDeskService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> listQueue({
    required String queue,
    String environment = 'sandbox',
    String? testRunId,
    int limit = 25,
  }) async {
    final result = await _functions.httpsCallable('listProjectDeskQueue').call({
      'queue': queue,
      'environment': environment,
      'limit': limit,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getCard({
    required String jobId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getProjectDeskCard').call({
      'jobId': jobId,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> assignAdvisor({
    required String jobId,
    required String advisorId,
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('assignStrategicFieldAdvisor')
        .call({
          'jobId': jobId,
          'advisorId': advisorId,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitRecommendation(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitAdvisorRecommendation')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> decideCase(Map<String, dynamic> payload) async {
    final result = await _functions
        .httpsCallable('decideProjectDeskCase')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> proposeStagedPayment(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('proposeProjectStagedPaymentPlan')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> publishJob({
    required String jobId,
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('publishProjectDeskJob').call(
      {'jobId': jobId, if (testRunId != null) 'testRunId': testRunId},
    );
    return Map<String, dynamic>.from(result.data as Map);
  }
}
