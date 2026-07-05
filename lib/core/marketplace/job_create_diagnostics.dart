import 'package:flutter/foundation.dart';

/// Debug logging for customer job creation flows (normal + emergency).
class JobCreateDiagnostics {
  JobCreateDiagnostics._();

  static void logSubmit({
    required String flow,
    required String? customerId,
    required String? category,
    required String? city,
    required String? district,
    required String? neighborhood,
    required bool hasFullAddress,
    required int mediaCount,
  }) {
    debugPrint('[$flow] category=$category');
    debugPrint('[$flow] city=$city district=$district neighborhood=$neighborhood');
    debugPrint('[$flow] fullAddressExists=$hasFullAddress');
    debugPrint('[$flow] mediaCount=$mediaCount');
    debugPrint('[$flow] customerId=$customerId');
  }

  static void logPayloadKeys({
    required String flow,
    required String jobId,
    required Iterable<String> keys,
    required bool splitPrivacy,
  }) {
    debugPrint('[$flow] jobId=$jobId splitPrivacy=$splitPrivacy');
    debugPrint('[$flow] payloadKeys=${keys.toList()}');
  }

  static void logFailure({
    required String flow,
    required Object error,
    StackTrace? stack,
  }) {
    debugPrint('[$flow] ERROR=$error');
    if (stack != null) {
      debugPrint('[$flow] STACK=$stack');
    }
  }
}
