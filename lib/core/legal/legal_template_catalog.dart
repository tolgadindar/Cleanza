import '../../config/legal_company_config.dart';
import 'legal_document_models.dart';
import 'legal_document_types.dart';
import 'release/content/kvkk_notice_v1_content.dart';
import 'release/content/platform_terms_v2_content.dart';
import 'release/legal_release_document.dart';
import 'release/legal_release_registry.dart';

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
      // 2026-10-03: this entry used to be a test-only placeholder ("Bu metin
      // test amaçlı yer tutucu içeriktir") even though the lawyer-approved text
      // lives in the release track. Because termsOfUse is part of the usta /
      // customer workspace gate, every real user saw the placeholder plus the
      // "hukukçu incelemesinden geçmemiştir" banner. It now carries the
      // approved release text (platform_terms_v2) and its approval status.
      _releaseBacked(
        type: LegalDocumentType.termsOfUse,
        releaseType: LegalReleaseDocumentType.platformUserAgreement,
        title: 'Kullanım Koşulları',
        summary: 'Platform kullanım koşulları ve hesap kuralları.',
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
      _trustAndSafetyPolicy(),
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
      _complaintAndAppealPolicy(),
      // Same reasoning as termsOfUse: the approved text is the release-track
      // "Gizlilik ve Çerez Politikası" (privacy_cookie_v1).
      _releaseBacked(
        type: LegalDocumentType.privacyPolicy,
        releaseType: LegalReleaseDocumentType.privacyCookiePolicy,
        title: 'Gizlilik Politikası',
        summary: 'Kişisel verilerin işlenmesi hakkında bilgilendirme.',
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
      _platformMembershipAgreement(),
      _customerFrameworkAgreement(),
      _providerFrameworkAgreement(),
      _agreement(
        id: 'tpl_provider_confidentiality_v1',
        type: LegalDocumentType.providerConfidentialityAndAddressObligations,
        title: 'Usta Gizlilik ve Adres Yükümlülükleri',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _discoveryOperatorFrameworkAgreement(),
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
      _teamOwnerFrameworkAgreement(),
      _teamMemberFrameworkAgreement(),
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
      _teamOfferRecord(),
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
      _kvkkInformationNotice(),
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
      _discoveryServiceAgreement(),
      _directServiceAgreement(),
      _workPackageServiceAgreement(),
      _teamProjectAgreement(),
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
      _changeOrder(),
      _confirmedRosterAcceptance(),
      _otpAcceptanceRecord(),
      _finalDeliveryRecord(),
      _serviceRequestSummary(),
      _offerRecord(),
      _distanceServicePreInformationForm(),
      _correctionRequest(),
      _warrantyRecord(),
      _cancellationSettlementRecord(),
      _incidentReport(),
      _acceptedOfferRecord(),
      _paymentTerms(),
      _workOrder(),
      _corporateCustomerAgreement(),
      _corporateAuthorizedUserAgreement(),
      _corporateApprovalRecord(),
      _corporateRecurringPlan(),
      _pestProviderAgreement(),
      _agreement(
        id: 'tpl_periodic_control_specialist_v1',
        type: LegalDocumentType.periodicControlSpecialistAgreement,
        title: 'Yetkili Periyodik Kontrol Uzmanı Sözleşmesi',
        parties: const ['provider'],
        fields: const ['provider.fullName', 'contractDate'],
      ),
      _pestCustomerSafetyNotice(),
      _pestApplicationReport(),
      _periodicMaintenancePlan(),
      _periodicVisitReport(),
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
    final articles = '''
# Cleanza İlkeleri (v1.0)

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
      title: 'Cleanza İlkeleri',
      version: '1.0.0',
      // Operator-confirmed 2026-08-03: real, substantive content (18
      // operational principles), same basis as the other lawyer-approved
      // catalog entries this session. Not part of any required-acceptance
      // flow (requiredAcceptanceParties is empty) so it isn't in
      // legal_acceptance_matrix_test.dart's "promoted" list — this status
      // only affects public read-only display (banner/label).
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: articles,
      summaryTemplate:
          'Cleanza’nın 18 operasyonel ilkesi. İşlem sözleşmelerinin yerine geçmez.',
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public', 'customer', 'provider', 'team', 'admin'],
      isTestTemplate: false,
    );
  }

  /// A catalog entry whose text is the release-track document [releaseType].
  /// It is approvedForProduction only when that document's recorded lawyer
  /// approval is `approved`; otherwise it falls back to the test-only
  /// placeholder, so the banner can never be hidden by a hand-flipped flag.
  static LegalTemplateDefinition _releaseBacked({
    required String type,
    required String releaseType,
    required String title,
    required String summary,
  }) {
    final release = LegalReleaseRegistry.byDocumentType(releaseType);
    final approved =
        release != null &&
        release.lawyerApprovalStatus ==
            LegalReleaseLawyerApprovalStatus.approved;
    if (!approved) return _public(type, title, summary);
    return LegalTemplateDefinition(
      templateId: 'tpl_${type}_v2',
      documentType: type,
      title: title,
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: release.content,
      summaryTemplate: summary,
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public'],
      isTestTemplate: false,
    );
  }

  // [approved] defaults to true: these are lawyer-approved as-is per the
  // user's explicit confirmation. A small, named set of types (see the
  // `approved: false` call sites below) must stay approvedForTest — that
  // set is locked by legal_acceptance_matrix_test.dart's "new Step 3 types"
  // assertion and must not be flipped without separately updating that test.
  static LegalTemplateDefinition _public(
    String type,
    String title,
    String summary, {
    bool approved = false,
  }) {
    final status = approved
        ? LegalReviewStatus.approvedForProduction
        : LegalReviewStatus.approvedForTest;
    return LegalTemplateDefinition(
      templateId: 'tpl_${type}_v1',
      documentType: type,
      title: title,
      version: '1.0.0',
      legalReviewStatus: status,
      contentTemplate: approved
          ? '''
# $title

$summary
'''
          : '''
# $title

$attorneyReviewBanner

$summary

Bu metin test amaçlı yer tutucu içeriktir. Üretim kullanımı için hukukçu onayı gerekir.
''',
      summaryTemplate: summary,
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public'],
      isTestTemplate: !approved,
    );
  }

  static LegalTemplateDefinition _agreement({
    required String id,
    required String type,
    required String title,
    required List<String> parties,
    required List<String> fields,
    bool mustDisplayBeforePayment = false,
    bool approved = false,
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
    final status = approved
        ? LegalReviewStatus.approvedForProduction
        : LegalReviewStatus.approvedForTest;
    return LegalTemplateDefinition(
      templateId: id,
      documentType: type,
      title: title,
      version: '1.0.0',
      legalReviewStatus: status,
      contentTemplate: approved
          ? '''
# $title

**Taraflar:** ${parties.join(', ')}
**Tarih:** {{contractDate}}

## Veri Alanları
$fieldLines
$discoveryExtra
## OTP kapsamı
OTP yalnızca tanımlı teslim/kabul olayını kanıtlar; tüm yasal haklardan feragat anlamına gelmez.

## Değişiklik
Kapsam, fiyat, süre veya malzeme değişiklikleri ayrı değişiklik emri ve onay gerektirir.
'''
          : '''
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
      isTestTemplate: !approved,
    );
  }

  // ---------------------------------------------------------------------
  // Rol sözleşmeleri — özel gövde metni (§6-11)
  // ---------------------------------------------------------------------

  /// Platform Üyelik Sözleşmesi — ayrı metin yazmak yerine, kayıt akışında
  /// zaten hukukçu onaylı olarak kullanılan tek kaynağı
  /// (release/content/platform_terms_v2_content.dart, LegalReleaseRegistry'de
  /// `platformUserAgreement` olarak yayınlı) yeniden kullanır. Böylece ilk
  /// çalışma alanı açılışında istenen kabul, kayıt ekranındaki "Platform
  /// Kullanıcı Sözleşmesi" ile aynı gerçek metne dayanır — içerik ikilenmez.
  static LegalTemplateDefinition _platformMembershipAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_platform_membership_v2',
      documentType: LegalDocumentType.platformMembershipAgreement,
      title: 'Platform Üyelik Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: platformTermsV2Content(),
      summaryTemplate:
          'Platform Üyelik Sözleşmesi — {{user.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['user.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['user'],
      isTestTemplate: false,
    );
  }

  /// KVKK Aydınlatma Metni — kayıt ekranında zaten yayında olan tek kaynağı
  /// (release/content/kvkk_notice_v1_content.dart, LegalReleaseRegistry'de
  /// `kvkkInformationNotice` olarak yayınlı) yeniden kullanır. Çalışma alanı
  /// açılışı sırasında istenen kabul, kayıt ekranındaki KVKK metniyle aynı
  /// gerçek içeriğe dayanır — içerik ikilenmez.
  static LegalTemplateDefinition _kvkkInformationNotice() {
    return LegalTemplateDefinition(
      templateId: 'tpl_kvkk_notice_v2',
      documentType: LegalDocumentType.kvkkInformationNotice,
      title: 'KVKK Aydınlatma Metni',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: kvkkNoticeV1Content(),
      summaryTemplate:
          'KVKK Aydınlatma Metni — {{user.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['user.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['user'],
      mustDisplayBeforePayment: false,
      isTestTemplate: false,
    );
  }

  /// Güven ve Güvenlik İlkeleri — yasaklı kullanım, belge doğruluğu, askı/
  /// fesih ve yaptırım ilkelerini tek politika belgesinde toplar. İçerik,
  /// platformTermsV2Content()'te zaten yayınlı olan aynı kurallara
  /// (Yasaklı Kullanım, Askı ve Fesih) ve Cleanza İlkeleri'nin (bkz.
  /// _constitution()) 15-16 no'lu maddelerine dayanır — yeni bir kural
  /// icat edilmez, var olan kurallar tek okunabilir belgede birleştirilir.
  static LegalTemplateDefinition _trustAndSafetyPolicy() {
    return LegalTemplateDefinition(
      templateId: 'tpl_trust_safety_v1',
      documentType: LegalDocumentType.trustAndSafetyPolicy,
      title: 'Güven ve Güvenlik İlkeleri',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Güven ve Güvenlik İlkeleri

## 1. Amaç
Bu politika; müşteri, hizmet sağlayıcı (usta), keşif operatörü, ekip üyeleri ve kurumsal kullanıcılar için ${LegalCompanyConfig.brandName} üzerinde güvenli bir ortam sağlamak amacıyla uygulanan kurallar, yasaklı davranışlar ve yaptırım ilkelerini düzenler.

## 2. Yasaklı Davranışlar
Aşağıdaki davranışlar platformda yasaktır:
- Platform üzerinden tanışılan tarafı kayıt dışı iş veya ödemeye yönlendirmek,
- Komisyon veya hizmet bedelini dolanmak,
- Sahte belge, teklif, kanıt veya değerlendirme oluşturmak,
- Yanlış konum, varış, başlangıç veya bitiş kaydı girmek,
- Başkasına ait hesaba erişmek,
- Tehdit, taciz veya ayrımcılık yapmak,
- Kişisel verileri yetkisiz kullanmak,
- Sistemi kötüye kullanmak veya platformun güvenlik önlemlerini aşmaya çalışmak.

## 3. Belge ve Kimlik Doğruluğu
Hizmet sağlayıcılar; kimlik, iletişim, vergi, mesleki yeterlilik, ruhsat, sertifika ve hizmet bölgesi bilgilerinin doğru ve güncel olduğunu taahhüt eder. Süresi dolan veya yanlış olduğu belirlenen belge nedeniyle ilgili kategori yetkisi askıya alınabilir.

## 4. Adres ve Veri Güvenliği
Tam adres ve müşteri iletişim bilgileri yalnızca atanmış işin yürütülmesi amacıyla kullanılabilir; kopyalanamaz, başka işlerde kullanılamaz, iş sona erdikten sonra erişilmeye çalışılamaz.

## 5. Askıya Alma ve Fesih
Güvenlik, dolandırıcılık, belge sahteciliği veya hukuka aykırılık şüphesinde hesap veya belirli işlem yetkileri geçici olarak sınırlandırılabilir. Kalıcı hesap kapatma veya ağır yaptırım kararları, somut kayıtların incelenmesi ve ilgili kullanıcıya açıklama hakkı verilmesinden sonra uygulanır.

## 6. Yaptırım İlkeleri
Yaptırımlar gerekçeli, ölçülü ve itiraza açıktır; nihai karar insan incelemesi ve ilgili sözleşmeler çerçevesinde verilir. İtiraz süreci için bkz. Şikâyet ve İtiraz Politikası.

## 7. Olay Bildirimi
Güvenlik veya kaliteyle ilgili bir olay yaşandığında kullanıcı, uygulama içindeki "Sorun Bildir" alanını kullanarak bildirimde bulunabilir. Gerekli görülmesi hâlinde hakediş bekletme, görev erişimini sınırlandırma veya adres erişimini kaldırma gibi geçici tedbirler uygulanabilir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Platform güvenliği, yasaklı kullanım ve yaptırım ilkeleri.',
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public'],
      isTestTemplate: false,
    );
  }

  /// Şikâyet ve İtiraz Politikası — bildirim kanalları, inceleme süreci ve
  /// itiraz hakkını düzenler. İçerik, platformTermsV2Content()'in Uyuşmazlık
  /// ve Destek maddesi ile Cleanza İlkeleri'nin 16 no'lu maddesine
  /// (yaptırımların itiraza açık olması) dayanır.
  static LegalTemplateDefinition _complaintAndAppealPolicy() {
    return LegalTemplateDefinition(
      templateId: 'tpl_complaint_appeal_v1',
      documentType: LegalDocumentType.complaintAndAppealPolicy,
      title: 'Şikâyet ve İtiraz Politikası',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Şikâyet ve İtiraz Politikası

## 1. Amaç
Bu politika; müşteri, hizmet sağlayıcı, keşif operatörü ve ekip üyelerinin ${LegalCompanyConfig.brandName} üzerinden şikâyet bildirebileceği, süreçlerin nasıl inceleneceği ve alınan kararlara nasıl itiraz edilebileceği kuralları düzenler.

## 2. Şikâyet Bildirim Kanalları
Şikâyet ve olay bildirimleri şu kanallardan yapılabilir:
- Uygulama içindeki "Sorun Bildir" alanı,
- E-posta: ${LegalCompanyConfig.legalEmail},
- Telefon: ${LegalCompanyConfig.supportPhoneDisplay}.

## 3. İnceleme Süreci
Bildirilen şikâyet veya olay; ilgili kayıtlar (kanıtlar, mesajlar, zaman ve konum kayıtları) incelenerek değerlendirilir. İnceleme sırasında hakediş bekletme, görev erişimini sınırlandırma veya adres erişimini kaldırma gibi geçici tedbirler uygulanabilir. Nihai karar insan incelemesi ile verilir.

## 4. İtiraz Hakkı
Bir yaptırım veya karardan etkilenen kullanıcı, kararın gerekçesini öğrenme ve karara itiraz etme hakkına sahiptir. İtirazlar, şikâyetle aynı kanallardan iletilebilir ve ayrı bir inceleme ile sonuçlandırılır.

## 5. Tüketici Başvuru Hakları
Bu politika kapsamındaki inceleme, tüketicinin yürürlükteki mevzuattan doğan yasal başvuru ve şikâyet haklarını ortadan kaldırmaz.

## 6. Kayıt ve Şeffaflık
Şikâyet, itiraz ve bunlara ilişkin kararlar; ilgili işlem, kullanıcı ve tarih bilgisiyle birlikte kayıt altına alınır.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Şikâyet bildirim kanalları, inceleme süreci ve itiraz hakkı.',
      requiredDataFields: const ['contractDate'],
      requiredAcceptanceParties: const [],
      audienceRoles: const ['public'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _customerFrameworkAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_customer_framework_v2',
      documentType: LegalDocumentType.customerFrameworkAgreement,
      title: 'Bireysel Müşteri Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Bireysel Müşteri Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme; müşterinin ${LegalCompanyConfig.brandName} üzerinden hizmet talebi oluşturması, keşif istemesi, teklifleri incelemesi, usta veya ekip seçmesi, ödeme yapması, işin uygulanmasını takip etmesi, kanıtları değerlendirmesi, düzeltme istemesi, teslim ve uyuşmazlık işlemlerini yürütmesiyle ilgili hak ve yükümlülükleri düzenler.

## 2. Bilgi Verme Yükümlülüğü
Müşteri; işin kapsamını, hizmet adresini, bina veya site kurallarını, erişim şartlarını, güvenlik risklerini, çocuk veya evcil hayvan durumunu, iş yapılmasını etkileyebilecek mevcut hasarları ve gerekli izinleri doğru ve eksiksiz bildirmekle yükümlüdür. Eksik veya yanlış bilgi nedeniyle fiyat, süre veya hizmet yöntemi değişirse keşif veya Değişiklik Emri gerekebilir.

## 3. Tekliflerin Değerlendirilmesi
Teklifler bağımsız hizmet sağlayıcılar tarafından hazırlanır. Müşteri teklifleri kapsam, fiyat, süre, malzeme, garanti ve hizmet sağlayıcının yetki/performansı bakımından değerlendirmelidir.

## 4. Hizmet Alanının Hazırlanması
Müşteri; gerekli erişimi sağlamak, çalışma alanını uygun hâle getirmek, tehlikeli durumları önceden bildirmek, gerekli bina/site izinlerini almak ve çocuk/evcil hayvan güvenliğini sağlamakla yükümlüdür.

## 5. Ek İşler
Onaylanan kapsam dışında ücret veya süre doğuran işler, Değişiklik Emri üzerinden müşteri tarafından onaylanmadan başlatılamaz.

## 6. İnceleme ve Teslim
Hizmet sağlayıcının “Bitirdim” bildirimi, işin otomatik olarak kabul edildiği anlamına gelmez. Müşteri kanıtları inceleyebilir, kapsamla ilgili eksiklikler için düzeltme isteyebilir ve şartlar tamamlandığında OTP ile teslimi onaylayabilir.

## 7. Kötüye Kullanım Yasağı
Müşteri; gerçekte yapılmış işi haksız şekilde inkâr edemez, onaylanmış kapsam dışı ücretsiz iş isteyemez, teslimi kötü niyetle engelleyemez, hizmet sağlayıcıya tehdit veya tacizde bulunamaz.

## 8. Kişisel Veriler ve İletişim
Kişisel veriler KVKK Aydınlatma Metni ve Gizlilik/Çerez Politikası kapsamında işlenir. Bu sözleşme, Platform Kullanıcı Sözleşmesi'nin bir eki niteliğindedir; çelişki hâlinde işlem belgeleri (talep, teklif, iş emri) önceliklidir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Bireysel Müşteri Sözleşmesi — {{customer.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _providerFrameworkAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_provider_framework_v2',
      documentType: LegalDocumentType.providerFrameworkAgreement,
      title: 'Hizmet Sağlayıcı / Usta Platform Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Hizmet Sağlayıcı / Usta Platform Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Hukuki Statü
Hizmet sağlayıcı, kendi nam ve hesabına çalışan bağımsız gerçek veya tüzel kişidir. Ayrı bir yazılı ilişki bulunmadıkça ${LegalCompanyConfig.brandName}'nın çalışanı, temsilcisi, acentesi veya ortağı değildir. Kendi vergi, sigorta, çalışan, ekipman, mesleki izin ve iş güvenliği yükümlülüklerinden sorumludur.

## 2. Kayıt ve Belge Doğruluğu
Hizmet sağlayıcı; kimlik, iletişim, vergi, mesleki yeterlilik, ruhsat, sertifika, referans ve hizmet bölgesi bilgilerinin doğru ve güncel olduğunu taahhüt eder. Süresi dolan veya yanlış olduğu belirlenen belge nedeniyle ilgili kategori yetkisi askıya alınabilir.

## 3. Teklif Kuralları
Hizmet sağlayıcı teklifte gerçek kapsamı, uygulanabilir fiyatı, tahmini süreyi, malzeme şartlarını, dahil/hariç işleri ve garanti/düzeltme koşullarını açıkça belirtir. Sahte, yanıltıcı, mükerrer veya yerine getirilemeyecek teklif verilemez.

## 4. Görev Devri Yasağı
Hizmet sağlayıcı, kendisine atanmış işi platformun bilgisi ve sistemdeki atama kaydı olmadan üçüncü kişiye devredemez. Ekip çalışması yalnızca sistemde atanmış ekip üyeleriyle yürütülür.

## 5. Adres ve Müşteri Verisi
Tam adres ve müşteri iletişim bilgileri yalnızca atanmış işin yürütülmesi amacıyla kullanılabilir. Hizmet sağlayıcı bu verileri kopyalayamaz, başka işlerde kullanamaz, üçüncü kişiye aktaramaz, iş sona erdikten sonra erişmeye çalışamaz.

## 6. İşin Yürütülmesi
Hizmet sağlayıcı yola çıkış, varış, işe başlangıç, iş öncesi/sonrası kanıt ve bitiş adımlarını gerçeğe uygun kaydeder. İş, mesleki standartlara, iş sağlığı ve güvenliği kurallarına, bina kurallarına ve onaylanan kapsama uygun yürütülür.

## 7. Ek İş
Kapsam dışı iş, malzeme veya ücret yalnızca Değişiklik Emri ile onaylanabilir. Sistem dışında alınan ek ücret platform işlem ve hakediş kapsamına dahil edilmez.

## 8. Kalite ve Düzeltme
Hizmet sağlayıcı, kendi kusurundan kaynaklanan kapsam içi eksik veya ayıplı işi makul süre içinde düzeltmekle yükümlü olabilir.

## 9. Platform Dışı İş Yasağı
Platform üzerinden tanışılan müşteriyle işi veya ödemeyi sistem dışına taşımak yasaktır.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Usta Platform Sözleşmesi — {{provider.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['provider.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _discoveryOperatorFrameworkAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_discovery_operator_framework_v2',
      documentType: LegalDocumentType.discoveryOperatorFrameworkAgreement,
      title: 'Keşif Operatörü Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Keşif Operatörü Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Operatörün Rolü
Keşif operatörü, işi uygulayan usta veya müşterinin ticari temsilcisi değildir. Görevi; mevcut durumu tarafsız şekilde incelemek, ölçüm yapmak, fotoğraf ve video toplamak, riskleri belirlemek, iş kalemlerini çıkarmak, gerekirse iş paketleri oluşturmak ve keşif raporu hazırlamaktır.

## 2. Tarafsızlık
Keşif operatörü belirli bir ustayı kayıtsız biçimde öne çıkaramaz, müşteri adına usta seçemez, usta adına fiyat taahhüdünde bulunamaz, sistem dışında ücret alamaz ve keşif bulgularını değiştiremez.

## 3. Raporlama
Keşif raporunda ölçümler, mevcut durum, riskler, gerekli işler, malzeme ayrımı, iş sırası, paket bağımlılıkları, fotoğraf ve videolar yer alır.

## 4. Sorumluluk
Operatör gördüğü durumu doğru kaydetmekten sorumludur. Gizli, erişilemeyen veya uzman incelemesi gerektiren durumlar ayrıca belirtilir. Keşif raporu, erişilemeyen veya sonradan ortaya çıkan gizli kusurların bulunmadığına dair sınırsız garanti değildir.

## 5. Adres ve Müşteri Verisi Gizliliği
Tam adres yalnızca atanan keşif görevi için ve sözleşme kabulünden sonra kullanılır; üçüncü kişilere açıklanmaz. Kişisel veriler yalnızca keşif amacıyla işlenir.

## 6. Yasak Davranışlar ve İtiraz
Platform yasaklı davranış politikası ve yaptırım politikası geçerlidir. Şikâyet ve itiraz politikası uyarınca itiraz hakkı saklıdır.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Keşif Operatörü Sözleşmesi — {{provider.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['provider.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['discovery_operator'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _teamOwnerFrameworkAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_team_owner_framework_v2',
      documentType: LegalDocumentType.teamOwnerFrameworkAgreement,
      title: 'Ekip Lideri Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Ekip Lideri Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{team.legalPartyName}}
**Tarih:** {{contractDate}}

## 1. Tek Lider İlkesi
Her aktif ekip işi veya proje için yalnızca bir aktif ekip lideri bulunur. Lider değişikliği sistemde açık ve zaman damgalı olarak kaydedilir.

## 2. Liderin Sorumlulukları
Ekip lideri; ekip teklifini hazırlar, ekip üyelerinin uygunluğunu doğrular, iş paketlerini üyelere atar, iş sırasını takip eder, kalite kontrolü yapar, düzeltmeleri yönetir, müşteri iletişimini yürütür ve final teslim sürecini yönetir.

## 3. Üye Ataması
Ekip üyeliği tek başına görev veya adres erişimi sağlamaz. Yalnızca ilgili iş paketine atanmış üye görev detaylarını ve gerekli adres bilgilerini görebilir.

## 4. Kalite Kontrolü
Ekip üyesinin “Bitirdim” bildirimi final teslim değildir. Lider, işi incelemeden ve gerekli düzeltmeler tamamlanmadan paketi onaylayamaz.

## 5. Ekip İçi Sorumluluk
Ekip lideri, ekip üyelerinin yetki, görev, saha disiplini ve müşteriyle iletişim kurallarına uygun çalışmasını sağlar.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Ekip Lideri Sözleşmesi — {{team.legalPartyName}} / {{contractDate}}.',
      requiredDataFields: const ['team.legalPartyName', 'contractDate'],
      requiredAcceptanceParties: const ['team_owner'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _teamMemberFrameworkAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_team_member_framework_v2',
      documentType: LegalDocumentType.teamMemberFrameworkAgreement,
      title: 'Ekip Üyesi Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Ekip Üyesi Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{provider.fullName}} ({{team.legalPartyName}} ekibi)
**Tarih:** {{contractDate}}

## 1. Görev Sınırı
Ekip üyesi yalnızca kendisine atanmış iş paketini yürütür. Kendisine atanmayan iş paketine, müşteri verisine, tam adrese veya proje içi gizli bilgilere erişemez.

## 2. İşin Yürütülmesi
Üye görevini belirtilen kapsamda yapar, gerekli kanıtları yükler, kapsam dışı işi lidere bildirir, müşteriyle sistem dışı ücret görüşmesi yapmaz ve iş bitiminde lider kontrolü bekler.

## 3. Görev Devri
Ekip üyesi görevini yetkisiz kişiye devredemez.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Ekip Üyesi Sözleşmesi — {{provider.fullName}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'team.legalPartyName',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['team_member'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _corporateCustomerAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_corporate_customer_v2',
      documentType: LegalDocumentType.corporateCustomerAgreement,
      title: 'Kurumsal Müşteri Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Kurumsal Müşteri Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## 1. Organizasyon Yapısı
Kurumsal müşteri platform üzerinde kurum, şube, site, tesis, bina, blok veya hizmet lokasyonu oluşturabilir.

## 2. Kurumsal Roller
Kurum içinde talep açan, talebi onaylayan, finans yetkilisi, operasyon yöneticisi, lokasyon sorumlusu ve görüntüleyen rolleri tanımlanabilir. Her kullanıcı yalnızca tanımlanan yetki ve limit dahilinde işlem yapabilir.

## 3. Bütçe ve Onay
Kurumsal müşteri; bütçe limitlerini, onay zincirini, ödeme yetkililerini ve acil müdahale limitlerini doğru tanımlamakla yükümlüdür.

## 4. Kurumsal Veriler
Kurum; çalışan, kiracı, site sakini, ziyaretçi veya üçüncü kişilere ait verileri ${LegalCompanyConfig.brandName}'ya aktarırken gerekli hukuki zemini sağlamakla sorumludur.

## 5. Periyodik Hizmetler
Kurumsal müşteri periyodik bakım ve hizmet planları oluşturabilir. Her hizmet gerçekleştiğinde ayrı bir görev ve uygulama kaydı oluşturulur.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Kurumsal Müşteri Sözleşmesi — {{customer.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['corporate_requester'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _corporateAuthorizedUserAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_corporate_authorized_user_v2',
      documentType: LegalDocumentType.corporateAuthorizedUserAgreement,
      title: 'Kurumsal Yetkili Kullanıcı Taahhüdü',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Kurumsal Yetkili Kullanıcı Taahhüdü

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{customer.fullName}}
**Tarih:** {{contractDate}}

## Taahhüt
Bu belgeyi kabul eden kullanıcı, kurumun kendisine tanımladığı yetki ve limit (talep açma, onaylama, finans, operasyon yönetimi, lokasyon sorumluluğu veya yalnızca görüntüleme) dahilinde işlem yapacağını; tanımlanan limitlerin dışına çıkmayacağını ve yetkisinin kurum tarafından geri alınabileceğini kabul eder.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Kurumsal Yetkili Kullanıcı Taahhüdü — {{customer.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['corporate_requester'],
      isTestTemplate: false,
    );
  }

  // ---------------------------------------------------------------------
  // İşleme özel belgeler — özel gövde metni (§13-19)
  // ---------------------------------------------------------------------

  static LegalTemplateDefinition _discoveryServiceAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_discovery_service_v2',
      documentType: LegalDocumentType.discoveryServiceAgreement,
      title: 'Keşif İşlem Belgesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Keşif İşlem Belgesi

**Müşteri:** {{customer.fullName}} | **Keşif operatörü:** {{provider.fullName}}
**Keşif no:** {{project.projectId}} | **Keşif ücreti:** {{offer.customerTotal}} | **Tahmini süre:** {{estimatedDuration}}
**Tarih:** {{contractDate}}

## Kapsam
Alan incelemesi, ölçüm, görsel kayıt, risk tespiti, iş kalemleri, malzeme ayrımı, iş paketleri, tahmini sıra ve bağımlılıklar.

## Garanti Kapsamı Dışı Hususlar
Keşif aşağıdakileri garanti etmez: erişilemeyen alanlarda gizli kusur bulunmadığını, işin kesin toplam maliyetini, belirli bir ustanın işi kabul edeceğini, müşterinin mutlaka hizmet satın alacağını. Keşif operatörü ticari seçim yapmaz; rapor hazırlar.

## İptal
Keşif ücreti ve iade şartları, keşif talebi ekranında ödeme öncesinde ayrıca gösterilir. İş devam ederse keşif ücretinin mahsup edilip edilmeyeceği ilgili teklifte belirtilir.
''',
      summaryTemplate:
          'Keşif İşlem Belgesi — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'project.projectId',
        'offer.customerTotal',
        'estimatedDuration',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'discovery_operator'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _directServiceAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_direct_service_v2',
      documentType: LegalDocumentType.directServiceAgreement,
      title: 'Mesafeli Hizmet Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Mesafeli Hizmet Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Platform:** ${LegalCompanyConfig.legalEntityTitle}
**Kapsam:** {{workPackage.title}} | **Toplam bedel:** {{offer.customerTotal}}
**Malzeme sorumluluğu:** {{materialResponsibility}} | **Tahmini süre:** {{estimatedDuration}}
**Tarih:** {{contractDate}}

## 1. Konu
Sözleşmenin konusu, müşterinin ${LegalCompanyConfig.brandName} üzerinden seçtiği hizmetin, kabul edilen teklif ve iş emrindeki şartlarla yerine getirilmesidir.

## 2. Ücret
Müşterinin onayı olmadan kapsam dışı ek ödeme talep edilemez; fiyat dağılımı işlem özetinde gösterilmiştir.

## 3. İfa
Hizmet sağlayıcı işi mesleki standartlara, güvenlik kurallarına, onaylanan kapsama, iş emrine ve kanıt kurallarına uygun biçimde yürütür.

## 4. Müşterinin Yükümlülükleri
Müşteri hizmet alanına erişim sağlar, tehlikeleri bildirir, doğru bilgi verir, onaylanmış ödemeleri yapar, inceleme ve teslim işlemlerini makul sürede tamamlar.

## 5. Ek İş ve Düzeltme
Ek iş ancak Değişiklik Emri ile tarafların elektronik onayı ve gerekiyorsa ek ödeme sonrasında uygulanabilir. Kapsam içinde eksik veya ayıplı iş tespit edilirse düzeltme süreci işletilir.

## 6. Teslim
İşin teslimi; kanıtların tamamlanması, açık düzeltme bulunmaması, gerekli kontrollerin yapılması ve OTP onayı ile gerçekleşir.

## 7. Cayma ve Uyuşmazlık
Müşterinin cayma ve iptal hakları, hizmetin niteliği, hizmete başlanıp başlanmadığı ve yürürlükteki mevzuat çerçevesinde değerlendirilir. Taraflar öncelikle platform içi sorun bildirim mekanizmasını kullanabilir; tüketicinin kanuni başvuru hakları saklıdır.
''',
      summaryTemplate:
          'Mesafeli Hizmet Sözleşmesi — {{workPackage.title}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'workPackage.title',
        'offer.customerTotal',
        'materialResponsibility',
        'estimatedDuration',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'provider'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _serviceRequestSummary() {
    return LegalTemplateDefinition(
      templateId: 'tpl_service_request_summary_v2',
      documentType: LegalDocumentType.serviceRequestSummary,
      title: 'Hizmet Talebi Özeti',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Hizmet Talebi Özeti

**Müşteri:** {{customer.fullName}}
**Hizmet:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## İçerik
Bu belge; müşterinin ${LegalCompanyConfig.brandName} üzerinden oluşturduğu hizmet talebinin özetini (hizmet türü, açıklama, adres ve zaman tercihi) kayıt altına alır. Talep özeti, teklif ve iş emri aşamalarında referans olarak kullanılır; kapsam değişiklikleri ayrı bir Değişiklik Emri gerektirir.

## Doğruluk Beyanı
Müşteri, talep formunda verdiği bilgilerin (hizmet türü, adres, erişim şartları, güvenlik riskleri) doğru ve eksiksiz olduğunu beyan eder. Eksik veya yanlış bilgi nedeniyle fiyat, süre veya yöntem değişirse keşif veya Değişiklik Emri gerekebilir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Hizmet Talebi Özeti — {{workPackage.title}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'workPackage.title',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _acceptedOfferRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_accepted_offer_record_v2',
      documentType: LegalDocumentType.acceptedOfferRecord,
      title: 'Kabul Edilen Teklif Kaydı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Kabul Edilen Teklif Kaydı

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Kabul edilen toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Müşteri Beyanı
Bu teklifte belirtilen kapsam, fiyat, süre, malzeme ve hariç tutulan işleri incelediğimi ve kabul ettiğimi beyan ederim. Kabul edilen kapsam dışında ücret veya süre doğuran işler, ancak Değişiklik Emri ile onaylanabilir.

## Bağlayıcılık
Teklifin kabulüyle birlikte, ilgili işlem belgesinde (Mesafeli Hizmet Sözleşmesi / Keşif İşlem Belgesi) belirtilen şartlar taraflar arasında bağlayıcı hâle gelir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Kabul Edilen Teklif Kaydı — {{provider.fullName}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _paymentTerms() {
    return LegalTemplateDefinition(
      templateId: 'tpl_payment_terms_v2',
      documentType: LegalDocumentType.paymentTerms,
      title: 'Ödeme Koşulları',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Ödeme Koşulları

**Müşteri:** {{customer.fullName}}
**Toplam ödeme:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## 1. Ödeme Zamanlaması
Ödeme, kabul edilen teklif ve iş emrinde belirtilen tutar üzerinden, uygulama içindeki ödeme ekranında gösterilen yöntemle tahsil edilir. Aşamalı ödeme önerildiğinde her aşamanın tutarı ve koşulu ayrıca gösterilir.

## 2. Ek Ücret Yasağı
Müşterinin açık onayı olmadan, kabul edilen kapsam dışında ek ücret talep edilemez. Kapsam dışı iş yalnızca Değişiklik Emri ile ve ek ödeme onayından sonra yapılabilir.

## 3. Hakedişin Serbest Bırakılması
Hizmet sağlayıcıya yapılacak hakediş ödemesi; işin teslim edilmesi, açık düzeltme talebi bulunmaması ve platformun ödeme/hakediş kurallarına uygun sürenin geçmesinden sonra serbest bırakılır.

## 4. İptal ve İade
İptal ve iade tutarı, gerçekleşmiş işlemler (keşif, malzeme, başlatılmış işçilik) dikkate alınarak İptal ve İade Politikası çerçevesinde hesaplanır.

## 5. Ödeme Güvenliği
Kart bilgileri platform tarafından saklanmaz; ödeme işlemi yetkili ödeme kuruluşu altyapısı üzerinden gerçekleştirilir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Ödeme Koşulları — {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _teamOfferRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_team_offer_record_v2',
      documentType: LegalDocumentType.teamOfferRecord,
      title: 'Ekip Teklif Kaydı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Ekip Teklif Kaydı

**Ekip:** {{team.legalPartyName}}
**Toplam teklif:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Ekip Lideri Beyanı
Bu teklifte yer alan kapsam, fiyat, süre, malzeme ve hariç tutulan işler hakkında doğru ve uygulanabilir bilgi verdiğimi; müşteri onayı olmadan kapsam dışı ücretli iş yapılmayacağını kabul ederim. Teklifin geçerlilik süresi ve garanti/düzeltme koşulu, teklif ekranında ayrıca gösterilir.
''',
      summaryTemplate:
          'Ekip Teklif Kaydı — {{team.legalPartyName}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'team.legalPartyName',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['team_leader', 'team_owner'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _workPackageServiceAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_work_package_v2',
      documentType: LegalDocumentType.workPackageServiceAgreement,
      title: 'İş Paketi Hizmet Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# İş Paketi Hizmet Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Toplam bedel:** {{offer.customerTotal}}
**Malzeme sorumluluğu:** {{materialResponsibility}} | **Tahmini süre:** {{estimatedDuration}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme, müşterinin projesi kapsamında tanımlanan bir iş paketinin, kabul edilen teklif ve iş emrindeki şartlarla yerine getirilmesini düzenler. Proje birden fazla iş paketinden oluşabilir; her paket ayrı bir iş emri ve kanıt kaydı ile yürütülür.

## 2. Paket Bağımlılıkları
İş paketleri arasında sıra veya bağımlılık varsa bu bağımlılıklara uyulur; önceki pakette tamamlanmamış zorunlu adım, sonraki paketin başlamasını engelleyebilir.

## 3. Ücret ve Ek İş
Müşterinin onayı olmadan kapsam dışı ek ödeme talep edilemez. Kapsam dışı iş yalnızca Değişiklik Emri ile onaylanabilir.

## 4. İfa
Hizmet sağlayıcı işi mesleki standartlara, güvenlik kurallarına, onaylanan kapsama ve kanıt kurallarına uygun biçimde yürütür.

## 5. Teslim
İş paketinin teslimi; kanıtların tamamlanması, açık düzeltme bulunmaması ve OTP onayı ile gerçekleşir. Projenin tamamı, tüm zorunlu paketlerin teslim edilmesiyle tamamlanmış sayılır.

## 6. Cayma ve Uyuşmazlık
Müşterinin cayma ve iptal hakları, hizmetin niteliği ve yürürlükteki mevzuat çerçevesinde değerlendirilir.
''',
      summaryTemplate:
          'İş Paketi Hizmet Sözleşmesi — {{workPackage.title}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'project.projectId',
        'workPackage.title',
        'offer.customerTotal',
        'materialResponsibility',
        'estimatedDuration',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'provider'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _teamProjectAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_team_project_v2',
      documentType: LegalDocumentType.teamProjectAgreement,
      title: 'Ekip Proje Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Ekip Proje Sözleşmesi

**Müşteri:** {{customer.fullName}} | **Ekip:** {{provider.fullName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## 1. Konu
Bu sözleşme, müşterinin ekip tarafından yürütülecek proje kapsamındaki hizmetleri düzenler. Proje, ekip lideri sorumluluğunda, gerektiğinde birden fazla ekip üyesine dağıtılan iş paketleri hâlinde yürütülür.

## 2. Ekip Liderinin Rolü
Ekip lideri; iş paketlerini üyelere atar, kalite kontrolü yapar ve müşteri iletişimini yürütür. Ekip üyeliği tek başına görev veya adres erişimi sağlamaz.

## 3. Ücret ve Ek İş
Müşterinin onayı olmadan kapsam dışı ek ödeme talep edilemez; ek iş yalnızca Değişiklik Emri ile onaylanabilir.

## 4. Teslim
Proje, tüm zorunlu iş paketlerinin tamamlanması, ekip lideri kalite kontrolü ve müşteri OTP onayı ile teslim edilmiş sayılır.

## 5. Cayma ve Uyuşmazlık
Müşterinin cayma ve iptal hakları, hizmetin niteliği ve yürürlükteki mevzuat çerçevesinde değerlendirilir.
''',
      summaryTemplate:
          'Ekip Proje Sözleşmesi — {{provider.fullName}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'project.projectId',
        'workPackage.title',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'team_owner'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _confirmedRosterAcceptance() {
    return LegalTemplateDefinition(
      templateId: 'tpl_roster_acceptance_v2',
      documentType: LegalDocumentType.confirmedRosterAcceptance,
      title: 'Kesin Kadro Kabulü',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Kesin Kadro Kabulü

**Ekip üyesi:** {{provider.fullName}} | **Ekip:** {{team.legalPartyName}}
**Proje no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## Üye Beyanı
Ekip liderinin bana atadığı iş paketini incelediğimi, göreve uygunluğumu ve müsaitliğimi teyit ettiğimi ve görevi kabul ettiğimi beyan ederim. Görevimi yetkisiz kişiye devredemeyeceğimi ve kendisine atanmamış iş paketine, müşteri verisine veya tam adrese erişmeyeceğimi kabul ederim.
''',
      summaryTemplate:
          'Kesin Kadro Kabulü — {{workPackage.title}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'team.legalPartyName',
        'project.projectId',
        'workPackage.title',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['team_member'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _corporateApprovalRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_corporate_approval_record_v2',
      documentType: LegalDocumentType.corporateApprovalRecord,
      title: 'Kurumsal Onay Kaydı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Kurumsal Onay Kaydı

**Onaylayan:** {{customer.fullName}}
**Proje/iş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## Onay Beyanı
Bu kaydı onaylayan kullanıcı, kurumun kendisine tanımladığı yetki ve limit dahilinde işlem yaptığını; onayladığı talep, teklif veya ödemenin kurum adına bağlayıcı olduğunu kabul eder. Onay zinciri ve yetki limitleri Kurumsal Müşteri Sözleşmesi'nde tanımlıdır.
''',
      summaryTemplate:
          'Kurumsal Onay Kaydı — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['corporate_requester'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _corporateRecurringPlan() {
    return LegalTemplateDefinition(
      templateId: 'tpl_corporate_recurring_plan_v2',
      documentType: LegalDocumentType.corporateRecurringPlan,
      title: 'Kurumsal Periyodik Plan',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Kurumsal Periyodik Plan

**Onaylayan:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Plan Kapsamı
Bu belge, kurumun tanımladığı periyodik bakım/hizmet planının onayını kayıt altına alır. Planın sıklığı, kapsamı ve lokasyonları plan ekranında ayrıca gösterilir. Her periyodik hizmet gerçekleştiğinde ayrı bir görev ve uygulama kaydı oluşturulur; plan onayı, tek tek gerçekleşen hizmetlerin ayrı ödeme ve kabul süreçlerinin yerine geçmez.
''',
      summaryTemplate: 'Kurumsal Periyodik Plan — {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['corporate_requester'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _pestProviderAgreement() {
    return LegalTemplateDefinition(
      templateId: 'tpl_pest_provider_v2',
      documentType: LegalDocumentType.pestProviderAgreement,
      title: 'Haşere Kontrolü Sağlayıcı Sözleşmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Haşere Kontrolü Sağlayıcı Sözleşmesi

**Taraflar:** ${LegalCompanyConfig.legalEntityTitle} (“${LegalCompanyConfig.brandName}”) ile {{provider.fullName}}
**Tarih:** {{contractDate}}

## 1. Yetkinlik ve Ruhsat
Haşere kontrolü hizmet sağlayıcısı; ilgili mevzuat uyarınca gerekli ruhsat, sertifika ve biyosidal ürün kullanım yetkisine sahip olduğunu ve bu belgelerin güncelliğini korumakla yükümlüdür.

## 2. Uygulama Güvenliği
Hizmet sağlayıcı; kullanılan ürünlerin dozaj, uygulama yöntemi ve güvenlik talimatlarına uyar; müşteriyi ve varsa çocuk/evcil hayvanları etkileyebilecek riskleri önceden bildirir.

## 3. Uygulama Raporu
Her uygulama sonrası, kullanılan ürün, miktar, uygulama alanı ve güvenlik önerilerini içeren bir Haşere Uygulama Raporu düzenlenir.

## 4. Genel Hükümler
Bu sözleşme, Usta Platform Sözleşmesi'nin bir eki niteliğindedir; çelişki hâlinde bu sözleşmenin haşere kontrolüne özgü hükümleri önceliklidir.

İletişim: ${LegalCompanyConfig.legalEmail} | Telefon: ${LegalCompanyConfig.supportPhoneDisplay}
''',
      summaryTemplate:
          'Haşere Kontrolü Sağlayıcı Sözleşmesi — {{provider.fullName}} / {{contractDate}}.',
      requiredDataFields: const ['provider.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _pestCustomerSafetyNotice() {
    return LegalTemplateDefinition(
      templateId: 'tpl_pest_customer_safety_v2',
      documentType: LegalDocumentType.pestCustomerSafetyNotice,
      title: 'Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi

**Müşteri:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Güvenlik Bilgilendirmesi
Haşere kontrolü uygulaması sırasında kullanılan ürünler talimatlara uygun dozajda uygulanır. Müşteri; uygulama öncesinde çocuk, hamile, evcil hayvan veya sağlık durumu bulunan kişilerin varlığını bildirmekle, uygulama sonrası önerilen bekleme ve havalandırma sürelerine uymakla yükümlüdür. Uygulama alanına belirtilen süre boyunca girilmemesi önerilir.

## Kabul Beyanı
Müşteri, uygulanacak yöntem ve güvenlik önerileri hakkında bilgilendirildiğini beyan eder.
''',
      summaryTemplate:
          'Haşere Uygulaması Güvenlik Bilgilendirmesi — {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _pestApplicationReport() {
    return LegalTemplateDefinition(
      templateId: 'tpl_pest_application_report_v2',
      documentType: LegalDocumentType.pestApplicationReport,
      title: 'Haşere Uygulama Raporu',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Haşere Uygulama Raporu

**Uygulayan:** {{provider.fullName}} | **İş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## İçerik
Bu rapor; uygulanan ürün, miktar, uygulama alanı, tespit edilen zararlı türü (varsa), uygulama yöntemi ve müşteriye verilen güvenlik önerilerini kayıt altına alır. Takip uygulaması gerekiyorsa raporda ayrıca belirtilir.
''',
      summaryTemplate:
          'Haşere Uygulama Raporu — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'project.projectId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _periodicMaintenancePlan() {
    return LegalTemplateDefinition(
      templateId: 'tpl_periodic_maintenance_plan_v2',
      documentType: LegalDocumentType.periodicMaintenancePlan,
      title: 'Periyodik Bakım Planı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Periyodik Bakım Planı

**Müşteri:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Plan Kapsamı
Bu belge; müşterinin talep ettiği periyodik bakım hizmetinin sıklığını, kapsamını ve hizmet adresini onaylamasını kayıt altına alır. Her periyodik ziyaret, ayrı bir görev ve uygulama kaydı ile yürütülür; ziyaret bazlı ücret, iş emri veya ödeme ekranında ayrıca gösterilir.

## İptal
Müşteri, planı uygulama içindeki ilgili ekrandan iptal edebilir; iptal, yalnızca gelecekteki planlanmamış ziyaretleri etkiler.
''',
      summaryTemplate: 'Periyodik Bakım Planı — {{contractDate}}.',
      requiredDataFields: const ['customer.fullName', 'contractDate'],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _periodicVisitReport() {
    return LegalTemplateDefinition(
      templateId: 'tpl_periodic_visit_report_v2',
      documentType: LegalDocumentType.periodicVisitReport,
      title: 'Periyodik Ziyaret Raporu',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Periyodik Ziyaret Raporu

**Hizmet sağlayıcı:** {{provider.fullName}} | **İş no:** {{project.projectId}}
**Tarih:** {{contractDate}}

## İçerik
Bu rapor; periyodik bakım planı kapsamında gerçekleştirilen ziyarette yapılan işleri, tespit edilen durumları ve varsa önerilen ek işlemleri kayıt altına alır.
''',
      summaryTemplate:
          'Periyodik Ziyaret Raporu — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'project.projectId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _offerRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_offer_record_v2',
      documentType: LegalDocumentType.offerRecord,
      title: 'Teklif Belgesi',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Teklif Belgesi

**Hizmet sağlayıcı:** {{provider.fullName}}
**Toplam teklif:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Hizmet Sağlayıcı Beyanı
Bu teklifte yer alan kapsam, fiyat, süre, malzeme ve hariç tutulan işler hakkında doğru ve uygulanabilir bilgi verdiğimi; müşteri onayı olmadan kapsam dışı ücretli iş yapmayacağımı kabul ederim. Teklifin geçerlilik süresi ve garanti/düzeltme koşulu, teklif ekranında ayrıca gösterilir.
''',
      summaryTemplate:
          'Teklif Belgesi — {{provider.fullName}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _workOrder() {
    return LegalTemplateDefinition(
      templateId: 'tpl_work_order_v2',
      documentType: LegalDocumentType.workOrder,
      title: 'İş Emri',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# İş Emri

**Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**İş paketi:** {{workPackage.title}}
**Tarih:** {{contractDate}}

## Kapsam
Onaylanan kapsam, zorunlu kanıtlar, kalite kontrol şartları ve teslim şartları ilgili teklif ve iş paketi kaydından türetilir.

## Yetki
Bu iş emri yalnızca kendisine atanmış hizmet sağlayıcı veya ekip tarafından yürütülebilir.
''',
      summaryTemplate: 'İş Emri — {{workPackage.title}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'workPackage.title',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _changeOrder() {
    return LegalTemplateDefinition(
      templateId: 'tpl_change_order_v2',
      documentType: LegalDocumentType.changeOrder,
      title: 'Değişiklik Emri',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Değişiklik Emri

**Proje/iş no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**Mevcut tutar:** {{oldPrice}} → **Yeni tutar:** {{newPrice}}
**Gerekçe:** {{changeReason}}
**Tarih:** {{contractDate}}

## Onay
Bu değişiklik, müşteri ve gerekli hizmet sağlayıcı veya ekip yetkilisi tarafından elektronik olarak onaylanmadan ve gerekli ek ödeme tamamlanmadan başlatılamaz. Onay öncesinde yapılan iş veya talep edilen bedel platform işlem ve hakediş kapsamına otomatik olarak dahil olmaz.
''',
      summaryTemplate:
          'Değişiklik Emri — {{workPackage.title}} / {{newPrice}} / {{contractDate}}.',
      requiredDataFields: const [
        'project.projectId',
        'workPackage.title',
        'oldPrice',
        'newPrice',
        'changeReason',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer', 'provider'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _otpAcceptanceRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_otp_acceptance_v2',
      documentType: LegalDocumentType.otpAcceptanceRecord,
      title: 'OTP Kabul Kaydı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# OTP Kabul Kaydı

**Müşteri:** {{customer.fullName}} | **İş no:** {{project.projectId}} | **İş paketi:** {{workPackage.title}}
**OTP işlem no:** {{otpTransactionId}}
**Tarih:** {{contractDate}}

## Müşteri Beyanı
Onaylanan kapsam dahilinde yapılan işi ve uygulama kayıtlarını inceleme imkânı bulduğumu, açık düzeltme talebim bulunmadığını ve teslimi OTP ile onayladığımı beyan ederim. Bu kayıt, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz.
''',
      summaryTemplate:
          'OTP Kabul Kaydı — {{workPackage.title}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'workPackage.title',
        'otpTransactionId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _finalDeliveryRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_final_delivery_v2',
      documentType: LegalDocumentType.finalDeliveryRecord,
      title: 'Teslim ve OTP Tutanağı',
      version: '2.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Teslim ve OTP Tutanağı

**Müşteri:** {{customer.fullName}} | **İş no:** {{project.projectId}} | **Toplam bedel:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Teslimden Önce Doğrulananlar
Zorunlu iş paketleri tamamlandı; iş öncesi ve sonrası kanıtlar yüklendi; açık düzeltme talebi bulunmuyor; onaylanan değişiklikler tamamlandı; gerekli ödemeler sonuçlandı; müşteri iş sonucunu inceleyebildi; doğru kullanıcı OTP onayı verdi.

## Garanti
Bu teslim tutanağı, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz. Garanti/düzeltme kapsamı ve süresi ilgili kategori için ayrıca belirtilir; müşterinin veya üçüncü kişinin müdahalesi, normal kullanım aşınması, onaylanan kapsam dışındaki işler ve mücbir sebep garanti kapsamı dışındadır.
''',
      summaryTemplate:
          'Teslim ve OTP Tutanağı — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _distanceServicePreInformationForm() {
    return LegalTemplateDefinition(
      templateId: 'tpl_distance_service_pre_info_v1',
      documentType: LegalDocumentType.distanceServicePreInformationForm,
      title: 'Mesafeli Hizmet Ön Bilgilendirme Formu',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate:
          '''
# Mesafeli Hizmet Ön Bilgilendirme Formu

**İş no:** {{project.projectId}} | **Müşteri:** {{customer.fullName}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Tahmini süre:** {{estimatedDuration}} | **Toplam ödeme:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## Hizmet ve Teslim
Hizmet, kabul edilen teklif ve iş emrinde belirtilen kapsam doğrultusunda yürütülür. Hizmet sağlayıcının işi tamamladığını bildirmesinden sonra müşteri, kanıtları ve yapılan işi inceleyebilir; eksiklik varsa kapsamla ilgili düzeltme talebi oluşturulabilir. Final teslim, gerekli kontrollerin tamamlanması ve OTP onayıyla gerçekleşir.

## Cayma ve İptal
Müşterinin cayma ve iptal hakları; hizmetin niteliği, hizmete başlanıp başlanmadığı, müşterinin hizmete erken başlanmasına ilişkin açık talebi ve yürürlükteki mevzuat çerçevesinde değerlendirilir. Cayma ve iptal bildirimi uygulama içinden veya ${LegalCompanyConfig.legalEmail} adresinden yapılabilir.

## Şikâyet ve Başvuru
Müşteri uygulama içindeki "Sorun Bildir" alanını kullanabilir. Tüketici mevzuatından doğan başvuru hakları saklıdır.

## Kabul Beyanı
Hizmetin temel nitelikleri, taraf bilgileri, toplam fiyat, ek maliyetler, ödeme, hizmetin uygulanması, cayma, iptal, iade ve başvuru yolları hakkında ödeme öncesinde bilgilendirildim.
''',
      summaryTemplate:
          'Mesafeli Hizmet Ön Bilgilendirme Formu — {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'provider.fullName',
        'project.projectId',
        'offer.customerTotal',
        'estimatedDuration',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      mustDisplayBeforePayment: true,
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _correctionRequest() {
    return LegalTemplateDefinition(
      templateId: 'tpl_correction_request_v1',
      documentType: LegalDocumentType.correctionRequest,
      title: 'Düzeltme Talebi',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Düzeltme Talebi

**İş no:** {{project.projectId}} | **İlgili paket:** {{workPackage.title}}
**Talep eden:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Süreç
Tespit edilen eksiklik, ilgili kanıtlar (fotoğraf/video) ve talep edilen düzeltme ile birlikte kaydedilir. Hizmet sağlayıcının cevabı ve varsa yeni kanıtlar aynı kayda eklenir. Sonuç; onay, yeniden düzeltme veya uyuşmazlığa yönlendirme olarak işaretlenir.
''',
      summaryTemplate:
          'Düzeltme Talebi — {{workPackage.title}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'workPackage.title',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _warrantyRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_warranty_record_v1',
      documentType: LegalDocumentType.warrantyRecord,
      title: 'Garanti ve Düzeltme Belgesi',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Garanti ve Düzeltme Belgesi

**İş no:** {{project.projectId}} | **Hizmet sağlayıcı:** {{provider.fullName}}
**Tarih:** {{contractDate}}

## Kapsam Dışında Kalan Durumlar
Müşterinin veya üçüncü kişinin müdahalesi; normal kullanım aşınması; onaylanan kapsam dışındaki işler; müşteri tarafından sağlanan ayıplı malzeme; mücbir sebep; hizmet sağlayıcının kontrolü dışındaki yeni arıza.

## Kanuni Haklar
Bu belge kanundan doğan tüketici haklarını sınırlamaz; garanti süresi ve kapsamı ilgili teklif/iş emrinde ayrıca belirtilir.
''',
      summaryTemplate:
          'Garanti ve Düzeltme Belgesi — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'provider.fullName',
        'project.projectId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _cancellationSettlementRecord() {
    return LegalTemplateDefinition(
      templateId: 'tpl_cancellation_settlement_v1',
      documentType: LegalDocumentType.cancellationSettlementRecord,
      title: 'İptal ve İade Belgesi',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# İptal ve İade Belgesi

**İş no:** {{project.projectId}} | **Müşteri:** {{customer.fullName}}
**Toplam ödeme:** {{offer.customerTotal}}
**Tarih:** {{contractDate}}

## İçerik
Bu kayıt; iptal talep eden tarafı, iptal nedenini, gerçekleşmiş işlemleri (keşif, malzeme alımı, yolculuk, başlatılmış işçilik, tamamlanan paket), iade edilecek tutarı, kesinti gerekçesini, iade yöntemini ve tahmini iade tarihini içerir. Genel İptal ve İade Politikası (kamuya açık) ile birlikte, bu belge yalnızca bu işleme özgü tutar ve gerekçeleri kayıt altına alır.
''',
      summaryTemplate:
          'İptal ve İade Belgesi — {{project.projectId}} / {{offer.customerTotal}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'offer.customerTotal',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }

  static LegalTemplateDefinition _incidentReport() {
    return LegalTemplateDefinition(
      templateId: 'tpl_incident_report_v1',
      documentType: LegalDocumentType.incidentReport,
      title: 'Olay ve Hasar Bildirimi',
      version: '1.0.0',
      legalReviewStatus: LegalReviewStatus.approvedForProduction,
      contentTemplate: '''
# Olay ve Hasar Bildirimi

**İş no:** {{project.projectId}} | **Bildiren:** {{customer.fullName}}
**Tarih:** {{contractDate}}

## Olay Türleri
Eksik iş, ayıplı iş, hasar, yaralanma, kayıp veya hırsızlık iddiası, gelmeme, tehdit veya taciz, yetkisiz kişi, sahte kanıt, kayıt dışı ödeme, malzeme uyuşmazlığı veya diğer.

## Geçici Tedbir
İnceleme sürecinde hakediş bekletme, görev erişimini sınırlandırma, adres erişimini kaldırma, acil destek yönlendirmesi veya belge incelemesi uygulanabilir. Nihai karar insan incelemesi ve ilgili sözleşmeler çerçevesinde verilir.
''',
      summaryTemplate:
          'Olay ve Hasar Bildirimi — {{project.projectId}} / {{contractDate}}.',
      requiredDataFields: const [
        'customer.fullName',
        'project.projectId',
        'contractDate',
      ],
      requiredAcceptanceParties: const ['customer'],
      isTestTemplate: false,
    );
  }
}
