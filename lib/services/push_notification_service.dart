import 'package:flutter/material.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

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
    debugPrint('Notification tapped: ${response.payload}');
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
        final token = await _messaging.getToken();
        debugPrint('FCM Token: $token');
        return token;
      }
      debugPrint('Notification izni verilmedi');
      return null;
    } catch (e) {
      debugPrint('FCM token alma hatası: $e');
      return null;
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

    final token = await getToken();
    if (token != null) {
      await saveTokenToFirestore(userId, token);
    }

    _messaging.onTokenRefresh.listen((newToken) async {
      debugPrint('FCM Token yenilendi: $newToken');
      await saveTokenToFirestore(userId, newToken);
    });
  }

  static Future<void> backgroundMessageHandler(RemoteMessage message) async {
    debugPrint('Background message alındı: ${message.messageId}');
  }

  void setupForegroundHandler() {
    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      _showLocalNotification(
        title: message.notification?.title ?? 'Bildirim',
        body: message.notification?.body ?? '',
        payload: message.data.toString(),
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
    final data = message.data;
    if (data.containsKey('jobId')) {
      _navigateToJobDetail(data['jobId']!);
    } else if (data.containsKey('chatId')) {
      _navigateToChatDetail(data['chatId']!);
    } else if (broadcastTapRoutes.contains(data['route'])) {
      // CRM Toplu Mesaj tap target — same allowlist as the backend
      // (BROADCAST_ACTION_ROUTES in broadcast_campaign.ts).
      navigatorKey.currentState?.pushNamed(data['route']!);
    }
  }

  /// Pages a broadcast push may open; mirrors BROADCAST_ACTION_ROUTES in
  /// functions/src/notifications/broadcast_campaign.ts.
  static const Set<String> broadcastTapRoutes = {
    '/provider_products',
    '/products',
  };

  Future<void> handleInitialMessage() async {
    final initialMessage = await _messaging.getInitialMessage();
    if (initialMessage != null) {
      _handleDeepLink(initialMessage);
    }
  }

  void handlePayload(String payload) {
    try {
      if (payload.contains('jobId')) {
        final jobIdMatch = RegExp(r'jobId: ([^,}]+)').firstMatch(payload);
        if (jobIdMatch != null) {
          _navigateToJobDetail(jobIdMatch.group(1)!);
        }
      }
    } catch (e) {
      debugPrint('Payload parse hatası: $e');
    }
  }

  void _navigateToJobDetail(String jobId) {
    navigatorKey.currentState?.pushNamed('/job_detail', arguments: jobId);
  }

  void _navigateToChatDetail(String chatId) {
    navigatorKey.currentState?.pushNamed('/chat_detail', arguments: chatId);
  }
}
