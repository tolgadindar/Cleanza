import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';

String phoneOtpUserMessage(Object error) {
  if (error is FirebaseFunctionsException) {
    // verifyPhoneOtp reports code problems with specific Turkish server
    // messages under generic codes (failed-precondition / invalid-argument /
    // resource-exhausted). Map those to clear text — before this, an expired
    // code was shown as "SMS doğrulama hizmeti şu anda hazır değil".
    final serverMessage = (error.message ?? '').toLowerCase();
    if (serverMessage.contains('süresi doldu')) {
      return 'Kodun süresi doldu. Lütfen yeni kod isteyin.';
    }
    if (serverMessage.contains('kod hatalı')) {
      return 'Kod hatalı. Lütfen kontrol edip tekrar deneyin.';
    }
    if (serverMessage.contains('deneme limiti')) {
      return 'Çok fazla hatalı deneme. Lütfen yeni kod isteyin.';
    }
    if (serverMessage.contains('başka bir hesaba bağlı')) {
      return 'Bu numarayla daha önce bir hesap açılmış. Çıkış yapıp o hesapla giriş yapın veya destekle iletişime geçin.';
    }
    if (serverMessage.contains('zaten bir hesap var')) {
      return 'Bu e-posta adresiyle zaten bir hesap var. Giriş ekranında "Google ile devam et"i kullanın.';
    }
    if (serverMessage.contains('telefonunuzu bir kez daha')) {
      return 'Güvenliğiniz için bu sefer "Google ile devam et" ile girin, ardından telefonunuzu bir kez daha doğrulayın.';
    }
    if (serverMessage.contains('usta veya personel')) {
      return 'Bu numara bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.';
    }
    if (serverMessage.contains('usta olmayan')) {
      return 'Bu numara usta olmayan bir hesaba bağlı. Usta kaydı için farklı bir numara kullanın veya destekle iletişime geçin.';
    }
    if (serverMessage.contains('onaylı bir usta hesabına')) {
      return 'Bu numara onaylı bir usta hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.';
    }
    if (serverMessage.contains('şu anda kullanılamıyor')) {
      return 'Bu hesap şu anda kullanılamıyor. Lütfen destekle iletişime geçin.';
    }
    if (serverMessage.contains('önce doğrulama kodu')) {
      return 'Önce doğrulama kodu isteyin.';
    }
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
  // Raw StateError details (e.g. PHONE_OTP_NO_TOKEN_NO_SESSION) are kept out
  // of the UI; they stay in the debug log of PhoneVerificationSheet.
  return 'Telefon doğrulama işlemi tamamlanamadı. Lütfen tekrar deneyin.';
}

/// Server-driven phone OTP for registration (Netgsm-backed SMS) — replaces
/// Firebase's own phone-auth, which Turkish carriers routinely filter.
class PhoneOtpService {
  PhoneOtpService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  /// Same values as in functions/src/identity/phone_otp.ts.
  static const customerRequestPurpose = 'customer_request';
  static const customerLoginPurpose = 'customer_login';

  Future<void> sendOtp(String phoneE164) async {
    await _functions.httpsCallable('sendPhoneOtp').call({'phone': phoneE164});
  }

  /// Verifies the code. If the caller had no Firebase session at all (guest
  /// quick-start — see job_intake "kayıtsız iş oluşturma"), the backend
  /// mints a real session tied to the verified phone number and returns a
  /// custom token here, which this signs into transparently. Registration's
  /// existing (already-authenticated) callers are unaffected — the backend
  /// omits customToken for them.
  ///
  /// [role] 'provider' + [displayName] make the backend open (or return) an
  /// USTA account for the verified phone instead of a customer guest - the
  /// ad-lead quick sign-up (see provider_quick_signup_screen.dart).
  ///
  /// [allowAccountSwitch] lets the backend move a brand-new Google session to
  /// the account that already owns this phone, instead of keeping a second
  /// one. Returns true when that happened. Pass it only where the new account
  /// has nothing of its own yet.
  ///
  /// [purpose] lets the number of an usta or staff member open a separate
  /// customer account instead of being refused: [customerRequestPurpose] in
  /// the job form, [customerLoginPurpose] to come back to that account.
  Future<bool> verifyOtp({
    required String phoneE164,
    required String code,
    String? role,
    String? displayName,
    String? email,
    bool allowAccountSwitch = false,
    String? purpose,
  }) async {
    final result = await _functions.httpsCallable('verifyPhoneOtp').call({
      'phone': phoneE164,
      'code': code,
      if (allowAccountSwitch) 'allowAccountSwitch': true,
      if (role != null) 'role': role,
      if (purpose != null) 'purpose': purpose,
      if (displayName != null && displayName.trim().isNotEmpty)
        'displayName': displayName.trim(),
      if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
    });
    // Production incident (2026-10-02): guest phone verification appeared to
    // succeed (no exception, sheet closed) but FirebaseAuth.currentUser
    // stayed null afterwards — job submit then re-demanded phone
    // verification forever, with zero visible error. Root-caused to a
    // strict `as String?` cast on the callable's JS-interop response map:
    // on Flutter Web the value can arrive as a JS-backed string object that
    // fails a hard `is String` check and silently casts to null instead of
    // throwing, even though the server (confirmed via Cloud Functions logs)
    // genuinely returned a non-empty customToken. `?.toString()` survives
    // that regardless of the concrete runtime wrapper type.
    final data = result.data as Map?;
    final customToken = data?['customToken']?.toString();
    if (customToken == null || customToken.isEmpty) {
      if (FirebaseAuth.instance.currentUser == null) {
        throw StateError(
          'PHONE_OTP_NO_TOKEN_NO_SESSION: sunucu customToken döndürmedi ve '
          'zaten bir oturum da yok (misafir akışı kırık).',
        );
      }
      return false; // Caller already had a session (e.g. in-wizard recovery).
    }
    await FirebaseAuth.instance.signInWithCustomToken(customToken);
    if (FirebaseAuth.instance.currentUser == null) {
      throw StateError(
        'PHONE_OTP_SIGNIN_SILENT_FAILURE: signInWithCustomToken hata '
        'fırlatmadan döndü ama currentUser hâlâ null (tokenLen='
        '${customToken.length}).',
      );
    }
    return data?['switchedToExistingAccount'] == true;
  }
}
