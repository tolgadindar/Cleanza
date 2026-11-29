import 'package:cloud_firestore/cloud_firestore.dart';

class NotificationChannelResult {
  const NotificationChannelResult({
    required this.enabled,
    required this.status,
  });

  final bool enabled;
  final String status;

  factory NotificationChannelResult.fromMap(Map<String, dynamic>? map) {
    if (map == null) {
      return const NotificationChannelResult(enabled: false, status: 'skipped');
    }
    return NotificationChannelResult(
      enabled: map['enabled'] == true,
      status: map['status'] as String? ?? 'skipped',
    );
  }
}

class AppNotificationChannelResults {
  const AppNotificationChannelResults({
    required this.inApp,
    required this.email,
    required this.sms,
  });

  final NotificationChannelResult inApp;
  final NotificationChannelResult email;
  final NotificationChannelResult sms;

  factory AppNotificationChannelResults.fromMap(Map<String, dynamic>? map) {
    final data = map ?? const {};
    return AppNotificationChannelResults(
      inApp: NotificationChannelResult.fromMap(
        data['inApp'] as Map<String, dynamic>?,
      ),
      email: NotificationChannelResult.fromMap(
        data['email'] as Map<String, dynamic>?,
      ),
      sms: NotificationChannelResult.fromMap(
        data['sms'] as Map<String, dynamic>?,
      ),
    );
  }

  bool get isVisibleInApp => inApp.status == 'created';
}

class AppNotification {
  const AppNotification({
    required this.id,
    required this.userId,
    required this.eventKey,
    required this.title,
    required this.body,
    required this.channelResults,
    required this.read,
    this.relatedJobId,
    this.relatedOfferId,
    this.relatedChatId,
    this.relatedPaymentId,
    this.actionRoute,
    this.reminderGroupId,
    this.reminderStep,
    this.scheduledFor,
    this.createdAt,
    this.updatedAt,
    this.deliveredAt,
    this.source = 'notification_engine',
  });

  final String id;
  final String userId;
  final String eventKey;
  final String title;
  final String body;
  final AppNotificationChannelResults channelResults;
  final bool read;
  final String? relatedJobId;
  final String? relatedOfferId;
  final String? relatedChatId;
  final String? relatedPaymentId;
  final String? actionRoute;
  final String? reminderGroupId;
  final int? reminderStep;
  final DateTime? scheduledFor;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? deliveredAt;
  final String source;

  bool get isVisibleInApp {
    if (channelResults.inApp.status == 'created') return true;
    // Legacy notifications without channelResults still show in inbox.
    if (title.trim().isNotEmpty && userId.trim().isNotEmpty) {
      return true;
    }
    return false;
  }

  String get eventTypeLabel => eventTypeLabelFor(eventKey);

  static String eventTypeLabelFor(String eventKey) {
    switch (eventKey) {
      case 'jobCreated':
        return 'İş oluşturuldu';
      case 'offerReceived':
        return 'Yeni teklif';
      case 'offerAccepted':
        return 'Teklif kabul';
      case 'messageReceived':
        return 'Mesaj';
      case 'paymentStatus':
        return 'Ödeme';
      case 'providerApplicationStatus':
        return 'Usta başvuru';
      case 'providerApplicationReceived':
        return 'Yeni usta başvurusu';
      case 'jobStatusChanged':
        return 'İş durumu';
      case 'reviewRequest':
        return 'Değerlendirme';
      case 'marketing':
        return 'Kampanya';
      default:
        return 'Bildirim';
    }
  }

  factory AppNotification.fromFirestore(String id, Map<String, dynamic> map) {
    return AppNotification(
      id: id,
      userId: map['userId'] as String? ?? '',
      eventKey: map['eventKey'] as String? ?? '',
      title: map['title'] as String? ?? '',
      body: map['body'] as String? ?? '',
      channelResults: AppNotificationChannelResults.fromMap(
        map['channelResults'] as Map<String, dynamic>?,
      ),
      read: map['read'] == true,
      relatedJobId: map['relatedJobId'] as String?,
      relatedOfferId: map['relatedOfferId'] as String?,
      relatedChatId: map['relatedChatId'] as String?,
      relatedPaymentId: map['relatedPaymentId'] as String?,
      actionRoute: map['actionRoute'] as String?,
      reminderGroupId: map['reminderGroupId'] as String?,
      reminderStep: map['reminderStep'] as int?,
      scheduledFor: _parseDate(map['scheduledFor']),
      createdAt: _parseDate(map['createdAt']),
      updatedAt: _parseDate(map['updatedAt']),
      deliveredAt: _parseDate(map['deliveredAt']),
      source: map['source'] as String? ?? 'notification_engine',
    );
  }

  static DateTime? _parseDate(dynamic value) {
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    if (value is int) {
      return DateTime.fromMillisecondsSinceEpoch(value);
    }
    if (value is String && value.trim().isNotEmpty) {
      return DateTime.tryParse(value.trim());
    }
    return null;
  }
}
