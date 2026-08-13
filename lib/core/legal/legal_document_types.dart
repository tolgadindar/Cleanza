/// Cleanza legal document taxonomy and review statuses.
/// Sample clause text is NOT attorney-approved for production.
library;

enum LegalReviewStatus {
  draft,
  internalReview,
  attorneyReviewRequired,
  attorneyReviewInProgress,
  approvedForTest,
  approvedForProduction,
  retired,
}

extension LegalReviewStatusX on LegalReviewStatus {
  String get key {
    switch (this) {
      case LegalReviewStatus.draft:
        return 'draft';
      case LegalReviewStatus.internalReview:
        return 'internal_review';
      case LegalReviewStatus.attorneyReviewRequired:
        return 'attorney_review_required';
      case LegalReviewStatus.attorneyReviewInProgress:
        return 'attorney_review_in_progress';
      case LegalReviewStatus.approvedForTest:
        return 'approved_for_test';
      case LegalReviewStatus.approvedForProduction:
        return 'approved_for_production';
      case LegalReviewStatus.retired:
        return 'retired';
    }
  }

  String get labelTr {
    switch (this) {
      case LegalReviewStatus.draft:
        return 'Taslak';
      case LegalReviewStatus.internalReview:
        return 'İç inceleme';
      case LegalReviewStatus.attorneyReviewRequired:
        return 'Hukukçu incelemesi gerekli';
      case LegalReviewStatus.attorneyReviewInProgress:
        return 'Hukukçu incelemesinde';
      case LegalReviewStatus.approvedForTest:
        return 'Test için onaylı';
      case LegalReviewStatus.approvedForProduction:
        return 'Üretim için onaylı';
      case LegalReviewStatus.retired:
        return 'Yürürlükten kaldırıldı';
    }
  }

  bool get allowsTestUse =>
      this == LegalReviewStatus.approvedForTest ||
      this == LegalReviewStatus.approvedForProduction;

  bool get allowsProductionUse =>
      this == LegalReviewStatus.approvedForProduction;

  static LegalReviewStatus parse(String? raw) {
    switch ((raw ?? '').trim().toLowerCase()) {
      case 'internal_review':
        return LegalReviewStatus.internalReview;
      case 'attorney_review_required':
        return LegalReviewStatus.attorneyReviewRequired;
      case 'attorney_review_in_progress':
        return LegalReviewStatus.attorneyReviewInProgress;
      case 'approved_for_test':
        return LegalReviewStatus.approvedForTest;
      case 'approved_for_production':
        return LegalReviewStatus.approvedForProduction;
      case 'retired':
        return LegalReviewStatus.retired;
      default:
        return LegalReviewStatus.draft;
    }
  }
}

/// Canonical document type keys.
class LegalDocumentType {
  LegalDocumentType._();

  // Public
  static const cleanzaConstitution = 'cleanza_constitution';
  static const termsOfUse = 'terms_of_use';
  static const trustAndSafetyPolicy = 'trust_and_safety_policy';
  static const projectWorkingPrinciples = 'project_working_principles';
  static const providerAuthorizationPrinciples =
      'provider_authorization_principles';
  static const teamWorkingPrinciples = 'team_working_principles';
  static const complaintAndAppealPolicy = 'complaint_and_appeal_policy';
  static const privacyPolicy = 'privacy_policy';
  static const cookiePolicy = 'cookie_policy';
  static const prohibitedConductPolicy = 'prohibited_conduct_policy';
  static const sanctionsPolicy = 'sanctions_policy';
  static const cancellationAndRefundPolicy = 'cancellation_and_refund_policy';

  // Platform / role
  static const platformMembershipAgreement = 'platform_membership_agreement';
  static const customerFrameworkAgreement = 'customer_framework_agreement';
  static const providerFrameworkAgreement = 'provider_framework_agreement';
  static const providerConfidentialityAndAddressObligations =
      'provider_confidentiality_and_address_obligations';
  static const discoveryOperatorFrameworkAgreement =
      'discovery_operator_framework_agreement';
  static const discoveryReport = 'discovery_report';
  static const teamOwnerFrameworkAgreement = 'team_owner_framework_agreement';
  static const teamMemberFrameworkAgreement = 'team_member_framework_agreement';
  static const multiTeamMembershipAgreement = 'multi_team_membership_agreement';
  static const teamOfferRecord = 'team_offer_record';
  static const teamAssignmentRecord = 'team_assignment_record';
  static const teamLeaderQualityReview = 'team_leader_quality_review';
  static const customerVerbalApprovalAttestation =
      'customer_verbal_approval_attestation';
  static const periodicControlSpecialistAgreement =
      'periodic_control_specialist_agreement';

