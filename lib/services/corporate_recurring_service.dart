import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';

import '../core/corporate/recurrence_schedule.dart';
import '../core/services/periodic_maintenance_catalog.dart';
import '../models/corporate_maintenance_plan.dart';

class CorporateRecurringService {
  CorporateRecurringService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
  }) : _db = firestore ?? FirebaseFirestore.instance,
       _functions =
           functions ?? FirebaseFunctions.instanceFor(region: 'us-central1');

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  static const plansCollection = 'maintenancePlans';
  static const occurrencesCollection = 'maintenanceOccurrences';
  static const reportsCollection = 'corporateServiceReports';

  Future<String> createPlan({
    required String organizationId,
    required List<String> serviceLocationIds,
    required String planTypeId,
    PeriodicMaintenanceKind kind =
        PeriodicMaintenanceKind.preventiveMaintenance,
    RecurrenceInterval interval = RecurrenceInterval.monthly,
    int? customIntervalDays,
    List<String>? coveredCategoryIds,
    List<String>? responsibleUserIds,
    String? displayName,
    String? branchId,
    int timeZoneOffsetMinutes = 180,
    Map<String, dynamic>? approvalPolicy,
    Map<String, dynamic>? budgetPolicy,
  }) async {
    final callable = _functions.httpsCallable('createMaintenancePlan');
    final cats =
        coveredCategoryIds ??
        PeriodicMaintenanceCatalog.planById(
          planTypeId,
        )?.defaultPackageCategoryIds;
    final result = await callable.call(<String, dynamic>{
      'organizationId': organizationId,
      'serviceLocationIds': serviceLocationIds,
      'planTypeId': planTypeId,
      'kind': kind.storageKey,
      'interval': interval.storageKey,
      if (customIntervalDays != null) 'customIntervalDays': customIntervalDays,
      if (cats != null) 'coveredCategoryIds': cats,
      if (responsibleUserIds != null) 'responsibleUserIds': responsibleUserIds,
      if (displayName != null) 'displayName': displayName,
      if (branchId != null) 'branchId': branchId,
      'timeZoneOffsetMinutes': timeZoneOffsetMinutes,
      if (approvalPolicy != null) 'approvalPolicy': approvalPolicy,
      if (budgetPolicy != null) 'budgetPolicy': budgetPolicy,
    });
    final data = Map<String, dynamic>.from(result.data as Map);
    return data['planId']?.toString() ?? '';
  }

  Future<Map<String, dynamic>> generateOccurrence({
    required String planId,
    DateTime? nowUtc,
    bool force = false,
  }) async {
    final callable = _functions.httpsCallable('generateMaintenanceOccurrence');
    final result = await callable.call(<String, dynamic>{
      'planId': planId,
      if (nowUtc != null) 'nowUtcMs': nowUtc.toUtc().millisecondsSinceEpoch,
      if (force) 'force': true,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<void> setPlanStatus({
    required String planId,
    required MaintenancePlanStatus status,
  }) async {
    final callable = _functions.httpsCallable('setMaintenancePlanStatus');
    await callable.call(<String, dynamic>{
      'planId': planId,
      'status': status.storageKey,
    });
  }

  Future<String> createCorporateRequest({
    required String organizationId,
    required String serviceLocationId,
    required String categoryId,
    required String requestType,
    String? title,
    String? description,
    double? estimatedAmount,
    String? actorKey,
    String? actingRole,
  }) async {
    final callable = _functions.httpsCallable('createCorporateRequest');
    final result = await callable.call(<String, dynamic>{
      'organizationId': organizationId,
      'serviceLocationId': serviceLocationId,
      'categoryId': categoryId,
      'requestType': requestType,
      if (title != null) 'title': title,
      if (description != null) 'description': description,
      if (estimatedAmount != null) 'estimatedAmount': estimatedAmount,
      if (actorKey != null) 'actorKey': actorKey,
      if (actingRole != null) 'actingRole': actingRole,
    });
    final data = Map<String, dynamic>.from(result.data as Map);
    return data['jobId']?.toString() ?? '';
  }

  Future<void> approveRequest({
    required String jobId,
    bool approve = true,
    String? actorKey,
    String? actingRole,
    String? organizationId,
  }) async {
    final callable = _functions.httpsCallable('approveCorporateRequest');
    await callable.call(<String, dynamic>{
      'jobId': jobId,
      'decision': approve ? 'approve' : 'reject',
      if (actorKey != null) 'actorKey': actorKey,
      if (actingRole != null) 'actingRole': actingRole,
      if (organizationId != null) 'organizationId': organizationId,
    });
  }

  Future<Map<String, dynamic>> markCorporateMockPayment({
    required String jobId,
    required String organizationId,
    String? offerId,
    String? actorKey,
    String? actingRole,
    String? idempotencyKey,
  }) async {
    final callable = _functions.httpsCallable('markCorporateMockPayment');
    final result = await callable.call(<String, dynamic>{
      'jobId': jobId,
      'organizationId': organizationId,
      if (offerId != null) 'offerId': offerId,
      if (actorKey != null) 'actorKey': actorKey,
      if (actingRole != null) 'actingRole': actingRole,
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Stream<List<CorporateMaintenancePlan>> watchPlans(String organizationId) {
    return _db
        .collection(plansCollection)
        .where('organizationId', isEqualTo: organizationId)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => CorporateMaintenancePlan.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Stream<List<MaintenanceOccurrence>> watchOccurrences(String organizationId) {
    return _db
        .collection(occurrencesCollection)
        .where('organizationId', isEqualTo: organizationId)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => MaintenanceOccurrence.fromMap(d.data(), id: d.id))
              .toList(),
        );
  }

  Future<List<Map<String, dynamic>>> listOrgJobs(String organizationId) async {
    final snap = await _db
        .collection('jobs')
        .where('organizationId', isEqualTo: organizationId)
        .limit(50)
        .get();
    return snap.docs.map((d) => {'id': d.id, ...d.data()}).toList();
  }

  /// Live counterpart of [listOrgJobs] — the corporate dashboard's "Açık
  /// talepler" / "Onay bekleyen" counts used the one-shot version, so a
  /// freshly created request only showed up after a full page reload
  /// (nothing re-ran the fetch once the user was already on the Home tab).
  /// Mirrors watchPlans/watchOccurrences below, which don't have this gap.
  Stream<List<Map<String, dynamic>>> watchOrgJobs(String organizationId) {
    return _db
        .collection('jobs')
        .where('organizationId', isEqualTo: organizationId)
        .limit(50)
        .snapshots()
        .map(
          (snap) => snap.docs.map((d) => {'id': d.id, ...d.data()}).toList(),
        );
  }
}
