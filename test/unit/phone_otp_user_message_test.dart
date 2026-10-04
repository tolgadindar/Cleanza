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

  test('code problems get specific messages, not "SMS service not ready"', () {
    String msg(String code, String serverMessage) => phoneOtpUserMessage(
      FirebaseFunctionsException(code: code, message: serverMessage),
    );

    expect(
      msg('failed-precondition', 'Kodun süresi doldu. Yeni kod isteyin.'),
      'Kodun süresi doldu. Lütfen yeni kod isteyin.',
    );
    expect(
      msg('invalid-argument', 'Kod hatalı.'),
      'Kod hatalı. Lütfen kontrol edip tekrar deneyin.',
    );
    expect(
      msg('resource-exhausted', 'Deneme limiti aşıldı. Yeni kod isteyin.'),
      contains('yeni kod'),
    );
    expect(
      msg('failed-precondition', 'Önce doğrulama kodu isteyin.'),
      'Önce doğrulama kodu isteyin.',
    );
    // A real "SMS provider not configured" error keeps the service message.
    expect(
      msg('failed-precondition', 'SMS provider not configured'),
      contains('SMS doğrulama hizmeti'),
    );
  });

  test('raw StateError text (e.g. PHONE_OTP_ diagnostics) is never shown', () {
    expect(
      phoneOtpUserMessage(StateError('PHONE_OTP_NO_TOKEN_NO_SESSION: x')),
      isNot(contains('PHONE_OTP_')),
    );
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

  test(
    'usta sign-up on a non-usta phone explains it instead of a generic error',
    () {
      final message = phoneOtpUserMessage(
        FirebaseFunctionsException(
          code: 'failed-precondition',
          message:
              'Bu telefon numarası usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.',
        ),
      );
      expect(message, contains('usta olmayan'));
      expect(message, isNot(contains('hazır değil')));
    },
  );

  test('guest phone owned by a usta/staff account explains how to log in', () {
    final message = phoneOtpUserMessage(
      FirebaseFunctionsException(
        code: 'failed-precondition',
        message:
            'Bu telefon numarası bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.',
      ),
    );
    expect(message, contains('e-posta ve şifrenizle'));
    expect(message, isNot(contains('hazır değil')));
  });
}
