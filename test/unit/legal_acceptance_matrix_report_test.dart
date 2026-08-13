import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/contract_requirement_service.dart';
import 'package:cleanza/core/legal/legal_acceptance_matrix.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';
import 'package:cleanza/core/legal/transaction_contract_gate.dart';
import 'package:cleanza/core/conduct/conduct_policy_service.dart';

/// Legal acceptance matrix report generator (machine-checkable).
void main() {
  group('Legal acceptance matrix completeness', () {
    test('every protected action has blocking requirements', () {
      for (final key in LegalProtectedAction.all) {
        final row = LegalAcceptanceMatrix.forAction(key);
        expect(row, isNotNull, reason: key);
        expect(row!.requiredDocumentTypes, isNotEmpty, reason: key);
        expect(row.blocking, isTrue, reason: key);
        for (final type in row.requiredDocumentTypes) {
          expect(
            LegalDocumentType.allTypes.contains(type),
            isTrue,
            reason: '$key -> $type',
          );
        }
      }
    });

    test('public + role + transaction templates remain approved_for_test', () {
      for (final type in [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.sanctionsPolicy,
      ]) {
        final t = LegalTemplateCatalog.byDocumentType(type);
        expect(t, isNotNull, reason: type);
        expect(t!.allowsUse(isTestData: false), isFalse, reason: type);
      }
    });

    test(
      'lawyer-approved real content templates allow production use',
      () {
        for (final type in [
          LegalDocumentType.directServiceAgreement,
          LegalDocumentType.discoveryServiceAgreement,
          LegalDocumentType.offerRecord,
          LegalDocumentType.workOrder,
          // platformMembershipAgreement reuses the already lawyer-approved
          // Platform Kullanici Sozlesmesi content (release/content/
          // platform_terms_v2_content.dart, published 2026-08-02) instead of
          // carrying its own placeholder text - see
          // legal_template_catalog.dart's _platformMembershipAgreement().
          LegalDocumentType.platformMembershipAgreement,
          // Drafted by the operator on 2026-08-03 (composed from already
          // published platform rules: platform_terms_v2_content.dart's
          // Yasakli Kullanim/Askı-Fesih/Uyusmazlik clauses and Cleanza
          // İlkeleri's sanction principles) - see
          // legal_template_catalog.dart's _trustAndSafetyPolicy() /
          // _complaintAndAppealPolicy().
          LegalDocumentType.trustAndSafetyPolicy,
          LegalDocumentType.complaintAndAppealPolicy,
          LegalDocumentType.paymentTerms,
          LegalDocumentType.pestApplicationReport,
          LegalDocumentType.periodicVisitReport,
          LegalDocumentType.corporateApprovalRecord,
        ]) {
          final t = LegalTemplateCatalog.byDocumentType(type);
          expect(t, isNotNull, reason: type);
          expect(t!.allowsUse(isTestData: false), isTrue, reason: type);
        }
      },
    );

    test('hidden Constitution internals not in public disclosure', () {
      expect(
        ConductPolicyService.shouldExposeConstitutionInternalsToUser(),
        isFalse,
      );
      final view = ConductPolicyService.disclosureForRole('customer');
      expect(view.showsHiddenConstitution, isFalse);
    });

    test('payment gate blocks without payment_terms', () {
      final d = TransactionContractGate.evaluateAction(
        userId: 'u1',
        personaRole: 'customer',
        actionKey: LegalProtectedAction.customerPaymentInitiate,
        isTestData: true,
        acceptedDocumentTypes: {LegalDocumentType.customerFrameworkAgreement},
      );
      expect(d.canContinue, isFalse);
      expect(d.blockingDocuments, contains(LegalDocumentType.paymentTerms));
    });

    test('production self-offer / real-money remains template-blocked', () {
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
  });
}
