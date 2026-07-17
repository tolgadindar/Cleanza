import '../marketplace/category_marketplace_rules.dart';
import 'catalog_models.dart';
import 'discovery_level.dart';
import 'domains/cleaning_domain.dart';
import 'domains/door_window_domain.dart';
import 'domains/electrical_domain.dart';
import 'domains/hvac_domain.dart';
import 'domains/installation_domain.dart';
import 'domains/landscaping_domain.dart';
import 'domains/painting_domain.dart';
import 'domains/periodic_maintenance_domain.dart';
import 'domains/pest_control_domain.dart';
import 'domains/plumbing_domain.dart';
import 'domains/renovation_domain.dart';
import 'domains/white_goods_domain.dart';

/// 12 home-domain category registry with master-spec subcategories.
///
/// Operational matching still uses [ServiceCatalog]; project trades use
/// [ProjectTradeRegistry]; master taxonomy remains in [MasterCategoryCatalog].
class CanonicalCategoryRegistry {
  CanonicalCategoryRegistry._();

  static const version = 'canonical_category_registry_v1';

  static final List<CanonicalCategory> all = List.unmodifiable([
    cleaningDomain(),
    plumbingDomain(),
    electricalDomain(),
    paintingDomain(),
    installationDomain(),
    renovationDomain(),
    whiteGoodsDomain(),
    hvacDomain(),
    landscapingDomain(),
    doorWindowDomain(),
    pestControlDomain(),
    periodicMaintenanceDomain(),
  ]);

  static final Map<String, CanonicalCategory> _byId = {
    for (final c in all) c.id: c,
  };

  static final Map<String, String> _aliasToCategoryId = () {
    final map = <String, String>{};
    for (final c in all) {
      map[c.id] = c.id;
      for (final a in c.aliases) {
        map[CategoryMarketplaceRules.normalizeTr(a)] = c.id;
      }
    }
    return map;
  }();

  static final Map<String, CanonicalSubcategory> _subById = () {
    final map = <String, CanonicalSubcategory>{};
    for (final c in all) {
      for (final s in c.subcategories) {
        map[s.id] = s;
        for (final a in s.aliases) {
          map[CategoryMarketplaceRules.normalizeTr(a)] = s;
        }
      }
    }
    return map;
  }();

  static List<CanonicalSubcategory> get allSubcategories => [
    for (final c in all) ...c.subcategories,
  ];

  static int get categoryCount => all.length;

  static int get subcategoryCount => allSubcategories.length;

  static CanonicalCategory? categoryById(String? raw) {
    final key = resolveCategoryId(raw);
    if (key == null) return null;
    return _byId[key];
  }

  static CanonicalSubcategory? subcategoryById(String? raw) {
    final key = CategoryMarketplaceRules.normalizeTr(raw);
    if (key.isEmpty) return null;
    return _subById[key];
  }

  /// Resolve home / legacy / master aliases to a canonical 12-domain category id.
  static String? resolveCategoryId(String? raw) {
    final key = CategoryMarketplaceRules.normalizeTr(raw);
    if (key.isEmpty) return null;
    return _aliasToCategoryId[key] ?? (_byId.containsKey(key) ? key : null);
  }

  static DiscoveryLevel? defaultDiscoveryLevel({
    String? categoryId,
    String? subcategoryId,
  }) {
    final sub = subcategoryById(subcategoryId);
    if (sub != null) return sub.defaultDiscoveryLevel;
    final cat = categoryById(categoryId);
    if (cat == null || cat.subcategories.isEmpty) return null;
    return cat.subcategories.first.defaultDiscoveryLevel;
  }

  static bool hasUniqueCategoryIds() {
    final ids = all.map((c) => c.id).toList();
    return ids.toSet().length == ids.length;
  }

  static bool hasUniqueSubcategoryIds() {
    final ids = allSubcategories.map((s) => s.id).toList();
    return ids.toSet().length == ids.length;
  }

  /// Alias map for CategoryIdRegistry alignment (canonical write targets).
  static Map<String, String> legacyAliasTargets() {
    final map = <String, String>{};
    for (final c in all) {
      map[c.id] = c.id;
      for (final a in c.aliases) {
        map[CategoryMarketplaceRules.normalizeTr(a)] = c.id;
      }
    }
    return map;
  }
}
