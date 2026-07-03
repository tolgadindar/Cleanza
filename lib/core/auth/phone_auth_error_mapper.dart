import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

class PhoneAuthException implements Exception {
  PhoneAuthException({
    required this.code,
    required this.message,
    this.stackTrace,
  });

  final String code;
  final String message;
  final StackTrace? stackTrace;

  factory PhoneAuthException.fromFirebase(
    FirebaseAuthException e, [
    StackTrace? stackTrace,
  ]) {
    return PhoneAuthException(
      code: e.code,
      message: e.message ?? 'Bilinmeyen hata',
      stackTrace: stackTrace,
    );
  }

  factory PhoneAuthException.unknown(Object error, [StackTrace? stackTrace]) {
    return PhoneAuthException(
      code: 'unknown',
      message: error.toString(),
      stackTrace: stackTrace,
    );
  }

  String get userMessage => mapPhoneAuthErrorToTurkish(code, message);

  String get devDetail {
    if (kDebugMode) {
      return 'Kod gönderilemedi: $code - $message';
    }
    return userMessage;
  }

  @override
  String toString() => 'PhoneAuthException($code): $message';
}

String mapPhoneAuthErrorToTurkish(String code, String message) {
  final normalized = code.replaceFirst('auth/', '').toLowerCase();

  switch (normalized) {
    case 'operation-not-allowed':
      return 'Firebase Authentication > Sign-in method > Phone aktif değil.';
    case 'captcha-check-failed':
      return 'reCAPTCHA doğrulaması başarısız.';
    case 'recaptcha-timeout':
    case 'recaptcha-container-missing':
      return 'reCAPTCHA yüklenemedi. Sayfayı yenileyip tekrar dene.';
    case 'recaptcha-not-ready':
      return 'Güvenlik doğrulaması hazırlanıyor...';
    case 'invalid-phone-number':
      return 'Geçerli bir telefon numarası gir.';
    case 'too-many-requests':
      return 'Çok fazla deneme yapıldı. Bir süre bekle.';
    case 'quota-exceeded':
      return 'SMS kotası dolmuş olabilir.';
    case 'app-not-authorized':
      return 'Firebase Authentication > Settings > Authorized domains içine localhost eklenmeli.';
    case 'invalid-app-credential':
    case 'missing-app-credential':
      return 'Firebase uygulama kimlik bilgisi geçersiz. Web API key ve authDomain kontrol edilmeli.';
    case 'network-request-failed':
      return 'Ağ hatası. İnternet bağlantını kontrol et.';
    case 'credential-already-in-use':
      return 'Bu telefon numarası başka bir hesapta kullanılıyor.';
    case 'provider-already-linked':
      return 'Telefon numarası zaten bu hesaba bağlı.';
    default:
      if (normalized.contains('unauthorized-domain') ||
          message.toLowerCase().contains('unauthorized domain')) {
        return 'Firebase Authentication > Settings > Authorized domains içine localhost eklenmeli.';
      }
      if (message.trim().isEmpty || message.toLowerCase() == 'error') {
        return 'Kod gönderilemedi: $normalized';
      }
      return 'Kod gönderilemedi: $normalized - $message';
  }
}

void logPhoneAuthDiagnostics(FirebaseAuth auth) {
  final app = auth.app;
  debugPrint('[PhoneAuth] platform=${kIsWeb ? 'web' : defaultTargetPlatform.name}');
  debugPrint('[PhoneAuth] projectId=${app.options.projectId}');
  debugPrint('[PhoneAuth] authDomain=${app.options.authDomain}');
  debugPrint('[PhoneAuth] currentUser=${auth.currentUser?.uid}');
  debugPrint('[PhoneAuth] currentUserEmail=${auth.currentUser?.email}');
  if (kIsWeb) {
    debugPrint('[PhoneAuth] localhost note: Authorized domains should include localhost');
    debugPrint('[PhoneAuth] Firebase Console > Authentication > Sign-in method > Phone must be enabled');
    debugPrint('[PhoneAuth] Blaze plan may be required for production SMS outside test numbers');
  }
}

void logPhoneAuthFailure(FirebaseAuthException e, StackTrace stackTrace) {
  debugPrint('[PhoneAuth] FAILED code=${e.code} message=${e.message}');
  debugPrint('[PhoneAuth] stackTrace=$stackTrace');
}
