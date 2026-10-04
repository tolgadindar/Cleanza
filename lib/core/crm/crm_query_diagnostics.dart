import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_core/firebase_core.dart';

/// Classifies CRM query failures into safe, user-facing Turkish states.
class CrmQueryDiagnostics {
  const CrmQueryDiagnostics({
    required this.category,
    required this.title,
    required this.message,
    required this.canRetry,
  });

  final String category;
  final String title;
  final String message;
  final bool canRetry;

  static CrmQueryDiagnostics fromError(Object error, {String? queryName}) {
    final label = queryName ?? 'Sorgu';
    if (error is FirebaseFunctionsException) {
      switch (error.code) {
        case 'unauthenticated':
          // Admin callables run with enforceAppCheck: true — this code
          // means the App Check attestation token was missing/invalid at
          // request time (e.g. a slow network delaying the Play
          // Integrity/DeviceCheck round trip right after app start), not a
          // signed-out session or a broken backend. It self-resolves once
          // the token refreshes, so retry is the correct next step.
          return CrmQueryDiagnostics(
            category: 'app_check_rejected',
            title: label,
            message:
                'Güvenlik doğrulaması tamamlanamadı. Ağ bağlantınızı kontrol edip tekrar deneyin.',
            canRetry: true,
          );
        case 'permission-denied':
          return CrmQueryDiagnostics(
            category: 'permission_denied',
            title: label,
            message: 'Bu alan için yetkiniz yok veya oturum süresi doldu.',
            canRetry: false,
          );
        case 'failed-precondition':
          final details = '${error.message ?? ''}'.toLowerCase();
          if (details.contains('index')) {
            return CrmQueryDiagnostics(
              category: 'missing_index',
              title: label,
              message:
                  'Veri dizini henüz hazır değil. Lütfen kısa süre sonra tekrar deneyin.',
              canRetry: true,
            );
          }
          return CrmQueryDiagnostics(
            category: 'precondition',
            title: label,
            message: 'İşlem önkoşulları sağlanamadı. Lütfen tekrar deneyin.',
            canRetry: true,
          );
        case 'invalid-argument':
          return CrmQueryDiagnostics(
            category: 'invalid_argument',
            title: label,
            message:
                'Arama kriterleri geçersiz. Lütfen girdinizi kontrol edin.',
            canRetry: false,
          );
        case 'not-found':
          return CrmQueryDiagnostics(
            category: 'not_found',
            title: label,
            message: 'İstenen kayıt bulunamadı.',
            canRetry: false,
          );
        case 'unavailable':
          return CrmQueryDiagnostics(
            category: 'backend_unavailable',
            title: label,
            message:
                'Sunucu geçici olarak yanıt vermiyor. Lütfen tekrar deneyin.',
            canRetry: true,
          );
        default:
          return CrmQueryDiagnostics(
            category: 'backend_failure',
            title: label,
            message: 'Sunucu yanıtı alınamadı. Lütfen tekrar deneyin.',
            canRetry: true,
          );
      }
    }

    final text = error.toString().toLowerCase();
    if (text.contains('permission-denied') ||
        text.contains('permission denied')) {
      return CrmQueryDiagnostics(
        category: 'permission_denied',
        title: label,
        message: 'Bu alan için yetkiniz yok.',
        canRetry: false,
      );
    }
    if (text.contains('failed-precondition') ||
        text.contains('requires an index')) {
      return CrmQueryDiagnostics(
        category: 'missing_index',
        title: label,
        message:
            'Veri dizini henüz hazır değil. Lütfen kısa süre sonra tekrar deneyin.',
        canRetry: true,
      );
    }
    if (error is FirebaseException && error.code == 'permission-denied') {
      return CrmQueryDiagnostics(
        category: 'permission_denied',
        title: label,
        message:
            'Firestore erişimi reddedildi. Personel yetkilerinizi kontrol edin.',
        canRetry: false,
      );
    }
    return CrmQueryDiagnostics(
      category: 'unknown',
      title: label,
      message: 'Veriler yüklenemedi. Tekrar deneyin.',
      canRetry: true,
    );
  }
}
