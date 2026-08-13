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

  /// Admin/CRM: içerik + sınav soruları dahil tam kurs listesi.
  Future<List<Map<String, dynamic>>> listCoursesForAdmin() async {
    final result = await _functions
        .httpsCallable('listAcademyCoursesForAdmin')
        .call();
    final data = Map<String, dynamic>.from(result.data as Map);
    return List<Map<String, dynamic>>.from(data['courses'] as List? ?? const []);
  }

  /// Admin/CRM: yeni eğitim oluşturur (başlık, açıklama, modüller, sorular).
  Future<Map<String, dynamic>> createCourse(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('createAcademyCourse')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Admin/CRM: mevcut eğitimi düzenler veya isActive:false ile arşivler.
  Future<Map<String, dynamic>> updateCourse(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('updateAcademyCourse')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// CRM: bir ustaya belirli bir kurs için manuel sertifika verir
  /// (yetki: academy.certifications.manage).
  Future<Map<String, dynamic>> issueProviderCertification({
    required String providerId,
    required String courseId,
    int score = 100,
    String? competency,
    String environment = 'sandbox',
    String? testRunId,
  }) async {
    final result = await _functions
        .httpsCallable('issueProviderCertification')
        .call({
          'providerId': providerId,
          'courseId': courseId,
          'score': score,
          if (competency != null) 'competency': competency,
          'environment': environment,
          if (testRunId != null) 'testRunId': testRunId,
        });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// CRM: aktif bir sertifikayı gerekçeyle iptal eder
  /// (yetki: academy.certifications.manage).
  Future<Map<String, dynamic>> revokeProviderCertification({
    required String certificationId,
    required String reason,
  }) async {
    final result = await _functions
        .httpsCallable('revokeProviderCertification')
        .call({'certificationId': certificationId, 'reason': reason});
    return Map<String, dynamic>.from(result.data as Map);
  }
}
