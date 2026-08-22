import 'package:cloud_functions/cloud_functions.dart';
import 'package:cleanza/services/account_deletion_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('AccountDeletionService.userMessage', () {
    test('maps unauthenticated errors without exposing internals', () {
      final error = FirebaseFunctionsException(
        code: 'unauthenticated',
        message: 'internal detail',
      );

      expect(
        AccountDeletionService.userMessage(error),
        'Lütfen yeniden giriş yapın.',
      );
    });

    test('uses safe fallback for unknown errors', () {
      expect(
        AccountDeletionService.userMessage(Exception('raw backend error')),
        'Hesap silme talebi şu anda alınamadı. Lütfen tekrar deneyin.',
      );
    });
  });
}
