import 'package:cloud_firestore/cloud_firestore.dart';

class MessageModel {
  final String id;
  final String chatId; // İki kullanıcı arasındaki sohbet ID'si (sorted user IDs)
  final String senderId;
  final String receiverId;
  final String text;
  final DateTime timestamp;
  final bool isRead;
  final String? jobId; // İlgili iş ID'si (opsiyonel)

  MessageModel({
    required this.id,
    required this.chatId,
    required this.senderId,
    required this.receiverId,
    required this.text,
    required this.timestamp,
    this.isRead = false,
    this.jobId,
  });

  // Firestore'dan veri okurken kullanılır
  factory MessageModel.fromMap(Map<String, dynamic> map, String docId) {
    return MessageModel(
      id: docId,
      chatId: map['chatId'] ?? '',
      senderId: map['senderId'] ?? '',
      receiverId: map['receiverId'] ?? '',
      text: map['text'] ?? '',
      timestamp: map['timestamp']?.toDate() ?? DateTime.now(),
      isRead: map['isRead'] ?? false,
      jobId: map['jobId'],
    );
  }

  // Firestore'a veri yazarken kullanılır
  Map<String, dynamic> toMap() {
    return {
      'chatId': chatId,
      'senderId': senderId,
      'receiverId': receiverId,
      'text': text,
      'timestamp': Timestamp.fromDate(timestamp),
      'isRead': isRead,
      'jobId': jobId,
    };
  }

  // İki kullanıcı ID'sinden chatId oluştur (tutarlılık için)
  static String generateChatId(String userId1, String userId2) {
    final sortedIds = [userId1, userId2]..sort();
    return '${sortedIds[0]}_${sortedIds[1]}';
  }

  /// The other person of a chat, when a notification carries the chat id
  /// (`uidA_uidB`) instead of a user id. A plain user id comes back as it is.
  /// Not split on `_`: a user id can hold one itself.
  static String otherUserOf(String chatOrUserId, String? myUid) {
    if (myUid == null || myUid.isEmpty) return chatOrUserId;
    if (chatOrUserId.startsWith('${myUid}_')) {
      return chatOrUserId.substring(myUid.length + 1);
    }
    if (chatOrUserId.endsWith('_$myUid')) {
      return chatOrUserId.substring(0, chatOrUserId.length - myUid.length - 1);
    }
    return chatOrUserId;
  }
}

