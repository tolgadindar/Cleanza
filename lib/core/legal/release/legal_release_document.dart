/// Kanonik yayın öncesi hukuki belge kaydı.
library;

class LegalReleaseDocumentType {
  LegalReleaseDocumentType._();

  static const platformUserAgreement = 'platform_user_agreement';
  static const kvkkInformationNotice = 'kvkk_information_notice';
  static const privacyCookiePolicy = 'privacy_cookie_policy';
  static const preInformationCancellation = 'pre_information_cancellation';
  static const commercialCommunicationConsent =
      'commercial_communication_consent';
}

class LegalReleaseDocumentStatus {
  LegalReleaseDocumentStatus._();

  static const draft = 'draft';
  static const active = 'active';
  static const retired = 'retired';
}

class LegalReleaseLawyerApprovalStatus {
  LegalReleaseLawyerApprovalStatus._();

  static const pendingReview = 'pending_review';
  static const approved = 'approved';
  static const rejected = 'rejected';
}

class LegalReleaseDocumentEntry {
  const LegalReleaseDocumentEntry({
    required this.documentType,
    required this.version,
    required this.effectiveDate,
    required this.locale,
    required this.status,
    required this.title,
    required this.content,
    required this.checksum,
    required this.publishedAt,
    required this.requiresAcceptance,
    required this.roleScope,
    required this.route,
    required this.lawyerApprovalStatus,
    this.lawyerApprovalDate,
    this.reacceptOnVersionChange = true,
  });

  final String documentType;
  final String version;
  final DateTime effectiveDate;
  final String locale;
  final String status;
  final String title;
  final String content;
  final String checksum;
  final DateTime publishedAt;
  final bool requiresAcceptance;
  final List<String> roleScope;
  final String route;
  final String lawyerApprovalStatus;
  final DateTime? lawyerApprovalDate;
  final bool reacceptOnVersionChange;

  String get registryId => '${documentType}_$version';

  bool get isActive => status == LegalReleaseDocumentStatus.active;

  bool get isInformationalOnly => !requiresAcceptance;

  static const adminDraftBanner =
      'TASLAK — ŞİRKET AVUKATI İNCELEMESİ BEKLENİYOR';
}
