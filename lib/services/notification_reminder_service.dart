import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

/// Client helper for scheduled notification reminders (read + cancel via backend).
class NotificationReminderService {
  NotificationReminderService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _firestore;
  final FirebaseFunctions _functions;

  Stream<List<Map<String, dynamic>>> watchPendingReminders(String userId) {
    return _firestore
        .collection('notification_reminders')
        .where('userId', isEqualTo: userId)
        .where('status', isEqualTo: 'scheduled')
        .snapshots()
        .map((snapshot) {
          final items = snapshot.docs
              .map((doc) => {'id': doc.id, ...doc.data()})
              .toList();
          items.sort((a, b) {
            final aTime = a['scheduledFor'];
            final bTime = b['scheduledFor'];
            if (aTime is Timestamp && bTime is Timestamp) {
              return aTime.compareTo(bTime);
            }
            return 0;
          });
          return items;
        });
  }

  Future<void> cancelOfferReminders({
    required String jobId,
    String? offerId,
    String reason = 'offer_viewed',
  }) async {
    debugPrint('REMINDER_CANCEL_REQUEST jobId=$jobId offerId=$offerId');
    try {
      await _functions.httpsCallable('cancelNotificationReminders').call({
        'jobId': jobId,
        if (offerId != null) 'offerId': offerId,
        if (offerId != null) 'reminderGroupId': 'offerReceived_${jobId}_$offerId',
        'reason': reason,
      });
      debugPrint('REMINDER_CANCELLED jobId=$jobId offerId=$offerId');
    } catch (error, stackTrace) {
      debugPrint('REMINDER_CANCEL_FAILED jobId=$jobId error=$error\n$stackTrace');
    }
  }

  Future<void> cancelJobCreatedReminders({
    required String jobId,
    String reason = 'job_closed',
  }) async {
    try {
      await _functions.httpsCallable('cancelNotificationReminders').call({
        'jobId': jobId,
        'reminderGroupId': 'jobCreated_$jobId',
        'reason': reason,
      });
    } catch (error, stackTrace) {
      debugPrint('REMINDER_CANCEL_FAILED jobId=$jobId error=$error\n$stackTrace');
    }
  }
}
