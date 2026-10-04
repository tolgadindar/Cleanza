import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/contract_requirement_service.dart';
import 'package:cleanza/core/legal/legal_document_renderer.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';

/// Local smoke: Complete Bathroom Renovation → Team (decision + render only).
/// Does not call Firebase; reports exact blocking stage.
void main() {
  test('bathroom team project legal-flow smoke (local)', () {
    final accepted = <String>{};
    String? stage;

    ContractRequirementDecision eval(String tx, String role) {
      return ContractRequirementService.evaluate(
        ContractRequirementRequest(
          userId: 'supertest',
          personaRole: role,
          transactionType: tx,
          isTestData: true,
          requiresEarlyPerformance: tx.contains('discovery'),
          teamLegalPartyApproved: true,
          acceptedDocumentTypes: Set<String>.from(accepted),
        ),
      );
    }

    // 1–2 Platform + frameworks (+ Step 3 workspace activation docs)
    stage = 'customer_onboarding';
    var d = eval('onboarding', 'customer');
    expect(d.canContinue, isFalse, reason: stage);
    accepted.addAll([
      // Workspace activation folds the terms of use + privacy policy in.
      LegalDocumentType.termsOfUse,
      LegalDocumentType.privacyPolicy,
      LegalDocumentType.platformMembershipAgreement,
      LegalDocumentType.customerFrameworkAgreement,
      LegalDocumentType.trustAndSafetyPolicy,
      LegalDocumentType.complaintAndAppealPolicy,
      LegalDocumentType.kvkkInformationNotice,
    ]);
    d = eval('onboarding', 'customer');
    expect(d.canContinue, isTrue, reason: stage);

    stage = 'provider_onboarding';
    accepted.addAll([
      LegalDocumentType.providerFrameworkAgreement,
      LegalDocumentType.trustAndSafetyPolicy,
      LegalDocumentType.complaintAndAppealPolicy,
    ]);
    d = eval('onboarding', 'provider');
    expect(d.canContinue, isTrue, reason: stage);

    stage = 'discovery_operator_onboarding';
    accepted.add(LegalDocumentType.discoveryOperatorFrameworkAgreement);
    d = eval('onboarding', 'discovery_operator');
    expect(d.canContinue, isTrue, reason: stage);

    // 5–7 Discovery agreement + payment terms (customer pays discovery fee)
    stage = 'discovery_agreement';
    d = eval('discovery_payment', 'customer');
    expect(d.canContinue, isFalse, reason: stage);
    expect(d.blockingDocuments, contains(LegalDocumentType.paymentTerms));
    expect(
      d.blockingDocuments,
      contains(LegalDocumentType.discoveryServiceAgreement),
    );
    expect(
      d.blockingDocuments,
      isNot(contains(LegalDocumentType.directServiceAgreement)),
    );
    final discoveryRender = LegalDocumentRenderer.renderFromCatalog(
      documentType: LegalDocumentType.discoveryServiceAgreement,
      data: {
        'customer.fullName': 'Müşteri',
        'provider.fullName': 'Keşif',
        'project.projectId': 'bath_parent',
        'offer.customerTotal': '750',
        'estimatedDuration': '2 saat',
        'contractDate': '2026-07-13',
      },
      isTestData: true,
    );
    expect(discoveryRender.ok, isTrue, reason: stage);
    accepted.add(LegalDocumentType.customerFrameworkAgreement);
    accepted.add(LegalDocumentType.discoveryServiceAgreement);
    accepted.add(LegalDocumentType.serviceRequestSummary);
    accepted.add(LegalDocumentType.paymentTerms);
    accepted.add(LegalDocumentType.earlyPerformanceRequest);
    d = eval('discovery_payment', 'customer');
    expect(d.canContinue, isTrue, reason: stage);

    // Operator task acceptance still requires discoveryAccept docs
    stage = 'discovery_operator_task_accept';
    d = eval('discovery', 'discovery_operator');
    expect(d.canContinue, isFalse, reason: stage);
    expect(
      d.blockingDocuments,
      anyOf(
        contains(LegalDocumentType.prohibitedConductPolicy),
        contains(LegalDocumentType.sanctionsPolicy),
        contains(LegalDocumentType.discoveryServiceAgreement),
      ),
    );
    accepted.addAll([
      LegalDocumentType.prohibitedConductPolicy,
      LegalDocumentType.sanctionsPolicy,
    ]);
    d = eval('discovery', 'discovery_operator');
    expect(d.canContinue, isTrue, reason: stage);

    // 11–17 Team project
    stage = 'team_project_agreement';
    accepted.add(LegalDocumentType.teamOwnerFrameworkAgreement);
    d = eval('team_project_payment', 'team_owner');
    expect(
      d.blockingDocuments,
      contains(LegalDocumentType.teamProjectAgreement),
      reason: stage,
    );
    final teamRender = LegalDocumentRenderer.renderFromCatalog(
      documentType: LegalDocumentType.teamProjectAgreement,
      data: {
        'customer.fullName': 'Müşteri',
        // Matches the confirmed live caller
        // (customer_team_project_payment_screen.dart), which passes the
        // team's display name as provider.fullName, not team.legalPartyName
        // — see legal_template_catalog.dart's _teamProjectAgreement().
        'provider.fullName': 'Cleanza Süper Test Ekibi Ltd',
        'project.projectId': 'bath_parent',
        'workPackage.title': 'Banyo Yenileme',
        'offer.customerTotal': '45000',
        'contractDate': '2026-07-13',
      },
      isTestData: true,
    );
    expect(teamRender.ok, isTrue, reason: stage);
    accepted.add(LegalDocumentType.teamProjectAgreement);

    stage = 'confirmed_roster';
    accepted.addAll([
      LegalDocumentType.teamMemberFrameworkAgreement,
      LegalDocumentType.multiTeamMembershipAgreement,
    ]);
    d = eval('confirmed_roster', 'team_member');
    expect(
      d.blockingDocuments,
      contains(LegalDocumentType.confirmedRosterAcceptance),
      reason: stage,
    );
    accepted.add(LegalDocumentType.confirmedRosterAcceptance);
    accepted.add(LegalDocumentType.workOrder);
    d = eval('confirmed_roster', 'team_member');
    expect(d.canContinue, isTrue, reason: stage);

    // 19–22 Change order
    stage = 'change_order';
    d = eval('change_order', 'customer');
    expect(d.canContinue, isFalse, reason: stage);
    accepted.add(LegalDocumentType.changeOrder);
    d = eval('change_order', 'customer');
    expect(d.canContinue, isTrue, reason: stage);

    // Old hash remains valid after new content
    final oldHash = teamRender.documentHash;
    final newRender = LegalDocumentRenderer.renderFromCatalog(
      documentType: LegalDocumentType.teamProjectAgreement,
      data: {
        'customer.fullName': 'Müşteri',
        'team.legalPartyName': 'Cleanza Süper Test Ekibi Ltd',
        'project.projectId': 'bath_parent',
        'offer.customerTotal': '48200',
        'materialResponsibility': 'Müşteri',
        'estimatedDuration': '24 gün',
        'contractDate': '2026-07-14',
      },
      isTestData: true,
    );
    expect(newRender.documentHash, isNot(equals(oldHash)));

    // 24–29 OTP + final
    stage = 'otp_acceptance';
    accepted.add(LegalDocumentType.otpAcceptanceRecord);
    d = eval('otp_acceptance', 'customer');
    expect(
      d.blockingDocuments,
      contains(LegalDocumentType.finalDeliveryRecord),
      reason: stage,
    );

    stage = 'final_delivery';
    accepted.add(LegalDocumentType.finalDeliveryRecord);
    d = eval('final_delivery', 'customer');
    expect(d.canContinue, isTrue, reason: stage);

    // Production gate
    stage = 'production_template_gate';
    final prod = ContractRequirementService.evaluate(
      const ContractRequirementRequest(
        userId: 'real',
        personaRole: 'customer',
        transactionType: 'team_project_payment',
        isTestData: false,
        useProductionTemplates: false,
        acceptedDocumentTypes: {
          LegalDocumentType.platformMembershipAgreement,
          LegalDocumentType.customerFrameworkAgreement,
          LegalDocumentType.teamProjectAgreement,
        },
      ),
    );
    expect(prod.canContinue, isFalse, reason: stage);
    expect(
      prod.reasonCodes,
      contains(LegalContractReason.templateNotProductionApproved),
    );

    // Catalog templates not yet given lawyer-approved real content remain
    // sandbox-only. A subset now carries real, approved content (see
    // legal_template_catalog.dart's dedicated builders) and is deliberately
    // excluded from this blanket check.
    for (final t in LegalTemplateCatalog.approvedForTestTemplates()) {
      if (!t.isTestTemplate) continue;
      expect(t.legalReviewStatus.allowsProductionUse, isFalse, reason: t.documentType);
    }
  });
}
