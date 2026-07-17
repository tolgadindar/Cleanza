/// Kategori-bağımsız Cleanza servis kataloğu — tek kaynak (single source of truth).
///
/// Ekranlar kategori mantığını "Tadilat" gibi string kontrolüyle değil, bu
/// katalog konfigürasyonundan okur. Anayasa: CLEANZA_CORE_SPEC.md.
library;

import '../marketplace/category_marketplace_rules.dart';

/// Hizmetin nasıl karşılandığını belirleyen model.
enum FulfillmentModel {
  directOffer,
  fixedPriceDirect,
  diagnosticThenRepair,
  discoveryThenWorkplan,
  packageCleaning,
  recurringService,
  teamJob,
  turnkeyProject,
  complaintInspection,
}

/// Fiyatlandırma modeli.
enum PricingModel {
  providerOffer,
  fixedPrice,
  fixedDiscoveryFee,
  diagnosticFeeThenOffer,
  packagePrice,
  adminQuote,
  recurringContract,
  fixedInternalFee,
}

/// Hizmet ailesi (gruplama).
enum ServiceFamily {
  repairTechnical,
  renovationProject,
  cleaning,
  washing,
  pestControl,
  hvac,
  appliance,
  paintSurface,
  tileFloor,
  installation,
  movingDebris,
  inspectionComplaint,
}

extension FulfillmentModelKey on FulfillmentModel {
  String get key {
    switch (this) {
      case FulfillmentModel.directOffer:
        return 'direct_offer';
      case FulfillmentModel.fixedPriceDirect:
        return 'fixed_price_direct';
      case FulfillmentModel.diagnosticThenRepair:
        return 'diagnostic_then_repair';
      case FulfillmentModel.discoveryThenWorkplan:
        return 'discovery_then_workplan';
      case FulfillmentModel.packageCleaning:
        return 'package_cleaning';
      case FulfillmentModel.recurringService:
        return 'recurring_service';
      case FulfillmentModel.teamJob:
        return 'team_job';
      case FulfillmentModel.turnkeyProject:
        return 'turnkey_project';
      case FulfillmentModel.complaintInspection:
        return 'complaint_inspection';
    }
  }

  /// Müşteriye gösterilecek sade mesaj (teknik detay içermez).
  String get customerMessage {
    switch (this) {
      case FulfillmentModel.directOffer:
        return 'Talebiniz uygun ustalara iletildi.';
      case FulfillmentModel.fixedPriceDirect:
        return 'Hizmet bedeli sistem tarafından hesaplandı.';
      case FulfillmentModel.packageCleaning:
        return 'Temizlik paketi oluşturuldu.';
      case FulfillmentModel.discoveryThenWorkplan:
      case FulfillmentModel.turnkeyProject:
        return 'Bu iş için önce saha keşfi yapılacak. Keşif sonrası iş adımları oluşturulacak.';
      case FulfillmentModel.diagnosticThenRepair:
        return 'Bu iş için önce arıza tespiti yapılacak. Onarım teklifi tespit sonrası oluşturulacak.';
      case FulfillmentModel.teamJob:
        return 'Bu iş ekip çalışması gerektirebilir.';
      case FulfillmentModel.recurringService:
        return 'Periyodik hizmet talebiniz oluşturuldu.';
      case FulfillmentModel.complaintInspection:
        return 'Şikayet kontrolü için bir operatör görevlendirilecek.';
    }
  }

  static FulfillmentModel fromKey(String? value) {
    switch ((value ?? '').trim()) {
      case 'fixed_price_direct':
        return FulfillmentModel.fixedPriceDirect;
      case 'diagnostic_then_repair':
        return FulfillmentModel.diagnosticThenRepair;
      case 'discovery_then_workplan':
      case 'discovery_project':
        return FulfillmentModel.discoveryThenWorkplan;
      case 'package_cleaning':
        return FulfillmentModel.packageCleaning;
      case 'recurring_service':
        return FulfillmentModel.recurringService;
      case 'team_job':
        return FulfillmentModel.teamJob;
      case 'turnkey_project':
        return FulfillmentModel.turnkeyProject;
      case 'complaint_inspection':
        return FulfillmentModel.complaintInspection;
      case 'direct_offer':
      default:
        return FulfillmentModel.directOffer;
    }
  }
}

