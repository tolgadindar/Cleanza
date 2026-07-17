/// Canonical context for a legal-gated protected action.
///
/// Preserves origin so acceptance returns to the exact screen/action that
/// opened the gate — never a default home/account route.
///
/// Slice-1 durable orchestrator alias: [ProtectedActionContext].
class LegalActionContext {
  LegalActionContext({
    required this.protectedActionKey,
    required this.workspace,
    this.actorKey,
    this.originalRoute,
    this.returnRoute,
    this.requestId,
    this.projectId,
    this.phaseId,
    this.workPackageId,
    this.parentJobId,
    this.childJobId,
    this.offerId,
    this.paymentId,
    this.organizationId,
    this.categoryId,
    this.serviceId,
    this.discoveryId,
    this.operatorRequestId,
    this.teamId,
    this.isTestData = false,
    this.testRunId,
    this.pendingActionId,
    this.resumeToken,
    this.scopeHash,
    Map<String, String>? formDraft,
  }) : formDraft = Map<String, String>.from(formDraft ?? const {});

  final String protectedActionKey;
  final String workspace;
  final String? actorKey;
  final String? originalRoute;
  final String? returnRoute;
  final String? requestId;
  final String? projectId;
  final String? phaseId;
  final String? workPackageId;
  final String? parentJobId;
  final String? childJobId;
  final String? offerId;
  final String? paymentId;
  final String? organizationId;
  final String? categoryId;
  final String? serviceId;
  final String? discoveryId;
  final String? operatorRequestId;
  final String? teamId;
  final bool isTestData;
  final String? testRunId;
  final String? pendingActionId;
  final String? resumeToken;
  final String? scopeHash;

  /// Safe unsaved form fields (price, note, duration, …) keyed by field id.
  final Map<String, String> formDraft;

  /// Process-local active context for the in-flight legal gate.
  static LegalActionContext? active;

  Map<String, String?> get scopeIds => {
    if ((parentJobId ?? childJobId ?? projectId)?.isNotEmpty == true)
      'jobId': parentJobId ?? childJobId ?? projectId,
    if (projectId != null && projectId!.isNotEmpty) 'projectId': projectId,
    if (workPackageId != null && workPackageId!.isNotEmpty)
      'workPackageId': workPackageId,
    if (offerId != null && offerId!.isNotEmpty) 'offerId': offerId,
    if (paymentId != null && paymentId!.isNotEmpty) 'paymentId': paymentId,
    if (organizationId != null && organizationId!.isNotEmpty)
      'organizationId': organizationId,
    if (categoryId != null && categoryId!.isNotEmpty) 'categoryId': categoryId,
    if (serviceId != null && serviceId!.isNotEmpty) 'serviceId': serviceId,
    if (discoveryId != null && discoveryId!.isNotEmpty)
      'discoveryRequestId': discoveryId,
    if (operatorRequestId != null && operatorRequestId!.isNotEmpty)
      'operatorRequestId': operatorRequestId,
    if (teamId != null && teamId!.isNotEmpty) 'teamId': teamId,
  };

  LegalActionContext copyWithFormDraft(Map<String, String> draft) {
    return LegalActionContext(
      protectedActionKey: protectedActionKey,
      workspace: workspace,
      actorKey: actorKey,
      originalRoute: originalRoute,
      returnRoute: returnRoute,
      requestId: requestId,
      projectId: projectId,
      phaseId: phaseId,
      workPackageId: workPackageId,
      parentJobId: parentJobId,
      childJobId: childJobId,
      offerId: offerId,
      paymentId: paymentId,
      organizationId: organizationId,
      categoryId: categoryId,
      serviceId: serviceId,
      discoveryId: discoveryId,
      operatorRequestId: operatorRequestId,
      teamId: teamId,
      isTestData: isTestData,
      testRunId: testRunId,
      pendingActionId: pendingActionId,
      resumeToken: resumeToken,
      scopeHash: scopeHash,
      formDraft: draft,
    );
  }

  Map<String, dynamic> toMap() => {
    'protectedActionKey': protectedActionKey,
    'workspace': workspace,
    if (actorKey != null) 'actorKey': actorKey,
    if (originalRoute != null) 'originalRoute': originalRoute,
    if (returnRoute != null) 'returnRoute': returnRoute,
    if (requestId != null) 'requestId': requestId,
    if (projectId != null) 'projectId': projectId,
    if (phaseId != null) 'phaseId': phaseId,
    if (workPackageId != null) 'workPackageId': workPackageId,
    if (parentJobId != null) 'parentJobId': parentJobId,
    if (childJobId != null) 'childJobId': childJobId,
    if (offerId != null) 'offerId': offerId,
    if (paymentId != null) 'paymentId': paymentId,
    if (organizationId != null) 'organizationId': organizationId,
    if (categoryId != null) 'categoryId': categoryId,
    if (serviceId != null) 'serviceId': serviceId,
    if (discoveryId != null) 'discoveryId': discoveryId,
    if (operatorRequestId != null) 'operatorRequestId': operatorRequestId,
    if (teamId != null) 'teamId': teamId,
    'isTestData': isTestData,
    if (testRunId != null) 'testRunId': testRunId,
    if (pendingActionId != null) 'pendingActionId': pendingActionId,
    if (resumeToken != null) 'resumeToken': resumeToken,
    if (scopeHash != null) 'scopeHash': scopeHash,
    'formDraft': formDraft,
  };

  static LegalActionContext fromMap(Map<String, dynamic> map) {
    final draftRaw = map['formDraft'];
    final draft = <String, String>{};
    if (draftRaw is Map) {
      draftRaw.forEach((k, v) {
        if (v != null) draft[k.toString()] = v.toString();
      });
    }
    return LegalActionContext(
      protectedActionKey: map['protectedActionKey']?.toString() ?? '',
      workspace: map['workspace']?.toString() ?? 'customer',
      actorKey: map['actorKey']?.toString(),
      originalRoute: map['originalRoute']?.toString(),
      returnRoute: map['returnRoute']?.toString(),
      requestId: map['requestId']?.toString(),
      projectId: map['projectId']?.toString(),
      phaseId: map['phaseId']?.toString(),
      workPackageId: map['workPackageId']?.toString(),
      parentJobId: map['parentJobId']?.toString(),
      childJobId: map['childJobId']?.toString(),
      offerId: map['offerId']?.toString(),
      paymentId: map['paymentId']?.toString(),
      organizationId: map['organizationId']?.toString(),
      categoryId: map['categoryId']?.toString(),
      serviceId: map['serviceId']?.toString(),
      discoveryId: map['discoveryId']?.toString(),
      operatorRequestId: map['operatorRequestId']?.toString(),
      teamId: map['teamId']?.toString(),
      isTestData: map['isTestData'] == true,
      testRunId: map['testRunId']?.toString(),
      pendingActionId: map['pendingActionId']?.toString(),
      resumeToken: map['resumeToken']?.toString(),
      scopeHash: map['scopeHash']?.toString(),
      formDraft: draft,
    );
  }

  static void clear() => active = null;
}

/// Durable protected-action context (same model as [LegalActionContext]).
typedef ProtectedActionContext = LegalActionContext;
