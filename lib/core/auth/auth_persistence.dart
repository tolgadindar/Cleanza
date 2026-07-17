import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import 'login_preferences.dart';

/// Firebase Auth session persistence for Flutter Web.
class AuthPersistence {
  AuthPersistence._();

  static Future<void> configureFromSavedPreference() async {
    if (!kIsWeb) return;
    try {
      final remember = await LoginPreferences.isRememberMeEnabled();
      await FirebaseAuth.instance.setPersistence(
        remember ? Persistence.LOCAL : Persistence.SESSION,
      );
      debugPrint(
        '[AuthPersistence] startup persistence=${remember ? 'LOCAL' : 'SESSION'}',
      );
    } catch (e, st) {
      debugPrint(
        '[AuthPersistence] configureFromSavedPreference failed: $e\n$st',
      );
    }
  }

  static Future<void> applyRememberMe(bool remember) async {
    await LoginPreferences.setRememberMe(remember);
    if (!kIsWeb) return;
    try {
      await FirebaseAuth.instance.setPersistence(
        remember ? Persistence.LOCAL : Persistence.SESSION,
      );
      debugPrint(
        '[AuthPersistence] sign-in persistence=${remember ? 'LOCAL' : 'SESSION'}',
      );
    } catch (e, st) {
      // Persistence must never block email/password sign-in.
      debugPrint('[AuthPersistence] applyRememberMe failed: $e\n$st');
    }
  }
}
