/// Safe user-facing error boundary (Law 18).
///
/// Maps machine reason codes to Turkish copy without exposing UID, email,
/// address, payloads, function names, or stack traces.
class SafeUserError {
  const SafeUserError({
    required this.key,
    required this.messageTr,
    this.retryable = true,
    this.nextUserActionTr,
  });

  final String key;
  final String messageTr;
  final bool retryable;
  final String? nextUserActionTr;

  static const String generalRequestFailure =
      'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static const String generalActionFailure =
      'İşlem tamamlanamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static const String paymentFailure =
      'Ödeme tamamlanamadı. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static const String offerAcceptFailure =
      'Teklif kabul edilemedi. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static const String operatorSelectFailure =
      'Operatör seçilemedi. Bilgileriniz korundu; lütfen tekrar deneyin.';

  static SafeUserError fromReasonCode(String? reasonCode) {
    switch (reasonCode) {
      case 'super_test_run_missing':
        return const SafeUserError(
          key: 'super_test_run_missing',
          messageTr:
              'Aktif Super Test oturumu hazırlanamadı. Form bilgileriniz korundu.',
          nextUserActionTr:
              'Super Test’i yeniden başlatın veya tekrar deneyin.',
        );
      case 'super_test_run_mismatch':
        return const SafeUserError(
          key: 'super_test_run_mismatch',
          messageTr:
              'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.',
        );
      case 'action_not_current':
        return const SafeUserError(
          key: 'action_not_current',
          messageTr:
              'Bu adım henüz kullanılamıyor. Önce mevcut adımı tamamlayın.',
          retryable: false,
        );
      case 'permission-denied':
      case 'permission_denied':
        return const SafeUserError(
          key: 'permission_denied',
          messageTr: 'Bu işlem için yetkiniz bulunmuyor.',
          retryable: false,
        );
      case 'failed-precondition':
      case 'invalid_state_transition':
        return const SafeUserError(
          key: 'invalid_state_transition',
          messageTr: 'Bu işlem mevcut iş durumunda yapılamaz.',
          retryable: false,
        );
      default:
        return const SafeUserError(
          key: 'general_request_failure',
          messageTr: generalRequestFailure,
        );
    }
  }

  /// Maps any thrown object to safe Turkish copy (Law 18).
  /// Never returns [Object.toString], stack traces, or payload text.
  static String messageFor(
    Object? error, {
    String fallback = generalActionFailure,
  }) {
    if (error == null) return fallback;
    try {
      final dynamic e = error;
      final code = e.code?.toString();
      if (code != null && code.isNotEmpty) {
        final mapped = fromReasonCode(code);
        if (mapped.key != 'general_request_failure') {
          return mapped.messageTr;
        }
      }
      final details = e.details;
      if (details is Map) {
        final reason =
            details['reasonCode']?.toString() ?? details['reason']?.toString();
        if (reason != null && reason.isNotEmpty) {
          final mapped = fromReasonCode(reason);
          if (mapped.key != 'general_request_failure') {
            return mapped.messageTr;
          }
        }
      }
    } catch (_) {
      // Fall through to generic copy.
    }
    return fallback;
  }
}
