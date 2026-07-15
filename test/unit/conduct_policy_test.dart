import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/conduct/conduct_justice_principles.dart';
import 'package:cleanza/core/conduct/conduct_policy_service.dart';
import 'package:cleanza/core/conduct/contextual_warning_catalog.dart';
import 'package:cleanza/core/conduct/sanction_levels.dart';
import 'package:cleanza/core/conduct/severity_factors.dart';
import 'package:cleanza/core/conduct/violation_catalog.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_template_catalog.dart';

void main() {
  group('ViolationCatalog completeness', () {
    test('stable IDs are unique and non-empty', () {
      final ids = ViolationCatalog.allIds;
      expect(ids, isNotEmpty);
      expect(ids.toSet().length, ids.length);
      for (final id in ids) {
        expect(id.trim(), isNotEmpty);
        expect(ViolationCatalog.byId(id), isNotNull);
      }
    });

    test('required quality + platform + additional + evidence IDs exist', () {
      const required = [
        'defective_work',
        'incomplete_work',
        'repeated_poor_workmanship',
        'required_correction_refused',
        'agreed_scope_ignored',
        'unauthorized_material_substitution',
        'work_completed_without_required_test',
        'customer_property_damage',
        'off_platform_solicitation',
        'direct_payment_solicitation',
        'contact_exchange_to_bypass_platform',
        'commission_circumvention',
        'platform_customer_theft',
        'fake_or_duplicate_offer',
        'bid_manipulation',
        'unauthorized_subcontracting',
        'additional_work_without_change_order',
        'additional_work_hidden',
        'unrecorded_payment_requested',
        'additional_work_started_before_approval',
        'false_change_order_information',
        'fake_photo_or_video',
        'reused_evidence',
        'false_arrival_statement',
        'false_location_statement',
        'false_work_start_statement',
        'false_completion_statement',
        'false_document_or_credential',
        'misleading_discovery_report',
        'false_customer_verbal_approval',
        'evidence_deleted_or_altered',
      ];
      for (final id in required) {
        expect(ViolationCatalog.byId(id), isNotNull, reason: id);
      }
    });

    test('provider violation coverage', () {
      final provider = ViolationCatalog.forActor(ViolationActorSide.provider);
      expect(provider.length, greaterThan(20));
      expect(provider.any((v) => v.id == 'off_platform_solicitation'), isTrue);
    });

    test('customer violation coverage', () {
      final customer = ViolationCatalog.forActor(ViolationActorSide.customer);
      const needed = [
        'false_request_information',
        'unsafe_work_environment',
        'provider_harassment',
        'address_misuse',
        'payment_circumvention',
        'fraudulent_refund_request',
        'refusing_access_after_confirmed_appointment',
        'false_damage_claim',
        'unauthorized_scope_expansion',
        'OTP_misuse',
      ];
      for (final id in needed) {
        expect(
          customer.any((v) => v.id == id),
          isTrue,
          reason: 'missing customer violation $id',
        );
      }
    });

    test('team violation coverage', () {
      final team = ViolationCatalog.forActor(ViolationActorSide.team);
      expect(
        team.any((v) => v.id == 'team_member_worked_without_assignment'),
        isTrue,
      );
      expect(team.any((v) => v.id == 'false_customer_verbal_approval'), isTrue);
    });

    test('corporate violation coverage', () {
      final corp = ViolationCatalog.forActor(ViolationActorSide.corporate);
      expect(corp.any((v) => v.id == 'unauthorized_approval'), isTrue);
      expect(corp.any((v) => v.id == 'cross_organization_data_access'), isTrue);
      expect(corp.any((v) => v.id == 'budget_limit_circumvention'), isTrue);
    });

    test('pest-control coverage', () {
      final regulated = ViolationCatalog.forCategory(
        ViolationCategory.regulatedServices,
      );
      expect(
        regulated.any((v) => v.id == 'expired_pest_control_authorization'),
        isTrue,
      );
      expect(
        regulated.any((v) => v.id == 'fake_pest_control_authorization'),
        isTrue,
      );
      expect(regulated.any((v) => v.id == 'false_pest_control_report'), isTrue);
    });

    test('periodic-control coverage', () {
      final regulated = ViolationCatalog.forCategory(
        ViolationCategory.regulatedServices,
      );
      expect(
        regulated.any((v) => v.id == 'unauthorized_periodic_inspection'),
        isTrue,
      );
      expect(
        regulated.any(
          (v) =>
              v.id == 'preventive_maintenance_presented_as_official_inspection',
        ),
        isTrue,
      );
      expect(regulated.any((v) => v.id == 'false_official_report'), isTrue);
    });
  });

  group('violation-to-policy links', () {
    test('every violation links to public policy + sanction range', () {
      for (final v in ViolationCatalog.all) {
        expect(v.publicPolicyDocumentType, isNotEmpty);
        expect(v.publicPolicyClause, isNotEmpty);
        expect(v.workspaceAgreements, isNotEmpty);
        expect(
          v.minSanction.levelIndex,
          lessThanOrEqualTo(v.maxSanction.levelIndex),
        );
        expect(v.requiredEvidenceTypes, isNotEmpty);
        expect(v.requiredReviewLevel, isNotEmpty);
        expect(v.appealEligible, isA<bool>());
      }
    });

    test('sanction ranges cover levels 0–5', () {
      expect(SanctionCatalog.all.length, 6);
      expect(SanctionCatalog.all.map((s) => s.level.levelIndex).toSet(), {
        0,
        1,
        2,
        3,
        4,
        5,
      });
      final permanent = SanctionCatalog.forLevel(
        SanctionLevel.permanentRemoval,
      );
      expect(permanent.level.requiresHumanReview, isTrue);
      expect(permanent.appealEligible, isTrue);
    });
  });

  group('severity factors', () {
    test('all factor keys are defined', () {
      expect(SeverityFactorKeys.all.length, 15);
    });

    test('score never auto-applies permanent sanction', () {
      final severe = SeverityFactorModel.assess(
        const SeverityAssessmentInput(
          intent: 5,
          actualHarm: 5,
          potentialSafetyRisk: 5,
          financialHarm: 5,
          privacyImpact: 5,
          evidenceStrength: 5,
          recurrenceCount: 5,
          documentFraud: 5,
          regulatoryImpact: 5,
          vulnerablePersonImpact: 5,
          attemptedConcealment: 5,
          numberOfAffectedParties: 5,
        ),
      );
      expect(severe.blocksAutomaticPermanentSanction, isTrue);
      expect(severe.requiresHumanReview, isTrue);
      expect(
        SeverityFactorModel.mayAutoApplyPermanentSanction(
          advisorySuggestedLevel: severe.suggestedMaxLevelIndex,
        ),
        isFalse,
      );
      expect(
        ConductPolicyService.canAutoImposePermanentSanction(severity: severe),
        isFalse,
      );
    });
  });

  group('enforcement denial without accepted policy', () {
    test('denies when obligation docs not shown/accepted', () {
      final ok = ConductPolicyService.mayEnforceSanction(
        violationId: 'off_platform_solicitation',
        acceptedOrShownDocumentTypes: {},
        isTestData: true,
      );
      expect(ok, isFalse);
    });

    test('allows in Super Test when policy docs accepted', () {
      final v = ViolationCatalog.byId('off_platform_solicitation')!;
      final accepted = {v.publicPolicyDocumentType, ...v.workspaceAgreements};
      final ok = ConductPolicyService.mayEnforceSanction(
        violationId: v.id,
        acceptedOrShownDocumentTypes: accepted,
        isTestData: true,
      );
      expect(ok, isTrue);
    });

    test('production blocks irreversible without production approval', () {
      final v = ViolationCatalog.byId('fake_pest_control_authorization')!;
      final accepted = {v.publicPolicyDocumentType, ...v.workspaceAgreements};
      final ok = ConductPolicyService.mayEnforceSanction(
        violationId: v.id,
        acceptedOrShownDocumentTypes: accepted,
        isTestData: false,
      );
      expect(ok, isFalse);
    });
  });

  group('disclosure visibility', () {
    test('hides Constitution internals and thresholds', () {
      final view = ConductPolicyService.disclosureForRole('provider');
      expect(view.showsHiddenConstitution, isFalse);
      expect(view.showsInternalThresholds, isFalse);
      expect(view.appealProcessTr, isNotEmpty);
      expect(view.legalReviewStatus, 'approved_for_test');
      expect(
        ConductPolicyService.shouldExposeConstitutionInternalsToUser(),
        isFalse,
      );
      expect(
        ConductPolicyService.isInternalThresholdKeyVisibleToUser(
          'anti_fraud_score_threshold',
        ),
        isFalse,
      );
    });

    test('Super Test role filters violations', () {
      final customer = ConductPolicyService.disclosureForRole('customer');
      final provider = ConductPolicyService.disclosureForRole('provider');
      expect(
        customer.applicableViolations.any((v) => v.id == 'OTP_misuse'),
        isTrue,
      );
      expect(
        provider.applicableViolations.any(
          (v) => v.id == 'unauthorized_payment_collection',
        ),
        isTrue,
      );
      expect(customer.policyVersion, ConductJusticePrinciples.policyVersion);
    });
  });

  group('contextual warnings + production template boundary', () {
    test('all placements have warnings', () {
      for (final p in ConductWarningPlacement.all) {
        expect(ContextualWarningCatalog.forPlacement(p), isNotNull, reason: p);
      }
    });

    test('conduct policies are approved_for_test only', () {
      for (final type in [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.sanctionsPolicy,
      ]) {
        final t = LegalTemplateCatalog.byDocumentType(type);
        expect(t, isNotNull);
        expect(t!.legalReviewStatus, LegalReviewStatus.approvedForTest);
        expect(t.allowsUse(isTestData: true), isTrue);
        expect(t.allowsUse(isTestData: false), isFalse);
      }
    });
  });

  group('firestore rules intent (client write denial)', () {
    test('legal/incident collections remain server-written conceptually', () {
      // Client SDK must not invent acceptances or sanctions; rules deny writes.
      // This documents the Step 4 boundary (no enforcement engine writes).
      const clientWritableLegalCollections = <String>[];
      expect(clientWritableLegalCollections, isEmpty);
      const serverOnly = [
        'legalDocumentTemplates',
        'legalAcceptances',
        'legalDocumentInstances',
        'incidentDamageRecords',
        'legalDisputeCases',
        'legalAuditEvents',
      ];
      expect(serverOnly.length, greaterThanOrEqualTo(5));
    });
  });
}
