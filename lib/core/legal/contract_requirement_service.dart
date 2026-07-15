import 'legal_acceptance_matrix.dart';
import 'legal_document_types.dart';

/// Input for evaluating which legal documents block a protected action.
class ContractRequirementRequest {
  const ContractRequirementRequest({
    required this.userId,
    required this.personaRole,
    required this.transactionType,
    required this.isTestData,
    this.actionKey,
    this.workspace,
    this.projectId,
    this.workPackageId,
    this.discoveryRequestId,
    this.offerId,
    this.teamOfferId,
    this.teamProjectId,
    this.teamId,
    this.assignmentId,
    this.paymentId,
    this.milestoneId,
    this.changeOrderId,
    this.requiresEarlyPerformance = false,
    this.teamLegalPartyApproved = true,
    this.acceptedDocumentTypes = const {},
    this.acceptedTemplateVersions = const {},
    this.requiredTemplateVersions = const {},
    this.useProductionTemplates = false,
  });

  final String userId;
  final String personaRole;
  final String transactionType;

  /// Preferred Step 3 action key; when set, matrix row drives requirements.
  final String? actionKey;
  final String? workspace;
  final bool isTestData;
  final String? projectId;
  final String? workPackageId;
  final String? discoveryRequestId;
  final String? offerId;
  final String? teamOfferId;
  final String? teamProjectId;
  final String? teamId;
  final String? assignmentId;
  final String? paymentId;
  final String? milestoneId;
  final String? changeOrderId;
  final bool requiresEarlyPerformance;
  final bool teamLegalPartyApproved;
  final Set<String> acceptedDocumentTypes;
  final Map<String, String> acceptedTemplateVersions;
  final Map<String, String> requiredTemplateVersions;
  final bool useProductionTemplates;
}

class ContractRequirementDecision {
  const ContractRequirementDecision({
    required this.requiredDocuments,
    required this.alreadyAcceptedDocuments,
    required this.expiredOrSupersededDocuments,
    required this.blockingDocuments,
    required this.optionalDocuments,
    required this.informationOnlyDocuments,
    required this.separateConsents,
    required this.canContinue,
    required this.reasonCodes,
    required this.evaluatedAt,
    this.actionKey,
    this.decisionVersion = '2',
  });

  final List<String> requiredDocuments;
  final List<String> alreadyAcceptedDocuments;
  final List<String> expiredOrSupersededDocuments;
  final List<String> blockingDocuments;
  final List<String> optionalDocuments;
  final List<String> informationOnlyDocuments;
  final List<String> separateConsents;
  final bool canContinue;
  final List<String> reasonCodes;
  final DateTime evaluatedAt;
  final String? actionKey;
  final String decisionVersion;

  String get primaryTurkishReason {
    if (reasonCodes.isEmpty) return 'Sözleşme gereksinimleri karşılandı.';
    return LegalContractReason.turkish(reasonCodes.first);
  }

  List<String> get turkishReasons =>
      reasonCodes.map(LegalContractReason.turkish).toList();
}

/// Server- and client-usable gate for legal document requirements.
class ContractRequirementService {
  ContractRequirementService._();

  static const decisionVersion = '2';

