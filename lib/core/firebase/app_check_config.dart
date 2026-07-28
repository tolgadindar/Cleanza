import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Build-time App Check configuration (Web P2 Step 3).
///
/// Production web requires `RECAPTCHA_SITE_KEY` (reCAPTCHA Enterprise) in
/// `.env.prod` or `--dart-define=RECAPTCHA_SITE_KEY=...` at build time.
/// Do not commit real keys; register the Enterprise site key in Firebase Console.
class AppCheckConfig {
  AppCheckConfig._();

  static const String envKey = 'RECAPTCHA_SITE_KEY';

  static String get recaptchaSiteKey {
    const fromDefine = String.fromEnvironment(envKey);
    if (fromDefine.trim().isNotEmpty) return fromDefine.trim();
    return (dotenv.env[envKey] ?? '').trim();
  }

  static bool get hasRecaptchaSiteKey => recaptchaSiteKey.isNotEmpty;
}
