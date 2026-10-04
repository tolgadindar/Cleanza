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

      // 2026-09-28: delegates to SafeUserError.unauthenticatedMessage(),
      // which disambiguates "genuinely logged out" from "App Check token
      // not ready yet" via FirebaseAuth.instance.currentUser (see that
      // method's doc comment — real production incident). This test never
      // calls Firebase.initializeApp(), so that lookup falls back to the
      // same safe default it uses whenever Firebase isn't initialized.
      expect(
        AccountDeletionService.userMessage(error),
        'Oturum açmanız gerekiyor.',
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
