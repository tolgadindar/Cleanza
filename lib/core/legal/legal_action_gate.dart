import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../screens/legal/contract_review_screen.dart';
import '../../screens/legal/public_legal_documents_screen.dart';
import '../super_test/super_test_constants.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/super_test_run_providers.dart';
import '../theme/app_theme.dart';
import 'contract_requirement_service.dart';
import 'legal_acceptance_lookup.dart';
import 'legal_acceptance_matrix.dart';
import 'legal_document_types.dart';
import 'legal_template_catalog.dart';
import 'transaction_contract_gate.dart';

/// Thrown when a protected action is blocked by missing legal acceptance.
class LegalGateBlockedException implements Exception {
  LegalGateBlockedException({
    required this.actionKey,
    required this.reasonCodes,
    required this.blockingDocuments,
  });

  final String actionKey;
  final List<String> reasonCodes;
  final List<String> blockingDocuments;

  String get primaryReason => reasonCodes.isEmpty
      ? 'Sözleşme gereksinimi karşılanmadı.'
      : LegalContractReason.turkish(reasonCodes.first);

  @override
  String toString() =>
      'LegalGateBlockedException($actionKey): $primaryReason '
      '[${blockingDocuments.join(', ')}]';
}

/// Sequential legal gate for protected client actions.
class LegalActionGate {
  LegalActionGate._();