  // Data / consent
  static const kvkkInformationNotice = 'kvkk_information_notice';
  static const optionalExplicitConsent = 'optional_explicit_consent';
  static const commercialCommunicationConsent =
      'commercial_communication_consent';

  // Transaction
  static const discoveryServiceAgreement = 'discovery_service_agreement';
  static const directServiceAgreement = 'direct_service_agreement';
  static const workPackageServiceAgreement = 'work_package_service_agreement';
  static const teamProjectAgreement = 'team_project_agreement';
  static const earlyPerformanceRequest = 'early_performance_request';
  static const changeOrder = 'change_order';
  static const confirmedRosterAcceptance = 'confirmed_roster_acceptance';
  static const otpAcceptanceRecord = 'otp_acceptance_record';
  static const finalDeliveryRecord = 'final_delivery_record';
  static const serviceRequestSummary = 'service_request_summary';
  static const offerRecord = 'offer_record';
  static const acceptedOfferRecord = 'accepted_offer_record';
  static const paymentTerms = 'payment_terms';
  static const workOrder = 'work_order';
  static const distanceServicePreInformationForm =
      'distance_service_pre_information_form';
  static const correctionRequest = 'correction_request';
  static const warrantyRecord = 'warranty_record';
  static const cancellationSettlementRecord = 'cancellation_settlement_record';
  static const incidentReport = 'incident_report';

  // Corporate
  static const corporateCustomerAgreement = 'corporate_customer_agreement';
  static const corporateAuthorizedUserAgreement =
      'corporate_authorized_user_agreement';
  static const corporateApprovalRecord = 'corporate_approval_record';
  static const corporateRecurringPlan = 'corporate_recurring_plan';

  // Pest / periodic
  static const pestProviderAgreement = 'pest_provider_agreement';
  static const pestCustomerSafetyNotice = 'pest_customer_safety_notice';
  static const pestApplicationReport = 'pest_application_report';
  static const periodicMaintenancePlan = 'periodic_maintenance_plan';
  static const periodicVisitReport = 'periodic_visit_report';
  static const periodicOfficialInspectionReport =
      'periodic_official_inspection_report';

  static const publicCatalog = [
    cleanzaConstitution,
    termsOfUse,
    trustAndSafetyPolicy,
    projectWorkingPrinciples,
    providerAuthorizationPrinciples,
    teamWorkingPrinciples,
    complaintAndAppealPolicy,
    privacyPolicy,
    cookiePolicy,
    prohibitedConductPolicy,
    sanctionsPolicy,
    cancellationAndRefundPolicy,
  ];

  /// All known document type keys (matrix completeness).
  static const allTypes = [
    ...publicCatalog,
    platformMembershipAgreement,
    customerFrameworkAgreement,
    providerFrameworkAgreement,
    providerConfidentialityAndAddressObligations,
    discoveryOperatorFrameworkAgreement,
    discoveryReport,
    teamOwnerFrameworkAgreement,
    teamMemberFrameworkAgreement,
    multiTeamMembershipAgreement,
    teamOfferRecord,
    teamAssignmentRecord,
    teamLeaderQualityReview,
    customerVerbalApprovalAttestation,
    kvkkInformationNotice,
    optionalExplicitConsent,
    commercialCommunicationConsent,
    discoveryServiceAgreement,
    directServiceAgreement,
    workPackageServiceAgreement,
    teamProjectAgreement,
    earlyPerformanceRequest,
    changeOrder,
    confirmedRosterAcceptance,
    otpAcceptanceRecord,
    finalDeliveryRecord,
    serviceRequestSummary,
    offerRecord,
    acceptedOfferRecord,
    paymentTerms,
    workOrder,
    distanceServicePreInformationForm,
    correctionRequest,
    warrantyRecord,
    cancellationSettlementRecord,
    incidentReport,
    corporateCustomerAgreement,
    corporateAuthorizedUserAgreement,
    corporateApprovalRecord,
    corporateRecurringPlan,
    pestProviderAgreement,
    pestCustomerSafetyNotice,
    pestApplicationReport,
    periodicMaintenancePlan,
    periodicVisitReport,
    periodicOfficialInspectionReport,
    periodicControlSpecialistAgreement,
  ];
}

