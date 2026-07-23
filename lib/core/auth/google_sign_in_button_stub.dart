import 'package:flutter/material.dart';

import 'google_sign_in_lifecycle.dart';

Widget buildGoogleSignInButton({required bool enabled}) {
  return OutlinedButton.icon(
    onPressed: enabled
        ? GoogleSignInLifecycle.instance.authenticateOnSupportedPlatform
        : null,
    icon: const Text('G'),
    label: const Text('Google'),
  );
}
