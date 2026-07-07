import 'package:cloud_firestore/cloud_firestore.dart';

/// Legal/compliance communication consent stored on `users/{uid}.communicationConsent`.
class CommunicationConsent {
  const CommunicationConsent({
    this.transactionalEmail = true,
    this.transactionalSms = false,
    this.marketingEmail = false,
    this.marketingSms = false,
    this.consentUpdatedAt,
  });

  final bool transactionalEmail;
  final bool transactionalSms;
  final bool marketingEmail;
  final bool marketingSms;
  final DateTime? consentUpdatedAt;

  factory CommunicationConsent.defaults() => const CommunicationConsent();

  factory CommunicationConsent.fromMap(Map<String, dynamic>? map) {
    if (map == null || map.isEmpty) return CommunicationConsent.defaults();
    return CommunicationConsent(
      transactionalEmail: map['transactionalEmail'] is bool
          ? map['transactionalEmail'] as bool
          : true,
      transactionalSms: map['transactionalSms'] is bool
          ? map['transactionalSms'] as bool
          : false,
      marketingEmail:
          map['marketingEmail'] is bool ? map['marketingEmail'] as bool : false,
      marketingSms: map['marketingSms'] is bool ? map['marketingSms'] as bool : false,
      consentUpdatedAt: _parseDate(map['consentUpdatedAt']),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'transactionalEmail': transactionalEmail,
      'transactionalSms': transactionalSms,
      'marketingEmail': marketingEmail,
      'marketingSms': marketingSms,
      'consentUpdatedAt': consentUpdatedAt != null
          ? Timestamp.fromDate(consentUpdatedAt!)
          : FieldValue.serverTimestamp(),
    };
  }

  CommunicationConsent copyWith({
    bool? transactionalEmail,
    bool? transactionalSms,
    bool? marketingEmail,
    bool? marketingSms,
  }) {
    return CommunicationConsent(
      transactionalEmail: transactionalEmail ?? this.transactionalEmail,
      transactionalSms: transactionalSms ?? this.transactionalSms,
      marketingEmail: marketingEmail ?? this.marketingEmail,
      marketingSms: marketingSms ?? this.marketingSms,
      consentUpdatedAt: DateTime.now(),
    );
  }

  static DateTime? _parseDate(dynamic value) {
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    return null;
  }
}
