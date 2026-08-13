import '../../../config/legal_company_config.dart';
import 'legal_release_document.dart';
import 'legal_release_registry.dart';

/// Üretim ücretli ödeme ve kamu yayını öncesi hukuki hazırlık denetimi.
class LegalReleaseReadiness {
  LegalReleaseReadiness._();

  static LegalReleaseReadinessReport evaluate({
    required bool isSandbox,
    required bool isTestData,
  }) {
    final missingCompany = LegalCompanyConfig.missingProductionFields();
    final activeDocs = LegalReleaseRegistry.activeDocuments();
    final pendingLawyer = activeDocs
        .where(
          (d) =>
              d.lawyerApprovalStatus ==
              LegalReleaseLawyerApprovalStatus.pendingReview,
        )
        .map((d) => d.version)
        .toList();

    final blockProductionPayment =
        !isSandbox && !isTestData && missingCompany.isNotEmpty;

    return LegalReleaseReadinessReport(
      missingCompanyFields: missingCompany,
      activeDocumentVersions: activeDocs.map((d) => d.version).toList(),
      pendingLawyerReviewVersions: pendingLawyer,
      blockProductionPayment: blockProductionPayment,
      etbisConfirmed: LegalCompanyConfig.etbisConfirmed,
      isSandbox: isSandbox,
      isTestData: isTestData,
    );
  }
}

class LegalReleaseReadinessReport {
  const LegalReleaseReadinessReport({
    required this.missingCompanyFields,
    required this.activeDocumentVersions,
    required this.pendingLawyerReviewVersions,
    required this.blockProductionPayment,
    required this.etbisConfirmed,
    required this.isSandbox,
    required this.isTestData,
  });

  final List<String> missingCompanyFields;
  final List<String> activeDocumentVersions;
  final List<String> pendingLawyerReviewVersions;
  final bool blockProductionPayment;
  final bool etbisConfirmed;
  final bool isSandbox;
  final bool isTestData;

  bool get allowsSandbox => true;

  bool get allowsProductionPaidLaunch =>
      missingCompanyFields.isEmpty && !blockProductionPayment;
}