extension PricingModelKey on PricingModel {
  String get key {
    switch (this) {
      case PricingModel.providerOffer:
        return 'provider_offer';
      case PricingModel.fixedPrice:
        return 'fixed_price';
      case PricingModel.fixedDiscoveryFee:
        return 'fixed_discovery_fee';
      case PricingModel.diagnosticFeeThenOffer:
        return 'diagnostic_fee_then_offer';
      case PricingModel.packagePrice:
        return 'package_price';
      case PricingModel.adminQuote:
        return 'admin_quote';
      case PricingModel.recurringContract:
        return 'recurring_contract';
      case PricingModel.fixedInternalFee:
        return 'fixed_internal_fee';
    }
  }
}

extension ServiceFamilyKey on ServiceFamily {
  String get key {
    switch (this) {
      case ServiceFamily.repairTechnical:
        return 'repair_technical';
      case ServiceFamily.renovationProject:
        return 'renovation_project';
      case ServiceFamily.cleaning:
        return 'cleaning';
      case ServiceFamily.washing:
        return 'washing';
      case ServiceFamily.pestControl:
        return 'pest_control';
      case ServiceFamily.hvac:
        return 'hvac';
      case ServiceFamily.appliance:
        return 'appliance';
      case ServiceFamily.paintSurface:
        return 'paint_surface';
      case ServiceFamily.tileFloor:
        return 'tile_floor';
      case ServiceFamily.installation:
        return 'installation';
      case ServiceFamily.movingDebris:
        return 'moving_debris';
      case ServiceFamily.inspectionComplaint:
        return 'inspection_complaint';
    }
  }

  /// Muhasebe servis türü etiketi.
  String get accountingLabel {
    switch (this) {
      case ServiceFamily.renovationProject:
        return 'Keşif Hizmeti';
      case ServiceFamily.cleaning:
        return 'Temizlik Paketi';
      case ServiceFamily.washing:
        return 'Yıkama Hizmeti';
      case ServiceFamily.pestControl:
        return 'İlaçlama Hizmeti';
      case ServiceFamily.appliance:
        return 'Arıza Tespit Hizmeti';
      case ServiceFamily.inspectionComplaint:
        return 'Şikayet Kontrol Hizmeti';
      default:
        return 'Normal Usta Hizmeti';
    }
  }
}

/// Tek bir servis türü konfigürasyonu.
class ServiceTypeConfig {
  const ServiceTypeConfig({
    required this.serviceId,
    required this.serviceName,
    required this.family,
    required this.fulfillmentModel,
    required this.pricingModel,
    this.requiresDiscoveryDefault = false,
    this.requiresDiagnosticDefault = false,
    this.alwaysRequiresDiscovery = false,
    this.canRequireDiscovery = true,
    this.discoverySizeThreshold,
    this.sequentialWorkIndicators = const [],
    this.multiTradeIndicators = const [],
    this.highRiskIndicators = const [],
    this.measurementRequired = false,
    this.teamEligible = false,
    this.directOfferEligible = true,
    this.diagnosticEligible = false,
    this.requiresLiveProof = false,
    this.requiresBeforeAfterMedia = true,
    this.requiresOtpCompletion = true,
    this.supportsFixedPrice = false,
    this.supportsOfferBasedPricing = true,
    this.supportsTeamJob = false,
    this.supportsCorporateJob = false,
    this.supportsRecurring = false,
    this.allowedProviderRoles = const ['provider_normal'],
    this.requiredProviderDocuments = const [],
    this.requiredTrainingModules = const [],
    this.intakeFormSchemaId,
    this.discoveryFormSchemaId,
    this.workflowTemplateId,
    this.riskLevel = 'normal',
    this.safetyNotes,
    this.complaintInspectionAllowed = false,
    this.aliases = const [],
  });

