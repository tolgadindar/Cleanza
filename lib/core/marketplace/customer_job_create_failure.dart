import 'package:cloud_functions/cloud_functions.dart';

import '../errors/safe_user_error.dart';
import '../super_test/super_test_job_create_session.dart';

/// Structured failure from [createCustomerJobRequest] callable.
///
/// User-facing text must never include UID, email, address, payload, or
/// Firebase internals. Restricted diagnostics belong in [developerSummary]
/// / debugPrint only.
class CustomerJobCreateFailure implements Exception {
  const CustomerJobCreateFailure({
    required this.userMessage,
    required this.methodName,
    required this.functionName,
    required this.region,
    required this.functionCalled,
    this.reasonCode,
    this.firebaseCode,
    this.firebaseMessage,
    this.payloadKeys = const [],
    this.debugDetails,
    this.location,
    this.category,
    this.service,
    this.authUid,
    this.authEmail,
    this.userType,
    this.roles,
  });

  final String userMessage;
  final String methodName;
  final String functionName;
  final String region;
  final bool functionCalled;
  final String? reasonCode;
  final String? firebaseCode;
  final String? firebaseMessage;
  final List<String> payloadKeys;
  final Map<String, dynamic>? debugDetails;
  final Map<String, String?>? location;
  final Map<String, String?>? category;
  final Map<String, String?>? service;
  final String? authUid;
  final String? authEmail;
  final String? userType;
  final List<String>? roles;

  /// Never show technical dumps in normal UI (including localhost / test).
  @Deprecated('Use userMessage for UI; developerSummary for logs only')
  bool get showTechnicalDetails => false;

  /// Safe Turkish message for SnackBars and banners.
  String displayMessage({bool includeTechnical = false}) {
    // includeTechnical is ignored for user surfaces — keep API stable.
    return userMessage;
  }

  /// Restricted developer log line (no UID/email/full address/payload values).
  String get developerSummary {
    final buffer = StringBuffer();
    buffer.write('reasonCode=${reasonCode ?? 'unknown'}');
    if (firebaseCode != null) buffer.write(' firebaseCode=$firebaseCode');
    buffer.write(' stage=$methodName');
    final redactedRun = _redactedRunComparison(debugDetails);
    if (redactedRun != null) buffer.write(' $redactedRun');
    return buffer.toString();
  }

  @override
  String toString() => userMessage;

  static CustomerJobCreateFailure fromFunctionsException({
    required FirebaseFunctionsException error,
    required String methodName,
    required String functionName,
    required String region,
    required List<String> payloadKeys,
    Map<String, String?>? location,
    Map<String, String?>? category,
    Map<String, String?>? service,
    String? authUid,
    String? authEmail,
    String? userType,
    List<String>? roles,
  }) {
    Map<String, dynamic>? details;
    final rawDetails = error.details;
    if (rawDetails is Map) {
      details = Map<String, dynamic>.from(rawDetails);
    }

    final reasonCode = details?['reasonCode']?.toString();
    final detailsMessage = details?['message']?.toString().trim();
    final debug = details?['debug'];
    Map<String, dynamic>? debugMap;
    if (debug is Map) {
      debugMap = _sanitizeDebugMap(Map<String, dynamic>.from(debug));
    }

    final normalizedCode = error.code.replaceFirst('functions/', '');
    final userMessage = resolveUserMessage(
      code: normalizedCode,
      message: detailsMessage?.isNotEmpty == true
          ? detailsMessage!
          : (error.message ?? ''),
      reasonCode: reasonCode,
    );

    return CustomerJobCreateFailure(
      userMessage: userMessage,
      methodName: methodName,
      functionName: functionName,
      region: region,
      functionCalled: true,
      reasonCode: reasonCode,
      firebaseCode: normalizedCode,
      firebaseMessage: error.message,
      payloadKeys: payloadKeys,
      debugDetails: debugMap,
      location: location,
      category: category,
      service: service,
      authUid: authUid,
      authEmail: authEmail,
      userType: userType,
      roles: roles,
    );
  }

