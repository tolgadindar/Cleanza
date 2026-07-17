import 'package:cloud_functions/cloud_functions.dart';

import 'legal_action_context.dart';

class ProtectedPendingActionCreateResult {
  const ProtectedPendingActionCreateResult({
    required this.pendingActionId,
    required this.consumed,
  });

  final String pendingActionId;
  final bool consumed;

  static ProtectedPendingActionCreateResult fromMap(Map map) {
    return ProtectedPendingActionCreateResult(
      pendingActionId: (map['pendingActionId'] ?? '').toString(),
      consumed: map['consumed'] == true,
    );
  }
}

class ProtectedPendingActionConsumeResult {
  const ProtectedPendingActionConsumeResult({
    required this.pendingActionId,
    required this.consumed,
    required this.consumedAlready,
  });

  final String pendingActionId;
  final bool consumed;
  final bool consumedAlready;

  static ProtectedPendingActionConsumeResult fromMap(Map map) {
    return ProtectedPendingActionConsumeResult(
      pendingActionId: (map['pendingActionId'] ?? '').toString(),
      consumed: map['consumed'] == true,
      consumedAlready: map['consumedAlready'] == true,
    );
  }
}

class ProtectedActionPrerequisitesResult {
  const ProtectedActionPrerequisitesResult({
    required this.actionKey,
    required this.canProceed,
    required this.missingLegalDocumentTypes,
    required this.acceptedLegalDocumentTypes,
  });

  final String actionKey;
  final bool canProceed;
  final List<String> missingLegalDocumentTypes;
  final List<String> acceptedLegalDocumentTypes;

  static ProtectedActionPrerequisitesResult fromMap(Map map) {
    final missing =
        (map['missingLegalDocumentTypes'] as List?)
            ?.map((e) => e.toString())
            .toList() ??
        const <String>[];
    final accepted =
        (map['acceptedLegalDocumentTypes'] as List?)
            ?.map((e) => e.toString())
            .toList() ??
        const <String>[];

    return ProtectedActionPrerequisitesResult(
      actionKey: (map['actionKey'] ?? '').toString(),
      canProceed: map['canProceed'] == true,
      missingLegalDocumentTypes: missing,
      acceptedLegalDocumentTypes: accepted,
    );
  }
}

/// Server-backed Durable pending-action primitives for legal-gated protected actions.
///
/// Collection: `protectedPendingActions/{pendingActionId}`
class ProtectedPendingActionService {
  ProtectedPendingActionService._();

  static const _region = 'us-central1';

  static FirebaseFunctions get _functions =>
      FirebaseFunctions.instanceFor(region: _region);

  static Future<ProtectedPendingActionCreateResult> createOrReuse({
    required LegalActionContext context,
    required String actionKey,
    required String workspace,
    required String actorKey,
    required String scopeHash,
  }) async {
    final callable = _functions.httpsCallable('createProtectedPendingAction');

    final payload = {
      'pendingActionId': context.pendingActionId ?? '',
      'actionKey': actionKey,
      'workspace': workspace,
      'actorKey': actorKey,
      'scopeHash': scopeHash,
      'resumeToken': context.resumeToken ?? scopeHash,
      'isTestData': context.isTestData,
      'testRunId': context.testRunId,
      'resumeAttempts': 0,
      // Optional payload for debugging/auditing; server validates via hashes.
      'scope': context.scopeIds,
    };

    final res = await callable.call(payload);
    final data = Map<String, dynamic>.from(res.data as Map? ?? const {});
    return ProtectedPendingActionCreateResult.fromMap(data);
  }

  static Future<ProtectedPendingActionConsumeResult> consume({
    required LegalActionContext context,
    required String actionKey,
    required String workspace,
    required String actorKey,
    required String scopeHash,
  }) async {
    final callable = _functions.httpsCallable('consumeProtectedPendingAction');

    final payload = {
      'pendingActionId': context.pendingActionId ?? '',
      'actionKey': actionKey,
      'workspace': workspace,
      'actorKey': actorKey,
      'scopeHash': scopeHash,
      'resumeToken': context.resumeToken ?? scopeHash,
      'isTestData': context.isTestData,
      'testRunId': context.testRunId,
    };

    final res = await callable.call(payload);
    final data = Map<String, dynamic>.from(res.data as Map? ?? const {});
    return ProtectedPendingActionConsumeResult.fromMap(data);
  }

  static Future<ProtectedActionPrerequisitesResult> resolvePrerequisites({
    required String actionKey,
    required LegalActionContext context,
    required String workspace,
    required String actorKey,
    required Map<String, String?> scope,
  }) async {
    final callable = _functions.httpsCallable(
      'resolveProtectedActionPrerequisites',
    );

    final payload = {
      'actionKey': actionKey,
      'workspace': workspace,
      'actorKey': actorKey,
      'isTestData': context.isTestData,
      'testRunId': context.testRunId,
      'scope': scope,
    };

    final res = await callable.call(payload);
    final data = Map<String, dynamic>.from(res.data as Map? ?? const {});
    return ProtectedActionPrerequisitesResult.fromMap(data);
  }
}
