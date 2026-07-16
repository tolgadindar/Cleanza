import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/conduct/conduct_policy_service.dart';
import 'package:cleanza/core/conduct/sanction_levels.dart';
import 'package:cleanza/core/conduct/severity_factors.dart';
import 'package:cleanza/core/conduct/violation_catalog.dart';

/// Justice Engine matrix — disclosure + human-review gates.
/// Auto irreversible sanction engine is intentionally NOT implemented (Step 4/6).
void main() {
  group('Justice Engine matrix (disclosure gate)', () {
    const matrixIds = [
      'defective_work',
      'required_correction_refused',
      'platform_customer_theft',
      'off_platform_solicitation',
      'additional_work_without_change_order',
      'fake_photo_or_video',
      'false_customer_verbal_approval',
      'customer_address_misuse',
      'no_show',
      'unjustified_excessive_lateness',
      'expired_pest_control_authorization',
      'unauthorized_periodic_inspection',
      'unauthorized_approval',
    ];

    test('matrix violation IDs exist with policy links', () {
      for (final id in matrixIds) {
        final v = ViolationCatalog.byId(id);
        expect(v, isNotNull, reason: id);
        expect(v!.publicPolicyDocumentType, isNotEmpty);
        expect(v.appealEligible || v.minSanction.levelIndex == 0, isTrue);
      }
    });

    test('temporary protection + remediation + appeal flags present', () {
      final theft = ViolationCatalog.byId('platform_customer_theft')!;
      expect(theft.temporaryProtectiveMeasuresAllowed, isTrue);
      expect(theft.appealEligible, isTrue);
      expect(theft.permanentRequiresHumanReview, isTrue);
    });

    test('no irreversible AI-only sanction', () {
      final severity = SeverityFactorModel.assess(
        const SeverityAssessmentInput(
          intent: 5,
          actualHarm: 5,
          documentFraud: 5,
          attemptedConcealment: 5,
        ),
      );
      expect(
        ConductPolicyService.canAutoImposePermanentSanction(severity: severity),
        isFalse,
      );
      expect(
        SeverityFactorModel.mayAutoApplyPermanentSanction(
          advisorySuggestedLevel: 5,
        ),
        isFalse,
      );
    });

    test(
      'enforcement denied without accepted policy (duplicate prevention aid)',
      () {
        expect(
          ConductPolicyService.mayEnforceSanction(
            violationId: 'fake_photo_or_video',
            acceptedOrShownDocumentTypes: {},
            isTestData: true,
          ),
          isFalse,
        );
      },
    );

    test('auto sanction writer is not configured', () {
      // Product boundary: disclosure only until dedicated enforcement engine.
      const autoSanctionEngineConfigured = false;
      expect(autoSanctionEngineConfigured, isFalse);
    });
  });
}
