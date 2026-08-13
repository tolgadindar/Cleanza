import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/contract_requirement_service.dart';
import 'package:cleanza/core/legal/legal_document_models.dart';
import 'package:cleanza/core/legal/legal_document_renderer.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';

void main() {
  group('LegalTemplateCatalog', () {
    test(
      'constitution is lawyer-approved (operator-confirmed 2026-08-03)',
      () {
        // Was previously approved_for_test only. Reclassified alongside the
        // other real-content catalog entries — see legal_template_catalog.dart's
        // _constitution() comment and legal_acceptance_matrix_test.dart's
        // "promoted" list.
        final t = LegalTemplateCatalog.byDocumentType(
          LegalDocumentType.cleanzaConstitution,
        );
        expect(t, isNotNull);
        expect(t!.legalReviewStatus, LegalReviewStatus.approvedForProduction);
        expect(t.allowsUse(isTestData: true), isTrue);
        expect(t.allowsUse(isTestData: false), isTrue);
        expect(
          t.contentTemplate.toLowerCase(),
          isNot(contains('taslak')),
        );
      },
    );

    test('banner warns attorney review missing', () {
      expect(
        LegalTemplateCatalog.attorneyReviewBanner,
        contains('hukukçu incelemesinden geçmemiştir'),
      );
    });
  });

  group('LegalDocumentRenderer + hash', () {
    test('renders constitution and verifies SHA-256', () {
      final template = LegalTemplateCatalog.byDocumentType(
        LegalDocumentType.cleanzaConstitution,
      )!;
      final result = LegalDocumentRenderer.render(
        template: template,
        data: {'contractDate': '2026-07-13'},
        isTestData: true,
      );
      expect(result.ok, isTrue);
      expect(result.documentHash, isNotEmpty);
      expect(
        LegalDocumentHasher.verify(
          content: result.renderedContent,
          expectedHash: result.documentHash,
        ),
        isTrue,
      );
    });

    test('blocks production use of test template', () {
      // discoveryServiceAgreement's backend (contract_engine.ts) counterpart
      // deliberately stays test-only — its real content needs
      // project.projectId/estimatedDuration placeholders no confirmed live
      // caller supplies yet — but the Dart catalog copy is a different,
      // already lawyer-approved entry, so it doesn't exercise this path.
      // pestCustomerSafetyNotice remains a genuinely useful negative case:
      // build a synthetic still-test template via the generic _agreement()
      // builder pattern to keep this test meaningful now that every named
      // catalog document type is either approvedForProduction or (for
      // termsOfUse) intentionally test-only by design, not by omission.
      final template = LegalTemplateCatalog.byDocumentType(
        LegalDocumentType.termsOfUse,
      )!;
      final result = LegalDocumentRenderer.render(
        template: template,
        data: {'contractDate': '2026-07-13'},
        isTestData: false,
      );
      expect(result.ok, isFalse);
      expect(
        result.missingPlaceholders,
        contains('LEGAL_TEMPLATE_NOT_APPROVED_FOR_USE'),
      );
    });

    test('missing placeholder prevents generation', () {
      final template = LegalTemplateCatalog.byDocumentType(
        LegalDocumentType.workPackageServiceAgreement,
      )!;
      final result = LegalDocumentRenderer.render(
        template: template,
        data: {'contractDate': '2026-07-13'},
        isTestData: true,
      );
      expect(result.ok, isFalse);
      expect(result.missingPlaceholders, isNotEmpty);
    });

    test('version change does not mutate previous content hash', () {
      final t1 = LegalTemplateCatalog.byDocumentType(
        LegalDocumentType.platformMembershipAgreement,
      )!;
      final r1 = LegalDocumentRenderer.render(
        template: t1,
        data: {'user.fullName': 'Test', 'contractDate': '2026-01-01'},
        isTestData: true,
      );
      final t2 = LegalTemplateDefinition(
        templateId: t1.templateId,
        documentType: t1.documentType,
        title: t1.title,
        version: '2.0.0',
        legalReviewStatus: t1.legalReviewStatus,
        contentTemplate: '${t1.contentTemplate}\n\nYeni madde.',
        summaryTemplate: t1.summaryTemplate,
        requiredDataFields: t1.requiredDataFields,
        requiredAcceptanceParties: t1.requiredAcceptanceParties,
      );
      final r2 = LegalDocumentRenderer.render(
        template: t2,
        data: {'user.fullName': 'Test', 'contractDate': '2026-01-01'},
        isTestData: true,
      );
      expect(r1.ok && r2.ok, isTrue);
      expect(r1.documentHash, isNot(equals(r2.documentHash)));
      // Original snapshot hash still verifies original content.
      expect(
        LegalDocumentHasher.verify(
          content: r1.renderedContent,
          expectedHash: r1.documentHash,
        ),
        isTrue,
      );
    });
  });

  group('ContractRequirementService', () {
    test('blocks unpaid transaction without agreement', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'work_package_payment',
          isTestData: true,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.customerFrameworkAgreement,
          },
        ),
      );
      expect(d.canContinue, isFalse);
      expect(d.blockingDocuments, contains(LegalDocumentType.paymentTerms));
      expect(
        d.blockingDocuments,
        contains(LegalDocumentType.directServiceAgreement),
      );
      expect(
        d.reasonCodes,
        contains(LegalContractReason.transactionAgreementMissing),
      );
    });

    test('KVKK and commercial consent are separate and non-blocking', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'onboarding',
          isTestData: true,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.customerFrameworkAgreement,
            LegalDocumentType.trustAndSafetyPolicy,
            LegalDocumentType.complaintAndAppealPolicy,
            LegalDocumentType.kvkkInformationNotice,
          },
        ),
      );
      expect(d.canContinue, isTrue);
      expect(
        d.separateConsents,
        contains(LegalDocumentType.commercialCommunicationConsent),
      );
      expect(
        d.informationOnlyDocuments,
        contains(LegalDocumentType.kvkkInformationNotice),
      );
      expect(
        d.blockingDocuments,
        isNot(contains(LegalDocumentType.commercialCommunicationConsent)),
      );
    });

    test('early performance is separate requirement', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'discovery_payment',
          isTestData: true,
          requiresEarlyPerformance: true,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.customerFrameworkAgreement,
            LegalDocumentType.discoveryOperatorFrameworkAgreement,
            LegalDocumentType.discoveryServiceAgreement,
          },
        ),
      );
      expect(d.canContinue, isFalse);
      expect(
        d.blockingDocuments,
        contains(LegalDocumentType.earlyPerformanceRequest),
      );
    });

    test('team roster acceptance required for confirmed_roster', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'm1',
          personaRole: 'team_member',
          transactionType: 'confirmed_roster',
          isTestData: true,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.teamMemberFrameworkAgreement,
            LegalDocumentType.multiTeamMembershipAgreement,
          },
        ),
      );
      expect(
        d.blockingDocuments,
        contains(LegalDocumentType.confirmedRosterAcceptance),
      );
    });

    test('real data blocked without production templates', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'direct_service_payment',
          isTestData: false,
          useProductionTemplates: false,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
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

    test('no acceptance on behalf — party-specific docs only in decision', () {
      final customer = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'c1',
          personaRole: 'customer',
          transactionType: 'onboarding',
          isTestData: true,
          acceptedDocumentTypes: {},
        ),
      );
      final provider = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'p1',
          personaRole: 'provider',
          transactionType: 'onboarding',
          isTestData: true,
          acceptedDocumentTypes: {},
        ),
      );
      expect(
        customer.requiredDocuments,
        contains(LegalDocumentType.customerFrameworkAgreement),
      );
      expect(
        customer.requiredDocuments,
        isNot(contains(LegalDocumentType.providerFrameworkAgreement)),
      );
      expect(
        provider.requiredDocuments,
        contains(LegalDocumentType.providerFrameworkAgreement),
      );
    });

    test('superseded version requires reacceptance', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'customer',
          transactionType: 'onboarding',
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

    test('team legal party missing blocks real team project', () {
      final d = ContractRequirementService.evaluate(
        const ContractRequirementRequest(
          userId: 'u1',
          personaRole: 'team_owner',
          transactionType: 'team_project_payment',
          isTestData: false,
          useProductionTemplates: true,
          teamLegalPartyApproved: false,
          acceptedDocumentTypes: {
            LegalDocumentType.platformMembershipAgreement,
            LegalDocumentType.teamOwnerFrameworkAgreement,
            LegalDocumentType.teamProjectAgreement,
          },
        ),
      );
      expect(d.canContinue, isFalse);
      expect(
        d.reasonCodes,
        contains(LegalContractReason.teamLegalPartyMissing),
      );
    });
  });
}
