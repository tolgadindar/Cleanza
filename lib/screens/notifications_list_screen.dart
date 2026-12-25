import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:intl/intl.dart';

import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import '../features/notifications/notification_providers.dart';
import '../models/app_notification.dart';
import '../utils/feedback_utils.dart';
import '../widgets/common/linkified_text.dart';

class NotificationsListScreen extends ConsumerWidget {
  const NotificationsListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: _appBar(context),
        body: Center(
          child: Text(
            'Bildirimleri görmek için giriş yapmalısınız.',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final notificationsAsync = ref.watch(userNotificationsProvider(uid));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: _appBar(
        context,
        onMarkAllRead: () => _markAllAsRead(context, ref, uid),
      ),
      body: notificationsAsync.when(
        loading: () => Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (error, stackTrace) {
          debugPrint(
            'NOTIFICATION_LIST_LOAD_FAILED error=$error\n$stackTrace',
          );
          return Center(
            child: Padding(
              padding: EdgeInsets.all(24.w),
              child: Text(
                'Bildirimler yüklenemedi. Lütfen tekrar deneyin.',
                style: TextStyle(color: AppTheme.textCream),
                textAlign: TextAlign.center,
              ),
            ),
          );
        },
        data: (items) {
          if (items.isEmpty) {
            return Center(
              child: Padding(
                padding: EdgeInsets.all(24.w),
                child: Text(
                  'Henüz bildiriminiz yok.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: 15,
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          return ListView.separated(
            padding: EdgeInsets.all(16.w),
            itemCount: items.length,
            separatorBuilder: (_, __) => SizedBox(height: 10.h),
            itemBuilder: (context, index) {
              return _NotificationCard(
                notification: items[index],
                onTap: () => _openNotification(context, ref, items[index]),
              );
            },
          );
        },
      ),
    );
  }

  PreferredSizeWidget _appBar(
    BuildContext context, {
    VoidCallback? onMarkAllRead,
  }) {
    return AppBar(
      title: Text(
        'Bildirimler',
        style: TextStyle(color: AppTheme.textCream),
      ),
      backgroundColor: AppTheme.backgroundOlive,
      elevation: 0,
      iconTheme: IconThemeData(color: AppTheme.textCream),
      actions: [
        TextButton(
          onPressed: onMarkAllRead,
          child: Text(
            'Tümünü okundu işaretle',
            style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
          ),
        ),
      ],
    );
  }

  Future<void> _markAllAsRead(
    BuildContext context,
    WidgetRef ref,
    String uid,
  ) async {
    try {
      await ref.read(notificationServiceProvider).markAllAsRead(uid);
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        'Tüm bildirimler okundu olarak işaretlendi.',
        type: FeedbackType.success,
      );
    } catch (e) {
      if (!context.mounted) return;
      showThemedSnackBar(
        context,
        SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
        type: FeedbackType.error,
      );
    }
  }

  Future<void> _openNotification(
    BuildContext context,
    WidgetRef ref,
    AppNotification notification,
  ) async {
    if (!notification.read) {
      await ref.read(notificationServiceProvider).markAsRead(notification.id);
    }

    if (!context.mounted) return;

    if (notification.actionRoute != null &&
        notification.actionRoute!.trim().isNotEmpty) {
      final route = notification.actionRoute!.trim();
      if ((route.startsWith('/job_detail') ||
              route.startsWith('/customer-job-detail/')) &&
          notification.relatedJobId != null) {
        Navigator.pushNamed(
          context,
          '/job_detail',
          arguments: notification.relatedJobId,
        );
        return;
      }
      if (route.startsWith('/provider_job_detail') && notification.relatedJobId != null) {
        Navigator.pushNamed(
          context,
          '/provider_job_detail',
          arguments: notification.relatedJobId,
        );
        return;
      }
      if (route.startsWith('/chat_detail') && notification.relatedChatId != null) {
        Navigator.pushNamed(
          context,
          '/chat_detail',
          arguments: notification.relatedChatId,
        );
        return;
      }
      Navigator.pushNamed(context, route);
      return;
    }

    if (notification.relatedJobId != null) {
      Navigator.pushNamed(
        context,
        '/job_detail',
        arguments: notification.relatedJobId,
      );
      return;
    }

    if (notification.relatedChatId != null) {
      Navigator.pushNamed(
        context,
        '/chat_detail',
        arguments: notification.relatedChatId,
      );
    }
  }
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({
    required this.notification,
    required this.onTap,
  });

  final AppNotification notification;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dateText = notification.createdAt != null
        ? DateFormat('dd MMM yyyy, HH:mm', 'tr_TR').format(notification.createdAt!)
        : '';

    return Material(
      color: notification.read
          ? AppTheme.surfaceOlive
          : AppTheme.surfaceOlive.withValues(alpha: 0.95),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: EdgeInsets.all(14.w),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: notification.read
                  ? AppTheme.secondaryGrey.withValues(alpha: 0.25)
                  : AppTheme.accentMustard.withValues(alpha: 0.45),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 8,
                height: 8,
                margin: EdgeInsets.only(top: 6.h, right: 10.w),
                decoration: BoxDecoration(
                  color: notification.read
                      ? Colors.transparent
                      : AppTheme.accentMustard,
                  shape: BoxShape.circle,
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 3.h),
                          decoration: BoxDecoration(
                            color: AppTheme.accentMustard.withValues(alpha: 0.18),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            notification.eventTypeLabel,
                            style: TextStyle(
                              color: AppTheme.accentMustard.withValues(alpha: 0.95),
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const Spacer(),
                        if (dateText.isNotEmpty)
                          Text(
                            dateText,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.55),
                              fontSize: 11,
                            ),
                          ),
                      ],
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      notification.title,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight:
                            notification.read ? FontWeight.w600 : FontWeight.w700,
                        fontSize: 14,
                      ),
                    ),
                    SizedBox(height: 6.h),
                    LinkifiedText(
                      notification.body,
                      linkColor: AppTheme.accentMustard,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                        fontSize: 13,
                        height: 1.35,
                      ),
                    ),
                    if (dateText.isNotEmpty) ...[
                      SizedBox(height: 8.h),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
