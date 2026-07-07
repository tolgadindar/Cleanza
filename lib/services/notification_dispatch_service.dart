import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import 'in_app_notification_writer.dart';

/// Dispatches notification events through backend Cloud Functions (Admin SDK).
class NotificationDispatchService {
  NotificationDispatchService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  /// Runs full notification engine (in-app + email + SMS) via Cloud Functions.
  Future<void> dispatchJobCreated({
    required String jobId,
    required String customerId,
  }) async {
    debugPrint('NOTIFICATION_DISPATCH_STARTED event=jobCreated jobId=$jobId');
    try {
      final result = await _functions.httpsCallable('createInAppNotification').call({
        'jobId': jobId,
      });
      debugPrint('NOTIFICATION_DISPATCH_SUCCESS event=jobCreated result=$result');
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_DISPATCH_FAILED event=jobCreated error=$error\n$stackTrace');
      await InAppNotificationWriter().createJobCreatedNotification(
        customerId: customerId,
        jobId: jobId,
      );
    }
  }

  Future<void> dispatchOfferReceived({
    required String jobId,
    required String offerId,
  }) async {
    debugPrint('NOTIFICATION_DISPATCH_STARTED event=offerReceived offerId=$offerId');
    try {
      final result = await _functions.httpsCallable('dispatchNotification').call({
        'eventKey': 'offerReceived',
        'jobId': jobId,
        'offerId': offerId,
      });
      debugPrint('NOTIFICATION_DISPATCH_SUCCESS event=offerReceived result=$result');
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_DISPATCH_FAILED event=offerReceived error=$error\n$stackTrace');
    }
  }

  Future<void> dispatchOfferAccepted({
    required String jobId,
    required String offerId,
    required String providerId,
  }) async {
    debugPrint('NOTIFICATION_DISPATCH_STARTED event=offerAccepted offerId=$offerId');
    try {
      final result = await _functions.httpsCallable('dispatchNotification').call({
        'eventKey': 'offerAccepted',
        'jobId': jobId,
        'offerId': offerId,
        'targetUserId': providerId,
      });
      debugPrint('NOTIFICATION_DISPATCH_SUCCESS event=offerAccepted result=$result');
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_DISPATCH_FAILED event=offerAccepted error=$error\n$stackTrace');
    }
  }

  Future<void> dispatchMessageReceived({
    required String chatId,
    required String targetUserId,
  }) async {
    debugPrint('NOTIFICATION_DISPATCH_STARTED event=messageReceived chatId=$chatId');
    try {
      await _functions.httpsCallable('dispatchNotification').call({
        'eventKey': 'messageReceived',
        'chatId': chatId,
        'targetUserId': targetUserId,
      });
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_DISPATCH_FAILED event=messageReceived error=$error\n$stackTrace');
    }
  }

  Future<Map<String, dynamic>> sendTestEmailNotification() async {
    debugPrint('EMAIL_TEST_NOTIFICATION_STARTED');
    final result = await _functions.httpsCallable('sendTestEmailNotification').call();
    final data = result.data;
    if (data is Map) {
      return Map<String, dynamic>.from(data);
    }
    return {'status': 'unknown'};
  }
}
