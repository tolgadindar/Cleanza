import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import 'login_preferences.dart';

/// Firebase Auth session persistence for Flutter Web.
///
/// Always LOCAL — a logged-in session stays open indefinitely (survives tab
/// close / browser restart) until the user explicitly signs out. Previously
/// this toggled to SESSION (cleared on tab close) whenever "Beni hatırla"
/// wasn't checked, which silently logged staff out mid-use — never what was
/// wanted (owner decision, 2026-10-08). The "Beni hatırla" checkbox / saved
/// preference still exist for the email-autofill prompt, they just no
/// longer affect Firebase session persistence.
class AuthPersistence {
  AuthPersistence._();

  static Future<void> configureFromSavedPreference() async {
    if (!kIsWeb) return;
    try {
      await FirebaseAuth.instance.setPersistence(Persistence.LOCAL);
      debugPrint('[AuthPersistence] startup persistence=LOCAL');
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
      await FirebaseAuth.instance.setPersistence(Persistence.LOCAL);
      debugPrint('[AuthPersistence] sign-in persistence=LOCAL');
    } catch (e, st) {
      // Persistence must never block email/password sign-in.
      debugPrint('[AuthPersistence] applyRememberMe failed: $e\n$st');
    }
  }
}
