import '../legal/legal_document_types.dart';
import 'sanction_levels.dart';

/// Violation category buckets.
enum ViolationCategory {
  quality,
  platformIntegrity,
  additionalWork,
  evidenceAndStatements,
  privacyAndSafety,
  operations,
  paymentAndFinance,
  corporate,
  regulatedServices,
  customer,
}

extension ViolationCategoryX on ViolationCategory {
  String get id {
    switch (this) {
      case ViolationCategory.quality:
        return 'quality';
      case ViolationCategory.platformIntegrity:
        return 'platform_integrity';
      case ViolationCategory.additionalWork:
        return 'additional_work';
      case ViolationCategory.evidenceAndStatements:
        return 'evidence_and_statements';
      case ViolationCategory.privacyAndSafety:
        return 'privacy_and_safety';
      case ViolationCategory.operations:
        return 'operations';
      case ViolationCategory.paymentAndFinance:
        return 'payment_and_finance';
      case ViolationCategory.corporate:
        return 'corporate';
      case ViolationCategory.regulatedServices:
        return 'regulated_services';
      case ViolationCategory.customer:
        return 'customer';
    }
  }

  String get titleTr {
    switch (this) {
      case ViolationCategory.quality:
        return 'Kalite';
      case ViolationCategory.platformIntegrity:
        return 'Platform Bütünlüğü';
      case ViolationCategory.additionalWork:
        return 'Ek İş';
      case ViolationCategory.evidenceAndStatements:
        return 'Kanıt ve Beyanlar';
      case ViolationCategory.privacyAndSafety:
        return 'Gizlilik ve Güvenlik';
      case ViolationCategory.operations:
        return 'Operasyon';
      case ViolationCategory.paymentAndFinance:
        return 'Ödeme ve Finans';
      case ViolationCategory.corporate:
        return 'Kurumsal';
      case ViolationCategory.regulatedServices:
        return 'Düzenlemeli Hizmetler';
      case ViolationCategory.customer:
        return 'Müşteri İhlalleri';
    }
  }
}

/// Actor roles that can commit a violation type.
enum ViolationActorSide { provider, customer, team, corporate, discovery, any }

/// Canonical violation definition with policy linkage.
class ViolationTypeDefinition {
  const ViolationTypeDefinition({
    required this.id,
    required this.category,
    required this.titleTr,
    required this.summaryTr,
    required this.actorSides,
    required this.publicPolicyDocumentType,
    required this.publicPolicyClause,
    required this.workspaceAgreements,
    required this.transactionDocuments,
    required this.minSanction,
    required this.maxSanction,
    required this.requiredEvidenceTypes,
    required this.requiredReviewLevel,
    required this.temporaryProtectiveMeasuresAllowed,
    required this.remediationPossible,
    required this.appealEligible,
  });

  final String id;
  final ViolationCategory category;
  final String titleTr;
  final String summaryTr;
  final List<ViolationActorSide> actorSides;
  final String publicPolicyDocumentType;
  final String publicPolicyClause;
  final List<String> workspaceAgreements;
  final List<String> transactionDocuments;
  final SanctionLevel minSanction;
  final SanctionLevel maxSanction;
  final List<String> requiredEvidenceTypes;
  final String requiredReviewLevel;
  final bool temporaryProtectiveMeasuresAllowed;
  final bool remediationPossible;
  final bool appealEligible;

  bool get permanentRequiresHumanReview =>
      maxSanction.requiresHumanReview || maxSanction.isIrreversible;
}

/// Machine-readable Cleanza violation catalog (stable IDs).
class ViolationCatalog {
  ViolationCatalog._();

  static const trust = LegalDocumentType.trustAndSafetyPolicy;
  static const complaint = LegalDocumentType.complaintAndAppealPolicy;
  static const prohibited = LegalDocumentType.prohibitedConductPolicy;
  static const sanctions = LegalDocumentType.sanctionsPolicy;

  static ViolationTypeDefinition? byId(String id) {
    for (final v in all) {
      if (v.id == id) return v;
    }
    return null;
  }

