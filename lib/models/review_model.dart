import 'package:cloud_firestore/cloud_firestore.dart';

class ReviewModel {
  final String id;
  final String providerId; // Yorum yapılan usta ID'si
  final String customerId; // Yorum yapan müşteri ID'si
  final String jobId; // İlgili iş ID'si
  final int rating; // 1-5 arası puan
  final String comment; // Yorum metni
  final DateTime createdAt;

  ReviewModel({
    required this.id,
    required this.providerId,
    required this.customerId,
    required this.jobId,
    required this.rating,
    required this.comment,
    required this.createdAt,
  });

  // Firestore'dan veri okurken kullanılır
  factory ReviewModel.fromMap(Map<String, dynamic> map, String docId) {
    return ReviewModel(
      id: docId,
      providerId: map['providerId'] ?? '',
      customerId: map['customerId'] ?? '',
      jobId: map['jobId'] ?? '',
      rating: map['rating'] ?? 0,
      comment: map['comment'] ?? '',
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
    );
  }

  // Firestore'a veri yazarken kullanılır
  Map<String, dynamic> toMap() {
    return {
      'providerId': providerId,
      'customerId': customerId,
      'jobId': jobId,
      'rating': rating,
      'comment': comment,
      'createdAt': Timestamp.fromDate(createdAt),
    };
  }
}

