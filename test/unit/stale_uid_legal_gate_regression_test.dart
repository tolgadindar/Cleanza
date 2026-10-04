import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/legal_acceptance_lookup.dart';

void main() {
  test(
    'cross-UID legal acceptance query fails before Firestore access',
    () async {
      expect(
        () => LegalAcceptanceLookup.forUser(
          'previous-provider-uid',
          authenticatedUserId: 'current-admin-uid',
        ),
        throwsA(isA<CrossUidLegalAcceptanceQueryException>()),
      );
    },
  );

  test('active staff bypass is before the public account legal gate', () {
    // Login: staff are sent straight to the CRM (deliberately not through
    // navigateAfterAuth, which would re-route staff to /customer-home) and only
    // then does the public account legal gate run for everyone else.
    final login = File('lib/screens/login_screen.dart').readAsStringSync();
    final loginStaff = login.indexOf('staffAuthority?.canAccessCrm == true');
    final loginGate = login.indexOf('LegalActionGate.ensureAllowed(');
    expect(loginStaff, greaterThanOrEqualTo(0));
    expect(loginGate, greaterThan(loginStaff));
    expect(
      login.substring(loginStaff, loginGate),
      contains('AppRoutes.crmDashboardRoute'),
    );

    // Register: the separate public gate was folded into workspace activation,
    // so there is no public legal gate left that staff could be caught by; the
    // staff branch still hands off to navigateAfterAuth first.
    final register = File('lib/screens/register_screen.dart').readAsStringSync();
    final registerStaff = register.indexOf('staffAuthority?.canAccessCrm == true');
    expect(registerStaff, greaterThanOrEqualTo(0));
    expect(register, isNot(contains('LegalActionGate.ensureAllowed(')));
    expect(
      register.substring(registerStaff, registerStaff + 200),
      contains('PostAuthNavigation.navigateAfterAuth'),
    );
  });

  test('customer and provider flows retain the public account legal gate', () {
    final login = File('lib/screens/login_screen.dart').readAsStringSync();
    expect(login, contains('if (requirePublicLegal)'));
    expect(login, contains('LegalProtectedAction.publicAccountCreate'));
    expect(login, contains('LegalActionGate.ensureAllowed('));
  });

  test('UID transition invalidates profile and UID-bound listeners', () {
    final cleanup = File(
      'lib/core/firebase/auth_session_cleanup.dart',
    ).readAsStringSync();
    expect(cleanup, contains('beforeUidTransition'));
    expect(cleanup, contains('ref.invalidate(currentUserModelProvider)'));
    expect(cleanup, contains('ref.invalidate(userNotificationsProvider)'));
    expect(
      cleanup,
      contains('ref.invalidate(unreadNotificationCountProvider)'),
    );
  });

  test('legal gate waits for a profile matching the Firebase UID', () {
    final gate = File(
      'lib/core/legal/legal_action_gate.dart',
    ).readAsStringSync();
    expect(gate, contains('user?.uid != authenticatedUid'));
    expect(gate, contains('currentUserModelProvider.future'));
    expect(gate, contains('user.uid != authenticatedUid'));
  });
}