  /// Returns true when the caller may proceed; false if user cancelled.
  /// Throws [LegalGateBlockedException] only when [throwOnBlock] is true
  /// and the user dismisses without accepting.
  static Future<bool> ensureAllowed(
    BuildContext context,
    WidgetRef ref, {
    required String actionKey,
    String? personaRole,
    String? workspace,
    Map<String, String?> scope = const {},
    Map<String, String> placeholderData = const {},
    bool requiresEarlyPerformance = false,
    bool teamLegalPartyApproved = true,
    bool throwOnBlock = false,
  }) async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null) {
      if (throwOnBlock) {
        throw LegalGateBlockedException(
          actionKey: actionKey,
          reasonCodes: const [LegalContractReason.platformAgreementNotAccepted],
          blockingDocuments: const [
            LegalDocumentType.platformMembershipAgreement,
          ],
        );
      }
      return false;
    }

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

    // Loop: accept one document at a time, then re-evaluate.
    for (var attempt = 0; attempt < 12; attempt++) {
      if (!context.mounted) return false;

      final snapshot = await LegalAcceptanceLookup.forUser(
        user.uid,
        scope: scope,
      );
      final decision = TransactionContractGate.evaluateAction(
        userId: user.uid,
        personaRole: role,
        actionKey: actionKey,
        workspace: workspace,
        isTestData: isTestData,
        acceptedDocumentTypes: snapshot.acceptedDocumentTypes,
        acceptedTemplateVersions: snapshot.acceptedTemplateVersions,
        requiresEarlyPerformance: requiresEarlyPerformance,
        teamLegalPartyApproved: teamLegalPartyApproved,
      );

      if (decision.canContinue) return true;

      final blocking = decision.blockingDocuments;
      if (blocking.isEmpty) {
        // Non-document reasons (template production / team legal party).
        if (!context.mounted) return false;
        await _showHardBlockSheet(context, decision);
        if (throwOnBlock) {
          throw LegalGateBlockedException(
            actionKey: actionKey,
            reasonCodes: decision.reasonCodes,
            blockingDocuments: blocking,
          );
        }
        return false;
      }

      if (!context.mounted) return false;
      final proceed = await _showBlockerSheet(
        context,
        decision: decision,
        nextDocumentType: blocking.first,
      );
      if (proceed != true) {
        if (throwOnBlock) {
          throw LegalGateBlockedException(
            actionKey: actionKey,
            reasonCodes: decision.reasonCodes,
            blockingDocuments: blocking,
          );
        }
        return false;
      }

      final docType = blocking.first;
      if (!context.mounted) return false;
      final accepted = await _reviewOneDocument(
        context,
        ref,
        documentType: docType,
        actionKey: actionKey,
        scope: scope,
        placeholderData: {
          'user.fullName': user.legalFullName,
          'customer.fullName': user.legalFullName,
          'provider.fullName': user.legalFullName,
          'contractDate': DateTime.now().toUtc().toIso8601String(),
          ...placeholderData,
        },
        isTestData: isTestData,
        requireEarlyPerformance:
            requiresEarlyPerformance &&
            docType == LegalDocumentType.earlyPerformanceRequest,
      );
      if (accepted != true) {
        if (throwOnBlock) {
          throw LegalGateBlockedException(
            actionKey: actionKey,
            reasonCodes: decision.reasonCodes,
            blockingDocuments: blocking,
          );
        }
        return false;
      }
    }

    if (throwOnBlock) {
      throw LegalGateBlockedException(
        actionKey: actionKey,
        reasonCodes: const [LegalContractReason.transactionAgreementMissing],
        blockingDocuments: const [],
      );
    }
    return false;
  }

  /// Maps Super Test / workspace persona to activation action key.
  static String activationActionForPersona(SuperTestPersona persona) {
    switch (SuperTestPersonaX.canonicalize(persona)) {
      case SuperTestPersona.customer:
        return LegalProtectedAction.customerWorkspaceActivate;
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerBadged:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPeriodicSpecialist:
        return LegalProtectedAction.providerWorkspaceActivate;
      case SuperTestPersona.discoveryOperator:
        return LegalProtectedAction.discoveryActivate;
      case SuperTestPersona.teamLeader:
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
        return LegalProtectedAction.teamLeaderActivate;
      case SuperTestPersona.teamMember:
        return LegalProtectedAction.teamMemberActivate;
      case SuperTestPersona.corporateRequester:
        return LegalProtectedAction.corporateOnboard;
      case SuperTestPersona.providerPestControl:
        return LegalProtectedAction.pestProviderActivate;
    }
  }

  static Future<bool?> _showBlockerSheet(
    BuildContext context, {
    required ContractRequirementDecision decision,
    required String nextDocumentType,
  }) {
    final catalog = LegalTemplateCatalog.byDocumentType(nextDocumentType);
    final title = catalog?.title ?? nextDocumentType;
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.backgroundOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) {
        return Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            20,
            20,
            20 + MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Sözleşme onayı gerekli',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                decision.primaryTurkishReason,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Sıradaki belge: $title',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (catalog != null) ...[
                const SizedBox(height: 4),
                Text(
                  'Sürüm: ${catalog.version}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 12,
                  ),
                ),
              ],
              const SizedBox(height: 8),
              Text(
                LegalTemplateCatalog.attorneyReviewBanner,
                style: TextStyle(color: Colors.orange.shade200, fontSize: 11),
              ),
              const SizedBox(height: 16),
              OutlinedButton(
                onPressed: () {
                  Navigator.of(ctx).push(
                    MaterialPageRoute<void>(
                      builder: (_) => PublicLegalDocumentsScreen(
                        initialDocumentType: nextDocumentType,
                      ),
                    ),
                  );
                },
                child: const Text('Tam metni aç'),
              ),
              const SizedBox(height: 8),
              ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                ),
                child: const Text('İncele ve kabul et'),
              ),
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('İptal'),
              ),
            ],
          ),
        );
      },
    );
  }

  static Future<void> _showHardBlockSheet(
    BuildContext context,
    ContractRequirementDecision decision,
  ) {
    return showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.backgroundOlive,
      builder: (ctx) {
        return Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'İşlem engellendi',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                decision.primaryTurkishReason,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(),
                child: const Text('Tamam'),
              ),
            ],
          ),
        );
      },
    );
  }

  static Future<bool?> _reviewOneDocument(
    BuildContext context,
    WidgetRef ref, {
    required String documentType,
    required String actionKey,
    required Map<String, String?> scope,
    required Map<String, String> placeholderData,
    required bool isTestData,
    required bool requireEarlyPerformance,
  }) async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null) return false;

    String? testRunId;
    if (isTestData) {
      testRunId =
          ref.read(superTestActiveRunIdProvider) ??
          SuperTestSession.activeSuperTestRunId;
      if (testRunId == null || testRunId.isEmpty) {
        testRunId = 'legal_gate_${user.uid}';
      }
    }

    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('generateLegalDocumentInstance');
      final result = await callable.call(<String, dynamic>{
        'documentType': documentType,
        'isTestData': isTestData,
        if (testRunId != null) 'testRunId': testRunId,
        'transactionType': actionKey,
        'requiredPartyUserIds': [user.uid],
        'partyRoleByUserId': {user.uid: 'party'},
        'placeholderData': placeholderData,
        if (scope['jobId'] != null) 'projectId': scope['jobId'],
        if (scope['offerId'] != null) 'offerId': scope['offerId'],
        if (scope['paymentId'] != null) 'paymentId': scope['paymentId'],
        if (scope['teamId'] != null) 'teamId': scope['teamId'],
        if (scope['assignmentId'] != null)
          'assignmentId': scope['assignmentId'],
        if (scope['workPackageId'] != null)
          'workPackageId': scope['workPackageId'],
        'customerId': user.uid,
      });
      final map = Map<String, dynamic>.from(result.data as Map? ?? {});
      final instanceId = map['documentInstanceId']?.toString();
      final hash = map['documentHash']?.toString();
      if (instanceId == null || hash == null) return false;

      final catalog = LegalTemplateCatalog.byDocumentType(documentType);
      final instanceSnap = await FirebaseFirestore.instance
          .collection('legalDocumentInstances')
          .doc(instanceId)
          .get();
      final instance = instanceSnap.data() ?? {};
      final summary =
          (instance['renderedSummarySnapshot'] as String?)?.trim().isNotEmpty ==
              true
          ? instance['renderedSummarySnapshot'] as String
          : (catalog?.summaryTemplate ??
                'Bu belgeyi inceleyip açıkça kabul etmelisiniz.');
      final fullText =
          (instance['renderedContentSnapshot'] as String?)?.trim().isNotEmpty ==
              true
          ? instance['renderedContentSnapshot'] as String
          : (catalog?.contentTemplate ??
                'Belge metni sunucudan yüklenecektir.');
      if (!context.mounted) return false;
      return Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => ContractReviewScreen(
            documentInstanceId: instanceId,
            title: (instance['title'] as String?)?.trim().isNotEmpty == true
                ? instance['title'] as String
                : (catalog?.title ?? documentType),
            summary: summary,
            fullText: fullText,
            documentHash: hash,
            requireEarlyPerformance: requireEarlyPerformance,
          ),
        ),
      );
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Belge oluşturulamadı: $e')));
      }
      return false;
    }
  }
}
