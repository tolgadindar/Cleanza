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
    for (final path in [
      'lib/screens/login_screen.dart',
      'lib/screens/register_screen.dart',
    ]) {
      final source = File(path).readAsStringSync();
      final staffCheck = source.indexOf('staffAuthority?.canAccessCrm == true');
      final legalGate = source.indexOf('LegalActionGate.ensureAllowed(');
      expect(staffCheck, greaterThanOrEqualTo(0), reason: path);
      expect(legalGate, greaterThan(staffCheck), reason: path);
      expect(
        source.substring(staffCheck, legalGate),
        contains('PostAuthNavigation.navigateAfterAuth'),
        reason: path,
      );
    }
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
