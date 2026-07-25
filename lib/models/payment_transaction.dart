import 'package:cloud_firestore/cloud_firestore.dart';

/// Firestore `payments/{paymentId}` lifecycle status.
enum PaymentTransactionStatus {
  pending,
  paid,
  failed,
  cancelled,
  refunded;

  static PaymentTransactionStatus fromString(String? raw) {
    if (raw == null || raw.isEmpty) return PaymentTransactionStatus.pending;
    if (raw == 'paid_held' || raw == 'provider_release_approved') {
      return PaymentTransactionStatus.paid;
    }
    if (raw == 'awaiting_customer_payment' ||
        raw == 'verification_pending' ||
        raw == 'fraud_review' ||
        raw == 'initialization_pending' ||
        raw == 'release_pending') {
      return PaymentTransactionStatus.pending;
    }
    return PaymentTransactionStatus.values.firstWhere(
      (value) => value.name == raw,
      orElse: () => PaymentTransactionStatus.pending,
    );
  }

  String get firestoreValue => name;
}

/// Provider-neutral payment document model (iyzico-ready).
class PaymentTransaction {
  const PaymentTransaction({
    required this.id,
    required this.userId,
    required this.customerId,
    required this.jobId,
    required this.amount,
    this.providerId,
    this.currency = 'TRY',
    this.provider = 'iyzico',
    this.status = PaymentTransactionStatus.pending,
    this.iyzicoToken,
    this.iyzicoPaymentId,
    this.iyzicoConversationId,
    this.paymentPageUrl,
    this.createdAt,
    this.updatedAt,
    this.paidAt,
    this.source = 'customer_app',
    this.rawState,
  });

  final String id;
  final String userId;
  final String customerId;
  final String jobId;
  final String? providerId;
  final double amount;
  final String currency;
  final String provider;
  final PaymentTransactionStatus status;
  final String? iyzicoToken;
  final String? iyzicoPaymentId;
  final String? iyzicoConversationId;
  final String? paymentPageUrl;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? paidAt;
  final String source;

  /// Canonical backend payment state (e.g. paid_held).
  final String? rawState;

  bool get isPaid => status == PaymentTransactionStatus.paid;
  bool get isPending => status == PaymentTransactionStatus.pending;
  bool get hasCheckoutUrl =>
      paymentPageUrl != null && paymentPageUrl!.trim().isNotEmpty;

  factory PaymentTransaction.fromMap(String id, Map<String, dynamic> map) {
    return PaymentTransaction(
      id: id,
      userId: map['userId'] as String? ?? map['customerId'] as String? ?? '',
      customerId:
          map['customerId'] as String? ?? map['userId'] as String? ?? '',
      jobId: map['jobId'] as String? ?? '',
      providerId: map['providerId'] as String?,
      amount:
          (map['amount'] as num?)?.toDouble() ??
          ((map['grossMinor'] as num?)?.toDouble() ?? 0) / 100,
      currency: map['currency'] as String? ?? 'TRY',
      provider: map['provider'] as String? ?? 'iyzico',
      status: PaymentTransactionStatus.fromString(
        map['state'] as String? ?? map['status'] as String?,
      ),
      rawState: map['state'] as String? ?? map['status'] as String?,
      iyzicoToken: map['iyzicoToken'] as String?,
      iyzicoPaymentId: map['iyzicoPaymentId'] as String?,
      iyzicoConversationId: map['iyzicoConversationId'] as String?,
      paymentPageUrl: map['paymentPageUrl'] as String?,
      createdAt: _parseDate(map['createdAt']),
      updatedAt: _parseDate(map['updatedAt']),
      paidAt: _parseDate(map['paidAt']),
      source: map['source'] as String? ?? 'customer_app',
    );
  }

  factory PaymentTransaction.fromCallableResult(Map<dynamic, dynamic> data) {
    final map = Map<String, dynamic>.from(data);
    final id =
        map['paymentIntentId'] as String? ??
        map['paymentId'] as String? ??
        map['id'] as String? ??
        '';
    return PaymentTransaction.fromMap(id, map);
  }

  Map<String, dynamic> toMap() {
    return {
      'userId': userId,
      'customerId': customerId,
      'jobId': jobId,
      if (providerId != null) 'providerId': providerId,
      'amount': amount,
      'currency': currency,
      'provider': provider,
      'status': status.firestoreValue,
      if (iyzicoToken != null) 'iyzicoToken': iyzicoToken,
      if (iyzicoPaymentId != null) 'iyzicoPaymentId': iyzicoPaymentId,
      if (iyzicoConversationId != null)
        'iyzicoConversationId': iyzicoConversationId,
      if (paymentPageUrl != null) 'paymentPageUrl': paymentPageUrl,
      if (createdAt != null) 'createdAt': Timestamp.fromDate(createdAt!),
      if (updatedAt != null) 'updatedAt': Timestamp.fromDate(updatedAt!),
      if (paidAt != null) 'paidAt': Timestamp.fromDate(paidAt!),
      'source': source,
    };
  }

  static DateTime? _parseDate(dynamic value) {
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    return null;
  }
}
