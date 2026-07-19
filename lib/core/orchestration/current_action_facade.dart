import 'canonical_action_registry.dart';
import 'current_action_resolver.dart';
import 'current_action_result.dart';

/// Snapshot of the single primary action an actor may take (Law 2).
///
/// Prefer [CurrentActionResult] from [CurrentActionResolver] for new code.
/// This snapshot remains for screens already wired to the thin facade.
class CurrentActionSnapshot {
  const CurrentActionSnapshot({
    required this.primaryActionId,
    required this.primaryLabelTr,
    required this.actorKey,
    required this.workspace,
    this.canonicalState,
    this.projectId,
    this.workPackageId,
    this.blockedReasonTr,
    this.nextExpectedState,
    this.addressAuthorized = false,
    this.secondaryUtilityIds = const [],
    this.progress,
    this.isExecutable = true,
  });

  final String primaryActionId;
  final String primaryLabelTr;
  final String actorKey;
  final String workspace;
  final String? canonicalState;
  final String? projectId;
  final String? workPackageId;
  final String? blockedReasonTr;
  final String? nextExpectedState;
  final bool addressAuthorized;
  final List<String> secondaryUtilityIds;
  final double? progress;
  final bool isExecutable;

  bool get isBlocked =>
      blockedReasonTr != null && blockedReasonTr!.trim().isNotEmpty;

  CanonicalActionDefinition? get definition =>
      CanonicalActionRegistry.byId(primaryActionId);

  factory CurrentActionSnapshot.fromResult(CurrentActionResult r) {
    return CurrentActionSnapshot(
      primaryActionId: r.currentPrimaryActionKey,
      primaryLabelTr: r.labelTr,
      actorKey: r.actorKey,
      workspace: r.workspace,
      canonicalState: r.currentStateKey,
      projectId: r.currentProjectId,
      workPackageId: r.currentWorkPackageId,
      blockedReasonTr: r.safeBlockingMessageTr,
      nextExpectedState: r.nextExpectedState,
      addressAuthorized:
          r.addressAccess == AddressAccessClassification.fullAuthorized,
      secondaryUtilityIds: r.secondaryUtilityIds,
      progress: r.progressPercent,
      isExecutable: r.isExecutable,
    );
  }
}

/// Thin facade — delegates resolution shape to [CurrentActionResolver].
class CurrentActionFacade {
  CurrentActionFacade._();

  /// Resolve a known action id into a snapshot for the given actor/workspace.
  static CurrentActionSnapshot forAction({
    required String actionId,
    required String actorKey,
    required String workspace,
    String? canonicalState,
    String? projectId,
    String? workPackageId,
    String? blockedReasonTr,
    String? nextExpectedState,
    bool addressAuthorized = false,
    List<String> secondaryUtilityIds = const [],
    double? progress,
  }) {
    final def = CanonicalActionRegistry.byId(actionId);
    final legacy = CanonicalActionRegistry.resolveLegacy(actionId);
    final resolved = def ?? legacy;
    return CurrentActionSnapshot(
      primaryActionId: resolved?.id ?? actionId,
      primaryLabelTr: resolved?.labelTr ?? actionId,
      actorKey: actorKey,
      workspace: workspace,
      canonicalState: canonicalState,
      projectId: projectId,
      workPackageId: workPackageId,
      blockedReasonTr: blockedReasonTr,
      nextExpectedState: nextExpectedState,
      addressAuthorized: addressAuthorized,
      secondaryUtilityIds: secondaryUtilityIds,
      progress: progress,
      isExecutable: blockedReasonTr == null || blockedReasonTr.trim().isEmpty,
    );
  }

  static CurrentActionResult resolve(CurrentActionResolveContext ctx) =>
      CurrentActionResolver.resolve(ctx);

  /// Customer request-create primary action (intake review CTA).
  static CurrentActionSnapshot customerRequestSubmit({
    required String workspace,
    String? blockedReasonTr,
  }) {
    return forAction(
      actionId: 'request_submit',
      actorKey: 'supertest:customer',
      workspace: workspace,
      blockedReasonTr: blockedReasonTr,
      nextExpectedState: 'request_created',
    );
  }

  /// Customer discovery fixed-fee payment CTA.
  static CurrentActionSnapshot customerDiscoveryPay({
    required String workspace,
    String? jobId,
    String? blockedReasonTr,
  }) {
    return forAction(
      actionId: 'discovery_pay',
      actorKey: 'supertest:customer',
      workspace: workspace,
      canonicalState: 'discovery_payment_pending',
      projectId: jobId,
      blockedReasonTr: blockedReasonTr,
      nextExpectedState: 'discovery_assigned',
    );
  }

  /// Customer accept provider offer CTA.
  static CurrentActionSnapshot customerOfferAccept({
    required String workspace,
    String? jobId,
    String? blockedReasonTr,
  }) {
    return forAction(
      actionId: 'offer_accept',
      actorKey: 'supertest:customer',
      workspace: workspace,
      projectId: jobId,
      blockedReasonTr: blockedReasonTr,
      nextExpectedState: 'payment_pending',
    );
  }

  /// Provider submit offer CTA.
  static CurrentActionSnapshot providerOfferSubmit({
    required String workspace,
    String? jobId,
    String? blockedReasonTr,
  }) {
    return forAction(
      actionId: 'offer_submit',
      actorKey: 'supertest:provider',
      workspace: workspace,
      projectId: jobId,
      blockedReasonTr: blockedReasonTr,
      nextExpectedState: 'offer_submitted',
    );
  }
}
