import '../services/project_trade_registry.dart';
import '../services/service_catalog.dart';

/// Resolves legacy aliases / display labels to canonical catalog service IDs.
///
/// Authorization must use these IDs — never raw English aliases or UI labels.
class ServiceCatalogIdResolver {
  ServiceCatalogIdResolver._();

  /// Extra aliases not yet listed on every registry entry.
  static const _extraAliases = <String, String>{
    'demolition': 'kirim_sokum',
    'demolition_work': 'kirim_sokum',
    'demolition_removal': 'kirim_sokum',
    'kirim_sokum': 'kirim_sokum',
    'kırım_söküm': 'kirim_sokum',
    'removal': 'moloz_nakliye',
    'debris_removal': 'moloz_nakliye',
    'waste_removal': 'moloz_nakliye',
    'debris_transport': 'moloz_nakliye',
    'moloz_nakliye': 'moloz_nakliye',
    'moloz_tahliye': 'moloz_nakliye',
    'moloz_hafriyat': 'moloz_nakliye',
    'electrical': 'elektrik',
    'electricity': 'elektrik',
    'electrical_infrastructure': 'elektrik',
    'plumbing': 'su_tesisati',
    'plumbing_infrastructure': 'su_tesisati',
    'tesisat': 'su_tesisati',
    'waterproofing': 'su_yalitimi',
    'tile': 'fayans_seramik',
    'tiling': 'fayans_seramik',
    'ceramic': 'fayans_seramik',
    'tile_ceramic': 'fayans_seramik',
    'fayans': 'fayans_seramik',
    'rough_plaster': 'alci_siva',
    'screed_floor_preparation': 'sap_zemin',
    'painting_finishing': 'boya_badana',
    'installation': 'montaj',
    'assembly': 'montaj',
    'cleaning': 'temizlik',
    'post_construction_cleaning': 'temizlik',
    'insaat_sonrasi_temizlik': 'temizlik',
  };

  /// Turkish offer-form titles (never English aliases).
  static const _offerTitlesTr = <String, String>{
    'kirim_sokum': 'Kırım ve Söküm',
    'moloz_nakliye': 'Moloz ve Atık Tahliyesi',
    'elektrik': 'Elektrik Altyapısı',
    'su_tesisati': 'Su Tesisatı Altyapısı',
    'fayans_seramik': 'Fayans ve Seramik Uygulaması',
    'fayans': 'Fayans ve Seramik Uygulaması',
    'sap_zemin': 'Şap ve Zemin Hazırlığı',
    'su_yalitimi': 'Su Yalıtımı',
    'alci_siva': 'Kaba Sıva ve Yüzey Düzeltme',
    'boya_badana': 'Boya ve Final Düzeltmeleri',
    'temizlik': 'İnşaat Sonrası Detaylı Temizlik',
    'montaj': 'Montaj',
    'marangoz_dolap': 'Marangoz / Dolap',
  };

  static String normalizeKey(String? raw) =>
      ProjectTradeRegistry.normalizeKey(raw);

  /// Canonical service ID for eligibility matching.
  static String? resolveServiceId(String? raw) {
    final trimmed = raw?.trim() ?? '';
    if (trimmed.isEmpty) return null;

    final key = normalizeKey(trimmed).replaceAll(' ', '_');
    final compact = normalizeKey(trimmed).replaceAll(' ', '');

    final extra = _extraAliases[trimmed.toLowerCase()] ??
        _extraAliases[key] ??
        _extraAliases[compact];
    if (extra != null) return extra;

    final trade = ProjectTradeRegistry.resolve(trimmed);
    if (trade != null) return trade.serviceId;

    final byService = ServiceCatalog.byServiceId(trimmed);
    if (byService != null) return byService.serviceId;

    // Alias scan on service catalog
    final n = normalizeKey(trimmed);
    for (final s in ServiceCatalog.all) {
      if (normalizeKey(s.serviceId) == n) return s.serviceId;
      if (normalizeKey(s.serviceName) == n) return s.serviceId;
      for (final a in s.aliases) {
        if (normalizeKey(a) == n) return s.serviceId;
      }
    }
    return null;
  }

  static String? resolveCategoryId(String? raw) {
    final trade = ProjectTradeRegistry.resolve(raw);
    if (trade != null) return trade.categoryId;
    return resolveServiceId(raw);
  }

  static String displayNameTr(String? rawOrCanonical) =>
      offerDisplayNameTr(rawOrCanonical);

  /// User-facing Turkish title for offer/eligibility UI.
  static String offerDisplayNameTr(String? rawOrCanonical) {
    final serviceId =
        resolveServiceId(rawOrCanonical) ?? rawOrCanonical?.trim() ?? '';
    if (serviceId.isEmpty) return 'gerekli uzmanlık';

    final mapped = _offerTitlesTr[serviceId];
    if (mapped != null) return mapped;

    for (final t in ProjectTradeRegistry.all) {
      if (t.serviceId == serviceId || t.categoryId == serviceId) {
        return t.displayName;
      }
    }

    final svc = ServiceCatalog.byServiceId(serviceId);
    if (svc != null) return svc.serviceName;

    // Never echo English aliases / tradeIds to users.
    final lower = serviceId.toLowerCase();
    if (lower.contains('_') ||
        lower == 'demolition' ||
        lower == 'removal' ||
        lower == 'electrical' ||
        lower == 'plumbing' ||
        lower == 'waterproofing') {
      return 'gerekli uzmanlık';
    }
    return serviceId;
  }

  /// Expand comma-joined legacy blobs such as `"demolition,removal"`.
  static List<String> expandRequirementTokens(Iterable<String> raw) {
    final out = <String>[];
    for (final r in raw) {
      for (final part in r.split(RegExp(r'[,;/|]+'))) {
        final t = part.trim();
        if (t.isNotEmpty) out.add(t);
      }
    }
    return out;
  }

  static List<String> normalizeRequirementList(Iterable<String> raw) {
    final out = <String>{};
    for (final r in expandRequirementTokens(raw)) {
      final id = resolveServiceId(r);
      if (id != null && id.isNotEmpty) out.add(id);
    }
    return out.toList();
  }

  /// All team-eligible canonical service IDs (for Super Test coverage).
  static List<String> allTeamEligibleServiceIds() {
    return ProjectTradeRegistry.all
        .where((t) => t.teamEligible)
        .map((t) => t.serviceId)
        .toSet()
        .toList();
  }
}
