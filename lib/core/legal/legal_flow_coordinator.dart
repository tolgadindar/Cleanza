import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import 'legal_acceptance_matrix.dart';
import 'legal_action_context.dart';
import 'legal_action_gate.dart';
import 'protected_pending_action_service.dart';

/// Canonical legal-gate coordinator: resolve → accept → resume protected action once.
class LegalFlowCoordinator {
  LegalFlowCoordinator._();

  static final Map<String, _PendingResume> _pendingById = {};

  /// Returns true when [execute] ran successfully after legal gate passed.
  static Future<bool> runProtected({
    required BuildContext context,
    required WidgetRef ref,
    required String actionKey,
    required Future<void> Function() execute,
    String? personaRole,
    String? workspace,
    Map<String, String?> scope = const {},
    Map<String, String> placeholderData = const {},
    LegalActionContext? actionContext,
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
    bool throwOnBlock = false,
    VoidCallback? onResumingAfterLegal,
  }) async {
    final scopeHash = _scopeHash(scope);
    // Durable pending actions are unique per (actor, actionKey, scopeHash).
    // We keep this deterministic so repeated clicks map to the same server doc.
    final pendingId =
        actionContext?.pendingActionId ??
        'lpa_${actionKey}_${scopeHash.substring(0, 10)}';

    final existing = _pendingById[pendingId];
    if (existing?.consumed == true) {
      // Legal gate already completed for this pending action — never reopen it.
      // Still attempt execute for server-side idempotency (e.g. mock payment).
      try {
        await execute();
        return true;
      } catch (_) {
        rethrow;
      }
    }

    final ctx =
        actionContext ??
        LegalActionContext(
          protectedActionKey: actionKey,
          workspace: workspace ?? 'customer',
          actorKey: personaRole,
          parentJobId: scope['jobId'],
          childJobId: scope['jobId'],
          projectId: scope['projectId'] ?? scope['jobId'],
          workPackageId: scope['workPackageId'],
          offerId: scope['offerId'],
          paymentId: scope['paymentId'],
          organizationId: scope['organizationId'],
          categoryId: scope['categoryId'],
          serviceId: scope['serviceId'],
          discoveryId: scope['discoveryRequestId'] ?? scope['jobId'],
          testRunId: SuperTestSession.activeSuperTestRunId,
          pendingActionId: pendingId,
          resumeToken: scopeHash,
          scopeHash: scopeHash,
        );

    final merged = LegalActionContext(
      protectedActionKey: ctx.protectedActionKey,
      workspace: ctx.workspace,
      actorKey: personaRole ?? ctx.actorKey,
      originalRoute: ctx.originalRoute,
      returnRoute: ctx.returnRoute,
      requestId: ctx.requestId,
      projectId: ctx.projectId,
      phaseId: ctx.phaseId,
      workPackageId: ctx.workPackageId,
      parentJobId: ctx.parentJobId,
      childJobId: ctx.childJobId,
      offerId: ctx.offerId,
      paymentId: ctx.paymentId,
      organizationId: ctx.organizationId,
      categoryId: ctx.categoryId,
      serviceId: ctx.serviceId,
      discoveryId: ctx.discoveryId,
      operatorRequestId: ctx.operatorRequestId,
      teamId: ctx.teamId,
      isTestData: ctx.isTestData,
      testRunId: ctx.testRunId,
      pendingActionId: pendingId,
      resumeToken: scopeHash,
      scopeHash: scopeHash,
      formDraft: ctx.formDraft,
    );

    final activePersona = ref.read(activeSuperTestPersonaProvider);
    final serverActorKey =
        activePersona?.actorKey ?? merged.actorKey ?? personaRole ?? 'customer';

    _pendingById[pendingId] = _PendingResume(
      pendingActionId: pendingId,
      actionKey: actionKey,
      scopeHash: scopeHash,
    );
    LegalActionContext.active = merged;

    // Durable pending-action bootstrap (across app restarts).
    // If the server already consumed this pending action, never reopen legal gates.
    // Fall back to process-local pending when callable is unavailable (pre-deploy).
    try {
      final createRes = await ProtectedPendingActionService.createOrReuse(
        context: merged,
        actionKey: actionKey,
        workspace: merged.workspace,
        actorKey: serverActorKey,
        scopeHash: scopeHash,
      );
      if (createRes.consumed) {
        _pendingById[pendingId]?.consumed = true;
        _pendingById[pendingId]?.consumedAt = DateTime.now().toUtc();
        try {
          await execute();
          return true;
        } finally {
          LegalActionContext.clear();
        }
      }
    } catch (e) {
      debugPrint('PROTECTED_PENDING_CREATE_FALLBACK $e');
    }

    final allowed = await LegalActionGate.ensureAllowed(
      context,
      ref,
      actionKey: actionKey,
      personaRole: personaRole,
      workspace: workspace,
      scope: scope,
      placeholderData: placeholderData,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
      throwOnBlock: throwOnBlock,
      actionContext: merged,
      retainContextOnSuccess: true,
    );

    if (!allowed) {
      return false;
    }

    onResumingAfterLegal?.call();

    // Allow acceptance writes to become visible to Cloud Functions assert.
    await Future<void>.delayed(const Duration(milliseconds: 500));

    await _resumeOnce(
      pendingId,
      execute,
      context: merged,
      actionKey: actionKey,
      workspace: merged.workspace,
      actorKey: serverActorKey,
      scopeHash: scopeHash,
    );
    return _pendingById[pendingId]?.consumed == true;
  }

  static Future<void> _resumeOnce(
    String pendingId,
    Future<void> Function() execute, {
    required LegalActionContext context,
    required String actionKey,
    required String workspace,
    required String actorKey,
    required String scopeHash,
  }) async {
    final pending = _pendingById[pendingId];
    if (pending == null || pending.consumed) {
      return;
    }
    if (pending.resumeAttempts >= 3) {
      return;
    }
    pending.resumeAttempts += 1;

    try {
      await execute();
      // Consume durable pending action only after execute succeeded.
      // Server-side consume is idempotent.
      try {
        await ProtectedPendingActionService.consume(
          context: context,
          actionKey: actionKey,
          workspace: workspace,
          actorKey: actorKey,
          scopeHash: scopeHash,
        );
      } catch (e) {
        debugPrint('PROTECTED_PENDING_CONSUME_FALLBACK $e');
      }
      pending.consumed = true;
      pending.consumedAt = DateTime.now().toUtc();
      LegalActionContext.clear();
    } catch (_) {
      rethrow;
    }
  }

  static void abandonPending() {
    LegalActionContext.clear();
    _pendingById.removeWhere((_, v) => !v.consumed);
  }

  static String _scopeHash(Map<String, String?> scope) {
    final entries =
        scope.entries
            .where((e) => (e.value ?? '').trim().isNotEmpty)
            .map((e) => '${e.key}=${e.value!.trim()}')
            .toList()
          ..sort();
    return sha256.convert(utf8.encode(entries.join('|'))).toString();
  }

  /// Document types accepted once per actor (workspace-level), reusable across
  /// transaction gates when version still valid.
  static final workspaceReusableTypes = {
    ...LegalAcceptanceMatrix.workspaceDocumentTypes,
  };
}

class _PendingResume {
  _PendingResume({
    required this.pendingActionId,
    required this.actionKey,
    required this.scopeHash,
  });

  final String pendingActionId;
  final String actionKey;
  final String scopeHash;
  bool consumed = false;
  DateTime? consumedAt;
  int resumeAttempts = 0;
}
