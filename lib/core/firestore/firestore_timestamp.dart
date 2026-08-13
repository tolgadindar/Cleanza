import 'package:cloud_firestore/cloud_firestore.dart';

/// Safe Firestore timestamp → [DateTime] for web release (avoids dynamic `.toDate()`).
DateTime? firestoreTimestampToDate(dynamic value) {
  if (value == null) return null;
  if (value is Timestamp) return value.toDate();
  if (value is DateTime) return value;
  if (value is int) {
    return DateTime.fromMillisecondsSinceEpoch(value);
  }
  if (value is String) return DateTime.tryParse(value);
  if (value is Map) {
    final seconds = value['_seconds'] ?? value['seconds'];
    final nanos = value['_nanoseconds'] ?? value['nanoseconds'] ?? 0;
    if (seconds is int) {
      return DateTime.fromMillisecondsSinceEpoch(
        seconds * 1000 + (nanos is int ? nanos ~/ 1000000 : 0),
      );
    }
  }
  return null;
}

DateTime firestoreTimestampToDateOrNow(dynamic value) {
  return firestoreTimestampToDate(value) ?? DateTime.now();
}
