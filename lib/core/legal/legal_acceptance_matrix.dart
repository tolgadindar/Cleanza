import 'legal_document_types.dart';

/// Acceptance scope for matrix rows.
enum LegalAcceptanceScope { oneTime, transaction }

extension LegalAcceptanceScopeX on LegalAcceptanceScope {
  String get key =>
      this == LegalAcceptanceScope.oneTime ? 'one_time' : 'transaction';
}

/// Stable protected-action keys (Step 3 matrix).
class LegalProtectedAction {
  LegalProtectedAction._();

  static const publicAccountCreate = 'public_account_create';
  static const customerWorkspaceActivate = 'customer_workspace_activate';
  static const customerRequestSubmit = 'customer_request_submit';
  static const customerOfferAccept = 'customer_offer_accept';
  static const customerPaymentInitiate = 'customer_payment_initiate';

  /// Customer discovery-fee payment (onsite discovery) — not direct service.
  static const customerDiscoveryPayment = 'customer_discovery_payment';
  static const customerChangeOrder = 'customer_change_order';
  static const customerFinalDelivery = 'customer_final_delivery';
  static const providerWorkspaceActivate = 'provider_workspace_activate';
  static const providerOfferSubmit = 'provider_offer_submit';
  static const providerWorkAccept = 'provider_work_accept';
  static const discoveryActivate = 'discovery_activate';
  static const discoveryAccept = 'discovery_accept';
  static const discoveryReportSubmit = 'discovery_report_submit';
  static const teamLeaderActivate = 'team_leader_activate';
  static const teamMemberActivate = 'team_member_activate';
  static const teamOfferSubmit = 'team_offer_submit';

  /// Customer selects/accepts a team project offer.
  static const customerTeamOfferAccept = 'customer_team_offer_accept';

  /// Customer mock/real payment for an accepted team project offer.
  static const customerTeamPaymentInitiate = 'customer_team_payment_initiate';

  static const teamAssignmentAccept = 'team_assignment_accept';
  static const teamLeaderReview = 'team_leader_review';
  static const corporateOnboard = 'corporate_onboard';
  static const corporateRequestCreate = 'corporate_request_create';
  static const corporateApprove = 'corporate_approve';
  static const corporateOfferAccept = 'corporate_offer_accept';
  static const corporatePayment = 'corporate_payment';
  static const corporateRecurringPlan = 'corporate_recurring_plan';
  static const corporateFinalDelivery = 'corporate_final_delivery';
  static const pestProviderActivate = 'pest_provider_activate';
  static const pestRequestAccept = 'pest_request_accept';
  static const pestApplicationReport = 'pest_application_report';
  static const periodicPlanCreate = 'periodic_plan_create';
  static const periodicVisitReport = 'periodic_visit_report';

  static const all = [
    publicAccountCreate,
    customerWorkspaceActivate,
    customerRequestSubmit,
    customerOfferAccept,
    customerPaymentInitiate,
    customerDiscoveryPayment,
    customerChangeOrder,
    customerFinalDelivery,
    providerWorkspaceActivate,
    providerOfferSubmit,
    providerWorkAccept,
    discoveryActivate,
    discoveryAccept,
    discoveryReportSubmit,
    teamLeaderActivate,
    teamMemberActivate,
    teamOfferSubmit,
    customerTeamOfferAccept,
    customerTeamPaymentInitiate,
    teamAssignmentAccept,
    teamLeaderReview,
    corporateOnboard,
    corporateRequestCreate,
    corporateApprove,
    corporateOfferAccept,
    corporatePayment,
    corporateRecurringPlan,
    corporateFinalDelivery,
    pestProviderActivate,
    pestRequestAccept,
    pestApplicationReport,
    periodicPlanCreate,
    periodicVisitReport,
  ];
}

/// One row of the machine-readable legal acceptance matrix.
class LegalAcceptanceMatrixRow {
  const LegalAcceptanceMatrixRow({
    required this.actionKey,
    required this.workspace,
    required this.actorRoles,
    required this.requiredDocumentTypes,
    required this.explicitAcceptanceRequired,
    required this.acceptanceScope,
    required this.scopeFields,
    required this.blocking,
    required this.validTemplateStates,
    required this.superTestBehavior,
    required this.productionBehavior,
  });

  final String actionKey;
  final String workspace;
  final List<String> actorRoles;
  final List<String> requiredDocumentTypes;
  final bool explicitAcceptanceRequired;
  final LegalAcceptanceScope acceptanceScope;
  final List<String> scopeFields;
  final bool blocking;
  final List<String> validTemplateStates;
  final String superTestBehavior;
  final String productionBehavior;
}

