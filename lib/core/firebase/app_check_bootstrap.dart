import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:flutter/foundation.dart';

import 'app_check_config.dart';
import 'app_check_debug_stub.dart'
    if (dart.library.js_interop) 'app_check_debug_web.dart';

/// Raised when production web App Check cannot start (missing site key).
class AppCheckConfigurationException implements Exception {
  AppCheckConfigurationException(this.message);
  final String message;

  @override
  String toString() => 'AppCheckConfigurationException: $message';
}

/// Configures Firebase App Check per platform.
///
/// - Web debug (localhost): optional debug token via localStorage; never in release.
/// - Web release: reCAPTCHA Enterprise via [AppCheckConfig.recaptchaSiteKey].
/// - Android/iOS: Play Integrity / Device Check (debug providers in debug builds).
Future<void> configureFirebaseAppCheck() async {
  if (kIsWeb) {
    await _configureWebAppCheck();
    return;
  }
  await _configureMobileAppCheck();
}

Future<void> _configureWebAppCheck() async {
  if (kDebugMode) {
    enableLocalWebAppCheckDebugToken();
    try {
      await FirebaseAppCheck.instance.activate(
        webProvider: ReCaptchaV3Provider('localhost-debug-only'),
      );
      await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
    } catch (e) {
      debugPrint('[AppCheck] debug web activate skipped (non-fatal local): $e');
    }
    return;
  }

  if (!AppCheckConfig.hasRecaptchaSiteKey) {
    throw AppCheckConfigurationException(
      'Production web App Check requires $RECAPTCHA_SITE_KEY in .env.prod or '
      '--dart-define=$RECAPTCHA_SITE_KEY=... at build time. '
      'Register reCAPTCHA Enterprise in Firebase Console → App Check.',
    );
  }

  await FirebaseAppCheck.instance.activate(
    webProvider: ReCaptchaEnterpriseProvider(AppCheckConfig.recaptchaSiteKey),
  );
  await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
}

Future<void> _configureMobileAppCheck() async {
  await FirebaseAppCheck.instance.activate(
    androidProvider:
        kDebugMode ? AndroidProvider.debug : AndroidProvider.playIntegrity,
    appleProvider:
        kDebugMode ? AppleProvider.debug : AppleProvider.deviceCheck,
  );
  await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
}

/// Documented env key name for error messages (not a secret value).
// ignore: constant_identifier_names — matches RECAPTCHA_SITE_KEY env / dart-define name.
const RECAPTCHA_SITE_KEY = AppCheckConfig.envKey;
