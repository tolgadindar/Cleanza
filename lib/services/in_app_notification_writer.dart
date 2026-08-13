import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../core/firebase/firestore_bootstrap.dart';
import '../models/notification_settings.dart';

/// Client-side fallback: in-app notification only when Cloud Function dispatch fails.
class InAppNotificationWriter {
  InAppNotificationWriter({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirestoreBootstrap.productionFirestore;

  final FirebaseFirestore _firestore;

  Future<void> createJobCreatedNotification({
    required String customerId,
    required String jobId,
  }) async {
    debugPrint('JOB_CREATE_SUCCESS_JOB_ID: $jobId');

    final authUid = FirebaseAuth.instance.currentUser?.uid;
    debugPrint('NOTIFICATION_CREATE_STARTED');
    debugPrint('NOTIFICATION_CREATE_USER_ID: $authUid');
    debugPrint('NOTIFICATION_CREATE_JOB_ID: $jobId');

    if (authUid == null) {
      debugPrint('NOTIFICATION_CREATE_FAILED_ERROR: not_signed_in');
      return;
    }
    if (authUid != customerId) {
      debugPrint(
        'NOTIFICATION_CREATE_FAILED_ERROR: uid_mismatch authUid=$authUid customerId=$customerId',
      );
      return;
    }

    final resolved = await _resolveJobCreatedChannels(authUid);
    if (!resolved.inAppEnabled) {
      debugPrint('NOTIFICATION_CREATE_FAILED_ERROR: skipped jobCreated.inApp=false');
      return;
    }

    debugPrint('EMAIL_ENABLED_RESOLVED event=jobCreated enabled=${resolved.emailEnabled}');
    debugPrint('SMS_ENABLED_RESOLVED event=jobCreated enabled=${resolved.smsEnabled}');
    debugPrint('INAPP_ENABLED_RESOLVED event=jobCreated enabled=${resolved.inAppEnabled}');

    final payload = {
      'userId': authUid,
      'eventKey': 'jobCreated',
      'title': 'İş talebiniz oluşturuldu',
      'body':
          'İş talebiniz başarıyla oluşturuldu. Uygun ustalara iletilecek.',
      'relatedJobId': jobId,
      'relatedOfferId': null,
      'relatedChatId': null,
      'relatedPaymentId': null,
      'actionRoute': '/job_detail',
      'read': false,
      'readAt': null,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
      'source': 'notification_engine',
      'channelResults': {
        'inApp': {
          'enabled': resolved.inAppEnabled,
          'status': 'created',
        },
        'email': {
          'enabled': resolved.emailEnabled,
          'status': resolved.emailEnabled ? 'skipped' : 'skipped',
        },
        'sms': {
          'enabled': resolved.smsEnabled,
          'status': 'skipped',
        },
      },
    };

    debugPrint('NOTIFICATION_CREATE_PAYLOAD: $payload');

    try {
      final docRef = await _firestore.collection('notifications').add(payload);
      debugPrint('NOTIFICATION_CREATE_SUCCESS_DOC_ID: ${docRef.id}');
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_CREATE_FAILED_ERROR: $error');
      debugPrint('NOTIFICATION_CREATE_FAILED_STACK: $stackTrace');
    }
  }

  Future<_ResolvedChannels> _resolveJobCreatedChannels(String uid) async {
    try {
      final doc = await _firestore.collection('users').doc(uid).get();
      final raw = doc.data()?['notificationSettings'];
      final rawMap = raw is Map ? Map<String, dynamic>.from(raw) : null;
      final merged = NotificationSettings.mergeFromRaw(rawMap);
      final settings = merged.settings;
      return _ResolvedChannels(
        inAppEnabled: _channelEnabled(rawMap, 'jobCreated', 'inApp', settings.jobCreated.inApp),
        emailEnabled: _channelEnabled(rawMap, 'jobCreated', 'email', settings.jobCreated.email),
        smsEnabled: _channelEnabled(rawMap, 'jobCreated', 'sms', settings.jobCreated.sms),
      );
    } catch (e) {
      debugPrint('IN_APP_NOTIFICATION_WRITER_RESOLVE_CHANNELS_FAILED uid=$uid error=$e');
      const defaults = NotificationSettings();
      return _ResolvedChannels(
        inAppEnabled: defaults.jobCreated.inApp,
        emailEnabled: defaults.jobCreated.email,
        smsEnabled: defaults.jobCreated.sms,
      );
    }
  }

  bool _channelEnabled(
    Map<String, dynamic>? raw,
    String eventKey,
    String channelKey,
    bool defaultEnabled,
  ) {
    if (raw == null) return defaultEnabled;
    final event = raw[eventKey];
    if (event is! Map) return defaultEnabled;
    final value = event[channelKey];
    if (value == false) return false;
    if (value == true) return true;
    return defaultEnabled;
  }
}

class _ResolvedChannels {
  const _ResolvedChannels({
    required this.inAppEnabled,
    required this.emailEnabled,
    required this.smsEnabled,
  });

  final bool inAppEnabled;
  final bool emailEnabled;
  final bool smsEnabled;
}
