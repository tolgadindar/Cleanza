import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import 'google_web_auth_config.dart';

/// Owns the single Google Sign-In initialization and authentication-event
/// subscription for the application process.
class GoogleSignInLifecycle {
  GoogleSignInLifecycle._();

  static final GoogleSignInLifecycle instance = GoogleSignInLifecycle._();

  final GoogleSignIn _googleSignIn = GoogleSignIn.instance;
  final StreamController<GoogleSignInAccount> _signedInAccounts =
      StreamController<GoogleSignInAccount>.broadcast();
  final StreamController<Object> _authenticationErrors =
      StreamController<Object>.broadcast();

  Future<void>? _initialization;
  StreamSubscription<GoogleSignInAuthenticationEvent>? _eventSubscription;

  Stream<GoogleSignInAccount> get signedInAccounts => _signedInAccounts.stream;
  Stream<Object> get authenticationErrors => _authenticationErrors.stream;

  @visibleForTesting
  bool get isInitialized => _initialization != null;

  @visibleForTesting
  bool get hasAuthenticationEventSubscription => _eventSubscription != null;

  Future<void> initialize() => _initialization ??= _initializeOnce();

  Future<void> _initializeOnce() async {
    await _googleSignIn.initialize(
      // Android/iOS: google_sign_in 7.x needs the Web OAuth client explicitly
      // to mint a Firebase-verifiable idToken — it is not auto-read from
      // google-services.json the way older versions were. Web reads its
      // client ID from the HTML meta tag via google_sign_in_web instead.
      serverClientId: kIsWeb ? null : GoogleWebAuthConfig.webClientId,
    );
    _eventSubscription ??= _googleSignIn.authenticationEvents.listen(
      (event) {
        if (event is GoogleSignInAuthenticationEventSignIn) {
          _signedInAccounts.add(event.user);
        }
      },
      onError: (Object error, StackTrace stackTrace) {
        _authenticationErrors.add(error);
      },
    );
  }

  Future<void> authenticateOnSupportedPlatform() async {
    await initialize();
    if (!_googleSignIn.supportsAuthenticate()) {
      throw const GoogleWebButtonRequiredException();
    }
    await _googleSignIn.authenticate();
  }

  Future<void> signOut() async {
    await initialize();
    await _googleSignIn.signOut();
  }

  Future<void> disconnect() async {
    await initialize();
    await _googleSignIn.disconnect();
  }
}

class GoogleWebButtonRequiredException implements Exception {
  const GoogleWebButtonRequiredException();
}