  final String serviceId;
  final String serviceName;
  final ServiceFamily family;
  final FulfillmentModel fulfillmentModel;
  final PricingModel pricingModel;
  final bool requiresDiscoveryDefault;
  final bool requiresDiagnosticDefault;

  /// Katalog keşif yönlendirme alanları (Sprint 1A).
  final bool alwaysRequiresDiscovery;
  final bool canRequireDiscovery;
  final double? discoverySizeThreshold;
  final List<String> sequentialWorkIndicators;
  final List<String> multiTradeIndicators;
  final List<String> highRiskIndicators;
  final bool measurementRequired;
  final bool teamEligible;
  final bool directOfferEligible;
  final bool diagnosticEligible;

  final bool requiresLiveProof;
  final bool requiresBeforeAfterMedia;
  final bool requiresOtpCompletion;
  final bool supportsFixedPrice;
  final bool supportsOfferBasedPricing;
  final bool supportsTeamJob;
  final bool supportsCorporateJob;
  final bool supportsRecurring;
  final List<String> allowedProviderRoles;
  final List<String> requiredProviderDocuments;
  final List<String> requiredTrainingModules;
  final String? intakeFormSchemaId;
  final String? discoveryFormSchemaId;
  final String? workflowTemplateId;
  final String riskLevel;
  final String? safetyNotes;
  final bool complaintInspectionAllowed;

  /// Normalize edilmiş isim eşleştirmesi için ek anahtar kelimeler.
  final List<String> aliases;

  String get normalizedServiceName =>
      CategoryMarketplaceRules.normalizeTr(serviceName);

  String get accountingServiceType => family.accountingLabel;

  Map<String, dynamic> toMap() => {
    'serviceId': serviceId,
    'serviceName': serviceName,
    'normalizedServiceName': normalizedServiceName,
    'serviceGroup': family.key,
    'family': family.key,
    'fulfillmentModel': fulfillmentModel.key,
    'pricingModel': pricingModel.key,
    'requiresDiscoveryDefault': requiresDiscoveryDefault,
    'requiresDiagnosticDefault': requiresDiagnosticDefault,
    'alwaysRequiresDiscovery': alwaysRequiresDiscovery,
    'canRequireDiscovery': canRequireDiscovery,
    'discoverySizeThreshold': discoverySizeThreshold,
    'sequentialWorkIndicators': sequentialWorkIndicators,
    'multiTradeIndicators': multiTradeIndicators,
    'highRiskIndicators': highRiskIndicators,
    'measurementRequired': measurementRequired,
    'teamEligible': teamEligible || supportsTeamJob,
    'directOfferEligible': directOfferEligible,
    'diagnosticEligible': diagnosticEligible || requiresDiagnosticDefault,
    'requiresLiveProof': requiresLiveProof,
    'requiresBeforeAfterMedia': requiresBeforeAfterMedia,
    'requiresOtpCompletion': requiresOtpCompletion,
    'supportsFixedPrice': supportsFixedPrice,
    'supportsOfferBasedPricing': supportsOfferBasedPricing,
    'supportsTeamJob': supportsTeamJob,
    'supportsCorporateJob': supportsCorporateJob,
    'supportsRecurring': supportsRecurring,
    'allowedProviderRoles': allowedProviderRoles,
    'requiredProviderDocuments': requiredProviderDocuments,
    'requiredTrainingModules': requiredTrainingModules,
    'intakeFormSchemaId': intakeFormSchemaId,
    'discoveryFormSchemaId': discoveryFormSchemaId,
    'workflowTemplateId': workflowTemplateId ?? fulfillmentModel.key,
    'accountingServiceType': accountingServiceType,
    'complaintInspectionAllowed': complaintInspectionAllowed,
    'riskLevel': riskLevel,
    'safetyNotes': safetyNotes,
  };
}

/// Kategori konfigürasyonu.
class ServiceCategoryConfig {
  const ServiceCategoryConfig({
    required this.categoryId,
    required this.categoryName,
    required this.family,
    this.displayOrder = 0,
    this.isActive = true,
    this.description,
    this.iconKey,
    this.services = const [],
  });