class LegalDocumentStatus {
  LegalDocumentStatus._();
  static const draft = 'draft';
  static const awaitingParties = 'awaiting_parties';
  static const partiallyAccepted = 'partially_accepted';
  static const accepted = 'accepted';
  static const effective = 'effective';
  static const superseded = 'superseded';
  static const cancelled = 'cancelled';
  static const expired = 'expired';
  static const disputed = 'disputed';
  static const archived = 'archived';

  static String labelTr(String? raw) {
    switch (raw) {
      case awaitingParties:
        return 'Onay Bekliyor';
      case partiallyAccepted:
        return 'Kısmen Onaylandı';
      case accepted:
        return 'Kabul Edildi';
      case effective:
        return 'Yürürlükte';
      case superseded:
        return 'Yeni Sürümle Değiştirildi';
      case cancelled:
        return 'İptal Edildi';
      case expired:
        return 'Süresi Doldu';
      case disputed:
        return 'Uyuşmazlıkta';
      case archived:
        return 'Arşivlendi';
      default:
        return 'Taslak';
    }
  }
}

class LegalAcceptanceStatus {
  LegalAcceptanceStatus._();
  static const pending = 'pending';
  static const accepted = 'accepted';
  static const rejected = 'rejected';
  static const withdrawn = 'withdrawn';
  static const revoked = 'revoked';
  static const superseded = 'superseded';
}

class LegalContractReason {
  LegalContractReason._();
  static const platformAgreementNotAccepted = 'PLATFORM_AGREEMENT_NOT_ACCEPTED';
  static const customerFrameworkMissing =
      'CUSTOMER_FRAMEWORK_AGREEMENT_MISSING';
  static const providerFrameworkMissing =
      'PROVIDER_FRAMEWORK_AGREEMENT_MISSING';
  static const roleAddendumMissing = 'ROLE_ADDENDUM_MISSING';
  static const transactionAgreementMissing = 'TRANSACTION_AGREEMENT_MISSING';
  static const earlyPerformanceMissing = 'EARLY_PERFORMANCE_REQUEST_MISSING';
  static const rosterAcceptanceMissing =
      'TEAM_ROSTER_MEMBER_ACCEPTANCE_MISSING';
  static const changeOrderNotAccepted = 'CHANGE_ORDER_NOT_ACCEPTED';
  static const documentVersionSuperseded = 'DOCUMENT_VERSION_SUPERSEDED';
  static const documentHashMismatch = 'DOCUMENT_HASH_MISMATCH';
  static const templateNotProductionApproved =
      'LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED';
  static const teamLegalPartyMissing = 'TEAM_LEGAL_PARTY_MISSING';
  static const placeholderMissing = 'REQUIRED_PLACEHOLDER_MISSING';

  static String turkish(String code) {
    switch (code) {
      case platformAgreementNotAccepted:
        return 'Platform üyelik sözleşmesi kabul edilmedi.';
      case customerFrameworkMissing:
        return 'Müşteri çerçeve sözleşmesi eksik.';
      case providerFrameworkMissing:
        return 'Usta çerçeve sözleşmesi eksik.';
      case roleAddendumMissing:
        return 'Rol ek protokolü kabul edilmedi.';
      case transactionAgreementMissing:
        return 'İşlem sözleşmesi kabul edilmedi.';
      case earlyPerformanceMissing:
        return 'Erken ifa talebi ayrı olarak onaylanmadı.';
      case rosterAcceptanceMissing:
        return 'Ekip üyesi kesin proje kadrosunu kabul etmedi.';
      case changeOrderNotAccepted:
        return 'Kapsam değişikliği için değişiklik emri bekleniyor.';
      case documentVersionSuperseded:
        return 'Sözleşme sürümü değişti; yeni onay gerekiyor.';
      case documentHashMismatch:
        return 'Belge hash’i doğrulanamadı.';
      case templateNotProductionApproved:
        return 'Belge hukukçu tarafından üretim için onaylanmadı.';
      case teamLegalPartyMissing:
        return 'Ekibin sözleşmesel taraf bilgisi doğrulanmalıdır.';
      case placeholderMissing:
        return 'Belge özeti oluşturulamadı; zorunlu alanlar eksik.';
      default:
        return 'Sözleşme gereksinimi karşılanmadı ($code).';
    }
  }
}