/// Canonical Step 3 acceptance matrix — used by client + mirrored in Functions.
class LegalAcceptanceMatrix {
  LegalAcceptanceMatrix._();

  static const _testOk = 'approved_for_test';
  static const _prodOk = 'approved_for_production';

  static const _superTest =
      'Use approved_for_test templates; require real acceptance flow; never invent acceptances.';
  static const _production =
      'Require approved_for_production for transaction docs; block if missing; never backfill legacy users.';

  static List<LegalAcceptanceMatrixRow> get rows => _rows;

  /// Document types that may be satisfied by a prior workspace-level acceptance.
  static Set<String> get workspaceDocumentTypes {
    final types = <String>{};
    for (final row in _rows) {
      if (row.acceptanceScope == LegalAcceptanceScope.oneTime) {
        types.addAll(row.requiredDocumentTypes);
      }
    }
    types.addAll(const [
      LegalDocumentType.prohibitedConductPolicy,
      LegalDocumentType.sanctionsPolicy,
      LegalDocumentType.trustAndSafetyPolicy,
      LegalDocumentType.complaintAndAppealPolicy,
      LegalDocumentType.privacyPolicy,
      LegalDocumentType.termsOfUse,
      LegalDocumentType.kvkkInformationNotice,
    ]);
    return types;
  }

  static LegalAcceptanceMatrixRow? forAction(
    String actionKey, {
    String? role,
    String? workspace,
  }) {
    final key = actionKey.trim();
    final matches = _rows.where((r) => r.actionKey == key).toList();
    if (matches.isEmpty) return null;
    if (role != null && role.trim().isNotEmpty) {
      final roleNorm = role.trim().toLowerCase();
      final byRole = matches.where(
        (r) =>
            r.actorRoles.isEmpty ||
            r.actorRoles.any((a) => a.toLowerCase() == roleNorm),
      );
      if (byRole.isNotEmpty) {
        if (workspace != null && workspace.trim().isNotEmpty) {
          final ws = workspace.trim().toLowerCase();
          final byWs = byRole.where((r) => r.workspace.toLowerCase() == ws);
          if (byWs.isNotEmpty) return byWs.first;
        }
        return byRole.first;
      }
    }
    if (workspace != null && workspace.trim().isNotEmpty) {
      final ws = workspace.trim().toLowerCase();
      final byWs = matches.where((r) => r.workspace.toLowerCase() == ws);
      if (byWs.isNotEmpty) return byWs.first;
    }
    return matches.first;
  }

  /// Legacy transactionType → action key aliases.
  static String actionKeyForTransactionType(
    String transactionType, {
    String? role,
  }) {
    final r = (role ?? '').trim().toLowerCase();
    switch (transactionType.trim()) {
      case 'onboarding':
        if (r.contains('pest')) {
          return LegalProtectedAction.pestProviderActivate;
        }
        if (r.contains('discovery')) {
          return LegalProtectedAction.discoveryActivate;
        }
        if (r.contains('team_member')) {
          return LegalProtectedAction.teamMemberActivate;
        }
        if (r.contains('team') || r.contains('leader') || r.contains('owner')) {
          return LegalProtectedAction.teamLeaderActivate;
        }
        if (r.contains('corporate')) {
          return LegalProtectedAction.corporateOnboard;
        }
        if (r.contains('provider')) {
          return LegalProtectedAction.providerWorkspaceActivate;
        }
        return LegalProtectedAction.customerWorkspaceActivate;
      case 'direct_service':
      case 'direct_service_payment':
        return LegalProtectedAction.customerPaymentInitiate;
      case 'discovery':
        if (r.contains('discovery')) {
          return LegalProtectedAction.discoveryAccept;
        }
        return LegalProtectedAction.customerRequestSubmit;
      case 'discovery_payment':
      case 'onsite_discovery_payment':
      case 'onsite_discovery':
        // Customer pays discovery fee; operator task acceptance is discovery_accept.
        if (r.contains('discovery')) {
          return LegalProtectedAction.discoveryAccept;
        }
        return LegalProtectedAction.customerDiscoveryPayment;
      case 'work_package':
      case 'work_package_payment':
        return LegalProtectedAction.customerPaymentInitiate;
      case 'team_project':
      case 'team_project_payment':
        return LegalProtectedAction.teamOfferSubmit;
      case 'confirmed_roster':
        return LegalProtectedAction.teamAssignmentAccept;
      case 'change_order':
        return LegalProtectedAction.customerChangeOrder;
      case 'otp_acceptance':
      case 'final_delivery':
        return LegalProtectedAction.customerFinalDelivery;
      case 'provider_offer_bind':
        return LegalProtectedAction.providerOfferSubmit;
      default:
        return transactionType.trim();
    }
  }

