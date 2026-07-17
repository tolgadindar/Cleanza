/// Kanonik proje iş kalemleri — keşif/workplan/eş eşleşmesi tek kaynak.
library;

import 'service_catalog.dart';

class ProjectTradeDefinition {
  const ProjectTradeDefinition({
    required this.tradeId,
    required this.displayName,
    required this.serviceId,
    required this.categoryId,
    required this.categoryName,
    required this.defaultPhase,
    required this.sortOrder,
    required this.aliases,
    this.isActive = true,
    this.isProjectTrade = true,
    this.supportsDiscoveryProjects = true,
    this.supportsStepByStep = true,
    this.supportsTeamMode = true,
    this.individualProviderEligible = true,
    this.teamEligible = true,
    this.specialDocumentRequired = false,
    this.providerType = 'provider_normal',
    this.requiredDocuments = const [],
    this.requiredTraining = const [],
  });

  final String tradeId;
  final String displayName;
  final String serviceId;
  final String categoryId;
  final String categoryName;
  final int defaultPhase;
  final int sortOrder;
  final List<String> aliases;
  final bool isActive;
  final bool isProjectTrade;
  final bool supportsDiscoveryProjects;
  final bool supportsStepByStep;
  final bool supportsTeamMode;
  final bool individualProviderEligible;
  final bool teamEligible;
  final bool specialDocumentRequired;
  final String providerType;
  final List<String> requiredDocuments;
  final List<String> requiredTraining;

  String get serviceName {
    final svc = ServiceCatalog.byServiceId(serviceId);
    return svc?.serviceName ?? displayName;
  }

  Map<String, dynamic> toMap() => {
    'tradeId': tradeId,
    'categoryId': categoryId,
    'serviceId': serviceId,
    'categoryName': categoryName,
    'serviceName': serviceName,
    'displayName': displayName,
    'isActive': isActive,
    'isProjectTrade': isProjectTrade,
    'supportsDiscoveryProjects': supportsDiscoveryProjects,
    'supportsStepByStep': supportsStepByStep,
    'supportsTeamMode': supportsTeamMode,
    'providerType': providerType,
    'requiredDocuments': requiredDocuments,
    'requiredTraining': requiredTraining,
    'aliases': aliases,
    'sortOrder': sortOrder,
    'defaultPhase': defaultPhase,
    'individualProviderEligible': individualProviderEligible,
    'teamEligible': teamEligible,
    'specialDocumentRequired': specialDocumentRequired,
  };
}

/// Alias + legacy `needs_*` → kanonik tradeId.
class ProjectTradeRegistry {
  ProjectTradeRegistry._();

  static const all = <ProjectTradeDefinition>[
    ProjectTradeDefinition(
      tradeId: 'demolition_removal',
      displayName: 'Kırım / Söküm',
      serviceId: 'kirim_sokum',
      categoryId: 'kirim_sokum',
      categoryName: 'Kırım / Söküm',
      defaultPhase: 0,
      sortOrder: 10,
      aliases: [
        'kirim',
        'sokum',
        'kirim / sokum',
        'kirim/sokum',
        'yikim',
        'sokum isleri',
        'needs_demolition',
        'demolition',
        'demolition_removal',
        'kirim_sokum',
      ],
      teamEligible: true,
    ),
    ProjectTradeDefinition(
      tradeId: 'debris_transport',
      displayName: 'Moloz / Nakliye',
      serviceId: 'moloz_nakliye',
      categoryId: 'moloz_nakliye',
      categoryName: 'Moloz / Nakliye',
      defaultPhase: 1,
      sortOrder: 20,
      aliases: [
        'moloz',
        'moloz tasima',
        'moloz/nakliye',
        'moloz / nakliye',
        'hafriyat',
        'nakliye',
        'needs_hauling',
        'moloz / nakliye destek',
        'removal',
        'debris_removal',
        'waste_removal',
        'moloz_nakliye',
        'moloz_tahliye',
      ],
      teamEligible: true,
    ),
    ProjectTradeDefinition(
      tradeId: 'rough_plaster',
      displayName: 'Alçı / Sıva',
      serviceId: 'alci_siva',
      categoryId: 'alci_siva',
      categoryName: 'Alçı / Sıva',
      defaultPhase: 4,
      sortOrder: 60,
      aliases: ['alci', 'siva', 'alci / siva', 'alci siva', 'needs_masonry'],
    ),
    ProjectTradeDefinition(
      tradeId: 'waterproofing',
      displayName: 'Su Yalıtımı',
      serviceId: 'su_yalitimi',
      categoryId: 'su_yalitimi',
      categoryName: 'Su Yalıtımı',
      defaultPhase: 3,
      sortOrder: 50,
      aliases: [
        'su izolasyonu',
        'izolasyon',
        'su yalitimi',
        'yalitim',
        'membran',
        'needs_waterproofing',
      ],
      specialDocumentRequired: false,
    ),
    ProjectTradeDefinition(
      tradeId: 'tile_ceramic',
      displayName: 'Fayans / Seramik',
      serviceId: 'fayans_seramik',
      categoryId: 'fayans_seramik',
      categoryName: 'Fayans / Seramik',
      defaultPhase: 5,
      sortOrder: 70,
      aliases: ['fayans', 'seramik', 'fayans / seramik', 'needs_tile'],
    ),
    ProjectTradeDefinition(
      tradeId: 'electrical_infrastructure',
      displayName: 'Elektrik Altyapısı',
      serviceId: 'elektrik',
      categoryId: 'elektrik',
      categoryName: 'Elektrik',
      defaultPhase: 2,
      sortOrder: 30,
      aliases: [
        'elektrik',
        'elektrik altyapisi',
        'elektrik tesisat',
        'needs_electrical',
      ],
    ),
    ProjectTradeDefinition(
      tradeId: 'plumbing_infrastructure',
      displayName: 'Su Tesisatı Altyapısı',
      serviceId: 'su_tesisati',
      categoryId: 'su_tesisati',
      categoryName: 'Su Tesisatı',
      defaultPhase: 2,
      sortOrder: 40,
      aliases: [
        'su tesisati',
        'tesisat',
        'su tesisati altyapisi',
        'needs_plumbing',
      ],
    ),
    ProjectTradeDefinition(
      tradeId: 'carpentry_cabinet',
      displayName: 'Marangoz / Dolap',
      serviceId: 'marangoz_dolap',
      categoryId: 'marangoz_dolap',
      categoryName: 'Marangoz / Dolap',
      defaultPhase: 7,
      sortOrder: 90,
      aliases: [
        'marangoz',
        'dolap',
        'marangoz / dolap',
        'mobilya',
        'needs_carpentry',
      ],
    ),
    ProjectTradeDefinition(
      tradeId: 'installation_assembly',
      displayName: 'Montaj',
      serviceId: 'montaj',
      categoryId: 'montaj',
      categoryName: 'Montaj',
      defaultPhase: 7,
      sortOrder: 100,
      aliases: ['montaj', 'cam balkon', 'needs_glazing', 'assembly'],
    ),
    ProjectTradeDefinition(
      tradeId: 'screed_floor_preparation',
      displayName: 'Şap / Zemin Hazırlığı',
      serviceId: 'sap_zemin',
      categoryId: 'sap_zemin',
      categoryName: 'Şap / Zemin Hazırlığı',
      defaultPhase: 4,
      sortOrder: 65,
      aliases: [
        'sap',
        'zemin',
        'sap / zemin',
        'zemin hazirlik',
        'needs_screed',
      ],
    ),
    ProjectTradeDefinition(
      tradeId: 'painting_finishing',
      displayName: 'Boya / Final Uygulama',
      serviceId: 'boya_badana',
      categoryId: 'boya_badana',
      categoryName: 'Boya Badana',
      defaultPhase: 6,
      sortOrder: 80,
      aliases: [
        'boya',
        'badana',
        'boya badana',
        'boya / final',
        'dis cephe',
        'needs_paint',
      ],
    ),
    ProjectTradeDefinition(
      tradeId: 'post_construction_cleaning',
      displayName: 'İnşaat Sonrası Temizlik',
      serviceId: 'temizlik',
      categoryId: 'temizlik',
      categoryName: 'Temizlik',
      defaultPhase: 8,
      sortOrder: 110,
      aliases: [
        'temizlik',
        'final temizlik',
        'insaat sonrasi temizlik',
        'post construction',
        'needs_cleaning',
      ],
      teamEligible: true,
    ),
  ];

