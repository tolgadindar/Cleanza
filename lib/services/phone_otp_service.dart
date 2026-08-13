import 'package:cloud_functions/cloud_functions.dart';

String phoneOtpUserMessage(Object error) {
  if (error is FirebaseFunctionsException) {
    switch (error.code) {
      case 'invalid-argument':
        return 'Geçerli bir cep telefonu numarası girin.';
      case 'resource-exhausted':
        return 'Çok sık kod istendi. Lütfen biraz bekleyip tekrar deneyin.';
      case 'failed-precondition':
        return 'SMS doğrulama hizmeti şu anda hazır değil. Lütfen daha sonra tekrar deneyin.';
      case 'unavailable':
      case 'deadline-exceeded':
      case 'internal':
        return 'Doğrulama kodu gönderilemedi. Lütfen daha sonra tekrar deneyin.';
      default:
        return 'Telefon doğrulama işlemi tamamlanamadı. Lütfen tekrar deneyin.';
    }
  }
  return 'Telefon doğrulama işlemi tamamlanamadı. Lütfen tekrar deneyin.';
}

/// Server-driven phone OTP for registration (Netgsm-backed SMS) — replaces
/// Firebase's own phone-auth, which Turkish carriers routinely filter.
class PhoneOtpService {
  PhoneOtpService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<void> sendOtp(String phoneE164) async {
    await _functions.httpsCallable('sendPhoneOtp').call({'phone': phoneE164});
  }

  Future<void> verifyOtp({
    required String phoneE164,
    required String code,
  }) async {
    await _functions.httpsCallable('verifyPhoneOtp').call({
      'phone': phoneE164,
      'code': code,
    });
  }
}
