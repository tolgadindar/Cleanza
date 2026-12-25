import 'dart:async';

import 'package:flutter/foundation.dart';

/// Retries one step of the post-Auth profile setup.
///
/// The Firebase Auth account already exists when these steps run, so a single
/// dropped request must not leave a signed-in person without `users/{uid}`.
/// Each attempt has its own timeout: an offline Firestore write otherwise
/// never completes.
class ProfileSetupRetry {
  ProfileSetupRetry._();

  static const List<Duration> defaultDelays = [
    Duration(seconds: 1),
    Duration(seconds: 3),
  ];

  static const Duration defaultAttemptTimeout = Duration(seconds: 15);

  static Future<T> run<T>(
    Future<T> Function() step, {
    required String label,
    List<Duration> delays = defaultDelays,
    Duration attemptTimeout = defaultAttemptTimeout,
  }) async {
    for (var attempt = 0; ; attempt++) {
      try {
        return await step().timeout(attemptTimeout);
      } catch (error) {
        debugPrint('[ProfileSetup] $label attempt ${attempt + 1} failed: $error');
        if (attempt >= delays.length) rethrow;
        await Future<void>.delayed(delays[attempt]);
      }
    }
  }
}
