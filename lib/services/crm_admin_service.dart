import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import '../../models/crm_task_model.dart';
import '../../models/staff_model.dart';
import '../core/crm/admin_audit_service.dart';

class ServiceLocationEntry {
  const ServiceLocationEntry({
    required this.id,
    required this.city,
    required this.district,
    required this.neighborhood,
    required this.normalizedCity,
    required this.normalizedDistrict,
    required this.normalizedNeighborhood,
    this.isActive = true,
  });

  final String id;
  final String city;
  final String district;
  final String neighborhood;
  final String normalizedCity;
  final String normalizedDistrict;
  final String normalizedNeighborhood;
  final bool isActive;

  factory ServiceLocationEntry.fromMap(String id, Map<String, dynamic> map) {
    return ServiceLocationEntry(
      id: id,
      city: map['city']?.toString() ?? '',
      district: map['district']?.toString() ?? '',
      neighborhood: map['neighborhood']?.toString() ?? '',
      normalizedCity: map['normalizedCity']?.toString() ?? '',
      normalizedDistrict: map['normalizedDistrict']?.toString() ?? '',
      normalizedNeighborhood: map['normalizedNeighborhood']?.toString() ?? '',
      isActive: map['isActive'] == true,
    );
  }

  Map<String, dynamic> toMap() => {
        'city': city,
        'district': district,
        'neighborhood': neighborhood,
        'normalizedCity': normalizedCity,
        'normalizedDistrict': normalizedDistrict,
        'normalizedNeighborhood': normalizedNeighborhood,
        'isActive': isActive,
      };

  static String buildId(String city, String district, String neighborhood) {
    String slug(String s) => s
        .toLowerCase()
        .replaceAll('ı', 'i')
        .replaceAll('ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('ş', 's')
        .replaceAll('ö', 'o')
        .replaceAll('ç', 'c')
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_|_$'), '');
    return '${slug(city)}_${slug(district)}_${slug(neighborhood)}';
  }
}

/// CRM admin operasyonları — görevler, konum, iş müdahalesi.
class CrmAdminService {
  CrmAdminService({
    FirebaseFirestore? firestore,
    AdminAuditService? auditService,
    FirebaseFunctions? functions,
  })  : _firestore = firestore ?? FirebaseFirestore.instance,
        _audit = auditService ?? AdminAuditService(firestore: firestore),
        _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _firestore;
  final AdminAuditService _audit;
  final FirebaseFunctions _functions;

  static const tasksCollection = 'tasks';
  static const locationsCollection = 'service_locations';

  Stream<List<CrmTaskModel>> watchTasks({String? assignedAgentId}) {
    Query<Map<String, dynamic>> query =
        _firestore.collection(tasksCollection).orderBy('updatedAt', descending: true);
    if (assignedAgentId != null && assignedAgentId.isNotEmpty) {
      query = query.where('assignedAgentId', isEqualTo: assignedAgentId);
    }
    return query.limit(200).snapshots().map(
          (snap) => snap.docs
              .map((d) => CrmTaskModel.fromMap(d.id, d.data()))
              .toList(),
        );
  }

