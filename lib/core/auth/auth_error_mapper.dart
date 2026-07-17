import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Maps Firebase Auth / platform errors to actionable Turkish messages.
class AuthErrorMapper {
  AuthErrorMapper._();

  static String map(Object error) {
    final auth = asAuthException(error);
    if (auth != null) return mapAuthCode(auth.code, auth.message);

    final raw = error.toString();
    final code = extractAuthCode(raw);
    if (code != null) return mapAuthCode(code, raw);

    if (raw.contains('SocketException') ||
        raw.toLowerCase().contains('network')) {
      return 'Bağlantı kurulamadı. İnternet bağlantısını kontrol edin.';
    }

    return 'Giriş işlemi başarısız. Teknik ayrıntı konsola kaydedildi.';
  }

  static FirebaseAuthException? asAuthException(Object error) {
    if (error is FirebaseAuthException) return error;
    if (error is FirebaseException &&
        (error.plugin == 'firebase_auth' ||
            error.code.contains('auth/') ||
            _looksLikeAuthCode(error.code))) {
      return FirebaseAuthException(
        code: _normalizeCode(error.code),
        message: error.message,
      );
    }
    if (error is PlatformException) {
      final code = _normalizeCode(error.code);
      if (_looksLikeAuthCode(code) ||
          (error.message ?? '').toLowerCase().contains('auth')) {
        return FirebaseAuthException(code: code, message: error.message);
      }
    }
    final extracted = extractAuthCode(error.toString());
    if (extracted != null) {
      return FirebaseAuthException(code: extracted, message: error.toString());
    }
    return null;
  }

  static String? extractAuthCode(String raw) {
    final patterns = [
      RegExp(r'auth/([a-z0-9\-]+)', caseSensitive: false),
      RegExp(r'firebase_auth[\/\]]\s*([a-z0-9\-]+)', caseSensitive: false),
      RegExp(r'\b(code|Code)[=:]\s*([a-z0-9\-]+)', caseSensitive: false),
    ];
    for (final re in patterns) {
      final m = re.firstMatch(raw);
      if (m == null) continue;
      final code = _normalizeCode(m.group(m.groupCount)!);
      if (_looksLikeAuthCode(code)) return code;
    }
    return null;
  }

  static String mapAuthCode(String code, String? message) {
    switch (_normalizeCode(code)) {
      case 'weak-password':
        return 'Şifre çok zayıf. Lütfen daha güçlü bir şifre seçin.';
      case 'email-already-in-use':
        return 'Bu e-posta adresi zaten kullanılıyor.';
      case 'user-not-found':
        return 'Bu e-posta adresine ait hesap bulunamadı.';
      case 'wrong-password':
      case 'invalid-credential':
      case 'invalid-login-credentials':
        return 'E-posta veya şifre hatalı.';
      case 'invalid-email':
        return 'Geçersiz e-posta adresi.';
      case 'user-disabled':
        return 'Bu hesap devre dışı bırakılmış.';
      case 'too-many-requests':
        return 'Çok fazla giriş denemesi yapıldı. Bir süre sonra tekrar deneyin.';
      case 'network-request-failed':
        return 'Bağlantı kurulamadı. İnternet bağlantısını kontrol edin.';
      case 'operation-not-allowed':
        return 'E-posta/şifre girişi şu an kapalı. Yöneticiye bildirin.';
      case 'credential-already-in-use':
        return 'Bu numara veya hesap başka bir kullanıcıda kayıtlı.';
      case 'account-exists-with-different-credential':
        return 'Bu e-posta ile daha önce farklı bir yöntemle giriş yapılmış.';
      case 'invalid-persistence-type':
      case 'unsupported-persistence-type':
        return 'Oturum hatırlama ayarı uygulanamadı. Tekrar deneyin.';
      default:
        debugPrint('[AuthErrorMapper] unmapped code=$code message=$message');
        return 'Giriş işlemi sırasında bir hata oluştu. Teknik ayrıntı konsola kaydedildi.';
    }
  }

  static String _normalizeCode(String code) {
    var c = code.trim().toLowerCase();
    if (c.startsWith('auth/')) c = c.substring(5);
    return c;
  }

  static bool _looksLikeAuthCode(String code) {
    const known = {
      'user-not-found',
      'wrong-password',
      'invalid-credential',
      'invalid-login-credentials',
      'user-disabled',
      'too-many-requests',
      'network-request-failed',
      'invalid-email',
      'email-already-in-use',
      'weak-password',
      'operation-not-allowed',
      'credential-already-in-use',
      'account-exists-with-different-credential',
      'invalid-persistence-type',
      'unsupported-persistence-type',
    };
    return known.contains(_normalizeCode(code));
  }
}
