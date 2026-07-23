import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('UID-bound notification streams are disposed with the auth session', () {
    final source = File(
      'lib/features/notifications/notification_providers.dart',
    ).readAsStringSync();

    expect(
      source,
      contains(
        'StreamProvider.autoDispose.family<List<AppNotification>, String>',
      ),
    );
    expect(source, contains('StreamProvider.autoDispose.family<int, String>'));
  });

  test('sign-out cancels notification work before auth invalidation', () {
    final cleanup = File(
      'lib/core/firebase/auth_session_cleanup.dart',
    ).readAsStringSync();
    final bootstrap = cleanup.indexOf(
      'ref.invalidate(userNotificationSettingsBootstrapProvider)',
    );
    final notificationList = cleanup.indexOf(
      'ref.invalidate(userNotificationsProvider)',
    );
    final unread = cleanup.indexOf(
      'ref.invalidate(unreadNotificationCountProvider)',
    );
    final auth = cleanup.indexOf('ref.invalidate(currentUserProvider)');

    expect(bootstrap, greaterThanOrEqualTo(0));
    expect(notificationList, greaterThanOrEqualTo(0));
    expect(unread, greaterThanOrEqualTo(0));
    expect(auth, greaterThan(unread));
  });

  test(
    'sign-out does not reuse a disposed WidgetRef after Firebase sign-out',
    () {
      final source = File(
        'lib/core/auth/auth_session_service.dart',
      ).readAsStringSync();
      final firebaseSignOut = source.indexOf(
        'await FirebaseAuth.instance.signOut();',
      );
      final trailingSource = source.substring(firebaseSignOut);

      expect(firebaseSignOut, greaterThanOrEqualTo(0));
      expect(
        trailingSource,
        isNot(contains('AuthSessionCleanup.afterSignOut(ref)')),
      );
    },
  );
}
