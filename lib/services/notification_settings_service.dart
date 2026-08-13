import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/communication_consent.dart';
import '../models/notification_settings.dart';

/// Persists event/channel notification preferences on `users/{uid}.notificationSettings`.
class NotificationSettingsService {
  NotificationSettingsService({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  Future<NotificationSettings> ensureUserNotificationSettings(String uid) async {
    debugPrint('NOTIFICATION_SETTINGS_ENSURE_STARTED uid=$uid');
    try {
      final doc = await _firestore.collection('users').doc(uid).get();
      if (!doc.exists) {
        debugPrint('NOTIFICATION_SETTINGS_ENSURE_FAILED uid=$uid reason=user_not_found');
        return NotificationSettings.defaults();
      }

      final raw = doc.data()?['notificationSettings'];
      final rawMap = raw is Map ? Map<String, dynamic>.from(raw) : null;
      final result = NotificationSettings.mergeFromRaw(rawMap);

      if (result.writeNeeded) {
        await _persistSettings(uid, result.settings, mode: result.mode);
      } else {
        debugPrint('NOTIFICATION_SETTINGS_EXISTING_PRESERVED uid=$uid');
      }

      return result.settings;
    } catch (e, st) {
      debugPrint('NOTIFICATION_SETTINGS_ENSURE_FAILED uid=$uid error=$e\n$st');
      return NotificationSettings.defaults();
    }
  }

  Future<NotificationSettings> getNotificationSettings(String uid) async {
    return ensureUserNotificationSettings(uid);
  }

  @Deprecated('Use ensureUserNotificationSettings')
  Future<NotificationSettings> ensureDefaultNotificationSettings(String uid) async {
    return ensureUserNotificationSettings(uid);
  }

  Future<void> updateNotificationSettings(
    String uid,
    NotificationSettings settings,
  ) async {
    debugPrint('NOTIFICATION_SETTINGS_SAVE_STARTED uid=$uid');
    try {
      await _persistSettings(uid, settings);
      debugPrint('NOTIFICATION_SETTINGS_SAVE_SUCCESS uid=$uid');
    } catch (e, st) {
      debugPrint('NOTIFICATION_SETTINGS_SAVE_FAILED uid=$uid error=$e\n$st');
      rethrow;
    }
  }

  Future<void> updateNotificationChannel(
    String uid,
    String eventKey,
    String channelKey,
    bool value, {
    NotificationSettings? current,
  }) async {
    debugPrint(
      'NOTIFICATION_CHANNEL_TOGGLE_CHANGED uid=$uid event=$eventKey channel=$channelKey value=$value',
    );
    final base = current ?? await getNotificationSettings(uid);
    final next = base.updateChannel(eventKey, channelKey, value);
    await updateNotificationSettings(uid, next);
  }

  Future<CommunicationConsent> getCommunicationConsent(String uid) async {
    try {
      final doc = await _firestore.collection('users').doc(uid).get();
      final raw = doc.data()?['communicationConsent'];
      if (raw is Map) {
        return CommunicationConsent.fromMap(Map<String, dynamic>.from(raw));
      }
      final defaults = CommunicationConsent.defaults();
      await _persistCommunicationConsent(uid, defaults, ensureCreated: true);
      return defaults;
    } catch (e) {
      debugPrint('NOTIFICATION_SETTINGS_GET_CONSENT_FAILED uid=$uid error=$e');
      return CommunicationConsent.defaults();
    }
  }

  Future<void> updateCommunicationConsent(
    String uid,
    CommunicationConsent consent,
  ) async {
    await _persistCommunicationConsent(uid, consent);
  }

  Future<bool> isActiveAdmin(String uid) async {
    try {
      final doc = await _firestore.collection('admins').doc(uid).get();
      return doc.exists && doc.data()?['isActive'] == true;
    } catch (e) {
      debugPrint('NOTIFICATION_SETTINGS_IS_ACTIVE_ADMIN_FAILED uid=$uid error=$e');
      return false;
    }
  }

  Future<void> _persistCommunicationConsent(
    String uid,
    CommunicationConsent consent, {
    bool ensureCreated = false,
  }) async {
    if (ensureCreated) {
      debugPrint('COMMUNICATION_CONSENT_DEFAULTS_CREATED uid=$uid');
    }
    await _firestore.collection('users').doc(uid).set(
      {
        'communicationConsent': consent.toMap(),
        'updatedAt': FieldValue.serverTimestamp(),
      },
      SetOptions(merge: true),
    );
  }

  Future<void> _persistSettings(
    String uid,
    NotificationSettings settings, {
    NotificationSettingsEnsureMode? mode,
  }) async {
    switch (mode) {
      case NotificationSettingsEnsureMode.missingDefaults:
        debugPrint('NOTIFICATION_SETTINGS_MISSING_DEFAULTS_WRITTEN uid=$uid');
      case NotificationSettingsEnsureMode.partialDefaults:
        debugPrint('NOTIFICATION_SETTINGS_PARTIAL_DEFAULTS_MERGED uid=$uid');
      case NotificationSettingsEnsureMode.existingPreserved:
      case null:
        if (mode == null) {
          debugPrint('NOTIFICATION_SETTINGS_SAVE_STARTED uid=$uid');
        }
    }

    await _firestore.collection('users').doc(uid).set(
      {
        'notificationSettings': settings.toMap(),
        'updatedAt': FieldValue.serverTimestamp(),
      },
      SetOptions(merge: true),
    );
  }
}
