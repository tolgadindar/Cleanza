import 'package:cleanza/core/legal/legal_acceptance_lookup.dart';
import 'package:cleanza/core/legal/legal_document_types.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';

/// Regression for a bug where a customer who had ever accepted
/// `service_request_summary` for one job (categoryId/serviceId) could never
/// be asked to accept it again for a *different* category — the client
/// treated it as a permanent, category-blind pass because this document is
/// accepted before the job exists, so it never carries jobId/projectId.
/// `_isWorkspaceLevelAcceptance` used that absence alone to decide "reusable
/// across all transactions", which is only valid for `oneTime`-scoped
/// document types (framework agreements, policies) — never for a
/// `transaction`-scoped one like service_request_summary. The client then
/// reported "already satisfied" and skipped the acceptance dialog, while the
/// server (which has no such bypass) correctly rejected the mismatched
/// category — leaving the customer stuck with LEGAL_ACCEPTANCE_REQUIRED and
/// no UI path to resolve it.
void main() {
  test(
    'service_request_summary accepted for one category does not satisfy a different category',
    () async {
      final firestore = FakeFirebaseFirestore();
      const uid = 'customer-1';

      // Accepted for the Elektrik job — no jobId/projectId yet (pre-create).
      await firestore.collection('legalAcceptances').add({
        'userId': uid,
        'acceptanceStatus': 'accepted',
        'documentType': LegalDocumentType.serviceRequestSummary,
        'categoryId': 'elektrik',
        'serviceId': 'elektrik_genel',
        'acceptedAtServer': Timestamp.fromDate(DateTime(2026, 1, 1)),
      });

      final snapshotForDifferentCategory = await LegalAcceptanceLookup.forUser(
        uid,
        authenticatedUserId: uid,
        scope: const {'categoryId': 'temizlik', 'serviceId': 'ev_temizligi'},
        firestore: firestore,
      );

      expect(
        LegalAcceptanceLookup.effectiveAcceptedTypes(
          snapshotForDifferentCategory,
        ),
        isNot(contains(LegalDocumentType.serviceRequestSummary)),
        reason:
            'a different category must still require its own service_request_summary acceptance',
      );

      final snapshotForSameCategory = await LegalAcceptanceLookup.forUser(
        uid,
        authenticatedUserId: uid,
        scope: const {'categoryId': 'elektrik', 'serviceId': 'elektrik_genel'},
        firestore: firestore,
      );

      expect(
        LegalAcceptanceLookup.effectiveAcceptedTypes(snapshotForSameCategory),
        contains(LegalDocumentType.serviceRequestSummary),
        reason: 'the exact same job scope must still be recognized as accepted',
      );
    },
  );

  test(
    'a true one-time document type (framework agreement) remains workspace-reusable',
    () async {
      final firestore = FakeFirebaseFirestore();
      const uid = 'customer-2';

      await firestore.collection('legalAcceptances').add({
        'userId': uid,
        'acceptanceStatus': 'accepted',
        'documentType': LegalDocumentType.customerFrameworkAgreement,
        'acceptedAtServer': Timestamp.fromDate(DateTime(2026, 1, 1)),
      });

      final snapshot = await LegalAcceptanceLookup.forUser(
        uid,
        authenticatedUserId: uid,
        scope: const {'categoryId': 'temizlik', 'serviceId': 'ev_temizligi'},
        firestore: firestore,
      );

      expect(
        LegalAcceptanceLookup.effectiveAcceptedTypes(snapshot),
        contains(LegalDocumentType.customerFrameworkAgreement),
      );
    },
  );
}
