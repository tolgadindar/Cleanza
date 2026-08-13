import '../../core/catalog/canonical_category_registry.dart';
import '../../core/catalog/catalog_models.dart';
import '../../core/marketplace/category_id_registry.dart';
import '../../core/marketplace/category_marketplace_rules.dart';
import 'job_intake_config.dart';
import 'models/job_intake_models.dart';

/// Bridges [CanonicalCategoryRegistry] with static [JobIntakeConfig] for
/// system-wide wizard audits, tests, and canonical ID resolution.
class JobIntakeRegistry {
  JobIntakeRegistry._();

  static List<JobIntakeCategoryConfig> get allEnabled => JobIntakeConfig.all;

  static int get categoryCount => allEnabled.length;

  /// Resolves intake config by canonical id, intake id, label, or alias.
  static JobIntakeCategoryConfig resolve(String raw) {
    final byConfig = JobIntakeConfig.byCanonicalId(raw);
    if (byConfig != null) return byConfig;
    return JobIntakeConfig.resolveCategory(raw);
  }

  static String canonicalCategoryId(JobIntakeCategoryConfig config) =>
      CategoryIdRegistry.canonicalKey(config.id);

  static CanonicalCategory? canonicalCategory(JobIntakeCategoryConfig config) =>
      CanonicalCategoryRegistry.categoryById(canonicalCategoryId(config));

  static List<IntakeQuestion> multiSelectQuestions(
    JobIntakeCategoryConfig config,
  ) => config.questions
      .where((q) => q.type == IntakeQuestionType.multiChoice)
      .toList();

  static bool supportsDiscovery(JobIntakeCategoryConfig config) {
    final canonical = canonicalCategoryId(config);
    if (CategoryMarketplaceRules.requiresDiscoveryForJob(
      categoryId: canonical,
      categoryName: config.label,
    )) {
      return true;
    }
    if (canonical == 'tadilat' || canonical == 'periodic_maintenance') {
      return true;
    }
    return false;
  }

  static bool supportsPriceResearch(JobIntakeCategoryConfig config) =>
      config.id != 'generic';

  static bool scheduleSupported(JobIntakeCategoryConfig config) =>
      config.id != 'generic';

  static Map<String, dynamic> auditRow(JobIntakeCategoryConfig config) {
    final canonical = canonicalCategoryId(config);
    final multi = multiSelectQuestions(config);
    return {
      'category': config.label,
      'canonicalId': canonical,
      'intakeId': config.id,
      'serviceTypes': config.serviceTypes.join('; '),
      'serviceTypeCount': config.serviceTypes.length,
      'questionCount': config.questions.length,
      'multiSelectFields': multi.map((q) => q.id).join(', '),
      'multiSelectCount': multi.length,
      'scheduleSupported': scheduleSupported(config),
      'discoverySupported': supportsDiscovery(config),
      'priceResearchSupported': supportsPriceResearch(config),
      'photosRequired': config.photosRequired,
      'photosRecommended': config.photosRecommended,
    };
  }
}
