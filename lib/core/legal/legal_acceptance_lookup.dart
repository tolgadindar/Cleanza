import 'package:cloud_firestore/cloud_firestore.dart';

import 'legal_acceptance_matrix.dart';
import 'legal_document_types.dart';
import 'release/legal_release_document.dart';

/// Snapshot of the caller's real acceptances — never invented.
class LegalAcceptanceSnapshot {
  const LegalAcceptanceSnapshot({
    required this.acceptedDocumentTypes,
    required this.acceptedTemplateVersions,
    required this.acceptedDocumentHashes,
    required this.acceptanceIdsByType,
    this.workspaceAcceptedDocumentTypes = const {},
    this.acceptedDocumentInstanceIdsByType = const {},
  });

  final Set<String> acceptedDocumentTypes;
  final Map<String, String> acceptedTemplateVersions;
  final Map<String, String> acceptedDocumentHashes;
  final Map<String, String> acceptanceIdsByType;

  /// Types accepted without transaction scope (workspace-level).
  final Set<String> workspaceAcceptedDocumentTypes;

  /// Latest accepted documentInstanceId per document type (when present).
  final Map<String, String> acceptedDocumentInstanceIdsByType;

  static const empty = LegalAcceptanceSnapshot(
    acceptedDocumentTypes: {},
    acceptedTemplateVersions: {},
    acceptedDocumentHashes: {},
    acceptanceIdsByType: {},
    workspaceAcceptedDocumentTypes: {},
    acceptedDocumentInstanceIdsByType: {},
  );
}

/// Reads `legalAcceptances` for the caller and builds type/version maps.
class LegalAcceptanceLookup {
  LegalAcceptanceLookup._();

  /// Transaction-root aliases for discovery/direct payment scopes.
  static const transactionRootKeys = {
    'jobId',
    'projectId',
    'parentJobId',
    'paymentId',
    'discoveryRequestId',
    'discoveryId',
  };

  static Future<LegalAcceptanceSnapshot> forUser(
    String userId, {
    required String authenticatedUserId,
    Map<String, String?> scope = const {},
    FirebaseFirestore? firestore,
    // Mirrors the server's testRunMatches: only enforced when isTestData is
    // true. Without this, an isTestData object (e.g. a job stamped with an
    // older/different testRunId than the caller's current session) reads as
    // "already accepted" here — because scope matching alone is permissive —
    // while the server's exact-match testRunId check still rejects it,
    // leaving the business action permanently blocked.
    bool isTestData = false,
    String? testRunId,
  }) async {
    final uid = userId.trim();
    if (uid.isEmpty) return LegalAcceptanceSnapshot.empty;
    if (authenticatedUserId.trim() != uid) {
      throw const CrossUidLegalAcceptanceQueryException();
    }

    final db = firestore ?? FirebaseFirestore.instance;
    // Ordered by acceptedAtServer desc so the cap below always keeps the
    // most recent acceptances — acceptanceId is random hex, so an unordered
    // limit() silently drops arbitrary (including just-accepted) records
    // once a user passes 250 total accepted documents (regression: this
    // stuck a heavy test account in an infinite "accept this doc" loop,
    // since its newly-accepted record kept losing the coin-flip ordering).
    final snap = await db
        .collection('legalAcceptances')
        .where('userId', isEqualTo: uid)
        .where('acceptanceStatus', isEqualTo: LegalAcceptanceStatus.accepted)
        .orderBy('acceptedAtServer', descending: true)
        .limit(250)
        .get();

    final types = <String>{};
    final workspaceTypes = <String>{};
    final versions = <String, String>{};
    final hashes = <String, String>{};
    final ids = <String, String>{};
    final instanceIds = <String, String>{};

    for (final doc in snap.docs) {
      final data = doc.data();
      final type = (data['documentType'] as String?)?.trim() ?? '';
      if (type.isEmpty) continue;
      if (!_testRunMatches(
        data,
        isTestData: isTestData,
        expectedTestRunId: testRunId,
      )) {
        continue;
      }

      final isWorkspaceOnly = _isWorkspaceLevelAcceptance(data, type);
      if (isWorkspaceOnly) {
        workspaceTypes.add(type);
      }

      if (!_matchesScope(data, scope)) continue;

      types.add(type);
      final version = _asVersionString(data['templateVersion']);
      if (version != null && version.isNotEmpty) {
        versions[type] = version;
      }
      final hash = (data['documentHash'] as String?)?.trim();
      if (hash != null && hash.isNotEmpty) {
        hashes[type] = hash;
      }
      ids[type] = doc.id;
      final instanceId = (data['documentInstanceId'] as String?)?.trim();
      if (instanceId != null && instanceId.isNotEmpty) {
        instanceIds[type] = instanceId;
      }
    }

    // Bridge to the separate registration-time acceptance system
    // (legalReleaseAcceptances / LegalReleaseAcceptanceService, written by
    // register_screen.dart). That system was added later for the Web P2
    // release-compliance push and never wired into this one, so every new
    // user — having just ticked "Platform Kullanıcı Sözleşmesi'ni kabul
    // ediyorum" during signup — showed up here as having accepted nothing,
    // and got re-prompted with a *second* legal checklist the moment they
    // opened their workspace or touched any protected action (job create,
    // offer, etc.). Rather than merging the two write paths (real risk to
    // the audit trail of an already-shipped compliance feature), this reads
    // the other collection too and folds a valid registration-time
    // acceptance in as the equivalent one-time, workspace-level type here.
    if (!types.contains(LegalDocumentType.platformMembershipAgreement)) {
      final releaseSnap = await db
          .collection('legalReleaseAcceptances')
          .where('userId', isEqualTo: uid)
          .where(
            'documentType',
            isEqualTo: LegalReleaseDocumentType.platformUserAgreement,
          )
          .where('accepted', isEqualTo: true)
          .limit(1)
          .get();
      if (releaseSnap.docs.isNotEmpty) {
        types.add(LegalDocumentType.platformMembershipAgreement);
        workspaceTypes.add(LegalDocumentType.platformMembershipAgreement);
      }
    }

    return LegalAcceptanceSnapshot(
      acceptedDocumentTypes: types,
      acceptedTemplateVersions: versions,
      acceptedDocumentHashes: hashes,
      acceptanceIdsByType: ids,
      workspaceAcceptedDocumentTypes: workspaceTypes,
      acceptedDocumentInstanceIdsByType: instanceIds,
    );
  }

