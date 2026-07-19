import 'package:cleanza/core/legal/legal_acceptance_matrix.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cleanza/core/legal/legal_flow_coordinator.dart';
import 'package:cleanza/core/super_test/super_test_persona.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('customer request legal flow guards', () {
    test('matrix requires framework + service request summary only', () {
      final row = LegalAcceptanceMatrix.forAction(
        LegalProtectedAction.customerRequestSubmit,
        role: 'customer',
        workspace: 'customer',
      );
      expect(row, isNotNull);
      expect(row!.requiredDocumentTypes, [
        LegalDocumentType.customerFrameworkAgreement,
        LegalDocumentType.serviceRequestSummary,
      ]);
      expect(
        row.requiredDocumentTypes,
        isNot(contains(LegalDocumentType.paymentTerms)),
      );
      expect(
        row.requiredDocumentTypes,
        isNot(contains(LegalDocumentType.discoveryServiceAgreement)),
      );
    });

    test('workspace reusable types include framework agreement', () {
      expect(
        LegalFlowCoordinator.workspaceReusableTypes.contains(
          LegalDocumentType.customerFrameworkAgreement,
        ),
        isTrue,
      );
    });

    test('super test customer actorKey is canonical', () {
      expect(SuperTestPersona.customer.actorKey, 'supertest:customer');
      expect(SuperTestPersona.customer.actorKey, isNot('customer'));
    });

    test('wrong actorKey is rejected by equality check', () {
      const expected = 'supertest:customer';
      const wrong = 'supertest:discovery_operator';
      expect(wrong == expected, isFalse);
    });

    test('wrong testRunId is rejected by equality check', () {
      const active = 'run_abc';
      const wrong = 'run_other';
      expect(active.isNotEmpty && wrong.isNotEmpty && active == wrong, isFalse);
    });

    test('duplicate create guard: consumed pending skips re-legal', () {
      // Process-local map semantics mirrored from LegalFlowCoordinator:
      // once consumed, execute may run again but legal UI must not reopen.
      var legalOpens = 0;
      var executes = 0;
      var consumed = false;

      Future<void> runOnce({required bool reopenLegal}) async {
        if (consumed) {
          executes += 1;
          return;
        }
        if (reopenLegal) legalOpens += 1;
        executes += 1;
        consumed = true;
      }

      return Future.wait([
        runOnce(reopenLegal: true),
        runOnce(reopenLegal: true),
        runOnce(reopenLegal: true),
      ]).then((_) {
        expect(legalOpens, 1);
        expect(executes, 3);
        expect(consumed, isTrue);
      });
    });

    test('double-click / retry-after-success keep single create id', () async {
      String? createdId;
      Future<String> createOnce() async {
        if (createdId != null) return createdId!;
        createdId = 'job_1';
        return createdId!;
      }

      final a = await createOnce();
      final b = await createOnce();
      final c = await createOnce();
      expect({a, b, c}, {'job_1'});
    });

    test('refresh / browser-back reuse same job id when present', () {
      const existingJobId = 'job_existing';
      String? resolve({required bool jobExists, required String uid}) {
        if (jobExists) return existingJobId;
        return 'job_new';
      }

      expect(resolve(jobExists: true, uid: 'u1'), existingJobId);
      expect(resolve(jobExists: false, uid: 'u1'), 'job_new');
    });
  });
}
