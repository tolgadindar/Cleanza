import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../core/firebase/firestore_bootstrap.dart';
import '../models/app_notification.dart';

/// In-app notification inbox (`notifications/{id}`).
class NotificationService {
  NotificationService({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirestoreBootstrap.productionFirestore;

  static final NotificationService instance = NotificationService();

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> get _collection =>
      _firestore.collection('notifications');

  /// Preferred query: newest first (requires composite index userId + createdAt).
  Query<Map<String, dynamic>> _orderedUserQuery(String uid) {
    return _collection
        .where('userId', isEqualTo: uid)
        .orderBy('createdAt', descending: true)
        .limit(100);
  }

  /// Fallback when index missing or orderBy incompatible with some documents.
  Query<Map<String, dynamic>> _fallbackUserQuery(String uid) {
    return _collection.where('userId', isEqualTo: uid).limit(100);
  }

  DateTime _sortKey(DateTime? createdAt) {
    return createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
  }

  List<AppNotification> _mapSnapshot(QuerySnapshot<Map<String, dynamic>> snapshot) {
    final items = snapshot.docs
        .map((doc) => AppNotification.fromFirestore(doc.id, doc.data()))
        .where((item) => item.isVisibleInApp)
        .toList()
      ..sort((a, b) => _sortKey(b.createdAt).compareTo(_sortKey(a.createdAt)));

    debugPrint('NOTIFICATION_LIST_QUERY_SUCCESS_COUNT: ${items.length}');
    return items;
  }

  bool _isIndexOrOrderError(Object error) {
    if (error is FirebaseException) {
      return error.code == 'failed-precondition';
    }
    return error.toString().contains('index') ||
        error.toString().contains('FAILED_PRECONDITION');
  }

  Future<QuerySnapshot<Map<String, dynamic>>> _getSnapshot(String uid) async {
    debugPrint('NOTIFICATION_LIST_QUERY_STARTED ordered=true uid=$uid');
    try {
      return await _orderedUserQuery(uid).get();
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_LIST_ORDERED_QUERY_FAILED: $error');
      debugPrint('NOTIFICATION_LIST_ORDERED_QUERY_FAILED_STACK: $stackTrace');
      if (!_isIndexOrOrderError(error)) rethrow;
      debugPrint('NOTIFICATION_LIST_FALLBACK_QUERY_STARTED uid=$uid');
      return _fallbackUserQuery(uid).get();
    }
  }

  Stream<List<AppNotification>> watchUserNotifications(String uid) {
    final authUid = FirebaseAuth.instance.currentUser?.uid;
    debugPrint('NOTIFICATION_LIST_QUERY_STARTED');
    debugPrint('NOTIFICATION_LIST_CURRENT_UID: $uid authUid=$authUid');

    return _watchSnapshotStream(uid)
        .map(_mapSnapshot)
        .transform(_guardStreamErrors());
  }

  Stream<QuerySnapshot<Map<String, dynamic>>> _watchSnapshotStream(String uid) {
    late StreamSubscription<QuerySnapshot<Map<String, dynamic>>> subscription;
    final controller = StreamController<QuerySnapshot<Map<String, dynamic>>>();

    void listenFallback() {
      debugPrint('NOTIFICATION_LIST_FALLBACK_QUERY_STARTED uid=$uid');
      subscription = _fallbackUserQuery(uid).snapshots().listen(
        controller.add,
        onError: (Object error, StackTrace stackTrace) {
          debugPrint('NOTIFICATION_LIST_FALLBACK_QUERY_FAILED: $error');
          debugPrint('NOTIFICATION_LIST_FALLBACK_QUERY_FAILED_STACK: $stackTrace');
          controller.addError(error, stackTrace);
        },
        onDone: controller.close,
      );
    }

    subscription = _orderedUserQuery(uid).snapshots().listen(
      controller.add,
      onError: (Object error, StackTrace stackTrace) {
        debugPrint('NOTIFICATION_LIST_ORDERED_QUERY_FAILED: $error');
        debugPrint('NOTIFICATION_LIST_ORDERED_QUERY_FAILED_STACK: $stackTrace');
        subscription.cancel();
        if (_isIndexOrOrderError(error)) {
          listenFallback();
        } else {
          controller.addError(error, stackTrace);
        }
      },
      onDone: controller.close,
    );

    controller.onCancel = () => subscription.cancel();
    return controller.stream;
  }

  StreamTransformer<List<AppNotification>, List<AppNotification>> _guardStreamErrors() {
    return StreamTransformer<List<AppNotification>, List<AppNotification>>.fromHandlers(
      handleData: (data, sink) => sink.add(data),
      handleError: (error, stackTrace, sink) {
        debugPrint('NOTIFICATION_LIST_QUERY_FAILED: $error');
        debugPrint('NOTIFICATION_LIST_QUERY_FAILED_STACK: $stackTrace');
        sink.addError(error, stackTrace);
      },
    );
  }

  Future<List<AppNotification>> getUserNotifications(String uid) async {
    debugPrint('NOTIFICATION_LIST_QUERY_STARTED');
    debugPrint('NOTIFICATION_LIST_CURRENT_UID: $uid');

    try {
      final snapshot = await _getSnapshot(uid);
      return _mapSnapshot(snapshot);
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_LIST_QUERY_FAILED: $error');
      debugPrint('NOTIFICATION_LIST_QUERY_FAILED_STACK: $stackTrace');
      rethrow;
    }
  }

  Stream<int> watchUnreadCount(String uid) {
    debugPrint('NOTIFICATION_UNREAD_COUNT_STARTED uid=$uid');

    return _watchSnapshotStream(uid).map((snapshot) {
      final count = snapshot.docs
          .map((doc) => AppNotification.fromFirestore(doc.id, doc.data()))
          .where((item) => item.isVisibleInApp && !item.read)
          .length;
      debugPrint('NOTIFICATION_UNREAD_COUNT_SUCCESS count=$count');
      return count;
    }).transform(
      StreamTransformer<int, int>.fromHandlers(
        handleData: (data, sink) => sink.add(data),
        handleError: (error, stackTrace, sink) {
          debugPrint('NOTIFICATION_UNREAD_COUNT_FAILED: $error');
          debugPrint('NOTIFICATION_UNREAD_COUNT_FAILED_STACK: $stackTrace');
          sink.addError(error, stackTrace);
        },
      ),
    );
  }

  Future<int> getUnreadCount(String uid) async {
    debugPrint('NOTIFICATION_UNREAD_COUNT_STARTED uid=$uid');
    try {
      final snapshot = await _getSnapshot(uid);
      final count = snapshot.docs
          .map((doc) => AppNotification.fromFirestore(doc.id, doc.data()))
          .where((item) => item.isVisibleInApp && !item.read)
          .length;
      debugPrint('NOTIFICATION_UNREAD_COUNT_SUCCESS count=$count');
      return count;
    } catch (error, stackTrace) {
      debugPrint('NOTIFICATION_UNREAD_COUNT_FAILED: $error');
      debugPrint('NOTIFICATION_UNREAD_COUNT_FAILED_STACK: $stackTrace');
      rethrow;
    }
  }

  Future<void> markAsRead(String notificationId) async {
    await _collection.doc(notificationId).update({
      'read': true,
      'readAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> markAllAsRead(String uid) async {
    final items = await getUserNotifications(uid);
    final unread = items.where((item) => !item.read).toList();
    if (unread.isEmpty) return;

    final batch = _firestore.batch();
    for (final item in unread) {
      batch.update(_collection.doc(item.id), {
        'read': true,
        'readAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }
}
