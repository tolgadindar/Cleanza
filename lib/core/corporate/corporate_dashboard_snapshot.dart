import '../../models/corporate_maintenance_plan.dart';
import 'recurrence_schedule.dart';

/// Aggregated corporate dashboard metrics (pure, testable).
class CorporateDashboardSnapshot {
  const CorporateDashboardSnapshot({
    required this.openRequests,
    required this.approvalWaiting,
    required this.activeProjects,
    required this.upcomingMaintenance,
    required this.overdueMaintenance,
    required this.completedVisits,
    required this.reports,
    required this.locationHistory,
  });

  final List<CorporateDashboardItem> openRequests;
  final List<CorporateDashboardItem> approvalWaiting;
  final List<CorporateDashboardItem> activeProjects;
  final List<CorporateDashboardItem> upcomingMaintenance;
  final List<CorporateDashboardItem> overdueMaintenance;
  final List<CorporateDashboardItem> completedVisits;
  final List<CorporateReportRecord> reports;
  final List<CorporateLocationHistoryEntry> locationHistory;

  factory CorporateDashboardSnapshot.build({
    required List<Map<String, dynamic>> jobs,
    required List<CorporateMaintenancePlan> plans,
    required List<MaintenanceOccurrence> occurrences,
    required List<CorporateReportRecord> reports,
    required DateTime nowUtc,
  }) {
    final open = <CorporateDashboardItem>[];
    final waiting = <CorporateDashboardItem>[];
    final active = <CorporateDashboardItem>[];

    for (final j in jobs) {
      final id = j['id']?.toString() ?? j['jobId']?.toString() ?? '';
      final status = (j['status']?.toString() ?? '').toLowerCase();
      final title = j['title']?.toString() ?? 'Talep';
      final loc = j['serviceLocationId']?.toString();
      final item = CorporateDashboardItem(
        id: id,
        title: title,
        status: status,
        serviceLocationId: loc,
        categoryId: j['category']?.toString() ?? j['serviceId']?.toString(),
      );
      if (status == 'approval_pending' ||
          status == 'awaiting_approval' ||
          j['approvalStatus']?.toString() == 'pending') {
        waiting.add(item);
      } else if (status.contains('progress') ||
          status == 'accepted' ||
          status == 'provider_en_route' ||
          status == 'in_progress') {
        active.add(item);
      } else if (status == 'waiting_offers' ||
          status == 'offer_received' ||
          status == 'pending' ||
          status == 'open' ||
          status == 'discovery_required') {
        open.add(item);
      }
    }

    final upcoming = <CorporateDashboardItem>[];
    final overdue = <CorporateDashboardItem>[];
    for (final p in plans) {
      if (p.status != MaintenancePlanStatus.active) continue;
      final due = p.schedule.isDue(
        nowUtc: nowUtc,
        nextOccurrenceUtc: p.nextOccurrenceUtc,
      );
      final item = CorporateDashboardItem(
        id: p.planId,
        title: p.displayName ?? p.planTypeId,
        status: p.status.storageKey,
        serviceLocationId: p.serviceLocationIds.isNotEmpty
            ? p.serviceLocationIds.first
            : null,
        categoryId: p.categoryId,
        scheduledUtc: p.nextOccurrenceUtc,
      );
      if (due) {
        overdue.add(item);
      } else {
        upcoming.add(item);
      }
    }

    final completed = occurrences
        .where((o) => o.status == MaintenanceOccurrenceStatus.completed)
        .map(
          (o) => CorporateDashboardItem(
            id: o.occurrenceId,
            title: 'Ziyaret ${o.localDateKey}',
            status: o.status.storageKey,
            serviceLocationId: o.serviceLocationId,
            categoryId: o.categoryId,
            scheduledUtc: o.scheduledUtc,
          ),
        )
        .toList();

    final byLocation = <String, List<CorporateReportRecord>>{};
    for (final r in reports) {
      final key = r.serviceLocationId ?? 'unknown';
      byLocation.putIfAbsent(key, () => []).add(r);
    }
    final history = byLocation.entries
        .map(
          (e) => CorporateLocationHistoryEntry(
            serviceLocationId: e.key,
            records: e.value,
          ),
        )
        .toList();

    return CorporateDashboardSnapshot(
      openRequests: open,
      approvalWaiting: waiting,
      activeProjects: active,
      upcomingMaintenance: upcoming,
      overdueMaintenance: overdue,
      completedVisits: completed,
      reports: reports,
      locationHistory: history,
    );
  }
}

class CorporateDashboardItem {
  const CorporateDashboardItem({
    required this.id,
    required this.title,
    required this.status,
    this.serviceLocationId,
    this.categoryId,
    this.scheduledUtc,
  });

  final String id;
  final String title;
  final String status;
  final String? serviceLocationId;
  final String? categoryId;
  final DateTime? scheduledUtc;
}

class CorporateReportRecord {
  const CorporateReportRecord({
    required this.recordId,
    required this.organizationId,
    required this.kind,
    required this.categoryId,
    required this.completedAt,
    this.serviceLocationId,
    this.providerId,
    this.teamId,
    this.occurrenceId,
    this.evidenceUrls = const [],
    this.nextScheduledUtc,
  });

  final String recordId;
  final String organizationId;
  final String kind; // maintenance | pest_control
  final String categoryId;
  final DateTime completedAt;
  final String? serviceLocationId;
  final String? providerId;
  final String? teamId;
  final String? occurrenceId;
  final List<String> evidenceUrls;
  final DateTime? nextScheduledUtc;

  factory CorporateReportRecord.fromMap(Map<String, dynamic> map) {
    return CorporateReportRecord(
      recordId: map['recordId']?.toString() ?? '',
      organizationId: map['organizationId']?.toString() ?? '',
      kind: map['kind']?.toString() ?? 'maintenance',
      categoryId: map['categoryId']?.toString() ?? '',
      completedAt:
          DateTime.tryParse(map['completedAt']?.toString() ?? '')?.toUtc() ??
          DateTime.now().toUtc(),
      serviceLocationId: map['serviceLocationId']?.toString(),
      providerId: map['providerId']?.toString(),
      teamId: map['teamId']?.toString(),
      occurrenceId: map['occurrenceId']?.toString(),
      evidenceUrls: map['evidenceUrls'] is List
          ? (map['evidenceUrls'] as List).map((e) => e.toString()).toList()
          : const [],
      nextScheduledUtc: DateTime.tryParse(
        map['nextScheduledUtc']?.toString() ?? '',
      )?.toUtc(),
    );
  }

  Map<String, dynamic> toMap() => {
    'recordId': recordId,
    'organizationId': organizationId,
    'kind': kind,
    'categoryId': categoryId,
    'completedAt': completedAt.toIso8601String(),
    if (serviceLocationId != null) 'serviceLocationId': serviceLocationId,
    if (providerId != null) 'providerId': providerId,
    if (teamId != null) 'teamId': teamId,
    if (occurrenceId != null) 'occurrenceId': occurrenceId,
    'evidenceUrls': evidenceUrls,
    if (nextScheduledUtc != null)
      'nextScheduledUtc': nextScheduledUtc!.toIso8601String(),
  };
}

class CorporateLocationHistoryEntry {
  const CorporateLocationHistoryEntry({
    required this.serviceLocationId,
    required this.records,
  });

  final String serviceLocationId;
  final List<CorporateReportRecord> records;
}
