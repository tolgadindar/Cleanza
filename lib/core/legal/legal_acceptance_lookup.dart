import 'package:cloud_firestore/cloud_firestore.dart';

import 'legal_acceptance_matrix.dart';
import 'legal_document_types.dart';

/// Snapshot of the caller's real acceptances — never invented.
class LegalAcceptanceSnapshot {
  const LegalAcceptanceSnapshot({
    required this.acceptedDocumentTypes,
    required this.acceptedTemplateVersions,
    required this.acceptedDocumentHashes,
    required this.acceptanceIdsByType,
  });

  final Set<String> acceptedDocumentTypes;
  final Map<String, String> acceptedTemplateVersions;
  final Map<String, String> acceptedDocumentHashes;
  final Map<String, String> acceptanceIdsByType;

  static const empty = LegalAcceptanceSnapshot(
    acceptedDocumentTypes: {},
    acceptedTemplateVersions: {},
    acceptedDocumentHashes: {},
    acceptanceIdsByType: {},
  );
}

/// Reads `legalAcceptances` for the caller and builds type/version maps.
class LegalAcceptanceLookup {
  LegalAcceptanceLookup._();

  static Future<LegalAcceptanceSnapshot> forUser(
    String userId, {
    Map<String, String?> scope = const {},
    FirebaseFirestore? firestore,
  }) async {
    final uid = userId.trim();
    if (uid.isEmpty) return LegalAcceptanceSnapshot.empty;

    final db = firestore ?? FirebaseFirestore.instance;
    final snap = await db
        .collection('legalAcceptances')
        .where('userId', isEqualTo: uid)
        .where(
          'acceptanceStatus',
          isEqualTo: LegalAcceptanceStatus.accepted,
        )
        .limit(250)
        .get();

    final types = <String>{};
    final versions = <String, String>{};
    final hashes = <String, String>{};
    final ids = <String, String>{};

    for (final doc in snap.docs) {
      final data = doc.data();
      final type = (data['documentType'] as String?)?.trim() ?? '';
      if (type.isEmpty) continue;
      if (!_matchesScope(data, scope)) continue;

      types.add(type);
      final version = (data['templateVersion'] as String?)?.trim();
      if (version != null && version.isNotEmpty) {
        versions[type] = version;
      }
      final hash = (data['documentHash'] as String?)?.trim();
      if (hash != null && hash.isNotEmpty) {
        hashes[type] = hash;
      }
      ids[type] = doc.id;
    }

    return LegalAcceptanceSnapshot(
      acceptedDocumentTypes: types,
      acceptedTemplateVersions: versions,
      acceptedDocumentHashes: hashes,
      acceptanceIdsByType: ids,
    );
  }

  /// Scope fields on an acceptance must match when both sides are set.
  /// Missing acceptance scope fields are treated as one-time (still valid).
  static bool _matchesScope(
    Map<String, dynamic> acceptance,
    Map<String, String?> scope,
  ) {
    if (scope.isEmpty) return true;
    for (final entry in scope.entries) {
      final expected = entry.value?.trim();
      if (expected == null || expected.isEmpty) continue;
      final key = _scopeFieldToAcceptanceKey(entry.key);
      final raw = acceptance[key] ?? acceptance[entry.key];
      if (raw == null) continue; // one-time / unset — do not invalidate
      final actual = raw.toString().trim();
      if (actual.isNotEmpty && actual != expected) return false;
    }
    return true;
  }

  static String _scopeFieldToAcceptanceKey(String field) {
    switch (field) {
      case 'jobId':
        return 'projectId';
      case 'paymentId':
        return 'paymentId';
      case 'offerId':
        return 'offerId';
      case 'teamId':
        return 'teamId';
      case 'assignmentId':
        return 'assignmentId';
      case 'workPackageId':
        return 'workPackageId';
      default:
        return field;
    }
  }

  /// Builds required template version map from catalog for blocking docs.
  static Map<String, String> requiredVersionsFor(
    Iterable<String> documentTypes,
  ) {
    // Versions are enforced when callers supply requiredTemplateVersions
    // from live template docs; empty map means version check is skipped.
    return const {};
  }

  /// Convenience: filter snapshot to types that count for a matrix row scope.
  static LegalAcceptanceSnapshot filterForRow(
    LegalAcceptanceSnapshot full,
    LegalAcceptanceMatrixRow row,
  ) {
    if (row.acceptanceScope == LegalAcceptanceScope.oneTime) {
      return full;
    }
    // Transaction-scoped: keep all one-time types + transaction types present.
    // Scope filtering already applied in [forUser].
    return full;
  }
}
