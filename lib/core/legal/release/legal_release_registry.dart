import '../legal_document_models.dart' show LegalDocumentHasher;
import 'content/kvkk_notice_v1_content.dart';
import 'content/marketing_consent_v1_content.dart';
import 'content/platform_terms_v2_content.dart';
import 'content/pre_information_cancellation_v1_content.dart';
import 'content/privacy_cookie_v1_content.dart';
import 'legal_release_document.dart';

/// Kanonik yayın öncesi hukuki belge kaydı — sürüm, hash ve rota tek kaynaktan.
class LegalReleaseRegistry {
  LegalReleaseRegistry._();

  static final DateTime _effectiveDate = DateTime(2026, 7, 22);
  static final DateTime _publishedAt = DateTime(2026, 7, 22, 12, 0);
  static final DateTime _platformTermsV2EffectiveDate = DateTime(2026, 8, 2);
  static final DateTime _platformTermsV2PublishedAt = DateTime(2026, 8, 2, 12, 0);
  // Operator-confirmed lawyer approval, 2026-08-03 (same confirmation basis
  // as legal_template_catalog.dart's trustAndSafetyPolicy/
  // complaintAndAppealPolicy/platformMembershipAgreement).
  static final DateTime _lawyerApprovalDate = DateTime(2026, 8, 3);

  static List<LegalReleaseDocumentEntry> _buildEntries() {
    return [
      _entry(
        documentType: LegalReleaseDocumentType.platformUserAgreement,
        version: 'platform_terms_v2',
        title: 'Platform Kullanıcı Sözleşmesi',
        content: platformTermsV2Content(),
        route: '/legal/platform-terms',
        requiresAcceptance: true,
        roleScope: const ['customer', 'provider', 'corporate', 'all'],
        reacceptOnVersionChange: true,
        effectiveDate: _platformTermsV2EffectiveDate,
        publishedAt: _platformTermsV2PublishedAt,
        lawyerApprovalStatus: LegalReleaseLawyerApprovalStatus.approved,
        lawyerApprovalDate: _platformTermsV2EffectiveDate,
      ),
      _entry(
        documentType: LegalReleaseDocumentType.kvkkInformationNotice,
        version: 'kvkk_notice_v1',
        title: 'KVKK Aydınlatma Metni',
        content: kvkkNoticeV1Content(),
        route: '/legal/kvkk',
        requiresAcceptance: false,
        roleScope: const ['all'],
        reacceptOnVersionChange: false,
        lawyerApprovalStatus: LegalReleaseLawyerApprovalStatus.approved,
        lawyerApprovalDate: _lawyerApprovalDate,
      ),
      _entry(
        documentType: LegalReleaseDocumentType.privacyCookiePolicy,
        version: 'privacy_cookie_v1',
        title: 'Gizlilik ve Çerez Politikası',
        content: privacyCookieV1Content(),
        route: '/legal/privacy-cookies',
        requiresAcceptance: false,
        roleScope: const ['all'],
        reacceptOnVersionChange: false,
        lawyerApprovalStatus: LegalReleaseLawyerApprovalStatus.approved,
        lawyerApprovalDate: _lawyerApprovalDate,
      ),
      _entry(
        documentType: LegalReleaseDocumentType.preInformationCancellation,
        version: 'pre_information_cancellation_v1',
        title: 'Ön Bilgilendirme ve İptal/Cayma/İade Politikası',
        content: preInformationCancellationV1Content(),
        route: '/legal/pre-information-cancellation',
        requiresAcceptance: false,
        roleScope: const ['customer', 'corporate'],
        reacceptOnVersionChange: false,
        lawyerApprovalStatus: LegalReleaseLawyerApprovalStatus.approved,
        lawyerApprovalDate: _lawyerApprovalDate,
      ),
      _entry(
        documentType: LegalReleaseDocumentType.commercialCommunicationConsent,
        version: 'marketing_consent_v1',
        title: 'Ticari Elektronik İleti Onayı',
        content: marketingConsentV1Content(),
        route: '/legal/marketing-consent',
        requiresAcceptance: false,
        roleScope: const ['all'],
        reacceptOnVersionChange: false,
        lawyerApprovalStatus: LegalReleaseLawyerApprovalStatus.approved,
        lawyerApprovalDate: _lawyerApprovalDate,
      ),
    ];
  }

  static LegalReleaseDocumentEntry _entry({
    required String documentType,
    required String version,
    required String title,
    required String content,
    required String route,
    required bool requiresAcceptance,
    required List<String> roleScope,
    required bool reacceptOnVersionChange,
    DateTime? effectiveDate,
    DateTime? publishedAt,
    String lawyerApprovalStatus = LegalReleaseLawyerApprovalStatus.pendingReview,
    DateTime? lawyerApprovalDate,
  }) {
    return LegalReleaseDocumentEntry(
      documentType: documentType,
      version: version,
      effectiveDate: effectiveDate ?? _effectiveDate,
      locale: 'tr',
      status: LegalReleaseDocumentStatus.active,
      title: title,
      content: content.trim(),
      checksum: LegalDocumentHasher.sha256OfContent(content.trim()),
      publishedAt: publishedAt ?? _publishedAt,
      requiresAcceptance: requiresAcceptance,
      roleScope: roleScope,
      route: route,
      lawyerApprovalStatus: lawyerApprovalStatus,
      lawyerApprovalDate: lawyerApprovalDate,
      reacceptOnVersionChange: reacceptOnVersionChange,
    );
  }

  static final List<LegalReleaseDocumentEntry> entries = _buildEntries();

  static LegalReleaseDocumentEntry? byRoute(String? route) {
    if (route == null || route.isEmpty) return null;
    final normalized = route.split('?').first;
    for (final e in entries) {
      if (e.route == normalized) return e;
    }
    if (normalized == '/legal') return null;
    return null;
  }

  static LegalReleaseDocumentEntry? byVersion(String version) {
    for (final e in entries) {
      if (e.version == version) return e;
    }
    return null;
  }

  static LegalReleaseDocumentEntry? byDocumentType(String documentType) {
    for (final e in entries) {
      if (e.documentType == documentType && e.isActive) return e;
    }
    return null;
  }

  static List<LegalReleaseDocumentEntry> activeDocuments() =>
      entries.where((e) => e.isActive).toList();

  static String? routeForDocumentType(String documentType) =>
      byDocumentType(documentType)?.route;
}
