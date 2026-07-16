import '../core/services/periodic_maintenance_catalog.dart';
import '../core/corporate/recurrence_schedule.dart';

/// Persisted corporate recurring maintenance / pest plan.
class CorporateMaintenancePlan {
  const CorporateMaintenancePlan({
    required this.planId,
    required this.organizationId,
    required this.serviceLocationIds,
    required this.planTypeId,
    required this.kind,
    required this.schedule,
    required this.status,
    required this.coveredCategoryIds,
    required this.responsibleUserIds,
    required this.nextOccurrenceUtc,
    required this.planStartUtc,
    this.approvalPolicy,
    this.budgetPolicy,
    this.providerEligibilityNotes = const [],
    this.lastOccurrenceUtc,
    this.lastOccurrenceId,
    this.branchId,
    this.displayName,
    this.categoryId = PeriodicMaintenanceCatalog.categoryId,
  });

  final String planId;
  final String organizationId;
  final List<String> serviceLocationIds;
  final String planTypeId;
  final PeriodicMaintenanceKind kind;
  final RecurrenceSchedule schedule;
  final MaintenancePlanStatus status;
  final List<String> coveredCategoryIds;
  final List<String> responsibleUserIds;
  final DateTime nextOccurrenceUtc;
  final DateTime planStartUtc;
  final Map<String, dynamic>? approvalPolicy;
  final Map<String, dynamic>? budgetPolicy;
  final List<String> providerEligibilityNotes;
  final DateTime? lastOccurrenceUtc;
  final String? lastOccurrenceId;
  final String? branchId;
  final String? displayName;
  final String categoryId;

  bool get canGenerateOccurrence => status.allowsOccurrenceGeneration;

  factory CorporateMaintenancePlan.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? parseTs(dynamic v) {
      if (v == null) return null;
      if (v is DateTime) return v.toUtc();
      if (v is Map && v['_seconds'] != null) {
        return DateTime.fromMillisecondsSinceEpoch(
          (v['_seconds'] as num).toInt() * 1000,
          isUtc: true,
        );
      }
      return DateTime.tryParse(v.toString())?.toUtc();
    }

    final kindRaw = map['kind']?.toString() ?? 'preventive_maintenance';
    final kind = kindRaw == 'authorized_periodic_inspection'
        ? PeriodicMaintenanceKind.authorizedPeriodicInspection
        : PeriodicMaintenanceKind.preventiveMaintenance;

    List<String> strList(dynamic v) => v is List
        ? v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
        : const [];

    return CorporateMaintenancePlan(
      planId: id ?? map['planId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      serviceLocationIds: strList(map['serviceLocationIds']),
      planTypeId: map['planTypeId']?.toString() ?? 'home_maintenance',
      kind: kind,
      schedule: RecurrenceSchedule.fromMap(
        map['schedule'] is Map
            ? Map<String, dynamic>.from(map['schedule'] as Map)
            : null,
      ),
      status: MaintenancePlanStatusX.fromKey(map['status']?.toString()),
      coveredCategoryIds: strList(map['coveredCategoryIds']),
      responsibleUserIds: strList(map['responsibleUserIds']),
      nextOccurrenceUtc:
          parseTs(map['nextOccurrenceUtc'] ?? map['nextOccurrenceDate']) ??
          DateTime.now().toUtc(),
      planStartUtc:
          parseTs(map['planStartUtc'] ?? map['createdAt']) ??
          DateTime.now().toUtc(),
      approvalPolicy: map['approvalPolicy'] is Map
          ? Map<String, dynamic>.from(map['approvalPolicy'] as Map)
          : null,
      budgetPolicy: map['budgetPolicy'] is Map
          ? Map<String, dynamic>.from(map['budgetPolicy'] as Map)
          : null,
      providerEligibilityNotes: strList(map['providerEligibilityNotes']),
      lastOccurrenceUtc: parseTs(map['lastOccurrenceUtc']),
      lastOccurrenceId: map['lastOccurrenceId']?.toString(),
      branchId: map['branchId']?.toString(),
      displayName: map['displayName']?.toString(),
      categoryId:
          map['categoryId']?.toString() ??
          PeriodicMaintenanceCatalog.categoryId,
    );
  }

  Map<String, dynamic> toMap() => {
    'planId': planId,
    'organizationId': organizationId,
    'serviceLocationIds': serviceLocationIds,
    'planTypeId': planTypeId,
    'kind': kind.storageKey,
    'schedule': schedule.toMap(),
    'status': status.storageKey,
    'coveredCategoryIds': coveredCategoryIds,
    'responsibleUserIds': responsibleUserIds,
    'nextOccurrenceUtc': nextOccurrenceUtc.toIso8601String(),
    'nextOccurrenceDate': nextOccurrenceUtc.toIso8601String(),
    'planStartUtc': planStartUtc.toIso8601String(),
    if (approvalPolicy != null) 'approvalPolicy': approvalPolicy,
    if (budgetPolicy != null) 'budgetPolicy': budgetPolicy,
    'providerEligibilityNotes': providerEligibilityNotes,
    if (lastOccurrenceUtc != null)
      'lastOccurrenceUtc': lastOccurrenceUtc!.toIso8601String(),
    if (lastOccurrenceId != null) 'lastOccurrenceId': lastOccurrenceId,
    if (branchId != null) 'branchId': branchId,
    if (displayName != null) 'displayName': displayName,
    'categoryId': categoryId,
    'schedulerEnabled': true,
    'autoAssignProvider': false,
  };
}

