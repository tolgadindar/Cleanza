import 'package:cloud_functions/cloud_functions.dart';

import '../core/errors/safe_user_error.dart';

class AccountDeletionResult {
  const AccountDeletionResult({required this.processingDays});

  final int processingDays;
}

class AccountDeletionService {
  AccountDeletionService({FirebaseFunctions? functions})
    : _functions =
          functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFunctions _functions;

  Future<AccountDeletionResult> requestDeletion() async {
    final response = await _functions
        .httpsCallable('requestAccountDeletion')
        .call<Map<String, dynamic>>();
    final data = response.data;
    return AccountDeletionResult(
      processingDays: (data['processingDays'] as num?)?.toInt() ?? 30,
    );
  }

  /// Whether what was typed confirms the deletion. The dotted İ is not on an
  /// English keyboard, so "SIL", "sil" and "Sil" count as "SİL" too: account
  /// deletion must work for everyone (App Store guideline 5.1.1(v)).
  static bool isConfirmationText(String input) {
    final folded = input
        .trim()
        .replaceAll('İ', 'i')
        .replaceAll('ı', 'i')
        .toLowerCase()
        .replaceAll('\u0307', '');
    return folded == 'sil';
  }

  static String userMessage(Object error) {
    if (error is FirebaseFunctionsException) {
      if (error.code == 'failed-precondition') {
        return error.message ??
            'Güvenliğiniz için yeniden giriş yapıp tekrar deneyin.';
      }
      if (error.code == 'unauthenticated') {
        return SafeUserError.unauthenticatedMessage();
      }
    }
    return 'Hesap silme talebi şu anda alınamadı. Lütfen tekrar deneyin.';
  }
}
