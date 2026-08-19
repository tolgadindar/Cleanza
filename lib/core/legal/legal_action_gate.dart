import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../screens/legal/contract_review_screen.dart';
import '../../screens/legal/legal_accept_continue_screen.dart';
import '../../screens/legal/public_legal_documents_screen.dart';
import '../super_test/super_test_constants.dart';
import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/super_test_run_providers.dart';
import '../theme/app_theme.dart';
import 'contract_requirement_service.dart';
import 'legal_acceptance_lookup.dart';
import 'legal_acceptance_matrix.dart';
import 'legal_action_context.dart';
import 'legal_document_prepare.dart';
import 'legal_document_types.dart';
import 'legal_template_catalog.dart';
import 'legal_transaction_scope.dart';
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
///
/// Prefer [LegalPrerequisiteGate.satisfy] / [LegalFlowCoordinator.ensureLegalPrerequisites]
/// at business entry points. This gate only collects acceptances — it never
/// executes request create, payment, offer, or work transitions.
class LegalActionGate {
  LegalActionGate._();

  /// Returns true when legal prerequisites are satisfied (already or after accept).
  /// Does not execute any business action.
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
    LegalActionContext? actionContext,
    bool retainContextOnSuccess = false,
    // Explicit testRunId for the object being acted on (e.g. a job's own
    // stamped testRunId). Takes priority over the ambient Super Test session
    // run — an isTestData job created outside (or after) an active Super
    // Test session still needs its acceptances written under its own
    // testRunId, or the server's exact-match testRunMatches check rejects
    // them even though the client sees them as already accepted.
    String? testRunId,
  }) async {
    final authenticatedUid =
        FirebaseAuth.instance.currentUser?.uid.trim() ?? '';
    var user = ref.read(currentUserModelProvider).valueOrNull;
    if (authenticatedUid.isNotEmpty && user?.uid != authenticatedUid) {
      ref.invalidate(currentUserModelProvider);
      user = await ref.read(currentUserModelProvider.future);
    }
    if (user == null) {
      LegalActionContext.clear();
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
    if (authenticatedUid.isEmpty || user.uid != authenticatedUid) {
      LegalActionContext.clear();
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

    final ctx =
        actionContext ??
        LegalActionContext(
          protectedActionKey: actionKey,
          workspace: resolvedWorkspace,
          actorKey: role,
          parentJobId: mergedScope['jobId'],
          projectId: mergedScope['projectId'] ?? mergedScope['jobId'],
          workPackageId: mergedScope['workPackageId'],
          offerId: mergedScope['offerId'],
          paymentId: mergedScope['paymentId'],
          organizationId: mergedScope['organizationId'],
          categoryId: mergedScope['categoryId'],
          serviceId: mergedScope['serviceId'],
          isTestData: isTestData,
          testRunId:
              testRunId ??
              SuperTestSession.activeSuperTestRunId ??
              ref.read(superTestActiveRunIdProvider),
        );
    LegalActionContext.active = ctx;

    // Loop: accept one document at a time, then re-evaluate.
    for (var attempt = 0; attempt < 12; attempt++) {
      if (!context.mounted) {
        return false;
      }

      final snapshot = await _snapshotWithRetry(
        user.uid,
        authenticatedUid,
        mergedScope,
        minAttempts: attempt > 0 ? 2 : 1,
        isTestData: isTestData,
        testRunId: ctx.testRunId,
      );
      final acceptedTypes = LegalAcceptanceLookup.effectiveAcceptedTypes(
        snapshot,
      );
      final decision = TransactionContractGate.evaluateAction(
        userId: user.uid,
        personaRole: role,
        actionKey: actionKey,
        workspace: resolvedWorkspace,
        isTestData: isTestData,
        acceptedDocumentTypes: acceptedTypes,
        acceptedTemplateVersions: snapshot.acceptedTemplateVersions,
        requiresEarlyPerformance: requiresEarlyPerformance,
        teamLegalPartyApproved: teamLegalPartyApproved,
      );

      if (decision.canContinue) {
        if (!retainContextOnSuccess) {
          LegalActionContext.clear();
        }
        return true;
      }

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

      final frozenDate =
          placeholderData['contractDate']?.trim().isNotEmpty == true
          ? placeholderData['contractDate']!.trim()
          : DateTime.now().toUtc().toIso8601String().substring(0, 10);
      final mergedPlaceholders = {
        'user.fullName': user.legalFullName,
        'customer.fullName': user.legalFullName,
        'provider.fullName': user.legalFullName,
        ...placeholderData,
        'contractDate': frozenDate,
      };

      // Flat checklist for all missing docs — accept only, never business execute.
      final accepted = await _showAcceptanceChecklist(
        context,
        ref,
        blockingDocuments: blocking,
        actionKey: actionKey,
        scope: mergedScope,
        placeholderData: mergedPlaceholders,
        isTestData: isTestData,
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
      await Future<void>.delayed(const Duration(milliseconds: 350));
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

  static Future<LegalAcceptanceSnapshot> _snapshotWithRetry(
    String userId,
    String authenticatedUserId,
    Map<String, String?> scope, {
    int minAttempts = 1,
    bool isTestData = false,
    String? testRunId,
  }) async {
    LegalAcceptanceSnapshot last = LegalAcceptanceSnapshot.empty;
    final attempts = minAttempts.clamp(1, 5);
    for (var i = 0; i < attempts; i++) {
      last = await LegalAcceptanceLookup.forUser(
        userId,
        authenticatedUserId: authenticatedUserId,
        scope: scope,
        isTestData: isTestData,
        testRunId: testRunId,
      );
      if (i < attempts - 1) {
        await Future<void>.delayed(Duration(milliseconds: 250 * (i + 1)));
      }
    }
    return last;
  }

  static Future<bool?> _showAcceptanceChecklist(
    BuildContext context,
    WidgetRef ref, {
    required List<String> blockingDocuments,
    required String actionKey,
    required Map<String, String?> scope,
    required Map<String, String> placeholderData,
    required bool isTestData,
  }) async {
    try {
      final prepared = await LegalDocumentPrepare.prepareMissing(
        ref: ref,
        documentTypes: blockingDocuments,
        actionKey: actionKey,
        scope: scope,
        placeholderData: placeholderData,
        isTestData: isTestData,
      );
      if (prepared.isEmpty) return false;
      if (!context.mounted) return false;
      return Navigator.of(context).push<bool>(
        MaterialPageRoute<bool>(
          builder: (_) => LegalAcceptContinueScreen(
            documents: prepared,
            isTestData: isTestData,
            primaryButtonLabel: 'Sözleşmeleri Kabul Et',
          ),
        ),
      );
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _userFacingGenerateError(
                e,
                documentType: blockingDocuments.isEmpty
                    ? 'document'
                    : blockingDocuments.first,
              ),
            ),
          ),
        );
      }
      return false;
    }
  }

  static Future<bool?> _showBlockerSheet(
    BuildContext context, {
    required ContractRequirementDecision decision,
    required String actionKey,
    required String nextDocumentType,
    required bool isTestData,
  }) {
    final isPaymentAction =
        actionKey == LegalProtectedAction.customerPaymentInitiate ||
        actionKey == LegalProtectedAction.customerDiscoveryPayment;
    final sheetTitle = isPaymentAction
        ? 'Ödeme öncesi sözleşme onayı gerekiyor'
        : 'Sözleşme onayı gerekli';
    final missingTitles = decision.blockingDocuments.map((docType) {
      final catalog = LegalTemplateCatalog.byDocumentType(docType);
      final title = catalog?.title ?? docType;
      final version = catalog?.version;
      if (version == null || version.isEmpty) return title;
      return '$title (sürüm $version)';
    }).toList();
    // Whether any blocking document still lacks real, lawyer-approved
    // content — independent of whether the current actor is a sandbox test
    // account (isTestData). A test account accepting an already
    // approvedForProduction document must not see a "draft" warning.
    final hasUnapprovedDocument = decision.blockingDocuments.any((docType) {
      final status = LegalTemplateCatalog.byDocumentType(docType)?.legalReviewStatus;
      return status != LegalReviewStatus.approvedForProduction;
    });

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
              Text(
                sheetTitle,
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                isPaymentAction
                    ? 'Ödeme yapmadan önce gerekli sözleşmeleri inceleyip kabul etmelisiniz.'
                    : decision.primaryTurkishReason,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.9),
                ),
              ),
              if (missingTitles.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Eksik belgeler:',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 6),
                ...missingTitles.map(
                  (t) => Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      '• $t',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.9),
                        fontSize: 13,
                      ),
                    ),
                  ),
                ),
              ],
              if (hasUnapprovedDocument) ...[
                const SizedBox(height: 8),
                Text(
                  LegalTemplateCatalog.attorneyReviewBanner,
                  style: TextStyle(color: Colors.orange.shade200, fontSize: 11),
                ),
                if (isTestData) ...[
                  const SizedBox(height: 6),
                  Text(
                    'TEST TASLAĞI — HUKUKÇU ONAYI BEKLENİYOR — '
                    'GERÇEK İŞLEMLERDE KULLANILAMAZ',
                    style: TextStyle(
                      color: Colors.orange.shade100,
                      fontWeight: FontWeight.w700,
                      fontSize: 11,
                    ),
                  ),
                ],
              ],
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
                child: Text(
                  isPaymentAction
                      ? 'Sözleşmeleri İncele'
                      : 'İncele ve kabul et',
                ),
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
          LegalActionContext.active?.testRunId ??
          ref.read(superTestActiveRunIdProvider) ??
          SuperTestSession.activeSuperTestRunId;
      if (testRunId == null || testRunId.isEmpty) {
        testRunId = 'legal_gate_${user.uid}';
      }
    }

    final catalog = LegalTemplateCatalog.byDocumentType(documentType);
    final templateVersion = catalog?.version ?? '1.0.0';
    final materialIdentity = LegalTransactionScope.materialIdentity(
      documentType: documentType,
      templateVersion: templateVersion,
      customerId: user.uid,
      testRunId: isTestData ? testRunId : null,
      scope: scope,
      materialPlaceholders: placeholderData,
    );

    Future<Map<String, dynamic>?> generateOnce() async {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('generateLegalDocumentInstance');
      final projectId =
          scope['projectId'] ?? scope['jobId'] ?? scope['paymentId'];
      final result = await callable.call(<String, dynamic>{
        'documentType': documentType,
        'isTestData': isTestData,
        if (testRunId != null) 'testRunId': testRunId,
        'transactionType': actionKey,
        'requiredPartyUserIds': [user.uid],
        'partyRoleByUserId': {
          user.uid: LegalActionContext.active?.actorKey ?? 'party',
        },
        'placeholderData': placeholderData,
        'materialIdentity': materialIdentity,
        if (projectId != null) ...{
          'projectId': projectId,
          'parentJobId': projectId,
        },
        if (scope['discoveryRequestId'] != null)
          'discoveryRequestId': scope['discoveryRequestId'],
        if (scope['offerId'] != null) 'offerId': scope['offerId'],
        if (scope['paymentId'] != null) 'paymentId': scope['paymentId'],
        if (scope['teamId'] != null) 'teamId': scope['teamId'],
        if (scope['assignmentId'] != null)
          'assignmentId': scope['assignmentId'],
        if (scope['workPackageId'] != null)
          'workPackageId': scope['workPackageId'],
        'customerId': user.uid,
      });
      return Map<String, dynamic>.from(result.data as Map? ?? {});
    }

    try {
      Map<String, dynamic>? map;
      try {
        map = await generateOnce();
      } on FirebaseFunctionsException catch (e) {
        final missing =
            e.code == 'not-found' ||
            (e.message ?? '').contains('LEGAL_TEMPLATE_MISSING') ||
            (e.message ?? '').contains('Şablon bulunamadı');
        if (isTestData && missing) {
          // Super Test recovery: seed/repair templates, then retry once.
          debugPrint(
            'LEGAL_TEMPLATE_AUTO_REPAIR documentType=$documentType code=${e.code}',
          );
          await FirebaseFunctions.instanceFor(region: 'us-central1')
              .httpsCallable('seedLegalTestTemplates')
              .call(<String, dynamic>{'isSuperTest': true});
          map = await generateOnce();
        } else {
          rethrow;
        }
      }
      final instanceId = map?['documentInstanceId']?.toString();
      final hash = map?['documentHash']?.toString();
      if (instanceId == null || hash == null) return false;

      // Stable instance already accepted for this exact transaction scope.
      if (map?['alreadyAccepted'] == true) {
        debugPrint(
          'LEGAL_INSTANCE_ALREADY_ACCEPTED type=$documentType id=$instanceId',
        );
        return true;
      }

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
            isTestData: isTestData,
            isDocumentApproved:
                catalog?.legalReviewStatus ==
                LegalReviewStatus.approvedForProduction,
          ),
        ),
      );
    } catch (e) {
      if (context.mounted) {
        final msg = _userFacingGenerateError(e, documentType: documentType);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(msg)));
      }
      return false;
    }
  }

  static String _userFacingGenerateError(
    Object e, {
    required String documentType,
  }) {
    if (e is FirebaseFunctionsException) {
      debugPrint(
        'LEGAL_GENERATE_DIAG code=${e.code} type=$documentType message=${e.message}',
      );
      if (e.code == 'not-found' ||
          (e.message ?? '').contains('LEGAL_TEMPLATE_MISSING') ||
          (e.message ?? '').contains('Şablon')) {
        return 'Gerekli sözleşme şu anda hazırlanamadı. '
            'İşlem bilgileriniz korundu. Lütfen tekrar deneyin.';
      }
      if (e.code == 'failed-precondition' &&
          (e.message ?? '').contains('PLACEHOLDER')) {
        return 'Sözleşme alanları eksik. Lütfen teklif bilgilerini kontrol edip tekrar deneyin.';
      }
    }
    return 'Gerekli sözleşme şu anda hazırlanamadı. '
        'İşlem bilgileriniz korundu. Lütfen tekrar deneyin.';
  }
}
