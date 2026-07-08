import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../../models/admin_audit_log_model.dart';
import '../../models/staff_model.dart';

/// Admin denetim kayıtları — koleksiyon: auditLogs
class AdminAuditService {
  AdminAuditService({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  static const collection = 'auditLogs';

  Future<void> log({
    required StaffModel actor,
    required String action,
    required String entityType,
    required String entityId,
    String? reason,
    Map<String, dynamic>? before,
    Map<String, dynamic>? after,
  }) async {
    try {
      await _firestore.collection(collection).add({
        'actorId': actor.uid,
        'actorEmail': actor.email,
        'actorRole': actor.role,
        'action': action,
        'entityType': entityType,
        'entityId': entityId,
        if (reason != null && reason.isNotEmpty) 'reason': reason,
        if (before != null) 'before': before,
        if (after != null) 'after': after,
        'createdAt': FieldValue.serverTimestamp(),
      });
    } catch (error, stack) {
      debugPrint('[AdminAuditService] write failed: $error');
      debugPrint('$stack');
    }
  }

  Stream<List<AdminAuditLogEntry>> watchRecent({int limit = 100}) {
    return _firestore
        .collection(collection)
        .orderBy('createdAt', descending: true)
        .limit(limit)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => AdminAuditLogEntry.fromMap(d.id, d.data()))
              .toList(),
        );
  }

  Stream<List<AdminAuditLogEntry>> watchForEntity({
    required String entityType,
    required String entityId,
    int limit = 50,
  }) {
    return _firestore
        .collection(collection)
        .where('entityType', isEqualTo: entityType)
        .where('entityId', isEqualTo: entityId)
        .orderBy('createdAt', descending: true)
        .limit(limit)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => AdminAuditLogEntry.fromMap(d.id, d.data()))
              .toList(),
        );
  }
}
