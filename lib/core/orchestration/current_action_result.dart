/// Address visibility classification for UI (full address stays backend-gated).
enum AddressAccessClassification {
  /// İl / İlçe / Mahalle only (or locked placeholder).
  localityOnly,

  /// Assigned actor may see full address (backend still enforces).
  fullAuthorized,

  /// Previously authorized; now revoked (unassignment / closure).
  revoked,

  /// No address context for this subject.
  none,
}

/// Prerequisite triad for legal / payment / assignment.
enum PrerequisiteStatus { unknown, missing, satisfied, notApplicable }

/// Canonical single primary directive for one actor + one business subject.
///
/// Screens render this. Screens must not invent a second primary CTA.
/// Internal IDs exist for routing/diagnostics — never show them in user copy.
class CurrentActionResult {
  const CurrentActionResult({
    required this.actorKey,
    required this.workspace,
    required this.subjectType,
    required this.currentStateKey,
    required this.currentPrimaryActionKey,
    required this.labelTr,
    required this.descriptionTr,
    required this.isExecutable,
    this.authenticatedUid,
    this.subjectId,
    this.routeTarget,
    this.permittedCommandKey,
    this.currentProjectId,
    this.currentPhaseId,
    this.currentWorkPackageId,
    this.secondaryUtilityIds = const [],
    this.blockingReasonKey,
    this.safeBlockingMessageTr,
    this.nextExpectedState,
    this.progressPercent,
    this.legalPrerequisite = PrerequisiteStatus.unknown,
    this.paymentPrerequisite = PrerequisiteStatus.unknown,
    this.assignmentStatus = PrerequisiteStatus.unknown,
    this.addressAccess = AddressAccessClassification.none,
    this.evidenceStatus = PrerequisiteStatus.unknown,
    this.reviewCorrectionStatus = PrerequisiteStatus.unknown,
    this.otpEligible = false,
    this.serverRevision,
    this.updatedAt,
    this.isTestData = false,
    this.testRunId,
  });

  /// Internal only — never render in UI.
  final String? authenticatedUid;
  final String actorKey;
  final String workspace;
  final String subjectType;

  /// Internal only — never render in UI.
  final String? subjectId;
  final String currentStateKey;
  final String currentPrimaryActionKey;
  final String labelTr;
  final String descriptionTr;
  final bool isExecutable;
  final String? routeTarget;
  final String? permittedCommandKey;
  final String? currentProjectId;
  final String? currentPhaseId;
  final String? currentWorkPackageId;
  final List<String> secondaryUtilityIds;
  final String? blockingReasonKey;
  final String? safeBlockingMessageTr;
  final String? nextExpectedState;
  final double? progressPercent;
  final PrerequisiteStatus legalPrerequisite;
  final PrerequisiteStatus paymentPrerequisite;
  final PrerequisiteStatus assignmentStatus;
  final AddressAccessClassification addressAccess;
  final PrerequisiteStatus evidenceStatus;
  final PrerequisiteStatus reviewCorrectionStatus;
  final bool otpEligible;
  final String? serverRevision;
  final DateTime? updatedAt;
  final bool isTestData;

  /// Internal only — never render in UI.
  final String? testRunId;

  bool get isWaiting => !isExecutable && blockingReasonKey == null;

  bool get isBlocked =>
      (blockingReasonKey != null && blockingReasonKey!.isNotEmpty) ||
      currentPrimaryActionKey == CurrentActionKeys.blockedConflict ||
      currentPrimaryActionKey == CurrentActionKeys.blockedUnknown;

  bool get isTerminal =>
      currentPrimaryActionKey == CurrentActionKeys.viewCompletedSummary ||
      currentPrimaryActionKey == CurrentActionKeys.terminalCompleted ||
      currentStateKey == 'completed' ||
      currentStateKey == 'project_completed' ||
      currentStateKey == 'cancelled';

  /// User-facing fields only (no UIDs / subject IDs / testRunId).
  Map<String, Object?> toSafeUiMap() => {
    'actorWorkspace': workspace,
    'subjectType': subjectType,
    'currentStateKey': currentStateKey,
    'currentPrimaryActionKey': currentPrimaryActionKey,
    'labelTr': labelTr,
    'descriptionTr': descriptionTr,
    'isExecutable': isExecutable,
    'routeTarget': routeTarget,
    'secondaryUtilityIds': secondaryUtilityIds,
    'safeBlockingMessageTr': safeBlockingMessageTr,
    'nextExpectedState': nextExpectedState,
    'progressPercent': progressPercent,
    'addressAccess': addressAccess.name,
    'otpEligible': otpEligible,
    'isTestData': isTestData,
  };
}

/// Stable action / waiting / blocked keys used by [CurrentActionResolver].
class CurrentActionKeys {
  CurrentActionKeys._();

  static const createRequest = 'create_request';
  static const requestSubmit = 'request_submit';
  static const reviewContracts = 'review_contracts';
  static const reviewOffers = 'offer_accept';
  static const completePayment = 'payment_initiate';
  static const discoveryPay = 'discovery_pay';
  static const offerSubmit = 'offer_submit';
  static const teamOfferSubmit = 'team_offer_submit';
  static const waitForOffers = 'wait_for_offers';
  static const waitForProvider = 'wait_for_provider';
  static const waitForCustomer = 'wait_for_customer';
  static const waitForPayment = 'wait_for_payment';
  static const waitForAssignment = 'wait_for_assignment';
  static const waitForLeaderReview = 'wait_for_leader_review';
  static const waitForCorrection = 'wait_for_correction';
  static const travelToJob = 'execution_depart';
  static const arriveAtJob = 'execution_arrive';
  static const startWork = 'execution_start';
  static const uploadBeforeEvidence = 'evidence_before';
  static const uploadAfterEvidence = 'evidence_after';
  static const workerComplete = 'execution_complete';
  static const approveQuality = 'quality_approve';
  static const requestCorrection = 'quality_request_correction';
  static const submitCorrection = 'correction_submit';
  static const enterOtp = 'customer_otp';
  static const viewCompletedSummary = 'view_completed_summary';
  static const terminalCompleted = 'terminal_completed';
  static const blockedConflict = 'blocked_conflict';
  static const blockedUnknown = 'blocked_unknown';
  static const blockedUnauthorized = 'blocked_unauthorized';
  static const subjectInactive = 'subject_inactive';
  static const cleanWorkspace = 'clean_workspace';

  static const secondaryDetail = 'utility_view_detail';
  static const secondaryHelp = 'utility_help';
  static const secondaryReport = 'utility_report_issue';
  static const secondaryHistory = 'utility_history';
  static const secondaryMapsGoogle = 'utility_maps_google';
  static const secondaryMapsYandex = 'utility_maps_yandex';
}
