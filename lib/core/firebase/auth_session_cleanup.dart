import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../features/notifications/notification_providers.dart';
import '../auth/app_mode.dart';
import '../routing/staff_routing.dart';

/// Clears Riverpod auth/routing cache. Does not touch Firestore client.
class AuthSessionCleanup {
  AuthSessionCleanup._();

  static void beforeSignOut(WidgetRef ref) {
    print(
      '[AuthSessionCleanup] invalidating auth-related providers (pre signOut)',
    );
    _invalidateAll(ref);
  }

  static void afterSignOut(WidgetRef ref) {
    _invalidateAll(ref);
    print('[AuthSessionCleanup] Riverpod auth/routing providers invalidated');
  }

  /// Cancels state tied to the previous Firebase UID without invalidating the
  /// newly authenticated Firebase user stream.
  static void beforeUidTransition(WidgetRef ref) {
    ref.invalidate(userNotificationSettingsBootstrapProvider);
    ref.invalidate(userNotificationsProvider);
    ref.invalidate(unreadNotificationCountProvider);
    ref.invalidate(currentUserModelProvider);
    ref.invalidate(staffRouteResolutionProvider);
    ref.invalidate(crmStaffAccessProvider);
    ref.invalidate(pendingJobsProvider);
    ref.invalidate(urgentJobsProvider);
    ref.invalidate(allProvidersProvider);
  }

  static void _invalidateAll(WidgetRef ref) {
    // Stop UID-bound reads before invalidating auth. Otherwise an old user's
    // notification listener can issue one final request after sign-out and be
    // correctly rejected by Firestore as unauthenticated.
    ref.invalidate(userNotificationSettingsBootstrapProvider);
    ref.invalidate(userNotificationsProvider);
    ref.invalidate(unreadNotificationCountProvider);
    ref.invalidate(selectedAppModeProvider);
    ref.invalidate(currentUserProvider);
    ref.invalidate(currentUserModelProvider);
    ref.invalidate(staffRouteResolutionProvider);
    ref.invalidate(crmStaffAccessProvider);
    ref.invalidate(pendingJobsProvider);
    ref.invalidate(urgentJobsProvider);
    ref.invalidate(allProvidersProvider);
  }
}