  Future<String> createTask({
    required StaffModel actor,
    required CrmTaskModel task,
  }) async {
    final ref = await _firestore.collection(tasksCollection).add({
      ...task.toCreateMap(),
      'createdByAdminId': actor.uid,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _audit.log(
      actor: actor,
      action: 'task_create',
      entityType: 'task',
      entityId: ref.id,
      reason: task.description,
      after: task.toCreateMap(),
    );
    return ref.id;
  }

  Future<void> updateTask({
    required StaffModel actor,
    required String taskId,
    required Map<String, dynamic> patch,
    String? reason,
  }) async {
    final doc = await _firestore.collection(tasksCollection).doc(taskId).get();
    final before = doc.data();
    await _firestore.collection(tasksCollection).doc(taskId).update({
      ...patch,
      'updatedAt': FieldValue.serverTimestamp(),
      if (patch['status'] == CrmTaskStatuses.resolved)
        'resolvedAt': FieldValue.serverTimestamp(),
    });
    await _audit.log(
      actor: actor,
      action: 'task_update',
      entityType: 'task',
      entityId: taskId,
      reason: reason,
      before: before,
      after: patch,
    );
  }

  Future<void> adminUpdateJob({
    required StaffModel actor,
    required String jobId,
    required Map<String, dynamic> patch,
    required String reason,
    Map<String, dynamic>? before,
  }) async {
    await _firestore.collection('jobs').doc(jobId).update({
      ...patch,
      'updatedAt': FieldValue.serverTimestamp(),
      'lastStatusAt': FieldValue.serverTimestamp(),
    });
    await _audit.log(
      actor: actor,
      action: 'job_admin_update',
      entityType: 'job',
      entityId: jobId,
      reason: reason,
      before: before,
      after: patch,
    );
  }

  Future<void> updatePayoutStatus({
    required StaffModel actor,
    required String jobId,
    required String payoutStatus,
    required String reason,
    String? accountingNote,
    Map<String, dynamic>? before,
  }) async {
    await _firestore.collection('jobs').doc(jobId).update({
      'payoutStatus': payoutStatus,
      if (accountingNote != null && accountingNote.isNotEmpty)
        'accountingNote': accountingNote,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _audit.log(
      actor: actor,
      action: 'payout_status_change',
      entityType: 'job',
      entityId: jobId,
      reason: reason,
      before: before,
      after: {'payoutStatus': payoutStatus},
    );
  }

  /// Admin-only escape hatch for a job stuck because the customer will not
  /// confirm OTP (jobs.force_closure). Server-authoritative: still requires
  /// complete evidence and no open blocking incident, and writes its own
  /// adminAuditEvents record — no client-side audit duplication here.
  Future<Map<String, dynamic>> adminForceCompleteJob({
    required String jobId,
    required String reason,
  }) async {
    final response = await _functions.httpsCallable('adminForceCompleteJob').call({
      'jobId': jobId,
      'reason': reason,
    });
    return Map<String, dynamic>.from(response.data as Map);
  }

  Stream<List<ServiceLocationEntry>> watchServiceLocations() {
    return _firestore.collection(locationsCollection).snapshots().map(
          (snap) => snap.docs
              .map((d) => ServiceLocationEntry.fromMap(d.id, d.data()))
              .toList()
            ..sort((a, b) => '${a.city}${a.district}${a.neighborhood}'
                .compareTo('${b.city}${b.district}${b.neighborhood}')),
        );
  }

  Future<void> seedDefaultLocationsIfEmpty() async {
    final snap = await _firestore.collection(locationsCollection).limit(1).get();
    if (snap.docs.isNotEmpty) return;

    const seeds = [
      ('İzmir', 'Konak', 'Akıncı'),
      ('İzmir', 'Konak', 'Anadolu'),
      ('İzmir', 'Bornova', 'Kazımdirik'),
      ('İzmir', 'Bornova', 'Erzene'),
      ('İzmir', 'Bornova', 'Ergene'),
    ];

    final batch = _firestore.batch();
    for (final (city, district, neighborhood) in seeds) {
      final id = ServiceLocationEntry.buildId(city, district, neighborhood);
      batch.set(_firestore.collection(locationsCollection).doc(id), {
        'city': city,
        'district': district,
        'neighborhood': neighborhood,
        'normalizedCity': city,
        'normalizedDistrict': district,
        'normalizedNeighborhood': neighborhood,
        'isActive': true,
        'seededAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    debugPrint('[CrmAdminService] seeded ${seeds.length} service locations');
  }

  Future<void> setLocationActive({
    required StaffModel actor,
    required ServiceLocationEntry location,
    required bool isActive,
    required String reason,
  }) async {
    await _firestore.collection(locationsCollection).doc(location.id).set({
      ...location.toMap(),
      'isActive': isActive,
      'updatedAt': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
    await _audit.log(
      actor: actor,
      action: isActive ? 'location_activate' : 'location_deactivate',
      entityType: 'service_location',
      entityId: location.id,
      reason: reason,
      before: {'isActive': location.isActive},
      after: {'isActive': isActive},
    );
  }

  Stream<List<StaffModel>> watchStaffDirectory() {
    return _firestore.collection('staff').snapshots().map(
          (snap) => snap.docs
              .map((d) => StaffModel.fromMap(d.id, d.data()))
              .where((s) => s.isActive)
              .toList()
            ..sort((a, b) => a.email.compareTo(b.email)),
        );
  }

  Future<void> updateStaffPermissions({
    required StaffModel actor,
    required String staffUid,
    required Map<String, dynamic> permissionsPatch,
    String? role,
    String? reason,
  }) async {
    final doc = await _firestore.collection('staff').doc(staffUid).get();
    final before = doc.data();
    final patch = <String, dynamic>{
      'permissions': {
        if (before?['permissions'] is Map)
          ...Map<String, dynamic>.from(before!['permissions'] as Map),
        ...permissionsPatch,
      },
      'updatedAt': FieldValue.serverTimestamp(),
      if (role != null) 'role': role,
    };
    await _firestore.collection('staff').doc(staffUid).update(patch);
    await _audit.log(
      actor: actor,
      action: 'staff_permission_change',
      entityType: 'staff',
      entityId: staffUid,
      reason: reason,
      before: before,
      after: patch,
    );
  }

  Stream<List<Map<String, dynamic>>> watchJobTaskLogs(String jobId) {
    return _firestore
        .collection('job_task_logs')
        .where('jobId', isEqualTo: jobId)
        .orderBy('createdAt', descending: true)
        .limit(50)
        .snapshots()
        .map((snap) => snap.docs.map((d) => {'id': d.id, ...d.data()}).toList())
        .handleError((_) => <Map<String, dynamic>>[]);
  }
}
