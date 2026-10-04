import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/contract_requirement_service.dart';
import 'package:cleanza/core/legal/legal_acceptance_matrix.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';
import 'package:cleanza/core/legal/release/legal_release_document.dart';
import 'package:cleanza/core/legal/release/legal_release_registry.dart';
import 'package:cleanza/core/legal/transaction_contract_gate.dart';

void main() {
  group('LegalAcceptanceMatrix completeness', () {
    test('every protected action key has a row', () {
      for (final key in LegalProtectedAction.all) {
        final row = LegalAcceptanceMatrix.forAction(key);
        expect(row, isNotNull, reason: 'missing matrix row for $key');
        expect(row!.actionKey, key);
      }
    });

    test('every required document type is in LegalDocumentType.allTypes', () {
      final known = LegalDocumentType.allTypes.toSet();
      for (final row in LegalAcceptanceMatrix.rows) {
        for (final type in row.requiredDocumentTypes) {
          expect(
            known.contains(type),
            isTrue,
            reason: '${row.actionKey} references unknown type $type',
          );
        }
      }
    });

    test(
      'termsOfUse / privacyPolicy carry the lawyer-approved release text, not a placeholder',
      () {
        final releaseFor = {
          LegalDocumentType.termsOfUse:
              LegalReleaseDocumentType.platformUserAgreement,
          LegalDocumentType.privacyPolicy:
              LegalReleaseDocumentType.privacyCookiePolicy,
        };
        for (final entry in releaseFor.entries) {
          final t = LegalTemplateCatalog.byDocumentType(entry.key);
          final release = LegalReleaseRegistry.byDocumentType(entry.value);
          expect(
            t,
            isNotNull,
            reason: 'missing catalog template for ${entry.key}',
          );
          expect(release, isNotNull);
          expect(
            release!.lawyerApprovalStatus,
            LegalReleaseLawyerApprovalStatus.approved,
          );
          expect(t!.legalReviewStatus, LegalReviewStatus.approvedForProduction);
          expect(t.contentTemplate, release.content);
          expect(t.contentTemplate, isNot(contains('yer tutucu')));
          expect(t.allowsUse(isTestData: false), isTrue);
        }
      },
    );

    test(
      'no document in the usta / customer workspace gates is still a draft',
      () {
        for (final type in [
          LegalDocumentType.termsOfUse,
          LegalDocumentType.privacyPolicy,
          LegalDocumentType.providerFrameworkAgreement,
          LegalDocumentType.trustAndSafetyPolicy,
          LegalDocumentType.complaintAndAppealPolicy,
        ]) {
          expect(
            LegalTemplateCatalog.byDocumentType(type)?.legalReviewStatus,
            LegalReviewStatus.approvedForProduction,
            reason:
                '$type must not show the "hukukçu incelemesinden geçmemiştir" banner',
          );
        }
      },
    );

    test(
      'lawyer-approved real content templates are approved_for_production',
      () {
        const promoted = [
          LegalDocumentType.customerFrameworkAgreement,
          LegalDocumentType.providerFrameworkAgreement,
          LegalDocumentType.discoveryOperatorFrameworkAgreement,
          LegalDocumentType.teamOwnerFrameworkAgreement,
          LegalDocumentType.teamMemberFrameworkAgreement,
          LegalDocumentType.corporateCustomerAgreement,
          LegalDocumentType.corporateAuthorizedUserAgreement,
          LegalDocumentType.discoveryServiceAgreement,
          LegalDocumentType.directServiceAgreement,
          LegalDocumentType.offerRecord,
          LegalDocumentType.workOrder,
          LegalDocumentType.changeOrder,
          LegalDocumentType.otpAcceptanceRecord,
          LegalDocumentType.finalDeliveryRecord,
          LegalDocumentType.distanceServicePreInformationForm,
          LegalDocumentType.correctionRequest,
          LegalDocumentType.warrantyRecord,
          LegalDocumentType.cancellationSettlementRecord,
          LegalDocumentType.incidentReport,
          LegalDocumentType.platformMembershipAgreement,
          LegalDocumentType.trustAndSafetyPolicy,
          LegalDocumentType.complaintAndAppealPolicy,
          LegalDocumentType.kvkkInformationNotice,
          LegalDocumentType.serviceRequestSummary,
          LegalDocumentType.acceptedOfferRecord,
          LegalDocumentType.paymentTerms,
          LegalDocumentType.teamOfferRecord,
          LegalDocumentType.workPackageServiceAgreement,
          LegalDocumentType.teamProjectAgreement,
          LegalDocumentType.confirmedRosterAcceptance,
          LegalDocumentType.corporateApprovalRecord,
          LegalDocumentType.corporateRecurringPlan,
          LegalDocumentType.pestProviderAgreement,
          LegalDocumentType.pestCustomerSafetyNotice,
          LegalDocumentType.pestApplicationReport,
          LegalDocumentType.periodicMaintenancePlan,
          LegalDocumentType.periodicVisitReport,
        ];
        for (final type in promoted) {
          final t = LegalTemplateCatalog.byDocumentType(type);
          expect(t, isNotNull, reason: 'missing catalog template for $type');
          expect(
            t!.legalReviewStatus,
            LegalReviewStatus.approvedForProduction,
            reason: type,
          );
          expect(t.isTestTemplate, isFalse, reason: type);
          expect(t.allowsUse(isTestData: true), isTrue, reason: type);
          expect(t.allowsUse(isTestData: false), isTrue, reason: type);
          expect(
            t.contentTemplate.contains(
              LegalTemplateCatalog.attorneyReviewBanner,
            ),
            isFalse,
            reason: '$type must not carry the unreviewed-draft banner',
          );
        }
      },
    );
  });

  group('role and scope mapping', () {
    test('onboarding alias is role-aware', () {
      expect(
        LegalAcceptanceMatrix.actionKeyForTransactionType(
          'onboarding',
          role: 'customer',
        ),
        LegalProtectedAction.customerWorkspaceActivate,
      );
      expect(
        LegalAcceptanceMatrix.actionKeyForTransactionType(
          'onboarding',
          role: 'provider',
        ),
        LegalProtectedAction.providerWorkspaceActivate,
      );
      expect(
        LegalAcceptanceMatrix.actionKeyForTransactionType(
          'onboarding',
          role: 'discovery_operator',
        ),
        LegalProtectedAction.discoveryActivate,
      );
    });

    test('customer payment is transaction-scoped', () {
      final row = LegalAcceptanceMatrix.forAction(
        LegalProtectedAction.customerPaymentInitiate,
      )!;
      expect(row.acceptanceScope, LegalAcceptanceScope.transaction);
      expect(row.scopeFields, contains('jobId'));
      expect(row.blocking, isTrue);
    });

    test('workspace activate is one-time', () {
      final row = LegalAcceptanceMatrix.forAction(
        LegalProtectedAction.customerWorkspaceActivate,
      )!;
      expect(row.acceptanceScope, LegalAcceptanceScope.oneTime);
    });
  });

  group('matrix-driven ContractRequirementService', () {
    test('payment initiate blocks without payment_terms', () {
      final d = TransactionContractGate.evaluateAction(
        userId: 'u1',
        personaRole: 'customer',
        actionKey: LegalProtectedAction.customerPaymentInitiate,
        isTestData: true,
        acceptedDocumentTypes: {
          LegalDocumentType.customerFrameworkAgreement,
          LegalDocumentType.directServiceAgreement,
        },
      );
      expect(d.canContinue, isFalse);
      expect(d.blockingDocuments, contains(LegalDocumentType.paymentTerms));
      expect(d.actionKey, LegalProtectedAction.customerPaymentInitiate);
    });

    test('valid acceptances allow continue in Super Test', () {
      final d = TransactionContractGate.evaluateAction(
        userId: 'u1',
        personaRole: 'customer',
        actionKey: LegalProtectedAction.customerOfferAccept,
        isTestData: true,
        acceptedDocumentTypes: {
          LegalDocumentType.customerFrameworkAgreement,
          LegalDocumentType.acceptedOfferRecord,
        },
      );
      expect(d.canContinue, isTrue);
      expect(d.blockingDocuments, isEmpty);
    });

    test('production real data blocked without production templates', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'direct_service_payment',
          actionKey: LegalProtectedAction.customerPaymentInitiate,
          isTestData: false,
          useProductionTemplates: false,
          acceptedDocumentTypes: {
            LegalDocumentType.customerFrameworkAgreement,
            LegalDocumentType.paymentTerms,
            LegalDocumentType.directServiceAgreement,
          },
        ),
      );
      expect(d.canContinue, isFalse);
      expect(
        d.reasonCodes,
        contains(LegalContractReason.templateNotProductionApproved),
      );
    });

    test('duplicates not required when already accepted', () {
      final d = TransactionContractGate.evaluateAction(
        userId: 'u1',
        personaRole: 'customer',
        actionKey: LegalProtectedAction.customerWorkspaceActivate,
        isTestData: true,
        acceptedDocumentTypes: {
          LegalDocumentType.termsOfUse,
          LegalDocumentType.privacyPolicy,
          LegalDocumentType.platformMembershipAgreement,
          LegalDocumentType.customerFrameworkAgreement,
          LegalDocumentType.trustAndSafetyPolicy,
          LegalDocumentType.complaintAndAppealPolicy,
          LegalDocumentType.kvkkInformationNotice,
        },
      );
      expect(d.canContinue, isTrue);
      expect(d.alreadyAcceptedDocuments, isNotEmpty);
      expect(d.blockingDocuments, isEmpty);
    });

    test('wrong version requires reacceptance', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'onboarding',
          actionKey: LegalProtectedAction.customerWorkspaceActivate,
          isTestData: true,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.customerFrameworkAgreement,
            LegalDocumentType.trustAndSafetyPolicy,
            LegalDocumentType.complaintAndAppealPolicy,
            LegalDocumentType.kvkkInformationNotice,
          },
          acceptedTemplateVersions: {
            LegalDocumentType.platformMembershipAgreement: '1.0.0',
          },
          requiredTemplateVersions: {
            LegalDocumentType.platformMembershipAgreement: '2.0.0',
          },
        ),
      );
      expect(d.canContinue, isFalse);
      expect(
        d.reasonCodes,
        contains(LegalContractReason.documentVersionSuperseded),
      );
    });
  });
}
