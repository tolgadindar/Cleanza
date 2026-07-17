import 'legal_document_models.dart';
import 'legal_document_types.dart';

/// Seed / catalog of legal templates.
///
/// WARNING: Sample placeholder clauses are NOT attorney-approved.
/// Only [LegalReviewStatus.approvedForProduction] may be used for real users.
/// Test flows may use [LegalReviewStatus.approvedForTest].
class LegalTemplateCatalog {
  LegalTemplateCatalog._();

  static const attorneyReviewBanner =
      'Bu metin hukukçu incelemesinden geçmemiştir. '
      'Gerçek kullanıcı işlemlerinde yayınlanamaz.';

  static List<LegalTemplateDefinition> approvedForTestTemplates() {
    return [
      _constitution(),
      _public(
        LegalDocumentType.termsOfUse,
        'Kullanım Koşulları',
        'Platform kullanım koşulları ve hesap kuralları.',
      ),
      _public(
        LegalDocumentType.prohibitedConductPolicy,
        'Yasaklı Davranış Politikası',
        'Yasaklı davranışlar, kanıt ilkeleri ve rol bazlı yükümlülükler.',
      ),
      _public(
        LegalDocumentType.sanctionsPolicy,
        'Yaptırım Politikası',
        'Yaptırım seviyeleri, düzeltme, itiraz ve insan incelemesi kuralları.',
      ),
      _public(
        LegalDocumentType.trustAndSafetyPolicy,
        'Güven ve Güvenlik İlkeleri',
        'Platform güvenliği ve yaptırımlar.',
      ),
      _public(
        LegalDocumentType.projectWorkingPrinciples,
        'Hizmet ve Proje Çalışma İlkeleri',
        'Proje sırası, bağımlılıklar ve kapsam kuralları.',
      ),
      _public(
        LegalDocumentType.providerAuthorizationPrinciples,
        'Usta Yetkilendirme İlkeleri',
        'Yetki, rozet ve acil müdahale kuralları.',
      ),
      _public(
        LegalDocumentType.teamWorkingPrinciples,
        'Ekip Çalışma İlkeleri',
        'Ekip üyeliği, kadro ve görev kabul kuralları.',
      ),
      _public(
        LegalDocumentType.complaintAndAppealPolicy,
        'Şikâyet ve İtiraz Politikası',
        'Şikâyet, itiraz ve uyuşmazlık yolları.',
      ),
      _public(
        LegalDocumentType.privacyPolicy,
        'Gizlilik Politikası',
        'Kişisel verilerin işlenmesi hakkında bilgilendirme.',
      ),
      _public(
        LegalDocumentType.cookiePolicy,
        'Çerez Politikası',
        'Çerez ve benzeri teknolojiler.',
      ),
      _public(
        LegalDocumentType.cancellationAndRefundPolicy,
        'İptal ve İade Politikası',
        'İptal, iade ve ücretlendirme koşulları.',
      ),
      _agreement(
        id: 'tpl_platform_membership_v1',
        type: LegalDocumentType.platformMembershipAgreement,
        title: 'Platform Üyelik Sözleşmesi',
        parties: const ['user'],
        fields: const ['user.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_customer_framework_v1',
        type: LegalDocumentType.customerFrameworkAgreement,
        title: 'Müşteri Çerçeve Sözleşmesi',
        parties: const ['customer'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_provider_framework_v1',
        type: LegalDocumentType.providerFrameworkAgreement,
        title: 'Usta Çerçeve Sözleşmesi',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_provider_confidentiality_v1',
        type: LegalDocumentType.providerConfidentialityAndAddressObligations,
        title: 'Usta Gizlilik ve Adres Yükümlülükleri',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_discovery_operator_framework_v1',
        type: LegalDocumentType.discoveryOperatorFrameworkAgreement,
        title: 'Keşif Operatörü Çerçeve Sözleşmesi',
        parties: const ['discovery_operator'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_discovery_report_v1',
        type: LegalDocumentType.discoveryReport,
        title: 'Keşif Raporu Belgesi',
        parties: const ['discovery_operator', 'customer'],
        fields: const [
          'provider.fullName',
          'customer.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_team_owner_framework_v1',
        type: LegalDocumentType.teamOwnerFrameworkAgreement,
        title: 'Ekip Sahibi Çerçeve Sözleşmesi',
        parties: const ['team_owner'],
        fields: const ['team.legalPartyName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_team_member_framework_v1',
        type: LegalDocumentType.teamMemberFrameworkAgreement,
        title: 'Ekip Üyesi Çerçeve Sözleşmesi',
        parties: const ['team_member'],
        fields: const [
          'provider.fullName',
          'team.legalPartyName',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_multi_team_membership_v1',
        type: LegalDocumentType.multiTeamMembershipAgreement,
        title: 'Çoklu Ekip Üyeliği Sözleşmesi',
        parties: const ['team_member'],
        fields: const [
          'provider.fullName',
          'team.legalPartyName',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_team_offer_record_v1',
        type: LegalDocumentType.teamOfferRecord,
        title: 'Ekip Teklif Kaydı',
        parties: const ['team_leader', 'team_owner'],
        fields: const [
          'team.legalPartyName',
          'offer.customerTotal',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_team_assignment_record_v1',
        type: LegalDocumentType.teamAssignmentRecord,
        title: 'Ekip Görev Atama Kaydı',
        parties: const ['team_member', 'team_leader'],
        fields: const [
          'provider.fullName',
          'team.legalPartyName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_team_leader_quality_v1',
        type: LegalDocumentType.teamLeaderQualityReview,
        title: 'Ekip Lideri Kalite İncelemesi',
        parties: const ['team_leader'],
        fields: const [
          'provider.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_customer_verbal_approval_v1',
        type: LegalDocumentType.customerVerbalApprovalAttestation,
        title: 'Müşteri Sözlü Onay Tutanağı',
        parties: const ['team_leader', 'customer'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_kvkk_notice_v1',
        type: LegalDocumentType.kvkkInformationNotice,
        title: 'KVKK Aydınlatma Metni',
        parties: const ['user'],
        fields: const ['user.fullName', 'contractDate'],
        mustDisplayBeforePayment: false,
      ),
      _agreement(
        id: 'tpl_optional_explicit_consent_v1',
        type: LegalDocumentType.optionalExplicitConsent,
        title: 'Açık Rıza (İsteğe Bağlı)',
        parties: const ['user'],
        fields: const ['user.fullName', 'consentPurpose', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_commercial_comm_v1',
        type: LegalDocumentType.commercialCommunicationConsent,
        title: 'Ticari İleti İzni',
        parties: const ['user'],
        fields: const ['user.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_discovery_agreement_v1',
        type: LegalDocumentType.discoveryServiceAgreement,
        title: 'Keşif Hizmet Sözleşmesi',
        parties: const ['customer', 'discovery_operator'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'project.projectId',
          'offer.customerTotal',
          'estimatedDuration',
          'contractDate',
        ],
        mustDisplayBeforePayment: true,
      ),
      _agreement(
        id: 'tpl_direct_service_v1',
        type: LegalDocumentType.directServiceAgreement,
        title: 'Doğrudan Hizmet Sözleşmesi',
        parties: const ['customer', 'provider'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'workPackage.title',
          'offer.customerTotal',
          'materialResponsibility',
          'estimatedDuration',
          'contractDate',
        ],
        mustDisplayBeforePayment: true,
      ),
      _agreement(
        id: 'tpl_work_package_v1',
        type: LegalDocumentType.workPackageServiceAgreement,
        title: 'İş Paketi Hizmet Sözleşmesi',
        parties: const ['customer', 'provider'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'project.projectId',
          'workPackage.title',
          'offer.customerTotal',
          'materialResponsibility',
          'estimatedDuration',
          'contractDate',
        ],
        mustDisplayBeforePayment: true,
      ),
      _agreement(
        id: 'tpl_team_project_v1',
        type: LegalDocumentType.teamProjectAgreement,
        title: 'Ekip Proje Sözleşmesi',
        parties: const ['customer', 'team_owner'],
        fields: const [
          'customer.fullName',
          'team.legalPartyName',
          'project.projectId',
          'offer.customerTotal',
          'materialResponsibility',
          'estimatedDuration',
          'contractDate',
        ],
        mustDisplayBeforePayment: true,
      ),
      _agreement(
        id: 'tpl_early_performance_v1',
        type: LegalDocumentType.earlyPerformanceRequest,
        title: 'Erken İfa Talebi',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'project.projectId',
          'requestedStartDate',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_change_order_v1',
        type: LegalDocumentType.changeOrder,
        title: 'Değişiklik Emri',
        parties: const ['customer', 'provider'],
        fields: const [
          'project.projectId',
          'workPackage.title',
          'oldPrice',
          'newPrice',
          'changeReason',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_roster_acceptance_v1',
        type: LegalDocumentType.confirmedRosterAcceptance,
        title: 'Kesin Kadro Kabulü',
        parties: const ['team_member'],
        fields: const [
          'provider.fullName',
          'team.legalPartyName',
          'project.projectId',
          'workPackage.title',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_otp_acceptance_v1',
        type: LegalDocumentType.otpAcceptanceRecord,
        title: 'OTP Kabul Kaydı',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'project.projectId',
          'workPackage.title',
          'otpTransactionId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_final_delivery_v1',
        type: LegalDocumentType.finalDeliveryRecord,
        title: 'Final Teslim Belgesi',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'project.projectId',
          'offer.customerTotal',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_service_request_summary_v1',
        type: LegalDocumentType.serviceRequestSummary,
        title: 'Hizmet Talebi Özeti',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'workPackage.title',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_offer_record_v1',
        type: LegalDocumentType.offerRecord,
        title: 'Teklif Kaydı',
        parties: const ['provider'],
        fields: const [
          'provider.fullName',
          'offer.customerTotal',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_accepted_offer_record_v1',
        type: LegalDocumentType.acceptedOfferRecord,
        title: 'Kabul Edilen Teklif Kaydı',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'offer.customerTotal',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_payment_terms_v1',
        type: LegalDocumentType.paymentTerms,
        title: 'Ödeme Koşulları',
        parties: const ['customer'],
        fields: const [
          'customer.fullName',
          'offer.customerTotal',
          'contractDate',
        ],
        mustDisplayBeforePayment: true,
      ),
      _agreement(
        id: 'tpl_work_order_v1',
        type: LegalDocumentType.workOrder,
        title: 'İş Emri / İş Paketi Kapsamı',
        parties: const ['customer', 'provider'],
        fields: const [
          'customer.fullName',
          'provider.fullName',
          'workPackage.title',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_corporate_customer_v1',
        type: LegalDocumentType.corporateCustomerAgreement,
        title: 'Kurumsal Müşteri Sözleşmesi',
        parties: const ['corporate_requester'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_corporate_authorized_user_v1',
        type: LegalDocumentType.corporateAuthorizedUserAgreement,
        title: 'Kurumsal Yetkili Kullanıcı Sözleşmesi',
        parties: const ['corporate_requester'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_corporate_approval_record_v1',
        type: LegalDocumentType.corporateApprovalRecord,
        title: 'Kurumsal Onay Kaydı',
        parties: const ['corporate_requester'],
        fields: const [
          'customer.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_corporate_recurring_plan_v1',
        type: LegalDocumentType.corporateRecurringPlan,
        title: 'Kurumsal Periyodik Plan',
        parties: const ['corporate_requester'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_pest_provider_v1',
        type: LegalDocumentType.pestProviderAgreement,
        title: 'Haşere Kontrolü Sağlayıcı Sözleşmesi',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_periodic_control_specialist_v1',
        type: LegalDocumentType.periodicControlSpecialistAgreement,
        title: 'Yetkili Periyodik Kontrol Uzmanı Sözleşmesi',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_pest_customer_safety_v1',
        type: LegalDocumentType.pestCustomerSafetyNotice,
        title: 'Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi',
        parties: const ['customer'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_pest_application_report_v1',
        type: LegalDocumentType.pestApplicationReport,
        title: 'Haşere Uygulama Raporu',
        parties: const ['provider'],
        fields: const [
          'provider.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_periodic_maintenance_plan_v1',
        type: LegalDocumentType.periodicMaintenancePlan,
        title: 'Periyodik Bakım Planı',
        parties: const ['customer'],
        fields: const ['customer.fullName', 'contractDate'],
      ),
      _agreement(
        id: 'tpl_periodic_visit_report_v1',
        type: LegalDocumentType.periodicVisitReport,
        title: 'Periyodik Ziyaret Raporu',
        parties: const ['provider'],
        fields: const [
          'provider.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
      _agreement(
        id: 'tpl_periodic_official_inspection_v1',
        type: LegalDocumentType.periodicOfficialInspectionReport,
        title: 'Periyodik Resmi Muayene Raporu',
        parties: const ['provider'],
        fields: const [
          'provider.fullName',
          'project.projectId',
          'contractDate',
        ],
      ),
    ];
  }

  static LegalTemplateDefinition? byDocumentType(String documentType) {
    for (final t in approvedForTestTemplates()) {
      if (t.documentType == documentType) return t;
    }
    return null;
  }

  static LegalTemplateDefinition _constitution() {
    final articles =
        '''
# Cleanza Anayasası (v1.0 — test taslağı)

$attorneyReviewBanner

1. Kapsam belirlenmeden iş başlamaz.
2. Herkes yalnızca yetkili olduğu işi yapar.
3. İşler doğru sırada ve bağımlılıklara göre yapılır.
4. Moloz tahliyesi ve inşaat sonrası temizlik ayrı işlerdir.
5. Fiyat, kapsam ve sorumluluklar gizlenmez.
6. Platform dışı anlaşma ve delil sistemini devre dışı bırakma yasaktır.
7. Gerekli işlerde dijital kanıt zorunludur.
8. Kapsam, fiyat, süre ve malzeme değişiklikleri ayrı onay gerektirir.
9. OTP yalnızca tanımlı teslim/kabul olayını kanıtlar.
10. Keşif operatörü tarafsız olmalıdır.
11. Ekip üyeliği otomatik görev kabulü değildir.
12. Çakışan görev ve habersiz görevlendirme yasaktır.
13. Acil müdahalenin geçici veya kalıcı niteliği açıklanmalıdır.
14. Kişisel veriler amaçla sınırlı işlenir.
15. Güvenlik ticari kazançtan önce gelir.
16. Yaptırımlar gerekçeli, ölçülü ve itiraza açık olmalıdır.
17. Müşteri, sağlayıcı ve ekip yalnızca açıkça kabul ettikleri kapsamdan sorumludur.
18. Değiştirilen anlaşmalar geçmişe etkili olarak değiştirilemez.

Bu belge işlem sözleşmelerinin yerine geçmez; operasyonel ilkeleri açıklar.
''';
    return LegalTemplateDefinition(
      templateId: 'tpl_cleanza_constitution_v1',
      documentType: LegalDocumentType.cleanzaConstitution,
      title: 'Cleanza Anayasası',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForTest,
      contentTemplate: articles,
      summaryTemplate:
          'Cleanza’nın 18 operasyonel ilkesi. İşlem sözleşmelerinin yerine geçmez.',
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public', 'customer', 'provider', 'team', 'admin'],
      isTestTemplate: true,
    );
  }

  static LegalTemplateDefinition _public(
    String type,
    String title,
    String summary,
  ) {
    return LegalTemplateDefinition(
      templateId: 'tpl_${type}_v1',
      documentType: type,
      title: title,
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForTest,
      contentTemplate:
          '''
# $title

$attorneyReviewBanner

$summary

Bu metin test amaçlı yer tutucu içeriktir. Üretim kullanımı için hukukçu onayı gerekir.
''',
      summaryTemplate: summary,
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public'],
      isTestTemplate: true,
    );
  }

  static LegalTemplateDefinition _agreement({
    required String id,
    required String type,
    required String title,
    required List<String> parties,
    required List<String> fields,
    bool mustDisplayBeforePayment = false,
  }) {
    final fieldLines = fields.map((f) => '- {{$f}}').join('\n');
    final discoveryExtra =
        type == LegalDocumentType.discoveryServiceAgreement ||
            type == LegalDocumentType.discoveryOperatorFrameworkAgreement
        ? '''

## Keşif Operatörü Yükümlülükleri
- Adres gizliliği: Tam adres yalnızca atanan keşif görevi için ve sözleşme kabulünden sonra kullanılır; üçüncü kişilere açıklanmaz.
- Müşteri verisi gizliliği: Kişisel veriler yalnızca keşif amacıyla işlenir.
- Tarafsızlık ve çıkar çatışması: Keşif operatörü tarafsızdır; sonraki uygulama işinde taraf olamaz.
- Keşif raporu doğruluk beyanı: Rapor ve deliller gerçeğe uygun sunulur.
- Delil yükümlülükleri: Fotoğraf, ölçü ve notlar göreve uygun şekilde kaydedilir.
- Kapsam ve sınırlar: Keşif kapsam dışı iş önermez; fiyat/taahhüt oluşturmaz.
- Yasak davranışlar ve yaptırımlar: Platform yasak davranış politikası ve yaptırım politikası geçerlidir.
- İtiraz: Şikâyet ve itiraz politikası uyarınca itiraz hakkı saklıdır.
'''
        : '';
    return LegalTemplateDefinition(
      templateId: id,
      documentType: type,
      title: title,
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForTest,
      contentTemplate:
          '''
# $title

$attorneyReviewBanner

**Taraflar:** ${parties.join(', ')}
**Tarih:** {{contractDate}}

## Özet
Bu belge, Cleanza platformunda ilgili işlem için test amaçlı oluşturulan yer tutucu sözleşmedir.
Üretim kullanımı için hukukçu onayı zorunludur.

## Veri Alanları
$fieldLines
$discoveryExtra
## OTP kapsamı
OTP yalnızca tanımlı teslim/kabul olayını kanıtlar; tüm yasal haklardan feragat anlamına gelmez.

## Değişiklik
Kapsam, fiyat, süre veya malzeme değişiklikleri ayrı değişiklik emri ve onay gerektirir.
''',
      summaryTemplate:
          '$title — özet: taraflar ve bedel {{offer.customerTotal}} / tarih {{contractDate}}.',
      requiredDataFields: fields,
      requiredAcceptanceParties: parties,
      mustDisplayBeforePayment: mustDisplayBeforePayment,
      isTestTemplate: true,
    );
  }
}