enum MaintenanceOccurrenceStatus {
  scheduled,
  generated,
  inProgress,
  completed,
  skipped,
  cancelled,
}

extension MaintenanceOccurrenceStatusX on MaintenanceOccurrenceStatus {
  String get storageKey {
    switch (this) {
      case MaintenanceOccurrenceStatus.scheduled:
        return 'scheduled';
      case MaintenanceOccurrenceStatus.generated:
        return 'generated';
      case MaintenanceOccurrenceStatus.inProgress:
        return 'in_progress';
      case MaintenanceOccurrenceStatus.completed:
        return 'completed';
      case MaintenanceOccurrenceStatus.skipped:
        return 'skipped';
      case MaintenanceOccurrenceStatus.cancelled:
        return 'cancelled';
    }
  }

  String get labelTr {
    switch (this) {
      case MaintenanceOccurrenceStatus.scheduled:
        return 'Planlandı';
      case MaintenanceOccurrenceStatus.generated:
        return 'Oluşturuldu';
      case MaintenanceOccurrenceStatus.inProgress:
        return 'Devam ediyor';
      case MaintenanceOccurrenceStatus.completed:
        return 'Tamamlandı';
      case MaintenanceOccurrenceStatus.skipped:
        return 'Atlandı';
      case MaintenanceOccurrenceStatus.cancelled:
        return 'İptal';
    }
  }

  static MaintenanceOccurrenceStatus fromKey(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'generated':
        return MaintenanceOccurrenceStatus.generated;
      case 'in_progress':
        return MaintenanceOccurrenceStatus.inProgress;
      case 'completed':
        return MaintenanceOccurrenceStatus.completed;
      case 'skipped':
        return MaintenanceOccurrenceStatus.skipped;
      case 'cancelled':
        return MaintenanceOccurrenceStatus.cancelled;
      case 'scheduled':
      default:
        return MaintenanceOccurrenceStatus.scheduled;
    }
  }
}

/// One scheduled visit linked to canonical project / work packages.
class MaintenanceOccurrence {
  const MaintenanceOccurrence({
    required this.occurrenceId,
    required this.planId,
    required this.organizationId,
    required this.localDateKey,
    required this.scheduledUtc,
    required this.status,
    required this.workPackageIds,
    this.projectId,
    this.jobId,
    this.serviceLocationId,
    this.idempotencyKey,
    this.categoryId,
    this.completedAt,
    this.reportIds = const [],
    this.providerId,
    this.teamId,
  });

  final String occurrenceId;
  final String planId;
  final String organizationId;
  final String localDateKey;
  final DateTime scheduledUtc;
  final MaintenanceOccurrenceStatus status;
  final List<String> workPackageIds;
  final String? projectId;
  final String? jobId;
  final String? serviceLocationId;
  final String? idempotencyKey;
  final String? categoryId;
  final DateTime? completedAt;
  final List<String> reportIds;
  final String? providerId;
  final String? teamId;

  factory MaintenanceOccurrence.fromMap(
    Map<String, dynamic> map, {
    String? id,
  }) {
    DateTime? parseTs(dynamic v) {
      if (v == null) return null;
      if (v is DateTime) return v.toUtc();
      return DateTime.tryParse(v.toString())?.toUtc();
    }

    List<String> strList(dynamic v) => v is List
        ? v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
        : const [];

    return MaintenanceOccurrence(
      occurrenceId: id ?? map['occurrenceId']?.toString() ?? '',
      planId: map['planId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      localDateKey: map['localDateKey']?.toString() ?? '',
      scheduledUtc: parseTs(map['scheduledUtc']) ?? DateTime.now().toUtc(),
      status: MaintenanceOccurrenceStatusX.fromKey(map['status']?.toString()),
      workPackageIds: strList(map['workPackageIds']),
      projectId: map['projectId']?.toString(),
      jobId: map['jobId']?.toString(),
      serviceLocationId: map['serviceLocationId']?.toString(),
      idempotencyKey: map['idempotencyKey']?.toString(),
      categoryId: map['categoryId']?.toString(),
      completedAt: parseTs(map['completedAt']),
      reportIds: strList(map['reportIds']),
      providerId: map['providerId']?.toString(),
      teamId: map['teamId']?.toString(),
    );
  }

  Map<String, dynamic> toMap() => {
    'occurrenceId': occurrenceId,
    'planId': planId,
    'organizationId': organizationId,
    'localDateKey': localDateKey,
    'scheduledUtc': scheduledUtc.toIso8601String(),
    'status': status.storageKey,
    'workPackageIds': workPackageIds,
    if (projectId != null) 'projectId': projectId,
    if (jobId != null) 'jobId': jobId,
    if (serviceLocationId != null) 'serviceLocationId': serviceLocationId,
    if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
    if (categoryId != null) 'categoryId': categoryId,
    if (completedAt != null) 'completedAt': completedAt!.toIso8601String(),
    'reportIds': reportIds,
    if (providerId != null) 'providerId': providerId,
    if (teamId != null) 'teamId': teamId,
    'autoAssignedProvider': false,
  };
}
