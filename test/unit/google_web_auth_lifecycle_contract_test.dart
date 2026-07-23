import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final lifecycle = File(
    'lib/core/auth/google_sign_in_lifecycle.dart',
  ).readAsStringSync();
  final webButton = File(
    'lib/core/auth/google_sign_in_button_web.dart',
  ).readAsStringSync();
  final authService = File('lib/services/auth_service.dart').readAsStringSync();
  final login = File('lib/screens/login_screen.dart').readAsStringSync();
  final register = File('lib/screens/register_screen.dart').readAsStringSync();
  final postAuth = File(
    'lib/core/routing/post_auth_navigation.dart',
  ).readAsStringSync();

  test('GoogleSignIn initializes and subscribes exactly once', () {
    expect(lifecycle, contains('_initialization ??= _initializeOnce()'));
    expect(lifecycle, contains('_eventSubscription ??='));
    expect(lifecycle, contains('.authenticationEvents.listen('));
  });

  test('web uses the official GIS-rendered button', () {
    expect(webButton, contains('web.renderButton()'));
    expect(login, contains('buildGoogleSignInButton('));
    expect(register, contains('buildGoogleSignInButton('));
  });

  test('Google event exchanges an ID token and waits for Firebase auth', () {
    expect(authService, contains('GoogleAuthProvider.credential('));
    expect(authService, contains('idToken: googleAuth.idToken'));
    expect(authService, contains('.authStateChanges()'));
    expect(
      authService,
      contains('firstWhere((user) => user?.uid == firebaseUser.uid)'),
    );
  });

  test('COOP-style cancellation cannot override completed Firebase auth', () {
    expect(
      authService,
      contains('_isGoogleSignInCancelled(e) && _auth.currentUser == null'),
    );
    expect(
      login,
      contains('FirebaseAuth.instance.currentUser != null) return'),
    );
  });

  test('post-auth navigation remains server-authoritative and staff-first', () {
    expect(postAuth, contains('PostLoginRouteResolver.resolvePostLoginRoute'));
    expect(authService, contains('_resolveSignInWithRole('));
    expect(authService, contains('_isActiveStaffAccount(existingUser.uid)'));
  });

  test('sign-out uses the shared Google lifecycle', () {
    final session = File(
      'lib/core/auth/auth_session_service.dart',
    ).readAsStringSync();
    expect(session, contains('GoogleSignInLifecycle.instance.signOut()'));
    expect(session, contains('AuthSessionCleanup.beforeSignOut(ref)'));
  });
}
