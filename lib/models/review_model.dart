import 'package:cloud_firestore/cloud_firestore.dart';

class ReviewModel {
  final String id;
  final String providerId; // Yorum yapılan usta ID'si
  final String customerId; // Yorum yapan müşteri ID'si
  final String jobId; // İlgili iş ID'si
  /// İşin o anki müşteri adının anlık görüntüsü (submitJobReview tarafından
  /// yazılır). Null ise eski bir yorumdur — UI canlı hesap adına düşmeli.
  final String? customerName;
  final int rating; // 1-5 arası genel puan (dimensionRatings varsa ortalaması)
  final String comment; // Yorum metni
  final DateTime createdAt;
  /// Boyut bazlı puanlar: quality/punctuality/communication/tidiness.
  /// Bu alan eklenmeden önce gönderilmiş eski yorumlarda null olur — UI
  /// bu durumda sadece [rating]'i tek yıldız satırı olarak göstermeli.
  final Map<String, int>? dimensionRatings;

  ReviewModel({
    required this.id,
    required this.providerId,
    required this.customerId,
    required this.jobId,
    required this.rating,
    required this.comment,
    required this.createdAt,
    this.dimensionRatings,
    this.customerName,
  });

  // Firestore'dan veri okurken kullanılır
  factory ReviewModel.fromMap(Map<String, dynamic> map, String docId) {
    final rawDimensions = map['dimensionRatings'];
    return ReviewModel(
      id: docId,
      providerId: map['providerId'] ?? '',
      customerId: map['customerId'] ?? '',
      jobId: map['jobId'] ?? '',
      rating: map['rating'] ?? 0,
      comment: map['comment'] ?? '',
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
      customerName: (map['customerName'] as String?)?.trim().isNotEmpty == true
          ? map['customerName'] as String
          : null,
      dimensionRatings: rawDimensions is Map
          ? rawDimensions.map(
              (key, value) => MapEntry(key.toString(), (value as num).toInt()),
            )
          : null,
    );
  }

  // Firestore'a veri yazarken kullanılır
  Map<String, dynamic> toMap() {
    return {
      'providerId': providerId,
      'customerId': customerId,
      'jobId': jobId,
      'rating': rating,
      'dimensionRatings': dimensionRatings,
      'comment': comment,
      'createdAt': Timestamp.fromDate(createdAt),
    };
  }
}

