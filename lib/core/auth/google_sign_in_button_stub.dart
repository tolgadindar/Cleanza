import 'package:flutter/material.dart';

import 'google_sign_in_lifecycle.dart';

Widget buildGoogleSignInButton({
  required bool enabled,
  Future<void> Function()? onWebPressed,
}) {
  return SizedBox(
    width: double.infinity,
    height: 48,
    child: OutlinedButton.icon(
      onPressed: enabled
          ? GoogleSignInLifecycle.instance.authenticateOnSupportedPlatform
          : null,
      icon: const Text('G', style: TextStyle(fontWeight: FontWeight.bold)),
      label: const Text('Google ile devam et'),
    ),
  );
}