  static String normalizeKey(String? raw) {
    if (raw == null) return '';
    var s = raw.trim().toLowerCase();
    const map = {
      'ç': 'c',
      'ğ': 'g',
      'ı': 'i',
      'ö': 'o',
      'ş': 's',
      'ü': 'u',
      'Ç': 'c',
      'Ğ': 'g',
      'İ': 'i',
      'Ö': 'o',
      'Ş': 's',
      'Ü': 'u',
    };
    for (final e in map.entries) {
      s = s.replaceAll(e.key, e.value);
    }
    return s.replaceAll(RegExp(r'[^a-z0-9]+'), ' ').trim();
  }

  static ProjectTradeDefinition? byTradeId(String? tradeId) {
    final id = tradeId?.trim();
    if (id == null || id.isEmpty) return null;
    for (final t in all) {
      if (t.tradeId == id) return t;
    }
    return null;
  }

  static ProjectTradeDefinition? resolve(String? raw) {
    final n = normalizeKey(raw);
    if (n.isEmpty) return null;

    for (final t in all) {
      if (normalizeKey(t.tradeId) == n) return t;
      if (normalizeKey(t.displayName) == n) return t;
      if (normalizeKey(t.serviceId) == n) return t;
      if (normalizeKey(t.categoryName) == n) return t;
      for (final a in t.aliases) {
        if (normalizeKey(a) == n) return t;
        if (n.contains(normalizeKey(a)) || normalizeKey(a).contains(n)) {
          // Prefer exact alias match over contains — skip loose contains here.
        }
      }
    }

    // Exact alias pass
    for (final t in all) {
      for (final a in t.aliases) {
        if (normalizeKey(a) == n) return t;
      }
    }

    // Legacy needs_* and label contains
    for (final t in all) {
      for (final a in t.aliases) {
        final an = normalizeKey(a);
        if (an.length >= 4 && (n.contains(an) || an.contains(n))) return t;
      }
      final dn = normalizeKey(t.displayName);
      if (dn.length >= 4 && (n.contains(dn) || dn.contains(n))) return t;
    }
    return null;
  }

  static String? normalizeToTradeId(String? raw) => resolve(raw)?.tradeId;

  static List<ProjectTradeDefinition> activeProjectTrades() =>
      all.where((t) => t.isActive && t.isProjectTrade).toList();

  static List<String> allActiveTradeIds() =>
      activeProjectTrades().map((t) => t.tradeId).toList();

  static List<String> allActiveServiceIds() =>
      activeProjectTrades().map((t) => t.serviceId).toSet().toList();

  static List<String> allActiveCategoryIds() =>
      activeProjectTrades().map((t) => t.categoryId).toSet().toList();

  static List<String> allActiveDisplayNames() =>
      activeProjectTrades().map((t) => t.displayName).toList();
}
