import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/notifications/push_target.dart';

/// Firebase Cloud Messaging (FCM) + local push display.
class PushNotificationService {
  final FirebaseMessaging _messaging = FirebaseMessaging.instance;
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();

  final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  static final PushNotificationService instance = PushNotificationService._();
  PushNotificationService._();

  String? _initializedForUid;
  StreamSubscription<String>? _tokenRefreshSub;

  Future<void> initialize() async {
    const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
    // No permission question at first launch: getToken() asks after sign-in,
    // when there is something to be notified about.
    const iosSettings = DarwinInitializationSettings(
      requestAlertPermission: false,
      requestBadgePermission: false,
      requestSoundPermission: false,
    );

    const initSettings = InitializationSettings(
      android: androidSettings,
      iOS: iosSettings,
    );

    await _localNotifications.initialize(
      initSettings,
      onDidReceiveNotificationResponse: _onNotificationTapped,
    );

    const androidChannel = AndroidNotificationChannel(
      'default',
      'Genel Bildirimler',
      description: 'Uygulama bildirimleri',
      importance: Importance.high,
    );

    await _localNotifications
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(androidChannel);

    setupForegroundHandler();
    setupNotificationOpenedHandler();
    await handleInitialMessage();
  }

  void _onNotificationTapped(NotificationResponse response) {
    if (response.payload != null) {
      handlePayload(response.payload!);
    }
  }

  Future<String?> getToken() async {
    try {
      final settings = await _messaging.requestPermission(
        alert: true,
        announcement: false,
        badge: true,
        carPlay: false,
        criticalAlert: false,
        provisional: false,
        sound: true,
      );

      if (settings.authorizationStatus == AuthorizationStatus.authorized) {
        await _waitForApnsToken();
        return await _messaging.getToken();
      }
      debugPrint('Notification izni verilmedi');
      return null;
    } catch (e) {
      debugPrint('FCM token alma hatası: $e');
      return null;
    }
  }

  /// On an iPhone getToken() fails until Apple has handed over its own token,
  /// which can take a few seconds after the permission question.
  Future<void> _waitForApnsToken() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.iOS) return;
    for (var i = 0; i < 10; i++) {
      if (await _messaging.getAPNSToken() != null) return;
      await Future<void>.delayed(const Duration(seconds: 1));
    }
  }

  Future<void> saveTokenToFirestore(String userId, String token) async {
    try {
      await _firestore.collection('users').doc(userId).update({
        'fcmToken': token,
        'fcmTokenUpdatedAt': FieldValue.serverTimestamp(),
      });
    } catch (e) {
      debugPrint('Token kaydetme hatası: $e');
    }
  }

  Future<void> initializeForUser(String userId) async {
    if (_initializedForUid == userId) return;
    _initializedForUid = userId;

    // One listener for the account that is signed in now. It starts before
    // getToken(): a token that arrives late is delivered here.
    await _tokenRefreshSub?.cancel();
    _tokenRefreshSub = _messaging.onTokenRefresh.listen((newToken) {
      if (FirebaseAuth.instance.currentUser?.uid == userId) {
        unawaited(saveTokenToFirestore(userId, newToken));
      }
    });

    final token = await getToken();
    if (_initializedForUid != userId) return;
    if (token != null) {
      await saveTokenToFirestore(userId, token);
    } else {
      // Asked again at the next sign-in event instead of never.
      _initializedForUid = null;
    }
  }

  /// Before sign-out: this phone stops receiving the notifications of the
  /// account that is leaving. Never blocks or fails the sign-out.
  Future<void> detachFromUser() async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    _initializedForUid = null;
    await _tokenRefreshSub?.cancel();
    _tokenRefreshSub = null;
    if (kIsWeb || uid == null) return;
    try {
      await _firestore
          .collection('users')
          .doc(uid)
          .update({'fcmToken': FieldValue.delete()})
          .timeout(const Duration(seconds: 3));
    } catch (e) {
      debugPrint('Push token could not be cleared from the account: $e');
    }
    try {
      await _messaging.deleteToken().timeout(const Duration(seconds: 3));
    } catch (e) {
      debugPrint('Push token could not be deleted: $e');
    }
  }

  static Future<void> backgroundMessageHandler(RemoteMessage message) async {
    debugPrint('Background message alındı: ${message.messageId}');
  }

  void setupForegroundHandler() {
    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      _showLocalNotification(
        title: message.notification?.title ?? 'Bildirim',
        body: message.notification?.body ?? '',
        payload: jsonEncode(message.data),
      );
    });
  }

  Future<void> _showLocalNotification({
    required String title,
    required String body,
    String? payload,
  }) async {
    const androidDetails = AndroidNotificationDetails(
      'default',
      'Genel Bildirimler',
      channelDescription: 'Uygulama bildirimleri',
      importance: Importance.high,
      priority: Priority.high,
      showWhen: true,
      icon: '@mipmap/ic_launcher',
    );

    const iosDetails = DarwinNotificationDetails(
      presentAlert: true,
      presentBadge: true,
      presentSound: true,
    );

    const details = NotificationDetails(
      android: androidDetails,
      iOS: iosDetails,
    );

    await _localNotifications.show(
      DateTime.now().millisecondsSinceEpoch ~/ 1000,
      title,
      body,
      details,
      payload: payload,
    );
  }

  void setupNotificationOpenedHandler() {
    FirebaseMessaging.onMessageOpenedApp.listen(_handleDeepLink);
  }

  void _handleDeepLink(RemoteMessage message) {
    unawaited(_open(message.data));
  }

  Future<void> handleInitialMessage() async {
    final initialMessage = await _messaging.getInitialMessage();
    if (initialMessage != null) _handleDeepLink(initialMessage);
  }

  void handlePayload(String payload) {
    try {
      final data = jsonDecode(payload);
      if (data is Map<String, dynamic>) unawaited(_open(data));
    } catch (e) {
      debugPrint('Payload parse hatası: $e');
    }
  }

  Future<void> _open(Map<String, dynamic> data) async {
    final target = pushTargetOf(data);
    if (target == null) return;
    // A tap that starts the app arrives before the first page and before the
    // session is restored.
    for (var i = 0; i < 40; i++) {
      if (navigatorKey.currentState != null &&
          FirebaseAuth.instance.currentUser != null) {
        break;
      }
      await Future<void>.delayed(const Duration(milliseconds: 250));
    }
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;
    final route = target.route == '/job_detail'
        ? await _jobRoute(uid, target.argument!)
        : target.route;
    await navigatorKey.currentState?.pushNamed(
      route,
      arguments: target.argument,
    );
  }

  Future<String> _jobRoute(String uid, String jobId) async {
    Future<String?> field(String collection, String id, String name) async {
      try {
        final doc = await _firestore
            .collection(collection)
            .doc(id)
            .get()
            .timeout(const Duration(seconds: 5));
        return doc.data()?[name]?.toString();
      } catch (_) {
        return null;
      }
    }

    final values = await Future.wait([
      field('jobs', jobId, 'customerId'),
      field('users', uid, 'userType'),
    ]);
    return jobRouteForViewer(
      viewerUid: uid,
      jobCustomerId: values[0],
      viewerUserType: values[1],
    );
  }
}