  static List<ViolationTypeDefinition> forCategory(ViolationCategory c) =>
      all.where((v) => v.category == c).toList();

  static List<ViolationTypeDefinition> forActor(ViolationActorSide side) => all
      .where(
        (v) =>
            v.actorSides.contains(side) ||
            v.actorSides.contains(ViolationActorSide.any),
      )
      .toList();

  static List<String> get allIds => all.map((v) => v.id).toList();

  static ViolationTypeDefinition _v({
    required String id,
    required ViolationCategory category,
    required String titleTr,
    required String summaryTr,
    required List<ViolationActorSide> actors,
    SanctionLevel min = SanctionLevel.educationWarning,
    SanctionLevel max = SanctionLevel.restrictedOperations,
    String clause = 'genel_yasakli_davranis',
    List<String> agreements = const [
      LegalDocumentType.platformMembershipAgreement,
    ],
    List<String> txDocs = const [],
    List<String> evidence = const ['job_evidence', 'statement'],
    String review = 'trust_reviewer',
    bool protective = true,
    bool remediation = true,
    bool appeal = true,
  }) {
    return ViolationTypeDefinition(
      id: id,
      category: category,
      titleTr: titleTr,
      summaryTr: summaryTr,
      actorSides: actors,
      publicPolicyDocumentType: prohibited,
      publicPolicyClause: clause,
      workspaceAgreements: agreements,
      transactionDocuments: txDocs,
      minSanction: min,
      maxSanction: max,
      requiredEvidenceTypes: evidence,
      requiredReviewLevel: review,
      temporaryProtectiveMeasuresAllowed: protective,
      remediationPossible: remediation,
      appealEligible: appeal,
    );
  }

  static final List<ViolationTypeDefinition> all = [
    // —— QUALITY ——
    _v(
      id: 'defective_work',
      category: ViolationCategory.quality,
      titleTr: 'Kusurlu iş',
      summaryTr: 'Anlaşılan niteliğe aykırı veya kusurlu işçilik.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      agreements: const [LegalDocumentType.providerFrameworkAgreement],
      txDocs: const [LegalDocumentType.directServiceAgreement],
      max: SanctionLevel.mandatoryRemediation,
      clause: 'kalite_kusurlu_is',
    ),
    _v(
      id: 'incomplete_work',
      category: ViolationCategory.quality,
      titleTr: 'Eksik iş',
      summaryTr: 'Kapsamda kalan işin tamamlanmaması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.mandatoryRemediation,
      clause: 'kalite_eksik_is',
    ),
    _v(
      id: 'repeated_poor_workmanship',
      category: ViolationCategory.quality,
      titleTr: 'Tekrarlayan kötü işçilik',
      summaryTr: 'Aynı kalite sorunlarının tekrar etmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.restrictedOperations,
      clause: 'kalite_tekrarlayan',
    ),
    _v(
      id: 'required_correction_refused',
      category: ViolationCategory.quality,
      titleTr: 'Zorunlu düzeltmenin reddi',
      summaryTr: 'Gerekli düzeltme talebinin makul gerekçe olmadan reddi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'kalite_duzeltme_reddi',
    ),
    _v(
      id: 'agreed_scope_ignored',
      category: ViolationCategory.quality,
      titleTr: 'Anlaşılan kapsamın yok sayılması',
      summaryTr: 'Onaylı kapsam dışına çıkma veya kapsamı uygulamama.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      txDocs: const [
        LegalDocumentType.workOrder,
        LegalDocumentType.changeOrder,
      ],
      max: SanctionLevel.restrictedOperations,
      clause: 'kalite_kapsam',
    ),
    _v(
      id: 'unauthorized_material_substitution',
      category: ViolationCategory.quality,
      titleTr: 'Yetkisiz malzeme değişimi',
      summaryTr: 'Onaysız malzeme veya ürün değişikliği.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'kalite_malzeme',
    ),
    _v(
      id: 'work_completed_without_required_test',
      category: ViolationCategory.quality,
      titleTr: 'Zorunlu test olmadan tamamlama',
      summaryTr: 'Gerekli test/doğrulama yapılmadan işin tamamlanması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.mandatoryRemediation,
      clause: 'kalite_test',
    ),
    _v(
      id: 'customer_property_damage',
      category: ViolationCategory.quality,
      titleTr: 'Müşteri malına zarar',
      summaryTr: 'Hizmet sırasında müşteri malına zarar verilmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      evidence: const ['damage_photos', 'incident_record'],
      clause: 'kalite_zarar',
    ),