  final String categoryId;
  final String categoryName;
  final ServiceFamily family;
  final int displayOrder;
  final bool isActive;
  final String? description;
  final String? iconKey;
  final List<ServiceTypeConfig> services;

  String get normalizedCategoryName =>
      CategoryMarketplaceRules.normalizeTr(categoryName);
}

/// Merkezi servis kataloğu — seed veriler + arama/fallback.
class ServiceCatalog {
  ServiceCatalog._();

  // Yaygın rol grupları.
  static const _normal = ['provider_normal'];
  static const _normalEmergency = [
    'provider_normal',
    'provider_badged_emergency',
  ];
  static const _discoveryOperator = ['discovery_operator'];
  static const _complaintOperator = ['complaint_control_operator'];

  static const List<ServiceTypeConfig> _services = [
    // A / F — Teknik onarım (direct offer)
    ServiceTypeConfig(
      serviceId: 'elektrik',
      serviceName: 'Elektrik',
      family: ServiceFamily.repairTechnical,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      diagnosticEligible: true,
      discoverySizeThreshold: 80,
      sequentialWorkIndicators: [
        'komple_tesisat',
        'tesisat_yenileme',
        'panel_yenileme',
      ],
      multiTradeIndicators: ['su_tesisati', 'siva', 'boya'],
      highRiskIndicators: [
        'kaynagi_belirsiz',
        'uncertain_scope',
        'not_sure',
        'kisa_devre',
      ],
      allowedProviderRoles: _normalEmergency,
      intakeFormSchemaId: 'intake_elektrik',
      riskLevel: 'high',
      aliases: ['elektrikci', 'elektrik ariza', 'elektrik tesisat'],
    ),
    ServiceTypeConfig(
      serviceId: 'su_tesisati',
      serviceName: 'Su Tesisatı',
      family: ServiceFamily.repairTechnical,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      diagnosticEligible: true,
      discoverySizeThreshold: 40,
      sequentialWorkIndicators: [
        'komple_tesisat',
        'banyo_tesisati',
        'tesisat_yenileme',
      ],
      multiTradeIndicators: ['elektrik', 'fayans', 'izolasyon'],
      highRiskIndicators: [
        'kaynagi_belirsiz',
        'uncertain_scope',
        'not_sure',
        'kacagi_belirsiz',
        'nem',
      ],
      allowedProviderRoles: _normalEmergency,
      intakeFormSchemaId: 'intake_su_tesisati',
      riskLevel: 'high',
      aliases: ['tesisat', 'su kacagi', 'tikaniklik', 'sihhi tesisat'],
    ),
    ServiceTypeConfig(
      serviceId: 'kucuk_tamir',
      serviceName: 'Küçük Tamir',
      family: ServiceFamily.repairTechnical,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: false,
      allowedProviderRoles: _normal,
      aliases: [
        'tamir',
        'marangoz',
        'mobilya tamiri',
        'kapi tamiri',
        'pencere tamiri',
      ],
    ),

    // B — Tadilat / Renovation (discovery then workplan)
    ServiceTypeConfig(
      serviceId: 'tadilat',
      serviceName: 'Tadilat',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.discoveryThenWorkplan,
      pricingModel: PricingModel.fixedDiscoveryFee,
      requiresDiscoveryDefault: true,
      alwaysRequiresDiscovery: true,
      canRequireDiscovery: true,
      teamEligible: true,
      supportsTeamJob: true,
      directOfferEligible: false,
      measurementRequired: true,
      allowedProviderRoles: _discoveryOperator,
      discoveryFormSchemaId: 'discovery_tadilat',
      intakeFormSchemaId: 'intake_tadilat',
      aliases: ['komple tadilat', 'genel tadilat'],
    ),
    ServiceTypeConfig(
      serviceId: 'banyo_tadilati',
      serviceName: 'Banyo Tadilatı',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.discoveryThenWorkplan,
      pricingModel: PricingModel.fixedDiscoveryFee,
      requiresDiscoveryDefault: true,
      alwaysRequiresDiscovery: true,
      canRequireDiscovery: true,
      teamEligible: true,
      supportsTeamJob: true,
      directOfferEligible: false,
      measurementRequired: true,
      allowedProviderRoles: _discoveryOperator,
      discoveryFormSchemaId: 'discovery_tadilat',
      intakeFormSchemaId: 'intake_tadilat',
      aliases: ['banyo yenileme', 'banyo'],
    ),
    ServiceTypeConfig(
      serviceId: 'mutfak_tadilati',
      serviceName: 'Mutfak Tadilatı',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.discoveryThenWorkplan,
      pricingModel: PricingModel.fixedDiscoveryFee,
      requiresDiscoveryDefault: true,
      alwaysRequiresDiscovery: true,
      canRequireDiscovery: true,
      teamEligible: true,
      supportsTeamJob: true,
      directOfferEligible: false,
      measurementRequired: true,
      allowedProviderRoles: _discoveryOperator,
      discoveryFormSchemaId: 'discovery_tadilat',
      intakeFormSchemaId: 'intake_tadilat',
      aliases: ['mutfak yenileme', 'mutfak'],
    ),

    // H — Boya / yüzey
    ServiceTypeConfig(
      serviceId: 'boya_badana',
      serviceName: 'Boya Badana',
      family: ServiceFamily.paintSurface,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      discoverySizeThreshold: 40,
      sequentialWorkIndicators: ['alci', 'siva', 'cok_oda', 'esyali'],
      multiTradeIndicators: ['alci', 'siva', 'elektrik'],
      highRiskIndicators: [
        'dis_cephe',
        'iskele',
        'yukseklik',
        'exterior',
        'scaffolding',
        'lift_required',
      ],
      measurementRequired: false,
      teamEligible: true,
      supportsTeamJob: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_boya',
      aliases: ['boya', 'badana', 'duvar tamiri', 'alci', 'siva'],
    ),

    // I — Fayans / zemin
    ServiceTypeConfig(
      serviceId: 'fayans_seramik',
      serviceName: 'Fayans / Seramik',
      family: ServiceFamily.tileFloor,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      discoverySizeThreshold: 15,
      sequentialWorkIndicators: ['sokum', 'izolasyon', 'tesisat', 'sap'],
      multiTradeIndicators: ['su_tesisati', 'izolasyon', 'elektrik'],
      highRiskIndicators: ['nem', 'waterproofing', 'izolasyon', 'demolition'],
      measurementRequired: false,
      teamEligible: true,
      supportsTeamJob: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_fayans',
      aliases: [
        'fayans',
        'seramik',
        'parke',
        'zemin kaplama',
        'derz',
        'silikon',
      ],
    ),

    // C — Temizlik (package)
    ServiceTypeConfig(
      serviceId: 'temizlik',
      serviceName: 'Temizlik',
      family: ServiceFamily.cleaning,
      fulfillmentModel: FulfillmentModel.packageCleaning,
      pricingModel: PricingModel.packagePrice,
      supportsFixedPrice: true,
      supportsTeamJob: true,
      supportsCorporateJob: true,
      canRequireDiscovery: false,
      teamEligible: true,
      discoverySizeThreshold: 200,
      highRiskIndicators: ['post_construction', 'insaat_sonrasi', 'corporate'],
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_temizlik',
      workflowTemplateId: 'package_cleaning',
      aliases: [
        'ev temizligi',
        'ofis temizligi',
        'insaat sonrasi temizlik',
        'detay temizlik',
      ],
    ),

    // D — Yıkama (fixed / package)
    ServiceTypeConfig(
      serviceId: 'hali_yikama',
      serviceName: 'Halı Yıkama',
      family: ServiceFamily.washing,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.packagePrice,
      supportsFixedPrice: true,
      supportsOfferBasedPricing: false,
      requiresLiveProof: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_yikama',
      workflowTemplateId: 'fixed_price_direct',
      aliases: ['hali'],
    ),
    ServiceTypeConfig(
      serviceId: 'koltuk_yikama',
      serviceName: 'Koltuk Yıkama',
      family: ServiceFamily.washing,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.packagePrice,
      supportsFixedPrice: true,
      supportsOfferBasedPricing: false,
      requiresLiveProof: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_yikama',
      workflowTemplateId: 'fixed_price_direct',
      aliases: ['koltuk'],
    ),
    ServiceTypeConfig(
      serviceId: 'yatak_yikama',
      serviceName: 'Yatak Yıkama',
      family: ServiceFamily.washing,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.packagePrice,
      supportsFixedPrice: true,
      supportsOfferBasedPricing: false,
      requiresLiveProof: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_yikama',
      workflowTemplateId: 'fixed_price_direct',
      aliases: ['yatak', 'baza'],
    ),
    ServiceTypeConfig(
      serviceId: 'perde_yikama',
      serviceName: 'Perde Yıkama',
      family: ServiceFamily.washing,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.packagePrice,
      supportsFixedPrice: true,
      supportsOfferBasedPricing: false,
      requiresLiveProof: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_yikama',
      workflowTemplateId: 'fixed_price_direct',
      aliases: ['perde'],
    ),

    // E — İlaçlama / haşere (regulated) — canonical id: pest_control
    ServiceTypeConfig(
      serviceId: 'pest_control',
      serviceName: 'İlaçlama / Haşere',
      family: ServiceFamily.pestControl,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.fixedPrice,
      requiresDiagnosticDefault: false,
      supportsFixedPrice: true,
      supportsRecurring: true,
      supportsCorporateJob: true,
      allowedProviderRoles: ['licensed_pest_control'],
      requiredProviderDocuments: [
        'pest_application_permit',
        'ilaclama_yetki_belgesi',
        'biyosidal_uygulama_belgesi',
      ],
      intakeFormSchemaId: 'intake_pest_control',
      discoveryFormSchemaId: 'discovery_pest',
      workflowTemplateId: 'fixed_price_direct',
      riskLevel: 'high',
      safetyNotes:
          'Yalnızca yetkili ilaçlama işletmeleri / uygulayıcılar teklif verebilir.',
      aliases: [
        'ilaclama',
        'haşere',
        'hasere',
        'hamam bocegi',
        'karinca',
        'fare',
        'kemirgen',
        'tahta kurusu',
        'pire',
        'cockroach_and_ant',
        'bedbug',
        'flea_and_tick',
        'mosquito_and_fly',
        'rodent_control',
        'moth_and_storage_pests',
        'general_pest_inspection',
        'building_common_area_pest_control',
        'recurring_pest_control_plan',
      ],
    ),
    // Periyodik bakım — iş paketleri mevcut kategorilerden üretilir
    ServiceTypeConfig(
      serviceId: 'periodic_maintenance',
      serviceName: 'Periyodik Bakım',
      family: ServiceFamily.repairTechnical,
      fulfillmentModel: FulfillmentModel.recurringService,
      pricingModel: PricingModel.recurringContract,
      supportsRecurring: true,
      supportsCorporateJob: true,
      supportsTeamJob: true,
      teamEligible: true,
      canRequireDiscovery: true,
      allowedProviderRoles: [
        'provider_normal',
        'authorized_periodic_control_specialist',
      ],
      requiredProviderDocuments: [],
      intakeFormSchemaId: 'intake_periodic_maintenance',
      workflowTemplateId: 'recurring_service',
      riskLevel: 'medium',
      safetyNotes:
          'Her iş paketi kendi kategorisine yetkili ustaya açılır; resmi kontrol paketleri uzman yetkisi ister.',
      aliases: [
        'periyodik bakim',
        'bakim plani',
        'önleyici bakim',
        'onleyici bakim',
      ],
    ),

    // F — Klima / HVAC
    ServiceTypeConfig(
      serviceId: 'klima',
      serviceName: 'Klima',
      family: ServiceFamily.hvac,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.fixedPrice,
      supportsFixedPrice: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_klima',
      riskLevel: 'high',
      safetyNotes: 'Gaz/elektrik güvenliği ve yükseklik riskine dikkat.',
      aliases: [
        'klima bakim',
        'klima temizlik',
        'klima ariza',
        'klima montaj',
        'hvac',
      ],
    ),

    // G — Beyaz eşya
    ServiceTypeConfig(
      serviceId: 'beyaz_esya',
      serviceName: 'Beyaz Eşya',
      family: ServiceFamily.appliance,
      fulfillmentModel: FulfillmentModel.diagnosticThenRepair,
      pricingModel: PricingModel.diagnosticFeeThenOffer,
      requiresDiagnosticDefault: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_beyaz_esya',
      workflowTemplateId: 'diagnostic_then_repair',
      aliases: [
        'camasir makinesi',
        'bulasik makinesi',
        'buzdolabi',
        'firin',
        'ocak',
        'davlumbaz',
      ],
    ),

    // J — Montaj
    ServiceTypeConfig(
      serviceId: 'montaj',
      serviceName: 'Montaj',
      family: ServiceFamily.installation,
      fulfillmentModel: FulfillmentModel.fixedPriceDirect,
      pricingModel: PricingModel.fixedPrice,
      supportsFixedPrice: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_montaj',
      aliases: [
        'mobilya montaj',
        'raf montaj',
        'perde montaj',
        'tv aski',
        'avize',
        'dusakabin',
        'dolap',
      ],
    ),

    // Proje iş kalemleri
    ServiceTypeConfig(
      serviceId: 'kirim_sokum',
      serviceName: 'Kırım / Söküm',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: false,
      teamEligible: true,
      supportsTeamJob: true,
      allowedProviderRoles: _normal,
      aliases: [
        'kirim',
        'sokum',
        'yikim',
        'demolition',
        'demolition_removal',
        'kirim_sokum',
      ],
    ),
    ServiceTypeConfig(
      serviceId: 'moloz_nakliye',
      serviceName: 'Moloz / Nakliye Destek',
      family: ServiceFamily.movingDebris,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      supportsTeamJob: true,
      teamEligible: true,
      allowedProviderRoles: _normal,
      intakeFormSchemaId: 'intake_moloz',
      aliases: [
        'moloz',
        'atik',
        'hafriyat',
        'insaat atigi',
        'cuval moloz',
        'removal',
        'debris_removal',
        'waste_removal',
        'moloz_tahliye',
      ],
    ),
    ServiceTypeConfig(
      serviceId: 'alci_siva',
      serviceName: 'Alçı / Sıva',
      family: ServiceFamily.paintSurface,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      allowedProviderRoles: _normal,
      aliases: ['alci', 'siva', 'alci siva'],
    ),
    ServiceTypeConfig(
      serviceId: 'su_yalitimi',
      serviceName: 'Su Yalıtımı',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      allowedProviderRoles: _normal,
      aliases: ['izolasyon', 'su izolasyonu', 'yalitim', 'waterproofing'],
    ),
    ServiceTypeConfig(
      serviceId: 'marangoz_dolap',
      serviceName: 'Marangoz / Dolap',
      family: ServiceFamily.installation,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: false,
      allowedProviderRoles: _normal,
      aliases: ['marangoz', 'dolap', 'mobilya'],
    ),
    ServiceTypeConfig(
      serviceId: 'sap_zemin',
      serviceName: 'Şap / Zemin Hazırlığı',
      family: ServiceFamily.tileFloor,
      fulfillmentModel: FulfillmentModel.directOffer,
      pricingModel: PricingModel.providerOffer,
      canRequireDiscovery: true,
      allowedProviderRoles: _normal,
      aliases: ['sap', 'zemin hazirlik', 'screed'],
    ),

    // K — Çatı / Teras / İzolasyon
    ServiceTypeConfig(
      serviceId: 'cati_teras_izolasyon',
      serviceName: 'Çatı / Teras / İzolasyon',
      family: ServiceFamily.renovationProject,
      fulfillmentModel: FulfillmentModel.discoveryThenWorkplan,
      pricingModel: PricingModel.fixedDiscoveryFee,
      requiresDiscoveryDefault: true,
      alwaysRequiresDiscovery: true,
      canRequireDiscovery: true,
      measurementRequired: true,
      teamEligible: true,
      supportsTeamJob: true,
      directOfferEligible: false,
      highRiskIndicators: ['yukseklik', 'iskele', 'nem', 'waterproofing'],
      allowedProviderRoles: _discoveryOperator,
      discoveryFormSchemaId: 'discovery_tadilat',
      intakeFormSchemaId: 'intake_tadilat',
      riskLevel: 'high',
      aliases: ['cati', 'teras', 'izolasyon', 'su yalitimi', 'membran'],
    ),

    // L — Şikayet kontrol (operator)
    ServiceTypeConfig(
      serviceId: 'sikayet_kontrol',
      serviceName: 'Şikayet Kontrol',
      family: ServiceFamily.inspectionComplaint,
      fulfillmentModel: FulfillmentModel.complaintInspection,
      pricingModel: PricingModel.fixedInternalFee,
      supportsOfferBasedPricing: false,
      requiresBeforeAfterMedia: false,
      requiresOtpCompletion: false,
      allowedProviderRoles: _complaintOperator,
      complaintInspectionAllowed: true,
      workflowTemplateId: 'complaint_inspection',
      aliases: ['sikayet kontrolu', 'kalite kontrol', 'eksik is tespiti'],
    ),
  ];

