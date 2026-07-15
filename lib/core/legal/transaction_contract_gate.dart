import 'contract_requirement_service.dart';
import 'legal_acceptance_matrix.dart';
import 'legal_document_types.dart';

/// Lightweight gate used before protected customer/provider actions.
///
/// Callers should route the user to the first blocking document review screen
/// when [ContractRequirementDecision.canContinue] is false.
class TransactionContractGate {
  TransactionContractGate._();

  static ContractRequirementDecision evaluatePayment({
    required String userId,
    required String personaRole,
    required String transactionType,
    required bool isTestData,
    required Set<String> acceptedDocumentTypes,
    Map<String, String> acceptedTemplateVersions = const {},
    Map<String, String> requiredTemplateVersions = const {},
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
  }) {
    return evaluateAction(
      userId: userId,
      personaRole: personaRole,
      actionKey: LegalAcceptanceMatrix.actionKeyForTransactionType(
        transactionType,
        role: personaRole,
      ),
      isTestData: isTestData,
      acceptedDocumentTypes: acceptedDocumentTypes,
      acceptedTemplateVersions: acceptedTemplateVersions,
      requiredTemplateVersions: requiredTemplateVersions,
      requiresEarlyPerformance: requiresEarlyPerformance,
      teamLegalPartyApproved: teamLegalPartyApproved,
    );
  }

  static ContractRequirementDecision evaluateAction({
    required String userId,
    required String personaRole,
    required String actionKey,
    required bool isTestData,
    required Set<String> acceptedDocumentTypes,
    String? workspace,
    Map<String, String> acceptedTemplateVersions = const {},
    Map<String, String> requiredTemplateVersions = const {},
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
  }) {
    return ContractRequirementService.evaluate(
      ContractRequirementRequest(
        userId: userId,
        personaRole: personaRole,
        transactionType: actionKey,
        actionKey: actionKey,
        workspace: workspace,
        isTestData: isTestData,
        requiresEarlyPerformance: requiresEarlyPerformance,
        teamLegalPartyApproved: teamLegalPartyApproved,
        acceptedDocumentTypes: acceptedDocumentTypes,
        acceptedTemplateVersions: acceptedTemplateVersions,
        requiredTemplateVersions: requiredTemplateVersions,
        useProductionTemplates: !isTestData,
      ),
    );
  }

  static String routeHint(ContractRequirementDecision decision) {
    if (decision.canContinue) return 'Sözleşmelerim ve Belgelerim';
    if (decision.blockingDocuments.contains(
      LegalDocumentType.earlyPerformanceRequest,
    )) {
      return 'Erken İfa Talebi';
    }
    if (decision.blockingDocuments.isNotEmpty) {
      return 'Sözleşme İnceleme: ${decision.blockingDocuments.first}';
    }
    return decision.primaryTurkishReason;
  }
}
