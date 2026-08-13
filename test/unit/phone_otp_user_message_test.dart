import 'package:cleanza/services/phone_otp_service.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('SMS callable errors never expose raw Firebase details', () {
    final error = FirebaseFunctionsException(
      code: 'unavailable',
      message: '[firebase_functions/unavailable] SMS gönderilemedi.',
    );

    final message = phoneOtpUserMessage(error);

    expect(
      message,
      'Doğrulama kodu gönderilemedi. Lütfen daha sonra tekrar deneyin.',
    );
    expect(message, isNot(contains('firebase_functions')));
    expect(message, isNot(contains('unavailable')));
  });

  test('rate limit and unknown failures have safe Turkish messages', () {
    expect(
      phoneOtpUserMessage(
        FirebaseFunctionsException(
          code: 'resource-exhausted',
          message: 'rate limited',
        ),
      ),
      contains('biraz bekleyip'),
    );
    expect(
      phoneOtpUserMessage(StateError('secret')),
      isNot(contains('secret')),
    );
  });
}