  static String resolveUserMessage({
    required String code,
    required String message,
    String? reasonCode,
  }) {
    switch (reasonCode) {
      case 'super_test_run_mismatch':
      case 'super_test_run_missing':
      case 'action_not_current':
        return SafeUserError.fromReasonCode(reasonCode).messageTr;
      case 'super_test_actor_mismatch':
        return SuperTestJobCreateSessionResolver.actorMismatchMessage;
      case 'super_test_boundary':
        return 'Bu işlem yalnızca Super Test hesabı ile yapılabilir.';
      case 'no_provider':
      case 'no_discovery_provider':
        return message.trim().isNotEmpty
            ? message.trim()
            : 'Bu bölgede bu hizmet için henüz aktif ustamız bulunmamaktadır.';
      case 'missing_customer_profile':
        return message.trim().isNotEmpty
            ? message.trim()
            : 'Bu işlem için müşteri hesabı gerekir.';
      case 'missing_location':
      case 'missing_category':
        return message.trim().isNotEmpty
            ? message.trim()
            : SafeUserError.generalRequestFailure;
      case 'market_closed':
      case 'market_location_denied':
        return message.trim().isNotEmpty
            ? message.trim()
            : 'Cleanza henüz bu bölgede hizmet vermiyor.';
      case 'max_open_customer_jobs':
        // The backend sends resource-exhausted for the open-job cap as well.
        // Showing the generic "Çok fazla istek" text hid the real reason (and
        // the fix: finish or cancel an existing request) — production incident
        // 2026-10-03, an account with 17 open requests could not create more.
        return message.trim().isNotEmpty
            ? message.trim()
            : 'En fazla 10 aktif iş talebiniz olabilir. Mevcut işlerinizden '
                  'birini tamamlayın veya iptal edin.';
      case 'rate_limit_exceeded':
        return 'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.';
    }

    if (code == 'unauthenticated') {
      return SafeUserError.unauthenticatedMessage();
    }
    if (code == 'resource-exhausted') {
      return 'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.';
    }
    if (code == 'not-found') {
      return SafeUserError.generalRequestFailure;
    }

    final trimmed = message.trim();
    if (trimmed.isNotEmpty &&
        !_looksLikeSensitiveOrInternal(trimmed) &&
        (code == 'failed-precondition' || code == 'invalid-argument')) {
      return trimmed;
    }
    return SafeUserError.generalRequestFailure;
  }

  static bool _looksLikeSensitiveOrInternal(String text) {
    final lower = text.toLowerCase();
    return lower.contains('uid=') ||
        lower.contains('email=') ||
        lower.contains('payload') ||
        lower.contains('actorKey'.toLowerCase()) ||
        lower.contains('testrunid') ||
        lower.contains('us-central') ||
        lower.contains('createcustomerjobrequest') ||
        lower.contains('stack') ||
        lower.contains('teknik');
  }

  static Map<String, dynamic> _sanitizeDebugMap(Map<String, dynamic> raw) {
    final out = <String, dynamic>{};
    for (final entry in raw.entries) {
      final key = entry.key;
      final lower = key.toLowerCase();
      if (lower.contains('uid') ||
          lower.contains('email') ||
          lower.contains('address') ||
          lower.contains('phone') ||
          lower.contains('payload') ||
          lower.contains('roles')) {
        continue;
      }
      if (lower.contains('run') || lower.contains('testrun')) {
        out[key] = _redactId(entry.value?.toString());
        continue;
      }
      out[key] = entry.value;
    }
    return out;
  }

  static String? _redactedRunComparison(Map<String, dynamic>? debug) {
    if (debug == null || debug.isEmpty) return null;
    final submitted = debug['submittedTestRunId'] ?? debug['inputTestRunId'];
    final active = debug['activeSuperTestRunId'] ?? debug['activeRunId'];
    if (submitted == null && active == null) return null;
    return 'runCompare submitted=${_redactId(submitted?.toString())} '
        'active=${_redactId(active?.toString())}';
  }

  static String _redactId(String? value) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return 'empty';
    if (v.length <= 8) return '***';
    return '${v.substring(0, 4)}…${v.substring(v.length - 4)}';
  }
}