  static ContractRequirementDecision evaluate(
    ContractRequirementRequest request,
  ) {
    final resolvedAction = (request.actionKey?.trim().isNotEmpty ?? false)
        ? request.actionKey!.trim()
        : LegalAcceptanceMatrix.actionKeyForTransactionType(
            request.transactionType,
            role: request.personaRole,
          );

    final matrixRow = LegalAcceptanceMatrix.forAction(
      resolvedAction,
      role: request.personaRole,
      workspace: request.workspace,
    );

    final required = <String>[];
    final optional = <String>[];
    final infoOnly = <String>[
      LegalDocumentType.cleanzaConstitution,
      LegalDocumentType.kvkkInformationNotice,
    ];
    final separateConsents = <String>[
      LegalDocumentType.optionalExplicitConsent,
      LegalDocumentType.commercialCommunicationConsent,
    ];
    final reasons = <String>[];

    if (matrixRow != null) {
      required.addAll(matrixRow.requiredDocumentTypes);
    } else {
      // Fallback for unknown keys — keep platform membership minimum.
      required.add(LegalDocumentType.platformMembershipAgreement);
      reasons.add(LegalContractReason.transactionAgreementMissing);
    }

    if (request.requiresEarlyPerformance) {
      required.add(LegalDocumentType.earlyPerformanceRequest);
    }

    if (resolvedAction == LegalProtectedAction.teamOfferSubmit ||
        resolvedAction == LegalProtectedAction.teamLeaderReview) {
      if (!request.teamLegalPartyApproved && !request.isTestData) {
        reasons.add(LegalContractReason.teamLegalPartyMissing);
      }
    }

    // Template production gate for real data.
    if (!request.isTestData && request.useProductionTemplates == false) {
      final transactionDocs = required.where(_isTransactionDocument);
      if (transactionDocs.isNotEmpty) {
        reasons.add(LegalContractReason.templateNotProductionApproved);
      }
    }

    final accepted = <String>[];
    final superseded = <String>[];
    final blocking = <String>[];

    for (final doc in required.toSet()) {
      final has = request.acceptedDocumentTypes.contains(doc);
      if (!has) {
        blocking.add(doc);
        reasons.add(_reasonForMissing(doc));
        continue;
      }
      final acceptedVersion = request.acceptedTemplateVersions[doc];
      final requiredVersion = request.requiredTemplateVersions[doc];
      if (requiredVersion != null &&
          acceptedVersion != null &&
          acceptedVersion != requiredVersion) {
        superseded.add(doc);
        blocking.add(doc);
        reasons.add(LegalContractReason.documentVersionSuperseded);
      } else {
        accepted.add(doc);
      }
    }

    optional.addAll(separateConsents);

    final uniqueReasons = reasons.toSet().toList();
    final canContinue =
        blocking.isEmpty &&
        !uniqueReasons.contains(LegalContractReason.teamLegalPartyMissing) &&
        !uniqueReasons.contains(
          LegalContractReason.templateNotProductionApproved,
        ) &&
        (matrixRow?.blocking != false || blocking.isEmpty);

    return ContractRequirementDecision(
      requiredDocuments: required.toSet().toList(),
      alreadyAcceptedDocuments: accepted,
      expiredOrSupersededDocuments: superseded,
      blockingDocuments: blocking.toSet().toList(),
      optionalDocuments: optional,
      informationOnlyDocuments: infoOnly,
      separateConsents: separateConsents,
      canContinue: canContinue,
      reasonCodes: uniqueReasons,
      evaluatedAt: DateTime.now().toUtc(),
      actionKey: resolvedAction,
      decisionVersion: decisionVersion,
    );
  }

  static bool _isTransactionDocument(String d) {
    const framework = {
      LegalDocumentType.platformMembershipAgreement,
      LegalDocumentType.customerFrameworkAgreement,
      LegalDocumentType.providerFrameworkAgreement,
      LegalDocumentType.discoveryOperatorFrameworkAgreement,
      LegalDocumentType.teamOwnerFrameworkAgreement,
      LegalDocumentType.teamMemberFrameworkAgreement,
      LegalDocumentType.multiTeamMembershipAgreement,
      LegalDocumentType.termsOfUse,
      LegalDocumentType.privacyPolicy,
      LegalDocumentType.cookiePolicy,
      LegalDocumentType.trustAndSafetyPolicy,
      LegalDocumentType.complaintAndAppealPolicy,
      LegalDocumentType.kvkkInformationNotice,
      LegalDocumentType.corporateCustomerAgreement,
      LegalDocumentType.corporateAuthorizedUserAgreement,
      LegalDocumentType.pestProviderAgreement,
    };
    return !framework.contains(d);
  }

  static String _reasonForMissing(String documentType) {
    switch (documentType) {
      case LegalDocumentType.platformMembershipAgreement:
      case LegalDocumentType.termsOfUse:
        return LegalContractReason.platformAgreementNotAccepted;
      case LegalDocumentType.customerFrameworkAgreement:
        return LegalContractReason.customerFrameworkMissing;
      case LegalDocumentType.providerFrameworkAgreement:
      case LegalDocumentType.pestProviderAgreement:
        return LegalContractReason.providerFrameworkMissing;
      case LegalDocumentType.earlyPerformanceRequest:
        return LegalContractReason.earlyPerformanceMissing;
      case LegalDocumentType.confirmedRosterAcceptance:
        return LegalContractReason.rosterAcceptanceMissing;
      case LegalDocumentType.changeOrder:
        return LegalContractReason.changeOrderNotAccepted;
      case LegalDocumentType.discoveryOperatorFrameworkAgreement:
      case LegalDocumentType.teamOwnerFrameworkAgreement:
      case LegalDocumentType.teamMemberFrameworkAgreement:
      case LegalDocumentType.multiTeamMembershipAgreement:
      case LegalDocumentType.corporateCustomerAgreement:
      case LegalDocumentType.corporateAuthorizedUserAgreement:
        return LegalContractReason.roleAddendumMissing;
      default:
        return LegalContractReason.transactionAgreementMissing;
    }
  }
}
