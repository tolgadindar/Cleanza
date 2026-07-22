import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:flutter/foundation.dart';

import 'app_check_debug_stub.dart'
    if (dart.library.js_interop) 'app_check_debug_web.dart';

Future<void> configureFirebaseAppCheck() async {
  if (!kIsWeb || !kDebugMode) return;

  enableLocalWebAppCheckDebugToken();
  await FirebaseAppCheck.instance.activate(
    webProvider: ReCaptchaV3Provider('localhost-debug-only'),
  );
  await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
  await FirebaseAppCheck.instance.getToken(true);
}
