import 'package:flutter/material.dart';
import 'package:google_sign_in_web/web_only.dart' as web_only;

/// Full-width Cleanza-aligned Google sign-in control for web.
///
/// google_sign_in v7's web implementation does not support an imperative
/// `authenticate()` call (Google's FedCM requirements mean the user must
/// interact with Google's own rendered button) — `supportsAuthenticate()`
/// returns false on web, so a custom-styled button wired to `authenticate()`
/// silently fails (throws an uncaught `GoogleWebButtonRequiredException`
/// with no user-facing feedback). This renders Google's own official button
/// via `renderButton()`, which is the only supported web entry point;
/// completion still flows through the existing
/// `GoogleSignInLifecycle.instance.signedInAccounts` stream that
/// `login_screen.dart`/`register_screen.dart` already listen to.
Widget buildGoogleSignInButton({
  required bool enabled,
  Future<void> Function()? onWebPressed,
}) {
  return SizedBox(
    width: double.infinity,
    height: 48,
    child: IgnorePointer(
      ignoring: !enabled,
      child: Opacity(
        opacity: enabled ? 1 : 0.5,
        child: web_only.renderButton(
          configuration: web_only.GSIButtonConfiguration(
            theme: web_only.GSIButtonTheme.filledBlack,
            shape: web_only.GSIButtonShape.pill,
            size: web_only.GSIButtonSize.large,
            text: web_only.GSIButtonText.continueWith,
            locale: 'tr',
          ),
        ),
      ),
    ),
  );
}
