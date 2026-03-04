import 'package:flutter/material.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

/// Firebase Cloud Messaging (FCM) + Local Notifications Service
/// Push notification yönetimi için kullanılır
class NotificationService {
  final FirebaseMessaging _messaging = FirebaseMessaging.instance;
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;
  final FlutterLocalNotificationsPlugin _localNotifications = FlutterLocalNotificationsPlugin();
  
  // Navigator key for deep linking
  final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  // Singleton instance
  static final NotificationService instance = NotificationService._();
  NotificationService._();

  /// Initialize notification service
  Future<void> initialize() async {
    // Local notifications setup
    const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosSettings = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    const initSettings = InitializationSettings(
      android: androidSettings,
      iOS: iosSettings,
    );

    await _localNotifications.initialize(
      initSettings,
      onDidReceiveNotificationResponse: _onNotificationTapped,
    );

    // Create notification channel for Android
    const androidChannel = AndroidNotificationChannel(
      'default',
      'Genel Bildirimler',
      description: 'Uygulama bildirimleri',
      importance: Importance.high,
    );

    await _localNotifications
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(androidChannel);

    // Setup FCM handlers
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

  /// FCM token'ı al
  Future<String?> getToken() async {
    try {
      // Notification izni iste (iOS için)
      NotificationSettings settings = await _messaging.requestPermission(
        alert: true,
        announcement: false,
        badge: true,
        carPlay: false,
        criticalAlert: false,
        provisional: false,
        sound: true,
      );

      if (settings.authorizationStatus == AuthorizationStatus.authorized) {
        final String? token = await _messaging.getToken();
        debugPrint('FCM Token: $token');
        return token;
      } else {
        debugPrint('Notification izni verilmedi');
        return null;
      }
    } catch (e) {
      debugPrint('FCM token alma hatası: $e');
      return null;
    }
  }

  /// Token'ı Firestore'a kaydet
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

  /// Token'ı güncelle ve Firestore'a kaydet
  Future<void> initializeForUser(String userId) async {
    final token = await getToken();
    if (token != null) {
      await saveTokenToFirestore(userId, token);
    }

    // Token yenilendiğinde otomatik güncelle
    _messaging.onTokenRefresh.listen((newToken) async {
      debugPrint('FCM Token yenilendi: $newToken');
      await saveTokenToFirestore(userId, newToken);
    });
  }

  /// Background message handler (top-level function olmalı)
  /// Bu fonksiyon main.dart'ta tanımlanmalı
  static Future<void> backgroundMessageHandler(RemoteMessage message) async {
    debugPrint('Background message alındı: ${message.messageId}');
    debugPrint('Title: ${message.notification?.title}');
    debugPrint('Body: ${message.notification?.body}');
  }

  /// Foreground message handler setup
  void setupForegroundHandler() {
    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      debugPrint('Foreground message alındı: ${message.messageId}');

      // Local notification göster
      _showLocalNotification(
        title: message.notification?.title ?? 'Bildirim',
        body: message.notification?.body ?? '',
        payload: message.data.toString(),
      );
    });
  }

  /// Local notification göster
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

  /// Notification açıldığında (app kapalıyken)
  void setupNotificationOpenedHandler() {
    FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
      debugPrint('Notification açıldı: ${message.messageId}');
      _handleDeepLink(message);
    });
  }

  void _handleDeepLink(RemoteMessage message) {
    final data = message.data;
    if (data.containsKey('jobId')) {
      final jobId = data['jobId'];
      _navigateToJobDetail(jobId);
    } else if (data.containsKey('chatId')) {
      final chatId = data['chatId'];
      _navigateToChatDetail(chatId);
    }
  }

  /// App kapalıyken notification'a tıklandığında
  Future<void> handleInitialMessage() async {
    final RemoteMessage? initialMessage = await _messaging.getInitialMessage();
    if (initialMessage != null) {
      debugPrint('Initial message: ${initialMessage.messageId}');

      // Deep linking işlemleri
      _handleDeepLink(initialMessage);
    }
  }

  /// Payload verisine göre yönlendirme (Local Notification için)
  void handlePayload(String payload) {
    // Payload genellikle Map'in toString()'idir veya JSON'dur.
    // Burada JSON formatında beklediğimizi varsayalım veya basit parse yapalım.
    try {
      // payload: "jobId: 123, type: job" gibi bir string ise basitçe kontrol edelim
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
    // Not: Navigator routes tanımı yapılmalı veya direkt widget pushlanmalı
  }

  void _navigateToChatDetail(String chatId) {
    navigatorKey.currentState?.pushNamed('/chat_detail', arguments: chatId);
  }

  /// Topic'e subscribe ol (örnek: kategori bazlı bildirimler)
  Future<void> subscribeToTopic(String topic) async {
    try {
      await _messaging.subscribeToTopic(topic);
      debugPrint('Topic\'e abone olundu: $topic');
    } catch (e) {
      debugPrint('Topic subscribe hatası: $e');
    }
  }

  /// Topic'ten unsubscribe ol
  Future<void> unsubscribeFromTopic(String topic) async {
    try {
      await _messaging.unsubscribeFromTopic(topic);
      debugPrint('Topic aboneliği iptal edildi: $topic');
    } catch (e) {
      debugPrint('Topic unsubscribe hatası: $e');
    }
  }
}