    // —— PLATFORM INTEGRITY ——
    _v(
      id: 'off_platform_solicitation',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Platform dışı teklif',
      summaryTr: 'Cleanza dışına yönlendiren teklif veya iletişim.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'platform_disi_teklif',
    ),
    _v(
      id: 'direct_payment_solicitation',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Doğrudan ödeme talebi',
      summaryTr: 'Platform dışı nakit veya doğrudan ödeme talebi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'dogrudan_odeme',
    ),
    _v(
      id: 'contact_exchange_to_bypass_platform',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Platformu baypas için iletişim paylaşımı',
      summaryTr:
          'İşlemi platform dışına taşımak amacıyla iletişim bilgisi paylaşımı.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'iletisim_baypas',
    ),
    _v(
      id: 'commission_circumvention',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Komisyon kaçırma',
      summaryTr: 'Platform ücretini veya komisyonu bilerek kaçırma girişimi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'komisyon_kacirma',
    ),
    _v(
      id: 'platform_customer_theft',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Platform müşterisini kaçırma',
      summaryTr:
          'Platform üzerinden tanışılan müşteriyi platform dışına çekme.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'musteri_kacirma',
    ),
    _v(
      id: 'fake_or_duplicate_offer',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Sahte veya mükerrer teklif',
      summaryTr: 'Gerçeğe aykırı veya yinelenen teklif oluşturma.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.temporarySuspension,
      clause: 'sahte_teklif',
    ),
    _v(
      id: 'bid_manipulation',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Teklif manipülasyonu',
      summaryTr: 'Teklif sürecini haksız şekilde etkileme.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'teklif_manipulasyon',
    ),
    _v(
      id: 'unauthorized_subcontracting',
      category: ViolationCategory.platformIntegrity,
      titleTr: 'Yetkisiz alt yüklenicilik',
      summaryTr: 'Onaysız üçüncü kişiye iş aktarma.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'alt_yuklenici',
    ),

    // —— ADDITIONAL WORK ——
    _v(
      id: 'additional_work_without_change_order',
      category: ViolationCategory.additionalWork,
      titleTr: 'Değişiklik emri olmadan ek iş',
      summaryTr: 'Onaylı değişiklik emri olmadan ek iş.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      txDocs: const [LegalDocumentType.changeOrder],
      max: SanctionLevel.restrictedOperations,
      clause: 'ek_is_emirsiz',
    ),
    _v(
      id: 'additional_work_hidden',
      category: ViolationCategory.additionalWork,
      titleTr: 'Gizlenen ek iş',
      summaryTr: 'Ek işin müşteri veya platformdan gizlenmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'ek_is_gizli',
    ),
    _v(
      id: 'unrecorded_payment_requested',
      category: ViolationCategory.additionalWork,
      titleTr: 'Kayıtsız ödeme talebi',
      summaryTr: 'Platform kaydı olmadan ek ödeme talebi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'kayitsiz_odeme',
    ),
    _v(
      id: 'additional_work_started_before_approval',
      category: ViolationCategory.additionalWork,
      titleTr: 'Onay öncesi ek işe başlama',
      summaryTr: 'Onay tamamlanmadan ek işe başlanması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.mandatoryRemediation,
      clause: 'ek_is_erken',
    ),
    _v(
      id: 'false_change_order_information',
      category: ViolationCategory.additionalWork,
      titleTr: 'Gerçeğe aykırı değişiklik emri bilgisi',
      summaryTr: 'Değişiklik emrinde yanlış veya yanıltıcı bilgi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'degisiklik_emri_yanlis',
    ),

