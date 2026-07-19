import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../super_test/super_test_persona_service.dart';
import 'legal_acceptance_matrix.dart';
import 'legal_action_context.dart';
import 'legal_prerequisite_gate.dart';

/// Legal-only coordinator: satisfy contracts and restore navigation context.
///
/// Never executes business actions (request create, payment, offer, OTP, …).
class LegalFlowCoordinator {
  LegalFlowCoordinator._();

  /// Ensures legal prerequisites for [actionKey].
  ///
  /// Does **not** run any business callback. After [LegalGateOutcome.justAccepted],
  /// callers must return to the business screen and wait for a separate press.
  static Future<LegalGateOutcome> ensureLegalPrerequisites({
    required BuildContext context,
    required WidgetRef ref,
    required String actionKey,
    String? personaRole,
    String? workspace,
    Map<String, String?> scope = const {},
    Map<String, String> placeholderData = const {},
    LegalActionContext? actionContext,
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
  }) {
    final scopeHash = _scopeHash(scope);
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
      resumeToken: scopeHash,
      scopeHash: scopeHash,
      formDraft: ctx.formDraft,
    );
    LegalActionContext.active = merged;

    return LegalPrerequisiteGate.satisfy(
      context,
      ref,
      actionKey: actionKey,
      personaRole: personaRole,
      workspace: workspace,
      scope: scope,
      placeholderData: placeholderData,
      actionContext: merged,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
    );
  }

  /// @nodoc Legacy name — legal only; [execute] is ignored and never invoked.
  @Deprecated(
    'Use ensureLegalPrerequisites; never pass business execute callbacks',
  )
  static Future<bool> runProtected({
    required BuildContext context,
    required WidgetRef ref,
    required String actionKey,
    Future<void> Function()? execute,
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
    // Intentionally ignore [execute] — legal acceptance must not run business.
    debugPrint(
      'LEGAL_SEPARATION runProtected ignores business execute '
      'actionKey=$actionKey executeIgnored=${execute != null}',
    );
    final outcome = await ensureLegalPrerequisites(
      context: context,
      ref: ref,
      actionKey: actionKey,
      personaRole: personaRole,
      workspace: workspace,
      scope: scope,
      placeholderData: placeholderData,
      actionContext: actionContext,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
    );
    if (outcome == LegalGateOutcome.justAccepted) {
      onResumingAfterLegal?.call();
      if (context.mounted) {
        LegalPrerequisiteGate.showAcceptedSnackBar(context);
      }
      // Do not treat justAccepted as "ready to execute business".
      return false;
    }
    return outcome == LegalGateOutcome.alreadySatisfied;
  }

  static void abandonPending() {
    LegalActionContext.clear();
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

  static final workspaceReusableTypes = {
    ...LegalAcceptanceMatrix.workspaceDocumentTypes,
  };
}
