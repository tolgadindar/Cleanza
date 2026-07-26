import 'package:cloud_functions/cloud_functions.dart';

class AcademyService {
  AcademyService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> listAcademyCourses({
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('listAcademyCourses').call({
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getAcademyCourse({
    required String courseId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions.httpsCallable('getAcademyCourse').call({
      'courseId': courseId,
      'environment': environment,
      if (testRunId != null) 'testRunId': testRunId,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> enrollProviderInCourse(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('enrollProviderInCourse')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitAcademyAssessment(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitAcademyAssessment')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> getProviderAcademyStatus({
    String? providerId,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('getProviderAcademyStatus')
        .call({
          if (providerId != null) 'providerId': providerId,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }
}
