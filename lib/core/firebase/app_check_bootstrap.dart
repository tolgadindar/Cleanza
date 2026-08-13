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
/// - Web debug (localhost): debug token via localStorage / token server / auto
///   debug mode — never production reCAPTCHA requirement on localhost.
/// - Web release: reCAPTCHA Enterprise via [AppCheckConfig.recaptchaSiteKey].
/// - Android/iOS: Play Integrity / Device Check (debug providers in debug builds).
Future<void> configureFirebaseAppCheck() async {
  if (kIsWeb) {
    await _configureWebAppCheck();
    return;
  }
  await _configureMobileAppCheck();
}

Future<void> _activateLocalhostWebAppCheck() async {
  final siteKey = AppCheckConfig.hasRecaptchaSiteKey
      ? AppCheckConfig.recaptchaSiteKey
      : localhostAppCheckWebProviderKey(
          hasRecaptchaSiteKey: AppCheckConfig.hasRecaptchaSiteKey,
        );
  await FirebaseAppCheck.instance.activate(
    webProvider: ReCaptchaV3Provider(siteKey),
  );
  await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
}

Future<void> _configureWebAppCheck() async {
  if (kDebugMode && isLocalWebDebugHost()) {
    await prepareLocalWebAppCheckDebugToken();
    final debugReady = enableLocalWebAppCheckDebugToken();
    if (debugReady) {
      try {
        await _activateLocalhostWebAppCheck();
        debugPrint(
          '[AppCheck] localhost debug provider active (no production reCAPTCHA).',
        );
      } catch (e) {
        debugPrint('[AppCheck] localhost debug activate skipped: $e');
      }
      return;
    }

    debugPrint(
      '[AppCheck] localhost: open http://localhost:5000/app_check_local_setup.html '
      'once after running tool/bootstrap_app_check_localhost.js (stable debug token).',
    );
    return;
  }

  if (!AppCheckConfig.hasRecaptchaSiteKey) {
    throw AppCheckConfigurationException(
      'Production web App Check requires $RECAPTCHA_SITE_KEY in env.prod or '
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
    androidProvider: kDebugMode
        ? AndroidProvider.debug
        : AndroidProvider.playIntegrity,
    appleProvider: kDebugMode ? AppleProvider.debug : AppleProvider.deviceCheck,
  );
  await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
}

/// Documented env key name for error messages (not a secret value).
// ignore: constant_identifier_names — matches RECAPTCHA_SITE_KEY env / dart-define name.
const RECAPTCHA_SITE_KEY = AppCheckConfig.envKey;
