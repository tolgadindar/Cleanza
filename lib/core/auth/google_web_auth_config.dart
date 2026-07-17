import 'package:flutter/foundation.dart';

/// Web Google Sign-In / Firebase Auth configuration (Cleanza).
///
/// Client ID must match `web/index.html` meta `google-signin-client_id`.
/// Do not invent a second Web OAuth client; repair origins on this client.
class GoogleWebAuthConfig {
  GoogleWebAuthConfig._();

  static const projectId = 'cleanza-d4662';
  static const authDomain = 'cleanza-d4662.firebaseapp.com';

  /// Existing Web OAuth client (Firebase / Google Cloud).
  static const webClientId =
      '257449390490-3357cnu0e17iksodnmfkeoee7p401iv1.apps.googleusercontent.com';

  static const canonicalLocalOrigin = 'http://localhost:5000';
  static const fallbackLoopbackOrigin = 'http://127.0.0.1:5000';

  static const authHandlerUri = 'https://$authDomain/__/auth/handler';

  /// Origins that must be present on the Web OAuth client JS origins list.
  static const requiredAuthorizedJavaScriptOrigins = <String>[
    canonicalLocalOrigin,
    fallbackLoopbackOrigin,
  ];

  /// Firebase Auth → Authorized domains (host only, no scheme/port).
  static const requiredFirebaseAuthorizedDomains = <String>[
    'localhost',
    '127.0.0.1',
    authDomain,
  ];

  static String? clientIdForPlatform() {
    if (kIsWeb) return webClientId;
    return null;
  }
}