    // —— EVIDENCE ——
    _v(
      id: 'fake_photo_or_video',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Sahte fotoğraf veya video',
      summaryTr: 'İşle ilgisi olmayan veya üretilmiş kanıt yükleme.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'sahte_kanit',
    ),
    _v(
      id: 'reused_evidence',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Yeniden kullanılan kanıt',
      summaryTr: 'Başka işe ait kanıtın bu iş için kullanılması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.temporarySuspension,
      clause: 'tekrar_kanit',
    ),
    _v(
      id: 'false_arrival_statement',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Gerçeğe aykırı varış beyanı',
      summaryTr: 'Varış durumunun yanlış bildirilmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'yanlis_varis',
    ),
    _v(
      id: 'false_location_statement',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Gerçeğe aykırı konum beyanı',
      summaryTr: 'Konum bilgisinin bilerek yanlış bildirilmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'yanlis_konum',
    ),
    _v(
      id: 'false_work_start_statement',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Gerçeğe aykırı işe başlama beyanı',
      summaryTr: 'İşe başlama anının yanlış bildirilmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'yanlis_baslama',
    ),
    _v(
      id: 'false_completion_statement',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Gerçeğe aykırı tamamlama beyanı',
      summaryTr: 'İş tamamlanmadan tamamlandı bildirimi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'yanlis_tamamlama',
    ),
    _v(
      id: 'false_document_or_credential',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Sahte belge veya yetki belgesi',
      summaryTr: 'Gerçeğe aykırı belge, sertifika veya yetki beyanı.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
      ],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      remediation: false,
      clause: 'sahte_belge',
    ),
    _v(
      id: 'misleading_discovery_report',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Yanıltıcı keşif raporu',
      summaryTr: 'Keşif raporunda yanıltıcı veya eksik kritik bilgi.',
      actors: const [ViolationActorSide.discovery, ViolationActorSide.provider],
      agreements: const [LegalDocumentType.discoveryOperatorFrameworkAgreement],
      txDocs: const [LegalDocumentType.discoveryServiceAgreement],
      max: SanctionLevel.temporarySuspension,
      clause: 'yaniltici_kesif',
    ),
    _v(
      id: 'false_customer_verbal_approval',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Gerçeğe aykırı sözlü müşteri onayı',
      summaryTr: 'Müşteri onayı olmadığı halde onay alınmış gibi beyan.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'yanlis_sozlu_onay',
    ),
    _v(
      id: 'evidence_deleted_or_altered',
      category: ViolationCategory.evidenceAndStatements,
      titleTr: 'Kanıt silme veya değiştirme',
      summaryTr: 'Denetim izini bozacak şekilde kanıt silme veya değiştirme.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'kanit_degistirme',
    ),

    // —— PRIVACY / SAFETY ——
    _v(
      id: 'customer_address_misuse',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Müşteri adresinin kötüye kullanımı',
      summaryTr: 'Adres bilgisinin iş dışı veya yetkisiz kullanımı.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.team,
        ViolationActorSide.discovery,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'adres_kotuye_kullanim',
    ),
    _v(
      id: 'customer_data_disclosure',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Müşteri verisinin ifşası',
      summaryTr: 'Kişisel verinin yetkisiz paylaşımı.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
        ViolationActorSide.discovery,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'veri_ifsa',
    ),
    _v(
      id: 'unauthorized_contact_after_job',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'İş sonrası yetkisiz iletişim',
      summaryTr:
          'İş tamamlandıktan sonra yetkisiz veya rahatsız edici iletişim.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.temporarySuspension,
      clause: 'yetkisiz_iletisim',
    ),
    _v(
      id: 'harassment',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Taciz / rahatsız etme',
      summaryTr: 'Rahatsız edici, aşağılayıcı veya taciz niteliğinde davranış.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.any,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'taciz',
    ),
    _v(
      id: 'threat',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Tehdit',
      summaryTr: 'Tehdit içeren iletişim veya davranış.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.any,
      ],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      remediation: false,
      clause: 'tehdit',
    ),
    _v(
      id: 'abusive_conduct',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Hakaret / kötü muamele',
      summaryTr: 'Hakaret, aşağılama veya kötü muamele.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.any,
      ],
      max: SanctionLevel.temporarySuspension,
      clause: 'kotu_muamele',
    ),
    _v(
      id: 'unsafe_work',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Güvensiz çalışma',
      summaryTr: 'Güvenlik kurallarına aykırı çalışma.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'guvensiz_is',
    ),
    _v(
      id: 'safety_instruction_ignored',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Güvenlik talimatının yok sayılması',
      summaryTr: 'Verilen güvenlik talimatlarına uyulmaması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.temporarySuspension,
      clause: 'guvenlik_talimat',
    ),
    _v(
      id: 'unauthorized_person_substitution',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Yetkisiz kişi değişimi',
      summaryTr: 'Atanan kişi yerine yetkisiz kişinin gelmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'kisi_degisimi',
    ),
    _v(
      id: 'unassigned_person_address_access',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Atanmamış kişinin adrese erişimi',
      summaryTr: 'Ataması olmayan kişinin adres bilgisine veya mekâna erişimi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'atanmamis_adres',
    ),
    _v(
      id: 'credential_sharing',
      category: ViolationCategory.privacyAndSafety,
      titleTr: 'Hesap / kimlik bilgisi paylaşımı',
      summaryTr: 'Hesap veya yetki kimlik bilgilerinin paylaşılması.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
      ],
      max: SanctionLevel.temporarySuspension,
      clause: 'kimlik_paylasimi',
    ),

    // —— OPERATIONS ——
    _v(
      id: 'no_show',
      category: ViolationCategory.operations,
      titleTr: 'Gelmama (no-show)',
      summaryTr: 'Onaylı randevuya gelinmemesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'no_show',
    ),
    _v(
      id: 'unjustified_excessive_lateness',
      category: ViolationCategory.operations,
      titleTr: 'Haksız aşırı gecikme',
      summaryTr: 'Makul gerekçe olmadan aşırı gecikme.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.formalRecord,
      clause: 'gecikme',
    ),
    _v(
      id: 'job_abandonment',
      category: ViolationCategory.operations,
      titleTr: 'İşi terk etme',
      summaryTr: 'Aktif işin gerekçesiz terk edilmesi.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'is_terki',
    ),
    _v(
      id: 'active_job_communication_refused',
      category: ViolationCategory.operations,
      titleTr: 'Aktif işte iletişimin reddi',
      summaryTr: 'Aktif iş sırasında gerekli iletişimin reddedilmesi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
      ],
      max: SanctionLevel.formalRecord,
      clause: 'iletisim_reddi',
    ),
    _v(
      id: 'unauthorized_cancellation',
      category: ViolationCategory.operations,
      titleTr: 'Yetkisiz iptal',
      summaryTr: 'Kurallara aykırı iptal.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
      ],
      max: SanctionLevel.restrictedOperations,
      clause: 'yetkisiz_iptal',
    ),
    _v(
      id: 'repeated_schedule_failure',
      category: ViolationCategory.operations,
      titleTr: 'Tekrarlayan planlama başarısızlığı',
      summaryTr: 'Planlama ve randevu taahhütlerinin tekrar bozulması.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.restrictedOperations,
      clause: 'planlama_basarisizlik',
    ),
    _v(
      id: 'assignment_accepted_without_capacity',
      category: ViolationCategory.operations,
      titleTr: 'Kapasite olmadan görev kabulü',
      summaryTr: 'Kapasite yokken görev veya iş kabulü.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.formalRecord,
      clause: 'kapasitesiz_kabul',
    ),
    _v(
      id: 'team_member_worked_without_assignment',
      category: ViolationCategory.operations,
      titleTr: 'Atamasız ekip üyesi çalışması',
      summaryTr: 'Kesin atama olmadan ekip üyesinin iş yapması.',
      actors: const [ViolationActorSide.team],
      agreements: const [
        LegalDocumentType.teamMemberFrameworkAgreement,
        LegalDocumentType.teamOwnerFrameworkAgreement,
      ],
      txDocs: const [LegalDocumentType.confirmedRosterAcceptance],
      max: SanctionLevel.restrictedOperations,
      clause: 'atamasiz_calisma',
    ),

    // —— PAYMENT ——
    _v(
      id: 'unauthorized_payment_collection',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Yetkisiz tahsilat',
      summaryTr: 'Platform dışı veya yetkisiz ödeme tahsilatı.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'yetkisiz_tahsilat',
    ),
    _v(
      id: 'false_refund_claim',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Gerçeğe aykırı iade talebi',
      summaryTr: 'Gerçeğe aykırı veya abartılı iade talebi.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      max: SanctionLevel.temporarySuspension,
      clause: 'yanlis_iade',
    ),
    _v(
      id: 'payment_manipulation',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Ödeme manipülasyonu',
      summaryTr: 'Ödeme durumunu veya tutarını manipüle etme girişimi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.team,
        ViolationActorSide.corporate,
      ],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'odeme_manipulasyon',
    ),
    _v(
      id: 'duplicate_payment_attempt',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Mükerrer ödeme girişimi',
      summaryTr: 'Aynı işlem için mükerrer ödeme veya tahsilat girişimi.',
      actors: const [
        ViolationActorSide.provider,
        ViolationActorSide.customer,
        ViolationActorSide.corporate,
      ],
      max: SanctionLevel.restrictedOperations,
      clause: 'mukerrer_odeme',
    ),
    _v(
      id: 'provider_payout_fraud',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Sağlayıcı ödeme (payout) dolandırıcılığı',
      summaryTr: 'Ödeme serbest bırakma sürecinde hile.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      remediation: false,
      clause: 'payout_fraud',
    ),
    _v(
      id: 'unauthorized_discount_or_fee',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Yetkisiz indirim veya ücret',
      summaryTr: 'Platform kurallarına aykırı indirim veya ek ücret.',
      actors: const [ViolationActorSide.provider, ViolationActorSide.team],
      max: SanctionLevel.formalRecord,
      clause: 'yetkisiz_ucret',
    ),
    _v(
      id: 'corporate_budget_misuse',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Kurumsal bütçe kötüye kullanımı',
      summaryTr: 'Kurumsal bütçe limitlerinin kötüye kullanımı.',
      actors: const [ViolationActorSide.corporate],
      agreements: const [LegalDocumentType.corporateCustomerAgreement],
      max: SanctionLevel.temporarySuspension,
      clause: 'kurumsal_butce',
    ),
    _v(
      id: 'corporate_approval_circumvention',
      category: ViolationCategory.paymentAndFinance,
      titleTr: 'Kurumsal onayın baypas edilmesi',
      summaryTr: 'Gerekli kurumsal onay süreçlerinin atlanması.',
      actors: const [ViolationActorSide.corporate],
      agreements: const [
        LegalDocumentType.corporateCustomerAgreement,
        LegalDocumentType.corporateAuthorizedUserAgreement,
      ],
      txDocs: const [LegalDocumentType.corporateApprovalRecord],
      max: SanctionLevel.temporarySuspension,
      clause: 'kurumsal_onay_baypas',
    ),

    // —— CORPORATE ——
    _v(
      id: 'cross_organization_data_access',
      category: ViolationCategory.corporate,
      titleTr: 'Kurumlar arası yetkisiz veri erişimi',
      summaryTr: 'Başka kuruluşa ait verilere yetkisiz erişim.',
      actors: const [ViolationActorSide.corporate],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'kurum_veri_erisim',
    ),
    _v(
      id: 'unauthorized_request_creation',
      category: ViolationCategory.corporate,
      titleTr: 'Yetkisiz talep oluşturma',
      summaryTr: 'Yetkisi olmayan kullanıcının kurumsal talep oluşturması.',
      actors: const [ViolationActorSide.corporate],
      max: SanctionLevel.restrictedOperations,
      clause: 'yetkisiz_talep',
    ),
    _v(
      id: 'unauthorized_approval',
      category: ViolationCategory.corporate,
      titleTr: 'Yetkisiz onay',
      summaryTr: 'Yetkisi olmadan kurumsal onay verme.',
      actors: const [ViolationActorSide.corporate],
      max: SanctionLevel.temporarySuspension,
      clause: 'yetkisiz_onay',
    ),
    _v(
      id: 'budget_limit_circumvention',
      category: ViolationCategory.corporate,
      titleTr: 'Bütçe limitinin aşılması / baypas',
      summaryTr: 'Bütçe limitlerini aşma veya baypas etme.',
      actors: const [ViolationActorSide.corporate],
      max: SanctionLevel.restrictedOperations,
      clause: 'butce_limit',
    ),
    _v(
      id: 'organization_document_misuse',
      category: ViolationCategory.corporate,
      titleTr: 'Kurum belgelerinin kötüye kullanımı',
      summaryTr: 'Kurumsal belgelerin yetkisiz veya yanıltıcı kullanımı.',
      actors: const [ViolationActorSide.corporate],
      max: SanctionLevel.temporarySuspension,
      clause: 'kurum_belge',
    ),
    _v(
      id: 'branch_or_location_access_misuse',
      category: ViolationCategory.corporate,
      titleTr: 'Şube / lokasyon erişiminin kötüye kullanımı',
      summaryTr: 'Yetkisiz şube veya lokasyon erişimi.',
      actors: const [ViolationActorSide.corporate],
      max: SanctionLevel.restrictedOperations,
      clause: 'sube_erisim',
    ),

    // —— REGULATED ——
    _v(
      id: 'expired_pest_control_authorization',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Süresi dolmuş ilaçlama yetkisi',
      summaryTr: 'Geçerliliği bitmiş yetki ile ilaçlama hizmeti.',
      actors: const [ViolationActorSide.provider],
      agreements: const [LegalDocumentType.pestProviderAgreement],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.temporarySuspension,
      clause: 'ilaclama_suresi_dolmus',
    ),
    _v(
      id: 'fake_pest_control_authorization',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Sahte ilaçlama yetkisi',
      summaryTr: 'Gerçeğe aykırı ilaçlama yetki belgesi.',
      actors: const [ViolationActorSide.provider],
      min: SanctionLevel.temporarySuspension,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      remediation: false,
      clause: 'sahte_ilaclama_yetkisi',
    ),
    _v(
      id: 'unauthorized_biocidal_product',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Yetkisiz biyosidal ürün',
      summaryTr: 'Yetkisiz veya yasaklı biyosidal ürün kullanımı.',
      actors: const [ViolationActorSide.provider],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'yetkisiz_biyosidal',
    ),
    _v(
      id: 'false_pest_control_report',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Gerçeğe aykırı ilaçlama raporu',
      summaryTr: 'İlaçlama raporunda gerçeğe aykırı bilgi.',
      actors: const [ViolationActorSide.provider],
      txDocs: const [LegalDocumentType.pestApplicationReport],
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'yanlis_ilaclama_raporu',
    ),
    _v(
      id: 'unsafe_reentry_instruction',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Güvensiz yeniden giriş talimatı',
      summaryTr: 'Güvenli yeniden giriş sürelerinin yanlış bildirilmesi.',
      actors: const [ViolationActorSide.provider],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'guvensiz_yeniden_giris',
    ),
    _v(
      id: 'unauthorized_periodic_inspection',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Yetkisiz periyodik muayene',
      summaryTr: 'Yetki olmadan resmi periyodik muayene sunma.',
      actors: const [ViolationActorSide.provider],
      min: SanctionLevel.restrictedOperations,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'yetkisiz_periyodik',
    ),
    _v(
      id: 'preventive_maintenance_presented_as_official_inspection',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Bakımın resmi muayene gibi sunulması',
      summaryTr: 'Önleyici bakımın resmi muayene olarak sunulması.',
      actors: const [ViolationActorSide.provider],
      txDocs: const [
        LegalDocumentType.periodicVisitReport,
        LegalDocumentType.periodicOfficialInspectionReport,
      ],
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      clause: 'bakim_resmi_gibi',
    ),
    _v(
      id: 'false_official_report',
      category: ViolationCategory.regulatedServices,
      titleTr: 'Gerçeğe aykırı resmi rapor',
      summaryTr: 'Resmi nitelikli raporda gerçeğe aykırı bilgi.',
      actors: const [ViolationActorSide.provider],
      min: SanctionLevel.temporarySuspension,
      max: SanctionLevel.permanentRemoval,
      review: 'legal_compliance',
      remediation: false,
      clause: 'yanlis_resmi_rapor',
    ),

    // —— CUSTOMER ——
    _v(
      id: 'false_request_information',
      category: ViolationCategory.customer,
      titleTr: 'Gerçeğe aykırı talep bilgisi',
      summaryTr: 'Hizmet talebinde bilerek yanlış bilgi verme.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      max: SanctionLevel.restrictedOperations,
      clause: 'yanlis_talep',
    ),
    _v(
      id: 'unsafe_work_environment',
      category: ViolationCategory.customer,
      titleTr: 'Güvensiz çalışma ortamı',
      summaryTr: 'Bilinen güvensiz ortamın bildirilmemesi veya düzeltilmemesi.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      max: SanctionLevel.formalRecord,
      clause: 'guvensiz_ortam',
    ),
    _v(
      id: 'provider_harassment',
      category: ViolationCategory.customer,
      titleTr: 'Sağlayıcıya taciz',
      summaryTr: 'Müşteri tarafından sağlayıcıya taciz veya kötü muamele.',
      actors: const [ViolationActorSide.customer],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'saglayiciya_taciz',
    ),
    _v(
      id: 'address_misuse',
      category: ViolationCategory.customer,
      titleTr: 'Adres bilgisinin kötüye kullanımı (müşteri)',
      summaryTr: 'Adres veya erişim bilgilerinin yanıltıcı kullanımı.',
      actors: const [ViolationActorSide.customer],
      max: SanctionLevel.restrictedOperations,
      clause: 'musteri_adres',
    ),
    _v(
      id: 'payment_circumvention',
      category: ViolationCategory.customer,
      titleTr: 'Ödeme baypası (müşteri)',
      summaryTr: 'Platform ödeme sürecini baypas etme girişimi.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'musteri_odeme_baypas',
    ),
    _v(
      id: 'fraudulent_refund_request',
      category: ViolationCategory.customer,
      titleTr: 'Hileli iade talebi',
      summaryTr: 'Hileli veya kötü niyetli iade talebi.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.permanentRemoval,
      review: 'senior_trust_reviewer',
      clause: 'hileli_iade',
    ),
    _v(
      id: 'refusing_access_after_confirmed_appointment',
      category: ViolationCategory.customer,
      titleTr: 'Onaylı randevu sonrası erişim reddi',
      summaryTr: 'Onaylı randevuda mekâna erişimin haksız reddi.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      max: SanctionLevel.formalRecord,
      clause: 'erisim_reddi',
    ),
    _v(
      id: 'false_damage_claim',
      category: ViolationCategory.customer,
      titleTr: 'Gerçeğe aykırı zarar iddiası',
      summaryTr: 'Gerçeğe aykırı hasar veya zarar iddiası.',
      actors: const [ViolationActorSide.customer],
      max: SanctionLevel.temporarySuspension,
      clause: 'yanlis_zarar_iddiasi',
    ),
    _v(
      id: 'unauthorized_scope_expansion',
      category: ViolationCategory.customer,
      titleTr: 'Yetkisiz kapsam genişletme (müşteri)',
      summaryTr: 'Onaysız kapsam genişletme talebi veya dayatması.',
      actors: const [ViolationActorSide.customer, ViolationActorSide.corporate],
      max: SanctionLevel.formalRecord,
      clause: 'musteri_kapsam',
    ),
    _v(
      id: 'OTP_misuse',
      category: ViolationCategory.customer,
      titleTr: 'OTP kötüye kullanımı',
      summaryTr: 'OTP’nin kapsamı dışında veya hileli kullanımı.',
      actors: const [ViolationActorSide.customer],
      txDocs: const [LegalDocumentType.otpAcceptanceRecord],
      min: SanctionLevel.formalRecord,
      max: SanctionLevel.temporarySuspension,
      clause: 'otp_kotuye',
    ),
  ];
}
