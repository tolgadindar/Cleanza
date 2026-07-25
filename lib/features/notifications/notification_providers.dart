import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../models/app_notification.dart';
import '../../services/notification_service.dart';
import '../../services/notification_settings_service.dart';

final notificationServiceProvider = Provider<NotificationService>(
  (ref) => NotificationService.instance,
);

final notificationSettingsServiceProvider =
    Provider<NotificationSettingsService>(
      (ref) => NotificationSettingsService(),
    );

/// Ensures every signed-in user has complete notificationSettings after login.
final userNotificationSettingsBootstrapProvider =
    FutureProvider.autoDispose<void>((ref) async {
      final authUser = ref.watch(currentUserProvider).valueOrNull;
      if (authUser == null || authUser.uid.isEmpty) return;
      await ref
          .read(notificationSettingsServiceProvider)
          .ensureUserNotificationSettings(authUser.uid);
    });

final userNotificationsProvider = StreamProvider.autoDispose
    .family<List<AppNotification>, String>((ref, uid) {
      return ref.watch(notificationServiceProvider).watchUserNotifications(uid);
    });

final unreadNotificationCountProvider = StreamProvider.autoDispose
    .family<int, String>((ref, uid) {
      return ref.watch(notificationServiceProvider).watchUnreadCount(uid);
    });
