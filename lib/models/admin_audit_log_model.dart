class AdminAuditLogEntry {
  const AdminAuditLogEntry({
    required this.id,
    required this.actorId,
    required this.actorEmail,
    required this.actorRole,
    required this.action,
    required this.entityType,
    required this.entityId,
    this.before,
    this.after,
    this.reason,
    this.createdAt,
  });

  final String id;
  final String actorId;
  final String actorEmail;
  final String actorRole;
  final String action;
  final String entityType;
  final String entityId;
  final Map<String, dynamic>? before;
  final Map<String, dynamic>? after;
  final String? reason;
  final DateTime? createdAt;

  factory AdminAuditLogEntry.fromMap(String id, Map<String, dynamic> map) {
    DateTime? createdAt;
    final raw = map['createdAt'];
    if (raw != null) {
      try {
        createdAt = (raw as dynamic).toDate() as DateTime?;
      } catch (_) {}
    }
    return AdminAuditLogEntry(
      id: id,
      actorId: map['actorId']?.toString() ?? '',
      actorEmail: map['actorEmail']?.toString() ?? '',
      actorRole: map['actorRole']?.toString() ?? '',
      action: map['action']?.toString() ?? '',
      entityType: map['entityType']?.toString() ?? '',
      entityId: map['entityId']?.toString() ?? '',
      before: map['before'] is Map
          ? Map<String, dynamic>.from(map['before'] as Map)
          : null,
      after: map['after'] is Map
          ? Map<String, dynamic>.from(map['after'] as Map)
          : null,
      reason: map['reason']?.toString(),
      createdAt: createdAt,
    );
  }
}
