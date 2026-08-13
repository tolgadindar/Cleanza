import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';

import '../core/corporate/corporate_dashboard_snapshot.dart';

/// Pest-control application reports + periodic maintenance visit reports —
/// immutable field records with photo evidence. Regulated by
/// regulated_credentials.ts eligibility gates on the backend.
class RegulatedReportService {
  RegulatedReportService({FirebaseFirestore? firestore, FirebaseFunctions? functions})
    : _db = firestore ?? FirebaseFirestore.instance,
      _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> submitPestApplicationReport(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitPestApplicationReport')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitMaintenanceVisitReport(
    Map<String, dynamic> payload,
  ) async {
    final result = await _functions
        .httpsCallable('submitMaintenanceVisitReport')
        .call(payload);
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> acknowledgeReport({
    required String reportId,
    required String reportKind,
  }) async {
    final result = await _functions.httpsCallable('acknowledgeRegulatedReport').call({
      'reportId': reportId,
      'reportKind': reportKind,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  Future<Map<String, dynamic>> submitCorrection({
    required String reportId,
    required String reportKind,
    required String reason,
    String? notes,
  }) async {
    final result = await _functions.httpsCallable('submitReportCorrection').call({
      'reportId': reportId,
      'reportKind': reportKind,
      'reason': reason,
      if (notes != null) 'notes': notes,
    });
    return Map<String, dynamic>.from(result.data as Map);
  }

  /// Real data for the corporate dashboard's "Raporlar" section — this used
  /// to be hardcoded to an empty list regardless of what was in Firestore.
  Future<List<CorporateReportRecord>> listOrgReports(
    String organizationId, {
    int limit = 30,
  }) async {
    final id = organizationId.trim();
    if (id.isEmpty) return const [];
    try {
      final results = await Future.wait([
        _db
            .collection('pestApplicationReports')
            .where('organizationId', isEqualTo: id)
            .limit(limit)
            .get(),
        _db
            .collection('maintenanceVisitReports')
            .where('organizationId', isEqualTo: id)
            .limit(limit)
            .get(),
      ]);
      final records = <CorporateReportRecord>[];
      for (final doc in results[0].docs) {
        records.add(_fromPestDoc(doc.data()));
      }
      for (final doc in results[1].docs) {
        records.add(_fromMaintenanceDoc(doc.data()));
      }
      records.sort((a, b) => b.completedAt.compareTo(a.completedAt));
      return records;
    } catch (e) {
      debugPrint('REGULATED_REPORT_SERVICE_LIST_ORG_REPORTS_FAILED orgId=$id error=$e');
      return const [];
    }
  }

  CorporateReportRecord _fromPestDoc(Map<String, dynamic> data) {
    final evidence = <String>[
      ...(data['beforeEvidence'] as List? ?? const []).map((e) => e.toString()),
      ...(data['afterEvidence'] as List? ?? const []).map((e) => e.toString()),
    ];
    return CorporateReportRecord.fromMap({
      ...data,
      'kind': 'pest_control',
      'evidenceUrls': evidence,
      'completedAt': _tsToIso(data['completedAt']),
      'nextScheduledUtc': _tsToIso(data['nextVisitDate']),
    });
  }

  CorporateReportRecord _fromMaintenanceDoc(Map<String, dynamic> data) {
    final evidence = <String>[
      ...(data['beforeEvidence'] as List? ?? const []).map((e) => e.toString()),
      ...(data['afterEvidence'] as List? ?? const []).map((e) => e.toString()),
    ];
    return CorporateReportRecord.fromMap({
      ...data,
      'kind': 'maintenance',
      'evidenceUrls': evidence,
      'completedAt': _tsToIso(data['completedAt']),
    });
  }

  String? _tsToIso(dynamic value) {
    if (value == null) return null;
    if (value is Timestamp) return value.toDate().toIso8601String();
    return value.toString();
  }
}
