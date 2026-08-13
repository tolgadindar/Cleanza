import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../super_test/super_test_persona_service.dart';
import '../super_test/super_test_run_providers.dart';
import 'legal_action_context.dart';
import 'legal_prepared_document.dart';
import 'legal_template_catalog.dart';
import 'legal_transaction_scope.dart';

/// Prepares document instances for the simple legal checklist UI.
class LegalDocumentPrepare {
  LegalDocumentPrepare._();

  static Future<List<LegalPreparedDocument>> prepareMissing({
    required WidgetRef ref,
    required List<String> documentTypes,
    required String actionKey,
    required Map<String, String?> scope,
    required Map<String, String> placeholderData,
    required bool isTestData,
  }) async {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null) return const [];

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

    final out = <LegalPreparedDocument>[];
    for (final documentType in documentTypes) {
      final prepared = await _prepareOne(
        userId: user.uid,
        documentType: documentType,
        actionKey: actionKey,
        scope: scope,
        placeholderData: placeholderData,
        isTestData: isTestData,
        testRunId: testRunId,
      );
      if (prepared != null) out.add(prepared);
    }
    return out;
  }

  static Future<LegalPreparedDocument?> _prepareOne({
    required String userId,
    required String documentType,
    required String actionKey,
    required Map<String, String?> scope,
    required Map<String, String> placeholderData,
    required bool isTestData,
    required String? testRunId,
  }) async {
    final catalog = LegalTemplateCatalog.byDocumentType(documentType);
    final templateVersion = catalog?.version ?? '1.0.0';
    final materialIdentity = LegalTransactionScope.materialIdentity(
      documentType: documentType,
      templateVersion: templateVersion,
      customerId: userId,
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
        'requiredPartyUserIds': [userId],
        'partyRoleByUserId': {
          userId: LegalActionContext.active?.actorKey ?? 'party',
        },
        'placeholderData': placeholderData,
        'materialIdentity': materialIdentity,
        if (projectId != null) ...{
          'projectId': projectId,
          'parentJobId': projectId,
        },
        if (scope['categoryId'] != null) 'categoryId': scope['categoryId'],
        if (scope['serviceId'] != null) 'serviceId': scope['serviceId'],
        if (scope['discoveryRequestId'] != null)
          'discoveryRequestId': scope['discoveryRequestId'],
        if (scope['offerId'] != null) 'offerId': scope['offerId'],
        if (scope['paymentId'] != null) 'paymentId': scope['paymentId'],
        if (scope['teamId'] != null) 'teamId': scope['teamId'],
        if (scope['assignmentId'] != null)
          'assignmentId': scope['assignmentId'],
        if (scope['workPackageId'] != null)
          'workPackageId': scope['workPackageId'],
        'customerId': userId,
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
      if (instanceId == null || hash == null) return null;

      final alreadyAccepted = map?['alreadyAccepted'] == true;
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
      final title = (instance['title'] as String?)?.trim().isNotEmpty == true
          ? instance['title'] as String
          : (catalog?.title ?? documentType);

      return LegalPreparedDocument(
        documentType: documentType,
        documentInstanceId: instanceId,
        documentHash: hash,
        title: title,
        summary: summary,
        fullText: fullText,
        alreadyAccepted: alreadyAccepted,
      );
    } catch (e) {
      debugPrint('LEGAL_PREPARE_DIAG type=$documentType error=$e');
      rethrow;
    }
  }
}
