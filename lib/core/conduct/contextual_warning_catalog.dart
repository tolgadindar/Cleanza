import '../legal/legal_document_types.dart';

/// Contextual warning placement keys (stable).
class ConductWarningPlacement {
  ConductWarningPlacement._();

  static const offerSubmission = 'offer_submission';
  static const chatMessages = 'chat_messages';
  static const addressReveal = 'address_reveal';
  static const additionalWork = 'additional_work';
  static const evidenceUpload = 'evidence_upload';
  static const completion = 'completion';
  static const teamLeaderReview = 'team_leader_review';
  static const payment = 'payment';
  static const pestControl = 'pest_control';
  static const periodicControl = 'periodic_control';
  static const corporateApproval = 'corporate_approval';

  static const all = [
    offerSubmission,
    chatMessages,
    addressReveal,
    additionalWork,
    evidenceUpload,
    completion,
    teamLeaderReview,
    payment,
    pestControl,
    periodicControl,
    corporateApproval,
  ];
}

class ContextualWarning {
  const ContextualWarning({
    required this.placement,
    required this.titleTr,
    required this.bulletsTr,
    required this.relatedPolicyDocumentTypes,
    required this.relatedViolationIds,
  });

  final String placement;
  final String titleTr;
  final List<String> bulletsTr;
  final List<String> relatedPolicyDocumentTypes;
  final List<String> relatedViolationIds;
}

/// Concise, professional contextual warnings — no detection thresholds exposed.
class ContextualWarningCatalog {
  ContextualWarningCatalog._();

  static const attorneyBanner =
      'Bu metin hukukçu incelemesinden geçmemiştir. '
      'Gerçek kullanıcı işlemlerinde yayınlanamaz.';

  static ContextualWarning? forPlacement(String placement) {
    for (final w in all) {
      if (w.placement == placement) return w;
    }
    return null;
  }

  static final List<ContextualWarning> all = [
    ContextualWarning(
      placement: ConductWarningPlacement.offerSubmission,
      titleTr: 'Teklif kuralları',
      bulletsTr: const [
        'Platform dışı iş veya ödeme teklifi yasaktır.',
        'Gerçeğe aykırı fiyat veya kapsam beyanı yasaktır.',
        'Sahte veya mükerrer teklif oluşturmak yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.trustAndSafetyPolicy,
      ],
      relatedViolationIds: const [
        'off_platform_solicitation',
        'fake_or_duplicate_offer',
        'bid_manipulation',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.chatMessages,
      titleTr: 'Mesajlaşma kuralları',
      bulletsTr: const [
        'Platformu baypas etmek için iletişim veya ödeme bilgisi paylaşmak yasaktır.',
        'Taciz, tehdit ve hakaret yasaktır.',
        'İç tespit yöntemleri kamuya açıklanmaz; ihlaller kanıta dayalı incelenir.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.complaintAndAppealPolicy,
      ],
      relatedViolationIds: const [
        'contact_exchange_to_bypass_platform',
        'direct_payment_solicitation',
        'harassment',
        'threat',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.addressReveal,
      titleTr: 'Adres gizliliği',
      bulletsTr: const [
        'Adres bilgisi gizlidir ve yalnızca ilgili iş için kullanılabilir.',
        'Adres erişimi işe özeldir; paylaşmak veya iş dışı kullanmak yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.privacyPolicy,
      ],
      relatedViolationIds: const [
        'customer_address_misuse',
        'unassigned_person_address_access',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.additionalWork,
      titleTr: 'Ek iş / değişiklik emri',
      bulletsTr: const [
        'Ek iş için onaylı Değişiklik Emri gerekir.',
        'Onaysız ek iş Cleanza üzerinden ödenmez.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
      ],
      relatedViolationIds: const [
        'additional_work_without_change_order',
        'additional_work_started_before_approval',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.evidenceUpload,
      titleTr: 'Kanıt yükleme',
      bulletsTr: const [
        'Kanıt aktif işe ait olmalıdır.',
        'Yeniden kullanılan veya sahte kanıt yasaktır.',
        'Orijinal kanıt geçmişi denetime açıktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
      ],
      relatedViolationIds: const [
        'fake_photo_or_video',
        'reused_evidence',
        'evidence_deleted_or_altered',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.completion,
      titleTr: 'Tamamlama beyanı',
      bulletsTr: const [
        'Gerçeğe aykırı tamamlama beyanı yasaktır.',
        'Kalite ve kanıt kapıları zorunlu kalır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
      ],
      relatedViolationIds: const [
        'false_completion_statement',
        'incomplete_work',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.teamLeaderReview,
      titleTr: 'Ekip lideri incelemesi',
      bulletsTr: const [
        'Gerçeğe aykırı kalite onayı ciddi bir ihlaldir.',
        'Gerçeğe aykırı sözlü müşteri onayı beyanı ciddi bir ihlaldir.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.teamWorkingPrinciples,
      ],
      relatedViolationIds: const [
        'false_customer_verbal_approval',
        'false_completion_statement',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.payment,
      titleTr: 'Ödeme kuralları',
      bulletsTr: const [
        'Platform baypası yasaktır.',
        'Yetkisiz nakit veya doğrudan tahsilat yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.paymentTerms,
      ],
      relatedViolationIds: const [
        'unauthorized_payment_collection',
        'payment_circumvention',
        'direct_payment_solicitation',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.pestControl,
      titleTr: 'İlaçlama yükümlülükleri',
      bulletsTr: const [
        'Yetki belgesi, ürün ve rapor doğruluğu zorunludur.',
        'Süresi dolmuş veya sahte yetki ile hizmet vermek yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.pestProviderAgreement,
      ],
      relatedViolationIds: const [
        'expired_pest_control_authorization',
        'fake_pest_control_authorization',
        'false_pest_control_report',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.periodicControl,
      titleTr: 'Periyodik kontrol yükümlülükleri',
      bulletsTr: const [
        'Resmi muayene yetkisi ve rapor doğruluğu zorunludur.',
        'Önleyici bakımın resmi muayene gibi sunulması yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
      ],
      relatedViolationIds: const [
        'unauthorized_periodic_inspection',
        'preventive_maintenance_presented_as_official_inspection',
        'false_official_report',
      ],
    ),
    ContextualWarning(
      placement: ConductWarningPlacement.corporateApproval,
      titleTr: 'Kurumsal onay kuralları',
      bulletsTr: const [
        'Kuruluş yetkisi ve bütçe kurallarına uyulmalıdır.',
        'Yetkisiz onay veya bütçe baypası yasaktır.',
      ],
      relatedPolicyDocumentTypes: const [
        LegalDocumentType.prohibitedConductPolicy,
        LegalDocumentType.corporateCustomerAgreement,
      ],
      relatedViolationIds: const [
        'unauthorized_approval',
        'budget_limit_circumvention',
        'corporate_approval_circumvention',
      ],
    ),
  ];
}
