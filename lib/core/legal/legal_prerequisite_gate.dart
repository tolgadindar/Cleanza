import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'legal_action_context.dart';
import 'legal_action_gate.dart';
import 'legal_acceptance_lookup.dart';
import 'legal_transaction_scope.dart';
import 'transaction_contract_gate.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../super_test/super_test_constants.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/super_test_run_providers.dart';

/// Result of satisfying legal prerequisites — never implies a business action ran.
enum LegalGateOutcome {
  /// Required documents were already accepted; business button may proceed.
  alreadySatisfied,

  /// User just accepted missing documents; do **not** run the business action.
  /// Return to the business screen and wait for a separate button press.
  justAccepted,

  /// User cancelled or dismissed the legal screen.
  cancelled,

  /// Hard block (non-document reason); business action must not run.
  blocked,
}

/// Navigation-only return context after legal acceptance.
///
/// Preserves route/form/scope identity. Must never hold or invoke a business
/// execute callback.
typedef LegalReturnContext = LegalActionContext;

/// Strict separation helper: legal acceptance ≠ business execution.
class LegalPrerequisiteGate {
  LegalPrerequisiteGate._();

  static const acceptedConfirmation = 'Sözleşmeler kabul edildi.';

  /// Ensures legal docs for [actionKey] without executing any business action.
  ///
  /// - [LegalGateOutcome.alreadySatisfied] → caller may run its own action
  /// - [LegalGateOutcome.justAccepted] → show confirmation, stay on business UI
  /// - cancelled / blocked → stop
  static Future<LegalGateOutcome> satisfy(
    BuildContext context,
    WidgetRef ref, {
    required String actionKey,
    String? personaRole,
    String? workspace,
    Map<String, String?> scope = const {},
    Map<String, String> placeholderData = const {},
    LegalActionContext? actionContext,
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
    // Pass the acted-on object's own testRunId (e.g. job.testRunId) when it
    // may differ from the ambient Super Test session run — otherwise the
    // acceptance gets written under a synthetic per-user testRunId that the
    // server's exact-match check on an isTestData object will reject.
    String? testRunId,
  }) async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null) return LegalGateOutcome.blocked;

    final persona =
        ref.read(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user.activeTestPersona);
    final role =
        personaRole ??
        persona?.actorKey.replaceFirst('supertest:', '') ??
        (user.userType.trim().isEmpty ? 'customer' : user.userType);

    final isTestData =
        user.isTestAccount == true ||
        user.isSuperTestAccount == true ||
        SuperTestConstants.isSuperTestEmail(user.email);

    final resolvedWorkspace =
        workspace ?? actionContext?.workspace ?? 'customer';
    final mergedScope = LegalTransactionScope.build(
      actionContext: actionContext,
      jobId: scope['jobId'],
      projectId: scope['projectId'],
      paymentId: scope['paymentId'],
      discoveryRequestId: scope['discoveryRequestId'] ?? scope['discoveryId'],
      offerId: scope['offerId'],
      workPackageId: scope['workPackageId'],
      teamId: scope['teamId'],
      assignmentId: scope['assignmentId'],
      changeOrderId: scope['changeOrderId'],
      extra: scope,
    );

    final resolvedTestRunId =
        testRunId ??
        SuperTestSession.activeSuperTestRunId ??
        ref.read(superTestActiveRunIdProvider);
    final snapshot = await LegalAcceptanceLookup.forUser(
      user.uid,
      authenticatedUserId: FirebaseAuth.instance.currentUser?.uid ?? '',
      scope: mergedScope,
      isTestData: isTestData,
      testRunId: resolvedTestRunId,
    );
    final before = TransactionContractGate.evaluateAction(
      userId: user.uid,
      personaRole: role,
      actionKey: actionKey,
      workspace: resolvedWorkspace,
      isTestData: isTestData,
      acceptedDocumentTypes: LegalAcceptanceLookup.effectiveAcceptedTypes(
        snapshot,
      ),
      acceptedTemplateVersions: snapshot.acceptedTemplateVersions,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
    );

    if (before.canContinue) {
      return LegalGateOutcome.alreadySatisfied;
    }

    if (before.blockingDocuments.isEmpty) {
      // Non-document hard block — reuse gate sheet via ensureAllowed.
      final ok = await LegalActionGate.ensureAllowed(
        context,
        ref,
        actionKey: actionKey,
        personaRole: personaRole,
        workspace: workspace,
        scope: scope,
        placeholderData: placeholderData,
        requiresEarlyPerformance: requiresEarlyPerformance,
        teamLegalPartyApproved: teamLegalPartyApproved,
        actionContext: actionContext,
        retainContextOnSuccess: true,
        testRunId: testRunId,
      );
      return ok ? LegalGateOutcome.alreadySatisfied : LegalGateOutcome.blocked;
    }

    if (!context.mounted) return LegalGateOutcome.cancelled;

    final accepted = await LegalActionGate.ensureAllowed(
      context,
      ref,
      actionKey: actionKey,
      personaRole: personaRole,
      workspace: workspace,
      scope: scope,
      placeholderData: placeholderData,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
      actionContext: actionContext,
      retainContextOnSuccess: true,
      testRunId: testRunId,
    );

    if (!accepted) return LegalGateOutcome.cancelled;
    return LegalGateOutcome.justAccepted;
  }

  static void showAcceptedSnackBar(BuildContext context) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text(acceptedConfirmation)));
  }
}
