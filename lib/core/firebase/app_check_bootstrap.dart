import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:flutter/foundation.dart';

import 'app_check_debug_stub.dart'
    if (dart.library.js_interop) 'app_check_debug_web.dart';

Future<void> configureFirebaseAppCheck() async {
  if (!kIsWeb || !kDebugMode) return;

  enableLocalWebAppCheckDebugToken();
  try {
    await FirebaseAppCheck.instance.activate(
      webProvider: ReCaptchaV3Provider('localhost-debug-only'),
    );
    await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
    try {
      await FirebaseAppCheck.instance.getToken(true);
    } catch (e, st) {
      // Hard refresh can fail before reCAPTCHA is ready; do not block app startup.
      debugPrint('[AppCheck] getToken prefetch skipped: $e\n$st');
    }
  } catch (e, st) {
    debugPrint(
      '[AppCheck] activate skipped (non-fatal for local web): $e\n$st',
    );
  }
}