  /// Mirrors the server's testRunMatches exactly: only enforced when
  /// [isTestData] is true, and only when both sides have a non-empty value.
  static bool _testRunMatches(
    Map<String, dynamic> acceptance, {
    required bool isTestData,
    String? expectedTestRunId,
  }) {
    if (!isTestData) return true;
    final expected = (expectedTestRunId ?? '').trim();
    if (expected.isEmpty) return true;
    final actual = (acceptance['testRunId']?.toString() ?? '').trim();
    if (actual.isEmpty) return true;
    return actual == expected;
  }

  /// A document is only ever reusable across transactions when the matrix
  /// itself marks that exact document type one-time/workspace-level
  /// (`LegalAcceptanceMatrix.workspaceDocumentTypes` — framework agreements,
  /// terms, privacy, etc). A `transaction`-scoped type such as
  /// `service_request_summary` must never get this pass just because its own
  /// scope keys (jobId/categoryId/serviceId) happen to be unset — for that
  /// exact document type they are *always* unset at acceptance time, since
  /// the job doesn't exist yet when the customer accepts it pre-submit. Prior
  /// to this check, every accepted `service_request_summary` silently became
  /// a permanent, category-blind pass for every future job (the client said
  /// "already satisfied" for any category after the very first acceptance),
  /// while the server — which has no equivalent bypass — correctly rejected
  /// the mismatched category, leaving genuine submissions stuck with no
  /// acceptance dialog ever shown to unblock them.
  static bool _isWorkspaceLevelAcceptance(
    Map<String, dynamic> acceptance,
    String documentType,
  ) {
    if (!LegalAcceptanceMatrix.workspaceDocumentTypes.contains(documentType)) {
      return false;
    }
    const scopedKeys = [
      'projectId',
      'paymentId',
      'offerId',
      'workPackageId',
      'discoveryRequestId',
      'teamId',
      'assignmentId',
      'changeOrderId',
      'milestoneId',
    ];
    for (final key in scopedKeys) {
      final raw = acceptance[key];
      if (raw != null && raw.toString().trim().isNotEmpty) return false;
    }
    return true;
  }

  /// Merges transaction-scoped acceptances with reusable workspace-level ones.
  static Set<String> effectiveAcceptedTypes(LegalAcceptanceSnapshot snapshot) {
    return {
      ...snapshot.acceptedDocumentTypes,
      ...snapshot.workspaceAcceptedDocumentTypes,
    };
  }

  /// Scope fields on an acceptance must match when both sides are set.
  /// Missing acceptance scope fields are treated as one-time (still valid).
  ///
  /// Transaction-root keys (job/project/payment/discovery) share identity:
  /// an acceptance for jobId=X matches a scope that only sets discoveryRequestId=X.
  static bool matchesScope(
    Map<String, dynamic> acceptance,
    Map<String, String?> scope,
  ) => _matchesScope(acceptance, scope);

  static bool _matchesScope(
    Map<String, dynamic> acceptance,
    Map<String, String?> scope,
  ) {
    if (scope.isEmpty) return true;

    final scopeRoots = <String>{};
    for (final key in transactionRootKeys) {
      final v = scope[key]?.trim();
      if (v != null && v.isNotEmpty) scopeRoots.add(v);
    }
    final acceptanceRoots = <String>{};
    for (final key in transactionRootKeys) {
      final raw =
          acceptance[key] ?? acceptance[_scopeFieldToAcceptanceKey(key)];
      if (raw == null) continue;
      final v = raw.toString().trim();
      if (v.isNotEmpty) acceptanceRoots.add(v);
    }
    if (scopeRoots.isNotEmpty && acceptanceRoots.isNotEmpty) {
      if (scopeRoots.intersection(acceptanceRoots).isEmpty) return false;
    }

    for (final entry in scope.entries) {
      final expected = entry.value?.trim();
      if (expected == null || expected.isEmpty) continue;
      if (transactionRootKeys.contains(entry.key)) {
        // Validated via shared-root check above.
        continue;
      }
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
      case 'discoveryId':
        return 'discoveryRequestId';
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
      case 'discoveryRequestId':
        return 'discoveryRequestId';
      case 'operatorRequestId':
        return 'operatorRequestId';
      default:
        return field;
    }
  }

  static String? _asVersionString(Object? raw) {
    if (raw == null) return null;
    if (raw is num) return raw.toString();
    final s = raw.toString().trim();
    return s.isEmpty ? null : s;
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

class CrossUidLegalAcceptanceQueryException implements Exception {
  const CrossUidLegalAcceptanceQueryException();
}