  static List<ServiceTypeConfig> get all => _services;

  /// Fallback güvenli varsayılan: teklif tabanlı direkt iş.
  static const ServiceTypeConfig fallback = ServiceTypeConfig(
    serviceId: 'genel',
    serviceName: 'Genel Hizmet',
    family: ServiceFamily.repairTechnical,
    fulfillmentModel: FulfillmentModel.directOffer,
    pricingModel: PricingModel.providerOffer,
    allowedProviderRoles: _normal,
  );

  static ServiceTypeConfig? byServiceId(String? serviceId) {
    if (serviceId == null || serviceId.trim().isEmpty) return null;
    final norm = CategoryMarketplaceRules.normalizeTr(
      serviceId,
    ).replaceAll(' ', '_');
    for (final s in _services) {
      if (s.serviceId == serviceId || s.serviceId == norm) return s;
    }
    for (final s in _services) {
      for (final alias in s.aliases) {
        final a = CategoryMarketplaceRules.normalizeTr(
          alias,
        ).replaceAll(' ', '_');
        if (a == norm || alias == serviceId) return s;
      }
    }
    return null;
  }

  /// Kategori/servis adına göre çözümleme (normalize + alias + contains).
  static ServiceTypeConfig? resolve({
    String? serviceId,
    String? serviceName,
    String? categoryId,
    String? categoryName,
  }) {
    final direct = byServiceId(serviceId) ?? byServiceId(categoryId);
    if (direct != null) return direct;

    final candidates = <String>[
      CategoryMarketplaceRules.normalizeTr(serviceName),
      CategoryMarketplaceRules.normalizeTr(categoryName),
    ].where((e) => e.isNotEmpty).toList();
    if (candidates.isEmpty) return null;

    // 1) Tam/normalize isim eşleşmesi.
    for (final c in candidates) {
      for (final s in _services) {
        if (s.normalizedServiceName == c) return s;
      }
    }
    // 2) Alias / contains eşleşmesi.
    for (final c in candidates) {
      for (final s in _services) {
        if (c.contains(s.normalizedServiceName) ||
            s.normalizedServiceName.contains(c)) {
          return s;
        }
        for (final alias in s.aliases) {
          final na = CategoryMarketplaceRules.normalizeTr(alias);
          if (na.isNotEmpty && c.contains(na)) return s;
        }
      }
    }
    return null;
  }

  /// Config bulunamazsa güvenli fallback döner (asla null/crash yok).
  static ServiceTypeConfig resolveOrFallback({
    String? serviceId,
    String? serviceName,
    String? categoryId,
    String? categoryName,
  }) {
    return resolve(
          serviceId: serviceId,
          serviceName: serviceName,
          categoryId: categoryId,
          categoryName: categoryName,
        ) ??
        fallback;
  }
}