  static LegalAcceptanceMatrixRow _row({
    required String actionKey,
    required String workspace,
    required List<String> actorRoles,
    required List<String> docs,
    LegalAcceptanceScope scope = LegalAcceptanceScope.oneTime,
    List<String> scopeFields = const [],
    bool blocking = true,
    bool explicit = true,
  }) {
    return LegalAcceptanceMatrixRow(
      actionKey: actionKey,
      workspace: workspace,
      actorRoles: actorRoles,
      requiredDocumentTypes: docs,
      explicitAcceptanceRequired: explicit,
      acceptanceScope: scope,
      scopeFields: scopeFields,
      blocking: blocking,
      validTemplateStates: const [_testOk, _prodOk],
      superTestBehavior: _superTest,
      productionBehavior: _production,
    );
  }

  static final List<LegalAcceptanceMatrixRow> _rows = [
    _row(
      actionKey: LegalProtectedAction.publicAccountCreate,
      workspace: 'public',
      actorRoles: const ['user', 'customer', 'provider'],
      docs: const [
        LegalDocumentType.termsOfUse,
        LegalDocumentType.privacyPolicy,
        LegalDocumentType.platformMembershipAgreement,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.customerWorkspaceActivate,
      workspace: 'customer',
      actorRoles: const ['customer'],
      // termsOfUse/privacyPolicy folded in here (they used to be their own
      // separate publicAccountCreate gate screen right after registration —
      // that screen fired again moments after the compact one-checkbox
      // consent register_screen.dart already collects, causing a second
      // full-screen interstitial and real signup drop-off). Now there's
      // exactly one workspace-activation checkpoint instead of two.
      docs: const [
        LegalDocumentType.termsOfUse,
        LegalDocumentType.privacyPolicy,
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
        LegalDocumentType.kvkkInformationNotice,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.customerRequestSubmit,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.serviceRequestSummary,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'categoryId', 'serviceId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerOfferAccept,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.acceptedOfferRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'offerId', 'providerId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerPaymentInitiate,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.paymentTerms,
        LegalDocumentType.directServiceAgreement,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'offerId', 'paymentId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerDiscoveryPayment,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.paymentTerms,
        LegalDocumentType.discoveryServiceAgreement,
        LegalDocumentType.serviceRequestSummary,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'paymentId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerChangeOrder,
      workspace: 'customer',
      actorRoles: const ['customer', 'provider', 'team_leader'],
      docs: const [LegalDocumentType.changeOrder],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'changeOrderId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerFinalDelivery,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.otpAcceptanceRecord,
        LegalDocumentType.finalDeliveryRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'milestoneId'],
    ),
    _row(
      actionKey: LegalProtectedAction.providerWorkspaceActivate,
      workspace: 'provider',
      actorRoles: const [
        'provider',
        'provider_normal',
        'provider_badged',
        'provider_emergency',
      ],
      // termsOfUse/privacyPolicy folded in — see the matching comment on
      // customerWorkspaceActivate above.
      docs: const [
        LegalDocumentType.termsOfUse,
        LegalDocumentType.privacyPolicy,
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.providerFrameworkAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.providerOfferSubmit,
      workspace: 'provider',
      actorRoles: const [
        'provider',
        'provider_normal',
        'provider_badged',
        'provider_emergency',
        'provider_pest_control',
      ],
      docs: const [
        LegalDocumentType.providerFrameworkAgreement,
        LegalDocumentType.offerRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'offerId'],
    ),
    _row(
      actionKey: LegalProtectedAction.providerWorkAccept,
      workspace: 'provider',
      actorRoles: const [
        'provider',
        'provider_normal',
        'provider_badged',
        'provider_emergency',
      ],
      docs: const [
        LegalDocumentType.providerFrameworkAgreement,
        LegalDocumentType.workOrder,
        LegalDocumentType.workPackageServiceAgreement,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'assignmentId'],
    ),
    _row(
      actionKey: LegalProtectedAction.discoveryActivate,
      workspace: 'provider',
      actorRoles: const ['discovery_operator'],
      docs: const [
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.discoveryOperatorFrameworkAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.discoveryAccept,
      workspace: 'provider',
      actorRoles: const ['discovery_operator'],
      docs: const [
        LegalDocumentType.discoveryOperatorFrameworkAgreement,
        LegalDocumentType.discoveryServiceAgreement,
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.sanctionsPolicy,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'discoveryRequestId'],
    ),
    _row(
      actionKey: LegalProtectedAction.discoveryReportSubmit,
      workspace: 'provider',
      actorRoles: const ['discovery_operator'],
      docs: const [
        LegalDocumentType.discoveryOperatorFrameworkAgreement,
        LegalDocumentType.discoveryServiceAgreement,
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.sanctionsPolicy,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'discoveryRequestId'],
    ),
    _row(
      actionKey: LegalProtectedAction.teamLeaderActivate,
      workspace: 'team_leader',
      actorRoles: const ['team_leader', 'team_owner', 'team_manager'],
      docs: const [
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.teamOwnerFrameworkAgreement,
        LegalDocumentType.multiTeamMembershipAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.teamMemberActivate,
      workspace: 'team_member',
      actorRoles: const ['team_member'],
      docs: const [
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.teamMemberFrameworkAgreement,
        LegalDocumentType.multiTeamMembershipAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.teamOfferSubmit,
      workspace: 'team_leader',
      actorRoles: const ['team_leader', 'team_owner'],
      docs: const [
        LegalDocumentType.teamOwnerFrameworkAgreement,
        LegalDocumentType.teamProjectAgreement,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['teamId', 'teamOfferId', 'jobId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerTeamOfferAccept,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.teamOfferRecord,
        LegalDocumentType.teamProjectAgreement,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'teamOfferId', 'teamId'],
    ),
    _row(
      actionKey: LegalProtectedAction.customerTeamPaymentInitiate,
      workspace: 'customer',
      actorRoles: const ['customer'],
      docs: const [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.paymentTerms,
        LegalDocumentType.teamProjectAgreement,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'teamProjectId', 'paymentId', 'teamOfferId'],
    ),
    _row(
      actionKey: LegalProtectedAction.teamAssignmentAccept,
      workspace: 'team_member',
      actorRoles: const ['team_member', 'team_leader'],
      docs: const [
        LegalDocumentType.teamMemberFrameworkAgreement,
        LegalDocumentType.confirmedRosterAcceptance,
        LegalDocumentType.workOrder,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['teamId', 'assignmentId', 'teamProjectId'],
    ),
    _row(
      actionKey: LegalProtectedAction.teamLeaderReview,
      workspace: 'team_leader',
      actorRoles: const ['team_leader', 'team_owner'],
      docs: const [
        LegalDocumentType.teamOwnerFrameworkAgreement,
        LegalDocumentType.finalDeliveryRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['teamProjectId', 'assignmentId', 'milestoneId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateOnboard,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.platformMembershipAgreement,
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.corporateAuthorizedUserAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateRequestCreate,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.serviceRequestSummary,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'jobId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateApprove,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.corporateApprovalRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'jobId', 'approvalId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateOfferAccept,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.acceptedOfferRecord,
        LegalDocumentType.corporateApprovalRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'jobId', 'offerId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporatePayment,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.paymentTerms,
        LegalDocumentType.corporateApprovalRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'jobId', 'offerId', 'paymentId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateRecurringPlan,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.corporateRecurringPlan,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'planId'],
    ),
    _row(
      actionKey: LegalProtectedAction.corporateFinalDelivery,
      workspace: 'corporate',
      actorRoles: const ['corporate_requester', 'customer'],
      docs: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.finalDeliveryRecord,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['organizationId', 'jobId'],
    ),
    _row(
      actionKey: LegalProtectedAction.pestProviderActivate,
      workspace: 'provider',
      actorRoles: const ['provider_pest_control', 'provider'],
      docs: const [
        LegalDocumentType.providerFrameworkAgreement,
        LegalDocumentType.pestProviderAgreement,
        LegalDocumentType.trustAndSafetyPolicy,
      ],
    ),
    _row(
      actionKey: LegalProtectedAction.pestRequestAccept,
      workspace: 'customer',
      actorRoles: const ['customer', 'corporate_requester'],
      docs: const [
        LegalDocumentType.pestCustomerSafetyNotice,
        LegalDocumentType.serviceRequestSummary,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId'],
    ),
    _row(
      actionKey: LegalProtectedAction.pestApplicationReport,
      workspace: 'provider',
      actorRoles: const ['provider_pest_control', 'provider'],
      docs: const [
        LegalDocumentType.pestProviderAgreement,
        LegalDocumentType.pestApplicationReport,
      ],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['jobId', 'visitId'],
    ),
    _row(
      actionKey: LegalProtectedAction.periodicPlanCreate,
      workspace: 'customer',
      actorRoles: const ['customer', 'corporate_requester'],
      docs: const [LegalDocumentType.periodicMaintenancePlan],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['planId', 'organizationId'],
    ),
    _row(
      actionKey: LegalProtectedAction.periodicVisitReport,
      workspace: 'provider',
      actorRoles: const [
        'provider',
        'provider_periodic_specialist',
        'provider_normal',
      ],
      docs: const [LegalDocumentType.periodicVisitReport],
      scope: LegalAcceptanceScope.transaction,
      scopeFields: const ['planId', 'visitId', 'jobId'],
    ),
  ];
}
